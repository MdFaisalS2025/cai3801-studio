// Classroom server: real accounts for one course run outside Canvas and USF sign-in.
//
// Who can do what
//   faculty  creates the class at first run, shares the join code, invites TAs, sees and manages
//            everything in the class, exports grades as CSV.
//   ta       sees the roster, grades submissions, makes password-reset links for students.
//   student  joins with the class code and their own email and password; sees only their own data.
//
// Pages
//   GET /            the Studio, with this user's data injected (or a redirect to /login)
//   GET /login, /join/:code, /reset, /invite (token after #), /setup   the sign-in page
//   everything else in SITE_DIR is static (lab, companion, blueprint)
//
// API (all under /api/c, JSON). State-changing calls need the header x-cai-csrf: 1.

import express from 'express';
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  hashPassword, verifyPassword, passwordProblem, newToken, sha256, newId, newJoinCode, normCode,
  normEmail, validEmail, parseCookies, sessionCookie, rateLimiter,
} from './security.js';
import { weekOf } from './calendar.js';
import { ASSESSMENT_BANK_V1, scoreSeededErrorTask, revealSeededErrorExplanation } from '../assessment/bank-v1.js';
import { OBJECTIVE_PRACTICE, PRACTICE_BANK_VERSION, objectivePracticeItem, gradeObjectivePractice } from '../assessment/practice-bank-v1.js';
import { rubricFor, oldTitle, RUBRIC_VERSION, firstPassPrompt, cleanFirstPass, graderInjection } from './rubrics.js';
import { createNotifier, pushEndpointOk, KINDS as NOTE_KINDS } from './notify.js';
import { queueFilters, queuePage, liteSnapshot } from './staff-views.js';
import { PART_DEFAULT, cleanParticipation, participation, standing, cleanActivities, partMax, answerOK, studentActs } from './participation.js';

// The Discount Desk's scoring code (core/case-core.js) is the same file the lab page and the bulk grader
// use. The server recomputes every objective check from the submitted case, so a student can't send scores.
const here = path.dirname(fileURLToPath(import.meta.url));
function loadCaseCore() {
  for (const p of [process.env.CASE_CORE, path.join(here, '..', 'core', 'case-core.js'), path.join(here, '..', '..', '..', 'core', 'case-core.js')]) {
    // Run it as a plain script with its own module object. require() would treat it as an ES module inside
    // the Docker image (whose package.json says "type": "module"), and then nothing is exported.
    if (p && fs.existsSync(p)) { const m = { exports: {} }; new Function('module', 'exports', fs.readFileSync(p, 'utf8'))(m, m.exports); return m.exports.RUBRIC ? m.exports : null; }
  }
  return null;
}
export const CASE = loadCaseCore();
const MAX_CASE_BYTES = 200_000;
/** Points the lab's automatic checks are worth (69), so a lab grade is always out of 100. */
export const LAB_AUTO_MAX = CASE?.RUBRIC ? CASE.RUBRIC.filter((r) => r.auto).reduce((a, r) => a + r.max, 0) : 69;
/** The objective checks for one submitted case, as the TA sees them. The name and state inside the case come
 *  from the student's browser, so they are compared with the signed-in account; mismatches go to faculty. */
export function caseChecks(x, account) {
  if (!CASE) return { error: 'The lab scoring code is not on this server.' };
  const problems = CASE.validateExport(x);
  if (problems.length) return { error: problems.join('; ') };
  const S = CASE.stateFromExport(x), r = CASE.scoreCase(S);
  const identity = [];
  if (account) {
    const norm = (v) => String(v || '').toLowerCase().replace(/[^a-z]/g, '');
    if (norm(x.student?.name) !== norm(account.name)) identity.push(`case is for "${String(x.student?.name || '').slice(0, 80)}", account is "${account.name}"`);
    const last = (String(account.name).trim().split(/\s+/).pop() || '')[0];
    const expected = CASE.stateForLetter(last);
    if (x.state === 'Texas' || x.practice) identity.push('practice case on Texas, not an assigned state');
    else if (expected && x.state !== expected) identity.push(`state ${x.state}; the account's last name gives ${expected}`);
    if (x.caseId !== CASE.caseIdFor(account.name, x.state)) identity.push("case ID doesn't belong to this account");
  }
  return {
    core: CASE.CORE_VERSION, state: x.state, caseId: x.caseId || null, objective: r.objective, manualMax: r.manualMax, flags: [...identity, ...r.flags], identity,
    items: CASE.RUBRIC.map((it) => ({ k: it.k, step: it.step, label: it.label, max: it.max, auto: it.auto, pts: it.auto ? (r.items[it.k]?.pts ?? 0) : null, note: r.items[it.k]?.note || '' })),
    agent: r.agentDetail || [], evidence: { control: x.answers?.rec?.entry ?? null, mase: x.answers?.fc?.mase ?? null, typ: x.answers?.fc?.typ ?? null, picks: x.answers?.wi?.picks || [], caps: x.answers?.wi?.guess || {} },
  };
}

const NOT_FOUND = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found · CAI 3801 Studio</title><style>:root{color-scheme:light dark}html{background:#fff;color:#10241c}@media (prefers-color-scheme:dark){html{background:#13261e;color:#e6efe9}}body{font:18px/1.5 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 20px}a{color:#006747}@media (prefers-color-scheme:dark){a{color:#7fd1a8}}</style></head><body><main><h1>Page not found</h1><p>Check the address, or go back to the course.</p><p><a href="/">Open CAI 3801 Studio</a></p></main></body></html>`;
const COOKIE = 'cai_s';
const SESSION_DAYS = 14;
const DAY = 86400000;
const STATE_APPS = new Set(['studio', 'companion', 'lab']);
const MAX_STATE_BYTES = 900_000;
const ASSESSMENT_FORM_ID = 'cai3801-start-close';
const ASSESSMENT_COMFORT = new Set(['not-yet', 'somewhat', 'comfortable']);
const ASSESSMENT_OCCASIONS = Object.freeze({ week1: 1, week14: 14 });
// A well-formed hash nobody's password matches, used when a sign-in names an unknown email.
const DUMMY_HASH = ['scrypt', 2 ** 15, 8, 3, newToken(16), newToken(32)].join('$');

export class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const bad = (msg, code = 'bad_request') => new HttpError(400, code, msg);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** "001, 002 ,003" -> ['001','002','003'] (at most 40, each up to 12 characters). */
export function cleanSections(v) {
  const list = (Array.isArray(v) ? v : String(v || '').split(',')).map((x) => String(x).trim().slice(0, 12)).filter(Boolean);
  return list.length ? [...new Set(list)].slice(0, 40) : null;
}

export function assessmentCompletionSummary(eligibleEnrollmentIds, finals) {
  const eligible = new Set(eligibleEnrollmentIds);
  const completed = new Set((Array.isArray(finals) ? finals : [])
    .filter((final) => final?.occasion === 'week1' && eligible.has(final.enrollmentId))
    .map((final) => final.enrollmentId));
  const denominator = eligible.size;
  return {
    completed: completed.size,
    eligible: denominator,
    percent: denominator ? Math.round((completed.size / denominator) * 100) : null,
    target: 90,
    reached: denominator > 0 && completed.size / denominator >= 0.9,
  };
}

/** Validate the four Week 1 effort signals without retaining student-authored pilot text. */
export function week1MoveEffortEvidence(body = {}, hasSubmittedBrief = false) {
  const judge = body.judge || {}, design = body.design || {}, stretch = body.stretch || {};
  const validPick = (v) => Number.isInteger(v) && v >= 0 && v <= 2;
  return {
    judge: validPick(judge.first) && validPick(judge.final),
    design: ['dana', 'analyst'].includes(design.user) && ['schedule', 'agent'].includes(design.action) && ['numbers', 'after'].includes(design.review),
    stretch: Number.isInteger(stretch.alternativeWords) && stretch.alternativeWords >= 30 && stretch.alternativeWords <= 60 &&
      ['default', 'alternative'].includes(stretch.choice) && Number.isInteger(stretch.reasonWords) && stretch.reasonWords >= 5 && stretch.reasonWords <= 80,
    say: hasSubmittedBrief === true,
  };
}
export function week1MoveEffortRecord(existing, { id, userId, classId, completedAt, evidence }) {
  if (existing) return { record: existing, duplicate: true };
  return { record: { id, userId, classId, week: 1, completedAt, evidence }, duplicate: false };
}

export { weekOf };

export function createClassroomApp({ store, llm, env = process.env, siteDir, logger = console, setupToken, clock = () => Date.now() }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY === 'off' ? false : 1);
  const secureCookies = env.COOKIE_SECURE ? env.COOKIE_SECURE === 'on' : false;
  const loginLimit = rateLimiter({ max: 8, windowMs: 15 * 60_000 });
  // Campus Wi-Fi puts hundreds of students behind one address, so per-network limits are generous.
  const joinLimit = rateLimiter({ max: 1000, windowMs: 60 * 60_000 });
  const today = () => new Date().toISOString().slice(0, 10);

  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Content-Security-Policy': "frame-ancestors 'self'; base-uri 'self'; form-action 'self'",
      'X-Robots-Tag': 'noindex, nofollow',
    });
    if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  });
  app.use(express.json({ limit: '1mb' }));
  app.get('/healthz', (req, res) => res.json({ ok: true, store: store.kind, llm: llm?.id || 'none' }));
  app.get('/robots.txt', (req, res) => res.type('text').send('User-agent: *\nDisallow: /\n'));

  // ---------- sessions ----------
  async function startSession(res, req, user) {
    const token = newToken();
    await store.put('sessions', sha256(token), { userId: user.id, exp: Date.now() + SESSION_DAYS * DAY, ua: str(req.get('user-agent'), 120) });
    res.append('Set-Cookie', sessionCookie(COOKIE, token, { secure: secureCookies || req.secure, maxAgeSec: SESSION_DAYS * 86400 }));
  }
  async function whoIs(req) {
    const token = parseCookies(req.headers.cookie)[COOKIE];
    if (!token) return null;
    const s = await store.get('sessions', sha256(token));
    if (!s || s.exp < Date.now()) return null;
    const u = await store.get('users', s.userId);
    if (!u || u.disabled) return null;
    // Re-read under the account's lock, so this write can't put back an older copy of the account
    // (for example one from before faculty turned it off).
    if (!u.lastSeen || Date.now() - Date.parse(u.lastSeen) > 10 * 60_000) { const at = new Date().toISOString(); const x = await editUser(u.id, (v) => { v.lastSeen = at; }); if (!x || x.disabled) return null; return x; }
    return u;
  }
  // promptConsent: true or false once the student has chosen; null for accounts made before the choice existed
  // (their sign-up consent already covered prompts, so their prompts are kept until they turn it off).
  const notePrefs = (u) => ({ push: !!u.notify?.push, quiet: u.notify?.quiet !== false, tone: u.notify?.tone === 'plain' ? 'plain' : 'playful', mute: u.notify?.mute || [] });
  // Class-wide reach for a TA: set explicitly, or a TA from before the setting existed with no sections.
  const taAll = (u) => u.role === 'ta' && (u.allSections === true || (u.allSections === undefined && !(u.sections || []).length));
  const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, classId: u.classId, section: u.section || null, sections: u.sections || [], allSections: taAll(u), promptConsent: typeof u.promptConsent === 'boolean' ? u.promptConsent : null, notify: notePrefs(u) });
  async function classOf(u) { return u.classId ? store.get('classes', u.classId) : null; }
  // { "1": "2026-08-30", ... }: week numbers 1 to 14, real calendar dates; anything else is dropped.
  const cleanDues = (d) => {
    const out = {};
    if (!d || typeof d !== "object" || Array.isArray(d)) return out;
    for (const [k, v] of Object.entries(d)) {
      const w = Number(k);
      if (!Number.isInteger(w) || w < 1 || w > 14 || typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) continue;
      const t = new Date(v + "T00:00:00Z");
      if (Number.isNaN(+t) || t.toISOString().slice(0, 10) !== v) continue;
      out[w] = v;
    }
    return out;
  };
  const publicClass = (c, staff) => c && ({
    id: c.id, name: c.name, term: c.term, termStart: c.termStart, ...(c.breakStart === undefined ? {} : { breakStart: c.breakStart }), now: weekOf(c),
    instructor: c.instructor, aiDailyLimit: c.aiDailyLimit, sections: c.sections && c.sections.length ? c.sections : ['001'],
    acts: staff ? (c.acts || {}) : studentActs(c.acts), participation: c.participation || PART_DEFAULT, dues: c.dues || {},
    ...(staff ? { joinCode: c.joinCode, joinOpen: c.joinOpen } : {}),
  });

  // Expired sessions and one-time links are removed once an hour.
  async function sweep() {
    const now = Date.now();
    for (const coll of ['sessions', 'tokens', 'tokenuse', 'nudgelog']) for (const d of await store.find(coll)) if (d.exp < now - DAY) await store.del(coll, d.id);
    // the bell keeps 60 days of notes
    for (const d of await store.find('notes')) if (Date.parse(d.at) < now - 60 * DAY) await store.del('notes', d.id);
  }
  // emails/<address> says which account owns an address. It is created in one step, so two sign-ups with
  // the same email at the same moment can't both win. Accounts made before this existed are added once.
  let emailsReady = null;
  const ensureEmails = () => (emailsReady ??= (async () => { for (const u of await store.find('users')) if (u.email) await store.create('emails', u.email, { userId: u.id, at: u.createdAt || null }); })());
  async function claimEmail(email, userId, message) {
    await ensureEmails();
    if (await store.create('emails', email, { userId, at: new Date().toISOString() })) return;
    const e = await store.get('emails', email);
    const owner = e && await store.get('users', e.userId);
    // A claim whose account was never written (a request that failed halfway) is freed after a minute.
    if (!owner && (!e?.at || Date.now() - Date.parse(e.at) > 60_000)) { await store.put('emails', email, { userId, at: new Date().toISOString() }); return; }
    throw new HttpError(409, 'exists', message);
  }
  const releaseEmail = async (email, userId) => { const e = await store.get('emails', email); if (e && e.userId === userId) await store.del('emails', email); };
  if (env.NODE_ENV !== 'test') setInterval(() => sweep().catch((e) => logger.error('sweep', e?.message || e)), 3600_000).unref();
  app.locals.sweep = sweep;
  // Notifications (notify.js). The reminder job runs hourly on an always-on server; on Cloud Run, which
  // sleeps when idle, call POST /api/c/cron/nudges from Cloud Scheduler instead (see BACKEND.md).
  const notes = createNotifier({ store, env, logger, clock });
  app.locals.notes = notes;
  if (env.NODE_ENV !== 'test' && env.NUDGES !== 'off') setInterval(() => notes.nudges(weekOf).catch((e) => logger.error('nudges', e?.message || e)), 3600_000).unref();

  // ---------- API ----------
  const api = express.Router();
  api.use((req, res, next) => {
    if (req.method !== 'GET' && req.get('x-cai-csrf') !== '1') return next(new HttpError(403, 'csrf', 'Missing request header.'));
    const origin = req.get('origin');
    if (origin && req.method !== 'GET') {
      try { if (new URL(origin).host !== req.get('host')) return next(new HttpError(403, 'csrf', 'Cross-site request blocked.')); } catch { return next(new HttpError(403, 'csrf', 'Bad origin.')); }
    }
    res.set('Cache-Control', 'no-store');
    next();
  });
  const auth = (...roles) => async (req, res, next) => {
    const u = await whoIs(req);
    if (!u) return next(new HttpError(401, 'unauthenticated', 'Please sign in.'));
    if (roles.length && !roles.includes(u.role)) return next(new HttpError(403, 'forbidden', 'You do not have access to that.'));
    req.user = u;
    next();
  };
  const staff = auth('faculty', 'ta');
  const sameClass = async (req, uid) => {
    const s = await store.get('users', uid);
    if (!s || s.classId !== req.user.classId) throw new HttpError(404, 'not_found', 'No such student in your class.');
    return s;
  };

  // first run
  api.get('/setup', async (req, res) => {
    const users = await store.find('users');
    res.json({ needsSetup: users.length === 0 });
  });
  api.post('/setup', async (req, res) => {
    if ((await store.find('users')).length) throw new HttpError(409, 'done', 'Setup is already done. Sign in instead.');
    if (!setupToken || str(req.body.setupToken, 200) !== setupToken) throw new HttpError(403, 'bad_token', 'The setup code is incorrect. Check SETUP_TOKEN in the server configuration, or the startup log for an automatically generated code.');
    const email = normEmail(req.body.email), name = str(req.body.name, 80);
    if (!validEmail(email)) throw bad('Enter a valid email.');
    if (!name) throw bad('Enter your name.');
    const p = passwordProblem(req.body.password, email); if (p) throw bad(p);
    const cls = {
      id: newId('cls'), name: str(req.body.className, 120) || 'CAI 3801: AI & Analytics for Organizations',
      term: str(req.body.term, 40) || 'Spring 2027', termStart: /^\d{4}-\d{2}-\d{2}$/.test(req.body.termStart || '') ? req.body.termStart : '2027-01-11',
      breakStart: /^\d{4}-\d{2}-\d{2}$/.test(req.body.breakStart || '') ? req.body.breakStart : '',
      instructor: name, joinCode: newJoinCode(), joinOpen: true, aiDailyLimit: 150, createdAt: new Date().toISOString(),
      sections: cleanSections(req.body.sections) || ['001'],
    };
    const u = { id: newId('usr'), email, name, role: 'faculty', classId: cls.id, pw: await hashPassword(req.body.password), createdAt: new Date().toISOString() };
    cls.ownerId = u.id; cls.classId = cls.id;
    // Two setup requests at once: only the first creates a class.
    if (!await store.create('meta', 'setup', { at: new Date().toISOString(), userId: u.id })) {
      // A claim with no account behind it is left by a setup that crashed; after a minute it can be retaken.
      const m = await store.get('meta', 'setup');
      if ((await store.find('users')).length || (m?.at && Date.now() - Date.parse(m.at) < 60_000)) throw new HttpError(409, 'done', 'Setup is already done. Sign in instead.');
      await store.put('meta', 'setup', { at: new Date().toISOString(), userId: u.id });
    }
    try {
      await claimEmail(email, u.id, 'That email already has an account.');
      await store.put('classes', cls.id, cls);
      await store.put('users', u.id, u);
    } catch (e) {
      // A database error halfway: free the setup claim so a second try can finish it.
      if (!await store.get('users', u.id)) { await store.del('meta', 'setup').catch(() => {}); await releaseEmail(email, u.id).catch(() => {}); }
      throw e;
    }
    await startSession(res, req, u);
    res.status(201).json({ user: publicUser(u), class: publicClass(cls, true) });
  });

  api.post('/login', async (req, res) => {
    const email = normEmail(req.body.email);
    const key = `${req.ip}|${email}`;
    if (!loginLimit.hit(key)) throw new HttpError(429, 'slow_down', 'Too many tries. Wait 15 minutes, or ask your TA for a reset link.');
    const [u] = await store.find('users', { email });
    // Hash even when there is no such account, so response time doesn't reveal who has one.
    const ok = await verifyPassword(String(req.body.password || ''), u?.pw || DUMMY_HASH) && !!u && !u.disabled;
    if (!ok) throw new HttpError(401, 'bad_login', 'That email and password do not match.');
    loginLimit.reset(key);
    await startSession(res, req, u);
    res.json({ user: publicUser(u) });
  });
  api.post('/logout', async (req, res) => {
    const token = parseCookies(req.headers.cookie)[COOKIE];
    if (token) await store.del('sessions', sha256(token));
    res.append('Set-Cookie', sessionCookie(COOKIE, '', { secure: secureCookies || req.secure, maxAgeSec: 0 }));
    res.json({ ok: true });
  });
  // For the sign-in page: says whether this browser is signed in, without an error when it isn't.
  api.get('/whoami', async (req, res) => { const u = await whoIs(req); res.json({ user: u ? publicUser(u) : null }); });
  api.get('/session', auth(), async (req, res) => {
    const c = await classOf(req.user);
    res.json({ user: publicUser(req.user), class: publicClass(c, req.user.role !== 'student') });
  });

  // join with a class code
  api.get('/join/:code', async (req, res) => {
    const [c] = await store.find('classes', { joinCode: normCode(req.params.code) });
    if (!c || !c.joinOpen) throw new HttpError(404, 'bad_code', 'That class code is not open. Check it with your instructor.');
    res.json({ className: c.name, term: c.term, instructor: c.instructor, sections: c.sections && c.sections.length ? c.sections : ['001'] });
  });
  api.post('/join', async (req, res) => {
    if (!joinLimit.hit(req.ip)) throw new HttpError(429, 'slow_down', 'Too many sign-ups from this network. Try again later.');
    const [c] = await store.find('classes', { joinCode: normCode(req.body.code) });
    if (!c || !c.joinOpen) throw new HttpError(404, 'bad_code', 'That class code is not open. Check it with your instructor.');
    const email = normEmail(req.body.email), name = str(req.body.name, 80);
    if (!validEmail(email)) throw bad('Enter a valid email.');
    if (name.length < 2) throw bad('Enter your name as your instructor knows it.');
    // STUDENT_EMAIL_DOMAIN=usf.edu: the Canvas export matches students by the part of their email before @,
    // so a personal email would not match. Optional; off unless set.
    const dom = String(env.STUDENT_EMAIL_DOMAIN || '').trim().toLowerCase().replace(/^@/, '');
    if (dom && !email.endsWith('@' + dom)) throw bad(`Use your @${dom} email, so your grades match Canvas.`);
    const p = passwordProblem(req.body.password, email); if (p) throw bad(p);
    if (!req.body.consent) throw bad('Please confirm you have read how your data is used.');
    if ((await store.find('users', { email })).length) throw new HttpError(409, 'exists', 'That email already has an account. Sign in, or ask your TA for a reset link.');
    const secs = c.sections && c.sections.length ? c.sections : ['001'];
    const section = secs.includes(String(req.body.section || '')) ? String(req.body.section) : (secs.length === 1 ? secs[0] : null);
    if (!section) throw bad('Choose your section.');
    const promptConsent = typeof req.body.promptConsent === 'boolean' ? req.body.promptConsent : null;
    const u = { id: newId('usr'), email, name, role: 'student', classId: c.id, section, pw: await hashPassword(req.body.password), createdAt: new Date().toISOString(), consentAt: req.body.consent ? new Date().toISOString() : null, ...(promptConsent === null ? {} : { promptConsent, promptConsentAt: new Date().toISOString() }) };
    if (!u.consentAt) throw bad('Please confirm you have read how your data is used.');
    await claimEmail(email, u.id, 'That email already has an account. Sign in, or ask your TA for a reset link.');
    await store.put('users', u.id, u);
    dropSnap(c.id);
    await startSession(res, req, u);
    res.status(201).json({ user: publicUser(u) });
  });

  // one-time links: password reset (any user) and TA invite
  // The sign-in page sends the token in the request body (/link/info, /link/use) and links carry it after
  // '#', so it never appears in a URL the host writes to its request logs. /token/:t stays for scripts.
  const linkToken = (req) => str(req.params.t || req.body?.token, 200);
  async function linkInfo(req, res) {
    const raw = linkToken(req);
    const t = await store.get('tokens', sha256(raw));
    if (!t || t.used || t.exp < Date.now() || await store.get('tokenuse', sha256(raw))) throw new HttpError(404, 'bad_token', 'It may have expired, been used already, or been copied incompletely.');
    const u = t.userId ? await store.get('users', t.userId) : null;
    const c = await store.get('classes', t.classId);
    res.json({ kind: t.kind, email: u?.email || null, name: u?.name || null, className: c?.name || '' });
  }
  async function linkUse(req, res) {
    const id = sha256(linkToken(req));
    const t = await store.get('tokens', id);
    if (!t || t.used || t.exp < Date.now()) throw new HttpError(404, 'bad_token', 'This link has expired or was already used. Ask for a new one.');
    let u;
    const USED = () => new HttpError(404, 'bad_token', 'This link has expired or was already used. Ask for a new one.');
    const consume = async () => { if (!await store.create('tokenuse', id, { at: new Date().toISOString(), exp: t.exp })) throw USED(); };
    if (t.kind === 'reset') {
      u = await store.get('users', t.userId);
      if (!u || u.disabled) throw new HttpError(404, 'bad_token', 'This account is no longer active.');
      const p = passwordProblem(req.body.password, u.email); if (p) throw bad(p);
      await consume();
      const pw = await hashPassword(req.body.password);
      u = await editUser(u.id, (v) => { v.pw = pw; });
      for (const s of await store.find('sessions', { userId: u.id })) await store.del('sessions', s.id);
      await revokeLinks(u.classId, (x) => x.kind === 'reset' && x.userId === u.id);
    } else if (t.kind === 'ta-invite') {
      const email = normEmail(req.body.email), name = str(req.body.name, 80);
      if (!validEmail(email)) throw bad('Enter a valid email.');
      if (name.length < 2) throw bad('Enter your name.');
      const p = passwordProblem(req.body.password, email); if (p) throw bad(p);
      if ((await store.find('users', { email })).length) throw new HttpError(409, 'exists', 'That email already has an account.');
      // The invite decides the TA's reach: the sections the professor chose, or the whole class.
      u = { id: newId('usr'), email, name, role: 'ta', classId: t.classId, sections: Array.isArray(t.sections) ? t.sections : [], allSections: t.all === true, pw: await hashPassword(req.body.password), createdAt: new Date().toISOString() };
      await claimEmail(email, u.id, 'That email already has an account.');
      try { await consume(); } catch (e) { await releaseEmail(email, u.id); throw e; }
      await store.put('users', u.id, u);
    } else throw bad('Unknown link.');
    t.used = new Date().toISOString();
    await store.put('tokens', id, t);
    dropSnap(t.classId); // a new TA shows on the roster right away
    await startSession(res, req, u);
    res.json({ user: publicUser(u) });
  }
  api.get('/token/:t', linkInfo);
  api.post('/token/:t', linkUse);
  api.post('/link/info', linkInfo);
  api.post('/link/use', linkUse);
  async function makeLink(req, kind, extra, hours) {
    const token = newToken(24);
    if (kind === 'reset') await revokeLinks(req.user.classId, (x) => x.kind === 'reset' && x.userId === extra.userId);
    await store.put('tokens', sha256(token), { kind, classId: req.user.classId, by: req.user.id, at: new Date().toISOString(), exp: Date.now() + hours * 3600_000, ...extra });
    const base = env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
    return `${base.replace(/\/+$/, '')}/${kind === 'reset' ? 'reset' : 'invite'}#${token}`;
  }

  const resetLimit = rateLimiter({ max: 200, windowMs: 60 * 60_000 });
  const resetPerEmail = rateLimiter({ max: 3, windowMs: 60 * 60_000 });
  api.post('/reset-request', async (req, res) => {
    const email = normEmail(req.body.email);
    if (!resetLimit.hit(req.ip) || !resetPerEmail.hit(email)) throw new HttpError(429, 'slow_down', 'Too many requests. Try again later.');
    const [u] = validEmail(email) ? await store.find('users', { email }) : [];
    if (u && !u.disabled) {
      await store.put('resetreq', u.id, { userId: u.id, classId: u.classId, name: u.name, email: u.email, section: u.section || null, role: u.role, at: new Date().toISOString(), note: str(req.body.note, 200) });
      dropSnap(u.classId);
    }
    // Same answer either way, so this can't be used to find out who has an account.
    res.json({ ok: true });
  });

  api.post('/me/password', auth(), async (req, res) => {
    if (!await verifyPassword(String(req.body.current || ''), req.user.pw)) throw new HttpError(400, 'bad_password', 'Your current password is wrong.');
    const p = passwordProblem(req.body.password, req.user.email); if (p) throw bad(p);
    const pw = await hashPassword(req.body.password);
    await editUser(req.user.id, (v) => { v.pw = pw; });
    // Other devices are signed out (this one stays), and any open reset link for this account stops working.
    const mine = sha256(parseCookies(req.headers.cookie)[COOKIE] || '');
    for (const s of await store.find('sessions', { userId: req.user.id })) if (s.id !== mine) await store.del('sessions', s.id);
    await revokeLinks(req.user.classId, (x) => x.kind === 'reset' && x.userId === req.user.id);
    res.json({ ok: true });
  });

  // One request at a time per key, so two requests sent together can't both read the old record and each
  // save their own copy. This covers one server process (how the free hosting runs); the insert-once
  // records (emails, setup, one-time links) also hold with several.
  const locks = new Map();
  async function withLock(key, fn) {
    const prev = locks.get(key) || Promise.resolve();
    let release; const mine = new Promise((r) => { release = r; });
    const chain = prev.then(() => mine); locks.set(key, chain);
    await prev;
    try { return await fn(); } finally { release(); if (locks.get(key) === chain) locks.delete(key); }
  }
  /** Changes one account: read fresh and written under the account's lock, so two writers can't each
   *  save their own copy (a last-seen update putting back an account faculty just turned off). */
  function editUser(id, fn) {
    return withLock('user:' + id, async () => {
      const u = await store.get('users', id);
      if (!u) return null;
      await fn(u);
      await store.put('users', id, u);
      return u;
    });
  }
  const assessmentDraftsEnabled = env.ASSESSMENT_DRAFTS_ENABLED === '1';
  const practiceAttemptsEnabled = env.PRACTICE_ATTEMPTS_ENABLED === '1';
  const week1MovesEffortEnabled = env.WEEK1_MOVES_EFFORT_ENABLED === '1';
  const assessmentView = (a) => a ? ({
    id: a.id,
    enrollmentId: a.enrollmentId,
    studentId: a.studentId,
    occasion: a.occasion,
    formId: a.formId,
    formVersion: a.formVersion,
    cohortVersion: a.cohortVersion,
    itemIds: [...a.itemIds],
    responses: { ...a.responses },
    comfort: a.comfort,
    errorResponse: { ...(a.errorResponse || {}) },
    rev: a.rev,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  }) : null;
  function assessmentOccasion(req) {
    if (!assessmentDraftsEnabled) throw new HttpError(404, 'not_found', 'Assessment drafts are unavailable.');
    const week = ASSESSMENT_OCCASIONS[req.params.occasion];
    if (!week) throw new HttpError(404, 'not_found', 'Assessment drafts are unavailable for this week.');
    return req.params.occasion;
  }
  async function frozenAssessmentCohort(classId) {
    return withLock('assessment-cohort:' + classId, async () => {
      if (!await store.get('classes', classId)) throw new HttpError(404, 'not_found', 'Enrollment not found.');
      let cohort = await store.get('assessmentCohorts', classId);
      if (!cohort) {
        await store.create('assessmentCohorts', classId, {
          classId,
          cohortVersion: ASSESSMENT_BANK_V1.version,
          formId: ASSESSMENT_FORM_ID,
          frozenAt: new Date().toISOString(),
        });
        cohort = await store.get('assessmentCohorts', classId);
      }
      return String(cohort.cohortVersion);
    });
  }
  function cleanAssessmentResponses(raw, previous = {}) {
    if (raw === undefined) return { ...previous };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw bad('Responses must be an object.');
    const valid = new Set(ASSESSMENT_BANK_V1.items.map((item) => item.id));
    const out = {};
    for (const [id, optionIndex] of Object.entries(raw)) {
      if (!valid.has(id)) throw bad('This assessment item is unavailable.');
      if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 3) throw bad('Choose one available option for each response.');
      out[id] = optionIndex;
    }
    return out;
  }
  function cleanAssessmentErrorResponse(raw, previous = {}) {
    if (raw === undefined) return { ...previous };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw bad('The error-task response must be an object.');
    const claims = new Set(ASSESSMENT_BANK_V1.errorTask.claims.map((claim) => claim.id));
    const incorrectClaimId = raw.incorrectClaimId === undefined ? previous.incorrectClaimId ?? null : raw.incorrectClaimId;
    const correctedPercentage = raw.correctedPercentage === undefined ? previous.correctedPercentage ?? '' : raw.correctedPercentage;
    if (incorrectClaimId !== null && !claims.has(incorrectClaimId)) throw bad('Choose one available memo claim.');
    if (correctedPercentage !== null && typeof correctedPercentage !== 'string' && typeof correctedPercentage !== 'number') throw bad('Enter a percentage answer.');
    if (String(correctedPercentage ?? '').length > 40) throw bad('The percentage answer is too long.');
    return { incorrectClaimId, correctedPercentage: String(correctedPercentage ?? '').trim() };
  }
  function assessmentFinalView(final, explanationsReleased) {
    if (!final) return null;
    const itemById = new Map(ASSESSMENT_BANK_V1.items.map((item) => [item.id, item]));
    return {
      id: final.id,
      occasion: final.occasion,
      formId: final.formId,
      formVersion: final.formVersion,
      cohortVersion: final.cohortVersion,
      correctCount: final.correctCount,
      itemCount: final.itemCount,
      itemResults: final.itemResults.map((result) => ({
        itemId: result.itemId,
        correct: result.correct,
        ...(explanationsReleased ? { explanation: itemById.get(result.itemId)?.rationale || '' } : {}),
      })),
      errorTask: {
        identification: { ...final.errorTask.identification },
        correction: { ...final.errorTask.correction },
        ...(explanationsReleased ? { explanation: revealSeededErrorExplanation({ matchedAssessmentClosed: true }) } : {}),
      },
      explanationsReleased,
      finalizedAt: final.finalizedAt,
    };
  }
  function assessmentKey(enrollmentId, occasion) { return `${enrollmentId}:${occasion}`; }
  api.get('/me/assessments/:occasion', auth('student'), async (req, res) => {
    const occasion = assessmentOccasion(req);
    const enrollmentId = `${req.user.classId}:${req.user.id}`;
    const attempt = await store.get('assessmentAttempts', assessmentKey(enrollmentId, occasion));
    if (attempt && (attempt.enrollmentId !== enrollmentId || attempt.studentId !== req.user.id || attempt.occasion !== occasion)) {
      throw new HttpError(404, 'not_found', 'Assessment draft not found.');
    }
    const final = await store.get('assessmentFinals', assessmentKey(enrollmentId, occasion));
    const secondFinal = occasion === 'week14' ? final : await store.get('assessmentFinals', assessmentKey(enrollmentId, 'week14'));
    res.json({
      attempt: assessmentView(attempt),
      final: assessmentFinalView(final, !!secondFinal),
      rev: attempt?.rev || 0,
      form: {
        version: ASSESSMENT_BANK_V1.version,
        items: ASSESSMENT_BANK_V1.items.map(({ id, primaryCompetency, stem, options }) => ({ id, primaryCompetency, stem, options: [...options] })),
        errorTask: {
          id: ASSESSMENT_BANK_V1.errorTask.id,
          stem: ASSESSMENT_BANK_V1.errorTask.stem,
          claims: ASSESSMENT_BANK_V1.errorTask.claims.map(({ id, text }) => ({ id, text })),
        },
      },
    });
  });
  api.put('/me/assessments/:occasion', auth('student'), async (req, res) => {
    const occasion = assessmentOccasion(req);
    const enrollmentId = `${req.user.classId}:${req.user.id}`;
    const attemptId = assessmentKey(enrollmentId, occasion);
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw bad('Assessment draft is required.');
    if (JSON.stringify(req.body).length > 16_000) throw new HttpError(413, 'too_big', 'Assessment draft is too large.');
    if (!Number.isInteger(req.body.baseRev) || req.body.baseRev < 0) throw bad('Reload this assessment before saving.');
    if (req.body.comfort !== undefined && req.body.comfort !== null && !ASSESSMENT_COMFORT.has(req.body.comfort)) throw bad('Choose one of the three comfort levels.');
    const cohortVersion = await frozenAssessmentCohort(req.user.classId);
    const out = await withLock('assessment:' + attemptId, async () => {
      if (await store.get('assessmentFinals', attemptId)) return { closed: true };
      const prev = await store.get('assessmentAttempts', attemptId);
      if (prev && (prev.enrollmentId !== enrollmentId || prev.studentId !== req.user.id || prev.occasion !== occasion)) {
        throw new HttpError(404, 'not_found', 'Assessment draft not found.');
      }
      const currentRev = prev?.rev || 0;
      if (req.body.baseRev !== currentRev) return { stale: true, attempt: assessmentView(prev), rev: currentRev };
      const now = new Date().toISOString();
      const rawComfort = req.body.comfort === undefined ? prev?.comfort ?? null : req.body.comfort;
      const attempt = {
        userId: req.user.id,
        classId: req.user.classId,
        studentId: req.user.id,
        enrollmentId,
        occasion,
        week: ASSESSMENT_OCCASIONS[occasion],
        formId: ASSESSMENT_FORM_ID,
        formVersion: prev?.formVersion || ASSESSMENT_BANK_V1.version,
        cohortVersion: prev?.cohortVersion || cohortVersion,
        itemIds: prev?.itemIds || ASSESSMENT_BANK_V1.items.map((item) => item.id),
        responses: cleanAssessmentResponses(req.body.responses, prev?.responses),
        comfort: rawComfort,
        errorResponse: cleanAssessmentErrorResponse(req.body.errorResponse, prev?.errorResponse),
        rev: currentRev + 1,
        createdAt: prev?.createdAt || now,
        updatedAt: now,
      };
      await store.put('assessmentAttempts', attemptId, attempt);
      return { attempt: assessmentView({ ...attempt, id: attemptId }), rev: attempt.rev };
    });
    if (out.closed) throw new HttpError(409, 'assessment_closed', 'This assessment has already been finalized.');
    if (out.stale) return res.status(409).json({ error: 'stale', message: 'This assessment draft changed since you opened it.', ...out });
    res.json(out);
  });
  api.post('/me/assessments/:occasion/finalize', auth('student'), async (req, res) => {
    const occasion = assessmentOccasion(req);
    const enrollmentId = `${req.user.classId}:${req.user.id}`;
    const attemptId = assessmentKey(enrollmentId, occasion);
    const out = await withLock('assessment:' + attemptId, async () => {
      const existing = await store.get('assessmentFinals', attemptId);
      if (existing) return { final: existing, duplicate: true };
      const attempt = await store.get('assessmentAttempts', attemptId);
      if (!attempt || attempt.enrollmentId !== enrollmentId || attempt.studentId !== req.user.id || attempt.occasion !== occasion) {
        throw new HttpError(404, 'not_found', 'Assessment draft not found.');
      }
      if (attempt.formVersion !== ASSESSMENT_BANK_V1.version) throw new HttpError(409, 'assessment_version_unavailable', 'This assessment form version is unavailable.');
      if (!Number.isInteger(req.body?.baseRev) || req.body.baseRev !== attempt.rev) {
        return { stale: true, rev: attempt.rev, attempt: assessmentView(attempt) };
      }
      const items = ASSESSMENT_BANK_V1.items;
      if (attempt.itemIds.length !== items.length || items.some((item) => !Number.isInteger(attempt.responses?.[item.id]))) {
        throw bad('Answer all 20 assessment items before finalizing.');
      }
      if (!attempt.errorResponse?.incorrectClaimId || !attempt.errorResponse?.correctedPercentage) {
        throw bad('Complete both parts of the seeded error task before finalizing.');
      }
      const errorTask = scoreSeededErrorTask(attempt.errorResponse);
      const now = new Date().toISOString();
      const final = {
        userId: req.user.id,
        classId: req.user.classId,
        enrollmentId,
        studentId: req.user.id,
        occasion,
        formId: attempt.formId,
        formVersion: attempt.formVersion,
        cohortVersion: attempt.cohortVersion,
        responseRevision: attempt.rev,
        correctCount: items.reduce((sum, item) => sum + (attempt.responses[item.id] === item.answerIndex ? 1 : 0), 0),
        itemCount: items.length,
        itemResults: items.map((item) => ({ itemId: item.id, correct: attempt.responses[item.id] === item.answerIndex })),
        errorTask,
        finalizedAt: now,
      };
      const created = await store.create('assessmentFinals', attemptId, final);
      const saved = created ? { ...final, id: attemptId } : await store.get('assessmentFinals', attemptId);
      return { final: saved, duplicate: !created };
    });
    if (out.stale) return res.status(409).json({ error: 'stale', message: 'This assessment draft changed since you opened it.', rev: out.rev, attempt: out.attempt });
    const secondFinal = occasion === 'week14' ? out.final : await store.get('assessmentFinals', assessmentKey(enrollmentId, 'week14'));
    res.json({ final: assessmentFinalView(out.final, !!secondFinal), duplicate: !!out.duplicate });
  });
  /** Deletes unused one-time links in a class that match. */
  async function revokeLinks(classId, match) {
    for (const t of await store.find('tokens', { classId })) if (!t.used && match(t)) await store.del('tokens', t.id);
  }
  // ---------- the student's own data ----------
  api.get('/me/state/:app', auth(), async (req, res) => {
    if (!STATE_APPS.has(req.params.app)) throw bad('Unknown app.');
    const s = await store.get('state', `${req.user.id}:${req.params.app}`);
    res.json({ data: s?.data ?? null, rev: s?.rev ?? 0 });
  });
  api.put('/me/state/:app', auth(), async (req, res) => {
    if (!STATE_APPS.has(req.params.app)) throw bad('Unknown app.');
    const data = req.body?.data;
    if (!data || typeof data !== 'object') throw bad('No data.');
    if (JSON.stringify(data).length > MAX_STATE_BYTES) throw new HttpError(413, 'too_big', 'Saved progress is too large.');
    // Students who said no to saving prompts keep their prompt history in this browser only.
    if (req.user.promptConsent === false && data.plog) delete data.plog;
    const id = `${req.user.id}:${req.params.app}`;
    // baseRev is the revision this browser last loaded or saved. If the server has moved on (another tab or
    // device saved since), the save is refused with the newer copy, instead of silently replacing it.
    const base = req.body?.baseRev;
    const out = await withLock('state:' + id, async () => {
      const prev = await store.get('state', id);
      if (Number.isInteger(base) && prev && prev.rev !== base) return { stale: true, rev: prev.rev, data: prev.data, updatedAt: prev.updatedAt };
      const rev = (prev?.rev || 0) + 1;
      await store.put('state', id, { userId: req.user.id, classId: req.user.classId, app: req.params.app, data, rev, updatedAt: new Date().toISOString() });
      return { rev };
    });
    if (out.stale) return res.status(409).json({ error: 'stale', message: 'This was saved from another tab or device since you opened it.', rev: out.rev, data: out.data, updatedAt: out.updatedAt });
    res.json(out);
  });
  // One request at a time per key (a student's stats, a student's answer check), so two requests sent
  // together can't both read the old record and each save their own copy. This works for one server
  // process, which is how the free hosting runs; several instances would need a database-level check.
  /* withLock is defined with the other helpers, above */
  const checkLimit = rateLimiter({ max: 40, windowMs: 10 * 60_000 });
  // Two writes per batch, whatever its size: the raw batch (kept for export and research) and the
  // student's running summary, which is all the staff pages need. Keeps us inside free database quotas.
  api.post('/me/events', auth(), async (req, res) => {
    const ts = new Date().toISOString();
    const list = (Array.isArray(req.body?.events) ? req.body.events.slice(0, 50) : []).map((e) => ({
      verb: str(e.verb, 30), object: str(e.object, 80), week: Number.isInteger(e.week) ? e.week : null, score: typeof e.score === 'number' ? e.score : null, ts,
    })).filter((e) => e.verb && e.object);
    if (!list.length) return res.json({ ok: true, n: 0 });
    // bid: the browser's id for this batch. It resends the same batch, with the same id, until it gets an
    // answer, so a batch that arrived but whose answer was lost is not counted twice.
    const bid = str(req.body?.bid, 40);
    const dup = await withLock('stats:' + req.user.id, async () => {
    const sum = (await store.get('stats', req.user.id)) || { userId: req.user.id, classId: req.user.classId, weeks: {}, tutorQ: 0, quiz: {}, lastTs: null };
    if (bid) { sum.bids = sum.bids || []; if (sum.bids.includes(bid)) return true; sum.bids = [...sum.bids, bid].slice(-30); }
    await store.put('evlog', newId('evl'), { userId: req.user.id, classId: req.user.classId, ts, events: list, bid: bid || null });
    // Reading seconds come from the browser, so they can only grow as fast as real time passes:
    // all readings together can never gain more seconds than have passed on the server clock.
    const nowMs = clock();
    // A clock that only moves forward by what was accepted, and never banks more than 10 minutes.
    // A first read event can claim up to a minute.
    let readClock = Math.max(sum.readAt || nowMs - 60_000, nowMs - 600_000);
    let readBudget = Math.max(0, (nowMs - readClock) / 1000);
    for (const e of list) {
      if ((e.verb === 'completed' || e.verb === 'submitted') && e.week) {
        const w = (sum.weeks[e.week] = sum.weeks[e.week] || []);
        if (!w.includes(e.object) && w.length < 12) w.push(e.object);
      }
      if (e.verb === 'asked') sum.tutorQ += 1;
      // "read": active seconds on one reading (the companion's running total), kept per week.
      // Keys come from the client, so only reading ids (r-4a) and weeks 1 to 20 are accepted.
      if (e.verb === 'read' && Number.isInteger(e.week) && e.week >= 1 && e.week <= 20 && /^r-[1-9][a-h]$/.test(e.object) && e.score != null) {
        sum.read = sum.read || {};
        const r = (sum.read[e.week] = sum.read[e.week] || {});
        if (r[e.object] !== undefined || Object.keys(r).length < 12) {
          const old = r[e.object] || 0;
          const grow = Math.max(0, Math.min(readBudget, Math.min(7200, Math.round(e.score)) - old));
          r[e.object] = old + grow; readBudget -= grow;
          readClock += grow * 1000; sum.readAt = readClock;
        }
      }
      if (e.verb === 'completed' && /-practice$/.test(e.object) && e.score != null) sum.quiz[e.object] = e.score;
    }
    sum.lastTs = ts; sum.classId = req.user.classId;
    await store.put('stats', req.user.id, sum);
    return false;
    });
    res.json({ ok: true, n: dup ? 0 : list.length, dup });
  });
  // Students choose whether the prompts they write in the Studio's AI tools are saved for the teaching team.
  api.post('/me/consent', auth('student'), async (req, res) => {
    if (typeof req.body?.prompts !== 'boolean') throw bad('Say yes or no.');
    const u = await editUser(req.user.id, (v) => { v.promptConsent = req.body.prompts; v.promptConsentAt = new Date().toISOString(); });
    // Saying no also removes the prompts saved before, from the prompt log and from saved progress in every app.
    if (u.promptConsent === false) {
      for (const d of await store.find('prompts', { userId: u.id })) await store.del('prompts', d.id);
      for (const appName of STATE_APPS) {
        await withLock(`state:${u.id}:${appName}`, async () => {
          const st = await store.get('state', `${u.id}:${appName}`);
          if (st?.data?.plog) { delete st.data.plog; await store.put('state', st.id, st); }
        });
      }
      dropSnap(u.classId);
    }
    res.json({ user: publicUser(u) });
  });
  api.post('/me/prompts', auth('student'), async (req, res) => {
    if (req.user.promptConsent === false) return res.json({ ok: true, stored: 0 });
    const list = Array.isArray(req.body?.prompts) ? req.body.prompts.slice(0, 20) : [];
    for (const p of list) {
      const text = str(p.text, 4000); if (!text) continue;
      await store.put('prompts', newId('prm'), {
        userId: req.user.id, classId: req.user.classId, name: req.user.name, tool: str(p.tool, 30), text,
        week: Number.isInteger(p.week) ? p.week : null, score: typeof p.score === 'number' ? p.score : null,
        dims: p.dims && typeof p.dims === 'object' ? p.dims : null, ie: !!p.ie, intent: str(p.intent, 12), words: Number(p.words) || 0, key: str(p.key, 40), ts: new Date().toISOString(),
      });
    }
    res.json({ ok: true });
  });
  // The lab case carries the time it was exported, which differs on every click; compare without it.
  const caseKey = (k) => (k ? JSON.stringify({ ...k, exportedAt: null }) : null);
  const sameWork = (prev, text, aiuse, kase) => prev.text === text && prev.aiuse === aiuse && caseKey(prev.case) === caseKey(kase);
  api.post('/me/submissions', auth('student'), async (req, res) => {
    const key = str(req.body.key, 40);
    if (!/^w\d{1,2}-(build|reflect|lab)$/.test(key)) throw bad('Unknown activity.');
    const text = str(req.body.text, 20000); if (text.length < 15) throw bad('Write a little more first.');
    const id = `${req.user.id}:${key}`;
    // The lab sends its whole case (the same export as the downloaded case file). The server keeps it and
    // recomputes the objective checks from it.
    let kase = null, checks = null;
    if (/-lab$/.test(key)) {
      // A lab is graded from its case, so it can't be submitted without one that the server can read.
      if (!req.body.case || typeof req.body.case !== 'object' || JSON.stringify(req.body.case).length > MAX_CASE_BYTES) throw bad('Submit the lab from the Discount Desk so its case goes with it.');
      kase = req.body.case; checks = caseChecks(kase, req.user);
      if (checks.error) throw bad('The lab case could not be read: ' + checks.error);
    }
    const sub = await withLock('sub:' + id, async () => {
      const prev = await store.get('subs', id);
      if (prev && prev.status === 'released') throw new HttpError(409, 'released', 'This was already graded. Ask for a human review instead.');
      // The same work again (a double click, or a retry after the answer was lost) is not a new version.
      if (prev && sameWork(prev, text, str(req.body.aiuse, 20) || 'None', kase)) return prev;
      const version = (prev?.version || 0) + 1, at = new Date().toISOString();
      const next = {
        ...(prev || {}), userId: req.user.id, classId: req.user.classId, name: req.user.name, section: req.user.section || null, key, week: Number(key.slice(1).split('-')[0]),
        text, aiuse: str(req.body.aiuse, 20) || 'None', submittedAt: at, status: 'submitted', ai: null, ta: null, comment: prev?.comment || '',
        case: kase, checks, version, rubricVer: RUBRIC_VERSION, rev: (prev?.rev || 0) + 1,
        history: [...(prev?.history || []), { at, by: req.user.id, role: 'student', action: 'submitted', version }].slice(-40),
      };
      // Each version is written once and never changed, so what was submitted can always be shown.
      // If this version number is already there, it came from a try that failed before the submission was
      // saved (the student was never told it worked), so it is replaced with what is being saved now.
      const ver = { userId: req.user.id, classId: req.user.classId, key, version, at, text, aiuse: next.aiuse, case: kase, checks };
      if (!await store.create('subver', `${id}:v${version}`, ver)) await store.put('subver', `${id}:v${version}`, ver);
      await store.put('subs', id, next);
      return next;
    });
    dropSnap(req.user.classId);
    res.status(201).json({ ok: true, submittedAt: sub.submittedAt, status: sub.status, version: sub.version, checks: sub.checks ? { objective: sub.checks.objective } : null });
  });
  api.post('/me/submissions/:key/appeal', auth('student'), async (req, res) => {
    const id = `${req.user.id}:${str(req.params.key, 40)}`;
    const sub = await withLock('sub:' + id, async () => {
      const s = await store.get('subs', id);
      if (!s || s.status !== 'released') throw bad('You can ask for a review once a grade is released.');
      s.appeal = { at: new Date().toISOString(), note: str(req.body.note, 1000), done: false };
      s.rev = (s.rev || 0) + 1; s.history = [...(s.history || []), { at: s.appeal.at, by: req.user.id, role: 'student', action: 'review requested' }].slice(-40);
      await store.put('subs', s.id, s);
      return s;
    });
    for (const f of (await store.find('users', { classId: sub.classId })).filter((u) => u.role === 'faculty')) await notes.event(f, 'staff', 'appeal', { from: req.user.name, week: sub.week, about: req.user.id }, { view: 'calib' });
    dropSnap(sub.classId);
    res.json({ ok: true });
  });
  api.get('/me/export', auth(), async (req, res) => {
    const mine = (coll) => store.find(coll, { userId: req.user.id });
    const [state, events, prompts, subs, versions, posts, notesList, checks] = await Promise.all(['state', 'evlog', 'prompts', 'subs', 'subver', 'posts', 'notes', 'checks'].map(mine));
    res.set('Content-Disposition', 'attachment; filename="my-cai3801-data.json"');
    res.json({
      account: publicUser(req.user), state, events, prompts, submissions: subs.map(({ ai, ...s }) => s), versions,
      // Podmates' tags on your posts keep their name only.
      posts: posts.map((p) => ({ ...p, tags: (p.tags || []).map(({ name, tag, ts }) => ({ name, tag, ts })) })),
      notes: notesList.map(({ about, ...n }) => n), checks,
    });
  });

  // ---------- notifications ----------
  api.get('/me/notes', auth(), async (req, res) => {
    const list = (await store.find('notes', { userId: req.user.id })).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40);
    res.json({ notes: list.map(({ classId, userId, ...n }) => n), unread: list.filter((n) => !n.read).length, prefs: notePrefs(req.user) });
  });
  api.post('/me/notes/read', auth(), async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((x) => str(x, 40)).slice(0, 100) : null;
    for (const n of await store.find('notes', { userId: req.user.id })) if (!n.read && (!ids || ids.includes(n.id))) { n.read = true; await store.put('notes', n.id, n); }
    res.json({ ok: true });
  });
  api.post('/me/notify-prefs', auth(), async (req, res) => {
    const u = await editUser(req.user.id, (v) => {
      v.notify = v.notify || {};
      if (Array.isArray(req.body?.mute)) v.notify.mute = req.body.mute.filter((k) => NOTE_KINDS.includes(k));
      if (typeof req.body?.quiet === 'boolean') v.notify.quiet = req.body.quiet;
      if (['playful', 'plain'].includes(req.body?.tone)) v.notify.tone = req.body.tone;
      if (Number.isInteger(req.body?.tz) && Math.abs(req.body.tz) <= 840) v.notify.tz = req.body.tz;
    });
    res.json({ prefs: notePrefs(u) });
  });
  api.get('/push/key', auth(), async (req, res) => res.json({ publicKey: (await notes.vapid()).publicKey }));
  api.post('/me/push', auth(), async (req, res) => {
    const sub = req.body?.subscription;
    if (!pushEndpointOk(sub?.endpoint) || !sub?.keys?.p256dh || !sub?.keys?.auth || JSON.stringify(sub).length > 2000) throw bad('That browser subscription is not valid.');
    await store.put('pushsubs', sha256(sub.endpoint), { userId: req.user.id, classId: req.user.classId, sub: { endpoint: sub.endpoint, keys: { p256dh: str(sub.keys.p256dh, 200), auth: str(sub.keys.auth, 100) } }, at: new Date().toISOString() });
    const u = await editUser(req.user.id, (v) => {
      v.notify = { ...(v.notify || {}), push: true };
      if (Number.isInteger(req.body?.tz) && Math.abs(req.body.tz) <= 840) v.notify.tz = req.body.tz;
    });
    res.json({ prefs: notePrefs(u) });
  });
  api.post('/me/push/off', auth(), async (req, res) => {
    for (const d of await store.find('pushsubs', { userId: req.user.id })) await store.del('pushsubs', d.id);
    const u = await editUser(req.user.id, (v) => { v.notify = { ...(v.notify || {}), push: false }; });
    res.json({ prefs: notePrefs(u) });
  });
  const pushTestLimit = rateLimiter({ max: 5, windowMs: 60 * 60_000 });
  api.post('/me/push/test', auth(), async (req, res) => {
    if (!pushTestLimit.hit(req.user.id)) throw new HttpError(429, 'slow_down', 'Five test messages an hour is the limit.');
    const n = await notes.push(req.user, { title: 'CAI 3801', body: 'Notifications work on this device. Dot says hi.', tag: 'test' });
    res.json({ sent: n });
  });
  // Staff send a short announcement to the class or one section; it lands in each student's bell.
  const announceLimit = rateLimiter({ max: 10, windowMs: 60 * 60_000 });
  api.post('/class/announce', staff, async (req, res) => {
    if (!announceLimit.hit(req.user.id)) throw new HttpError(429, 'slow_down', 'Ten announcements an hour is the limit.');
    const text = str(req.body?.text, 280); if (text.length < 5) throw bad('Write a little more.');
    const section = req.body?.section ? String(req.body.section) : null;
    const mine = taSections(req.user);
    if (mine && (!section || !mine.includes(section))) throw bad('Pick one of your sections.');
    const users = (await store.find('users', { classId: req.user.classId })).filter((u) => u.role === 'student' && !u.disabled && (!section || u.section === section));
    for (const u of users) await notes.event(u, 'announce', 'announce', { from: req.user.name, text, about: req.user.id }, { view: 'home' });
    res.json({ sent: users.length });
  });
  // For Cloud Scheduler (or any cron): runs the reminder job once. Off unless CRON_TOKEN is set.
  app.post('/api/c/cron/nudges', async (req, res) => {
    if (!env.CRON_TOKEN || req.get('x-cron-token') !== env.CRON_TOKEN) return res.status(404).json({ error: 'not_found', message: 'No such API route.' });
    res.json({ sent: await notes.nudges(weekOf) });
  });

  // ---------- problem reports during testing ----------
  const reportLimit = rateLimiter({ max: 20, windowMs: 60 * 60_000 });
  api.post('/report', auth(), async (req, res) => {
    if (!reportLimit.hit(req.user.id)) throw new HttpError(429, 'slow_down', 'Thanks, we have your reports. Try again later.');
    const text = str(req.body.text, 2000); if (text.length < 5) throw bad('Tell us a little more.');
    await store.put('reports', newId('rep'), { classId: req.user.classId, userId: req.user.id, name: req.user.name, role: req.user.role, view: str(req.body.view, 40), ua: str(req.get('user-agent'), 160), text, at: new Date().toISOString(), done: false });
    dropSnap(req.user.classId);
    res.status(201).json({ ok: true });
  });
  api.post('/reports/:id/done', auth('faculty', 'ta'), async (req, res) => {
    const r = await store.get('reports', req.params.id);
    if (!r || r.classId !== req.user.classId) throw new HttpError(404, 'not_found', 'No such report.');
    r.done = true; r.doneBy = req.user.name;
    await store.put('reports', r.id, r);
    dropSnap(r.classId);
    res.json({ ok: true });
  });

  // ---------- AI (the key stays on the server) ----------
  const usage = new Map();
  api.post('/ai', auth(), async (req, res) => {
    if (!llm) throw new HttpError(503, 'no_ai', 'AI is not set up on this server.');
    const c = await classOf(req.user);
    const limit = req.user.role === 'student' ? (c?.aiDailyLimit ?? 150) : 2000;
    const key = `${req.user.id}:${today()}`;
    const n = (usage.get(key) || 0) + 1;
    if (n > limit) throw new HttpError(429, 'ai_limit', `You have used today's ${limit} AI requests. It resets tomorrow.`);
    usage.set(key, n);
    const raw = Array.isArray(req.body?.messages) ? req.body.messages : [];
    const messages = raw.slice(-24).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content ?? '').slice(0, 30000) })).filter((m) => m.content);
    if (!messages.length) throw bad('No message.');
    const total = messages.reduce((a, m) => a + m.content.length, 0);
    if (total > 120000) throw new HttpError(413, 'too_big', 'That request is too long.');
    try {
      const out = await llm.complete({ messages, json: !!req.body.json });
      res.json(req.body.json ? { json: out.json ?? null, text: out.text } : { text: out.text });
    } catch (err) {
      logger.error('ai error', err?.message || err);
      throw new HttpError(502, 'ai_error', 'The AI did not answer. Try again in a moment.');
    }
  });

  // ---------- staff ----------
  // Staff pages share one snapshot per class for up to 60 seconds, so ten TAs refreshing don't
  // multiply database reads. Any grading action clears it.
  const snapCache = new Map();
  const dropSnap = (cid) => { snapCache.delete(cid); totalsCache.delete(cid); };
  // ?view=lite leaves out the submission list (the staff pages page through it with /class/queue).
  api.get('/class/snapshot', staff, async (req, res) => { const snap = await snapshot(req.user); await sendJson(req, res, req.query.view === 'lite' ? liteSnapshot(snap) : snap); });
  // The grading queue, a page at a time: ?section=&week=&status=all|todo|faculty|released|appeal&q=&ta=&sort=conf|date|name&limit=&cursor=
  api.get('/class/queue', staff, async (req, res) => await sendJson(req, res, queuePage(await snapshot(req.user), queueFilters(req.query))));
  // Large JSON goes out gzipped when the browser accepts it (staff lists at the end of term are megabytes raw).
  async function sendJson(req, res, obj) {
    const body = Buffer.from(JSON.stringify(obj));
    if (body.length < 8192 || !wantsGzip(req)) return res.type('json').send(body);
    const gz = await new Promise((ok, fail) => zlib.gzip(body, { level: 5 }, (e, b) => (e ? fail(e) : ok(b))));
    res.type('json').vary('Accept-Encoding').set('Content-Encoding', 'gzip').send(gz);
  }
  // A TA's reach is explicit: all sections, or the sections the professor ticked (none ticked = no students).
  // TAs made before this setting existed keep the class-wide reach they had (no allSections field, no sections).
  const taSections = (user) => (user.role !== 'ta' || taAll(user) ? null : (user.sections || []));
  const inMySections = (user, section) => { const secs = taSections(user); return !secs || secs.includes(section || null); };
  async function snapshot(user) {
    const base = await classSnapshot(user.classId);
    const secs = taSections(user);
    const reports = user.role === 'faculty' ? base.reports : base.reports.filter((r) => r.userId === user.id);
    if (!secs) return { ...base, reports };
    return { ...base, reports, students: base.students.filter((st) => secs.includes(st.section)), subs: base.subs.filter((x) => secs.includes(x.section)),
      prompts: (() => { const mine = new Set(base.students.filter((y) => secs.includes(y.section)).map((y) => y.id)); return base.prompts.filter((p) => mine.has(p.userId)); })(),
      resets: base.resets.filter((r) => r.role !== 'student' || secs.includes(r.section)) };
  }
  api.get('/class/assessment-completion', staff, async (req, res) => {
    if (!assessmentDraftsEnabled) throw new HttpError(404, 'not_found', 'Assessment monitoring is unavailable.');
    const cls = await classOf(req.user);
    const roster = await store.find('users', { classId: req.user.classId });
    if (!cls || cls.id !== req.user.classId || !Array.isArray(roster) || roster.some((u) => !u?.id || u.classId !== req.user.classId)) {
      return res.json({ available: false, reason: 'roster_unverified' });
    }
    let scope = null;
    if (req.user.role === 'ta' && !taAll(req.user)) {
      const validSections = Array.isArray(cls.sections) && cls.sections.length ? cls.sections : ['001'];
      if (!Array.isArray(req.user.sections) || !req.user.sections.length || req.user.sections.some((section) => typeof section !== 'string' || !validSections.includes(section))) {
        return res.json({ available: false, reason: 'permissions_unverified' });
      }
      scope = new Set(req.user.sections);
    }
    const eligible = roster.filter((u) => u.role === 'student' && !u.disabled && (scope === null || scope.has(u.section || null)));
    const eligibleIds = eligible.map((u) => `${req.user.classId}:${u.id}`);
    const finals = await store.find('assessmentFinals', { classId: req.user.classId, occasion: 'week1' });
    if (!Array.isArray(finals)) return res.json({ available: false, reason: 'roster_unverified' });
    res.json({ available: true, ...assessmentCompletionSummary(eligibleIds, finals) });
  });
  async function classSnapshot(cid) {
    const hit = snapCache.get(cid);
    if (hit && Date.now() - hit.at < 60_000) return hit.data;
    const [users, stats, prompts, subs, cls, resets, reports] = await Promise.all([
      store.find('users', { classId: cid }), store.find('stats', { classId: cid }), store.find('prompts', { classId: cid }, { newest: 2000 }),
      store.find('subs', { classId: cid }), store.get('classes', cid), store.find('resetreq', { classId: cid }), store.find('reports', { classId: cid }, { newest: 200 }),
    ]);
    const now = weekOf(cls);
    const P = cls.participation || PART_DEFAULT;
    const byUser = new Map(stats.map((x) => [x.userId, x]));
    const students = users.filter((u) => u.role === 'student').map((u) => {
      const st = byUser.get(u.id) || { weeks: {}, tutorQ: 0, quiz: {}, lastTs: null };
      const weeks = Array.from({ length: now }, (_, i) => Math.min(4, (st.weeks[i + 1] || []).length));
      const last = [st.lastTs, u.lastSeen, u.createdAt].filter(Boolean).sort().pop();
      return {
        id: u.id, name: u.name, email: u.email, section: u.section || null, disabled: !!u.disabled, createdAt: u.createdAt, lastSeen: u.lastSeen || null,
        weeks, lastActive: Math.floor((Date.now() - Date.parse(last)) / DAY), tutorQ: st.tutorQ || 0, quiz: st.quiz || {},
        part: (() => { const p = participation(st, now, P); return { weeks: p.weeks.map((x) => x.pts), readMin: p.weeks.map((x) => x.readMin), total: p.total, max: p.max }; })(),
      };
    });
    const staffList = users.filter((u) => u.role !== 'student').map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, sections: u.sections || [], allSections: taAll(u), disabled: !!u.disabled }));
    const sectionOf = new Map(users.map((u) => [u.id, u.section || null]));
    const data = {
      class: publicClass(cls, true), oldOrder: subs.some((s) => oldTitle(s)), students, staff: staffList,
      // Prompt text is trimmed and graded work leaves out its text (fetched on demand), so the staff
      // page stays small at the end of term: 600 students x 14 weeks of work would otherwise be 20+ MB.
      prompts: prompts.map((p) => (p.text && p.text.length > 1500 ? { ...p, text: p.text.slice(0, 1500) + '…' } : p)),
      subs: subs.map((s) => {
        const slim = s.status === 'released' && !(s.appeal && !s.appeal.done);
        // The full lab case is fetched with the submission; the snapshot carries only its check totals.
        const { case: _case, history: _h, ...rest } = s;
        return { ...rest, text: slim ? null : s.text, textLen: (s.text || '').length, section: s.section || sectionOf.get(s.userId) || null, rubric: rubricFor(s), checks: s.checks ? { objective: s.checks.objective, flags: s.checks.flags, error: s.checks.error } : null };
      }),
      resets: resets.map(({ userId, name, email, section, role, at }) => ({ userId, name, email, section, role, at })),
      reports: reports.filter((r) => !r.done).reverse(),
    };
    snapCache.set(cid, { at: Date.now(), data });
    return data;
  }
  api.get('/students/:uid/state/:app', staff, async (req, res) => {
    if (!STATE_APPS.has(req.params.app)) throw bad('Unknown app.');
    const who = await sameClass(req, req.params.uid);
    if (who.role !== 'student' || !inMySections(req.user, who.section)) throw new HttpError(404, 'not_found', 'No such student in your sections.');
    const s = await store.get('state', `${req.params.uid}:${req.params.app}`);
    const data = s?.data && who.promptConsent === false && s.data.plog ? { ...s.data, plog: undefined } : s?.data ?? null;
    res.json({ data, updatedAt: s?.updatedAt ?? null });
  });
  api.post('/students/:uid/reset-link', staff, async (req, res) => {
    const s = await sameClass(req, req.params.uid);
    if (s.role !== 'student' && req.user.role !== 'faculty') throw new HttpError(403, 'forbidden', 'Only faculty can reset staff passwords.');
    if (s.role === 'student' && !inMySections(req.user, s.section)) throw new HttpError(404, 'not_found', 'No such student in your sections.');
    const link = await makeLink(req, 'reset', { userId: s.id }, 48);
    await store.del('resetreq', s.id);
    dropSnap(s.classId);
    res.json({ link, expiresInHours: 48 });
  });
  api.post('/students/:uid/active', auth('faculty'), async (req, res) => {
    const s = await sameClass(req, req.params.uid);
    if (s.id === req.user.id) throw bad("You can't turn off your own account.");
    const u = await editUser(s.id, (v) => { v.disabled = !req.body.active; });
    if (u.disabled) {
      for (const x of await store.find('sessions', { userId: s.id })) await store.del('sessions', x.id);
      // Open links for this account, and links this person made (a TA's reset links), stop working.
      await revokeLinks(s.classId, (t) => t.userId === s.id || t.by === s.id);
    }
    dropSnap(s.classId);
    res.json({ ok: true });
  });
  api.post('/students/:uid/section', staff, async (req, res) => {
    const s = await sameClass(req, req.params.uid);
    const c = await classOf(req.user);
    const secs = c.sections && c.sections.length ? c.sections : ['001'];
    if (s.role === 'student') {
      if (!inMySections(req.user, s.section)) throw new HttpError(404, 'not_found', 'No such student in your sections.');
      if (!secs.includes(String(req.body.section))) throw bad('Unknown section.');
      if (!inMySections(req.user, String(req.body.section))) throw new HttpError(403, 'forbidden', 'Only faculty can move students outside your sections.');
      Object.assign(s, await editUser(s.id, (v) => { if (v.section !== String(req.body.section)) delete v.dgroup; v.section = String(req.body.section); }));
    } else {
      if (req.user.role !== 'faculty') throw new HttpError(403, 'forbidden', 'Only faculty assign TAs.');
      const all = req.body.all === true;
      const next = all ? [] : (Array.isArray(req.body.sections) ? req.body.sections : []).map(String).filter((x) => secs.includes(x));
      const was = JSON.stringify([taAll(s), s.sections || []]);
      Object.assign(s, await editUser(s.id, (v) => { v.sections = next; v.allSections = all; }));
      // Reset links a TA made for their old sections stop working when their sections change.
      if (was !== JSON.stringify([all, next])) await revokeLinks(s.classId, (t) => t.kind === 'reset' && t.by === s.id);
    }
    for (const sub of await store.find('subs', { userId: s.id })) if (s.role === 'student') { sub.section = s.section; await store.put('subs', sub.id, sub); }
    dropSnap(s.classId);
    res.json({ ok: true });
  });
  api.post('/students/:uid/delete', auth('faculty'), async (req, res) => {
    const s = await sameClass(req, req.params.uid);
    if (s.id === req.user.id) throw bad("You can't delete your own account here.");
    if (String(req.body.confirm || '') !== s.email) throw bad('Type the email address to confirm.');
    const removed = await eraseUser(s);
    // The audit record says a deletion happened, by whom and when, without keeping who was deleted.
    await store.put('audit', newId('aud'), { classId: s.classId, action: 'account deleted', role: s.role, section: s.section || null, by: req.user.id, byName: req.user.name, at: new Date().toISOString(), removed });
    dropSnap(s.classId);
    res.json({ ok: true, removed });
  });
  /** Removes one person from every collection: their own records, notes about them, their tags on others'
   *  posts, links for them or made by them, push devices and reminder logs. Returns counts per collection. */
  async function eraseUser(s) {
    const removed = {};
    const drop = async (coll, id) => { await store.del(coll, id); removed[coll] = (removed[coll] || 0) + 1; };
    for (const t of await store.find('tokens', { classId: s.classId })) if (t.userId === s.id || t.by === s.id) await drop('tokens', t.id);
    for (const coll of ['state', 'evlog', 'prompts', 'subs', 'subver', 'sessions', 'checks', 'posts', 'reports', 'tokens', 'notes', 'pushsubs', 'nudgelog', 'podevents']) for (const d of await store.find(coll, { userId: s.id })) await drop(coll, d.id);
    for (const n of await store.find('notes', { classId: s.classId })) if (n.about === s.id) await drop('notes', n.id);
    for (const p of await store.find('posts', { classId: s.classId })) {
      if (!(p.tags || []).some((t) => t.userId === s.id)) continue;
      p.tags = p.tags.filter((t) => t.userId !== s.id); await store.put('posts', p.id, p);
    }
    for (const [coll, id] of [['stats', s.id], ['resetreq', s.id]]) if (await store.get(coll, id)) await drop(coll, id);
    await releaseEmail(s.email, s.id);
    await withLock('user:' + s.id, () => store.del('users', s.id));
    return removed;
  }
  api.get('/class/export.json', auth('faculty'), async (req, res) => {
    const cid = req.user.classId;
    const out = { exportedAt: new Date().toISOString(), class: await store.get('classes', cid) };
    for (const coll of ['users', 'state', 'stats', 'evlog', 'prompts', 'subs', 'subver', 'reports', 'checks', 'posts', 'audit']) {
      out[coll] = (await store.find(coll, { classId: cid })).map(({ pw, ...d }) => d);
    }
    // A copy of the class's records for keeping or research. It is not a backup: it can't be restored and has
    // no passwords. Back up the database itself (see BACKEND.md).
    res.set('Content-Disposition', `attachment; filename="cai3801-class-data-${today()}.json"`);
    res.json(out);
  });
  api.post('/class/ta-invite', auth('faculty'), async (req, res) => {
    const c = await classOf(req.user), secs = c.sections && c.sections.length ? c.sections : ['001'];
    const all = req.body?.all === true;
    const chosen = all ? [] : (Array.isArray(req.body?.sections) ? req.body.sections : []).map(String).filter((x) => secs.includes(x));
    if (!all && !chosen.length) throw bad('Choose the TA\'s sections, or All sections.');
    res.json({ link: await makeLink(req, 'ta-invite', { sections: chosen, all }, 7 * 24), expiresInHours: 168 });
  });
  // Pending TA invites (unused, not expired), so the professor can see and cancel them.
  api.get('/class/ta-invites', auth('faculty'), async (req, res) => {
    const now = Date.now();
    const list = (await store.find('tokens', { classId: req.user.classId })).filter((t) => t.kind === 'ta-invite' && !t.used && t.exp > now)
      .map((t) => ({ id: t.id.slice(0, 12), at: t.at || null, expires: new Date(t.exp).toISOString(), all: t.all === true, sections: t.sections || [] }));
    res.json({ invites: list });
  });
  api.post('/class/ta-invites/revoke', auth('faculty'), async (req, res) => {
    const id = str(req.body?.id, 12);
    if (id.length < 12) throw bad('Unknown invite.');
    await revokeLinks(req.user.classId, (t) => t.kind === 'ta-invite' && t.id.startsWith(id));
    res.json({ ok: true });
  });
  api.post('/class/settings', auth('faculty'), async (req, res) => {
    const c = await classOf(req.user);
    if (req.body.newCode) c.joinCode = newJoinCode();
    if (typeof req.body.joinOpen === 'boolean') c.joinOpen = req.body.joinOpen;
    if (Number.isInteger(req.body.aiDailyLimit)) c.aiDailyLimit = Math.max(0, Math.min(1000, req.body.aiDailyLimit));
    if (/^\d{4}-\d{2}-\d{2}$/.test(req.body.termStart || '')) c.termStart = req.body.termStart;
    if (req.body.breakStart === '' || /^\d{4}-\d{2}-\d{2}$/.test(req.body.breakStart || '')) c.breakStart = req.body.breakStart;
    if (req.body.name) c.name = str(req.body.name, 120);
    if (req.body.sections !== undefined) { const secs = cleanSections(req.body.sections); if (!secs) throw bad('Add at least one section.'); c.sections = secs; }
    // Due dates are optional, one per week. Students only see a due date the instructor set.
    if (req.body.dues !== undefined) c.dues = cleanDues(req.body.dues);
    if (req.body.participation !== undefined) { c.participation = cleanParticipation(req.body.participation, c.participation || PART_DEFAULT); totalsCache.delete(c.id); }
    await store.put('classes', c.id, c);
    dropSnap(c.id);
    res.json({ class: publicClass(c, true) });
  });

  // What each activity allows (AI use, attempts, points, prompt limit, steps and an answer check).
  api.post('/class/activities', auth('faculty'), async (req, res) => {
    const c = await classOf(req.user);
    c.acts = cleanActivities(req.body?.acts);
    if (JSON.stringify(c.acts).length > 60_000) throw new HttpError(413, 'too_big', 'Too many settings.');
    await store.put('classes', c.id, c);
    dropSnap(c.id);
    res.json({ class: publicClass(c, true) });
  });

  // grading
  async function subInClass(req) {
    const s = await store.get('subs', req.params.id);
    if (!s || s.classId !== req.user.classId || !inMySections(req.user, s.section)) throw new HttpError(404, 'not_found', 'No such submission.');
    return s;
  }
  // rev: the submission's revision when the grader opened it. If it changed since (the student resubmitted,
  // or another grader acted), the action is refused so it can't replace the newer state.
  const fresh = (req, s) => {
    const r = req.body?.rev;
    if (Number.isInteger(r) && r !== (s.rev || 0)) throw new HttpError(409, 'changed', 'This submission changed since you opened it. Reload it and check again.');
  };
  const record = (req, s, action) => { s.rev = (s.rev || 0) + 1; s.history = [...(s.history || []), { at: new Date().toISOString(), by: req.user.id, name: req.user.name, role: req.user.role, action, status: s.status }].slice(-40); };
  const onSub = (fn) => async (req, res) => { const out = await withLock('sub:' + req.params.id, async () => { const s = await subInClass(req); return fn(req, s); }); res.json(out); };
  api.get('/subs/:id', staff, async (req, res) => {
    const s = await subInClass(req);
    res.json({ sub: { ...s, rubric: rubricFor(s) } });
  });
  // Once work is sent to faculty or released, only faculty can change it. Flags never clear.
  const taMayGrade = (req, s) => {
    if (req.user.role === 'faculty') return;
    if (s.status === 'faculty') throw new HttpError(409, 'with_faculty', 'This work is waiting for the instructor. Only they can change it now.');
    if (s.status === 'released') throw new HttpError(409, 'released', 'This grade is already released. Ask the instructor to change it.');
  };
  api.post('/subs/:id/ai', staff, onSub(async (req, s) => {
    taMayGrade(req, s); fresh(req, s);
    const rubric = rubricFor(s);
    let json;
    if (req.body && req.body.json && typeof req.body.json === 'object') {
      // The TA ran the first pass with their own key in their browser. Only the result arrives here,
      // and cleanFirstPass still checks every quote against the submission.
      json = req.body.json;
    } else {
      if (!llm) throw new HttpError(503, 'no_ai', 'This server has no AI. Add your own AI key on the Account page.');
      try { json = (await llm.complete({ messages: [{ role: 'user', content: firstPassPrompt(rubric, s.text) }], json: true })).json; }
      catch (err) { logger.error('first pass', err?.message || err); throw new HttpError(502, 'ai_error', 'The AI did not answer. Try again.'); }
    }
    dropSnap(s.classId);
    const before = s.ai?.flags || [];
    s.ai = cleanFirstPass(rubric, json, s.text);
    s.ai.flags = [...new Set([...before, ...s.ai.flags])];
    s.ai.by = req.body?.json ? 'ta-key' : 'server';
    s.status = 'ai_suggested'; record(req, s, 'AI first pass');
    await store.put('subs', s.id, s);
    return { sub: { ...s, rubric } };
  }));
  api.post('/subs/:id/review', staff, onSub(async (req, s) => {
    taMayGrade(req, s); fresh(req, s);
    const rubric = rubricFor(s);
    const scores = {};
    for (const c of rubric) {
      const v = Number(req.body?.scores?.[c.id]);
      const lo = c.min ?? 1;
      if (!Number.isInteger(v) || v < lo || v > c.max) throw bad(`Score for ${c.name} must be ${lo} to ${c.max}.`);
      scores[c.id] = v;
    }
    const comment = str(req.body.comment, 5000);
    if (comment.length < 10) throw bad('Add feedback for the student.');
    s.ta = scores; s.comment = comment; s.reviewedBy = req.user.name; s.reviewedAt = new Date().toISOString(); s.acceptedAI = !!req.body.acceptedAI;
    const lowConf = (s.ai?.crit || []).some((c) => c.conf < 0.6);
    const gap = (s.ai?.crit || []).some((c) => Math.abs((scores[c.id] ?? c.ai) - c.ai) >= 2);
    const flagged = (s.ai?.flags?.length || 0) > 0 || !!graderInjection(s.text);
    const idFlag = (s.checks?.identity?.length || 0) > 0;
    const why = req.user.role === 'faculty' ? null : (idFlag ? 'lab case may not be this student\'s' : flagged ? 'flagged' : lowConf ? 'low AI confidence' : gap ? 'TA and AI differ by 2+' : null);
    dropSnap(s.classId);
    s.status = why ? 'faculty' : 'released'; s.why = why; if (!why) s.releasedAt = new Date().toISOString();
    s.rubricId = rubric.map((c) => c.id + ':' + c.name).join('|');
    record(req, s, why ? 'sent to faculty: ' + why : 'reviewed and released');
    await store.put('subs', s.id, s);
    if (!why) await notes.event(await store.get('users', s.userId), 'grades', 'grades', { week: s.week }, { view: 'grades' });
    return { sub: { ...s, rubric } };
  }));
  api.post('/subs/:id/signoff', auth('faculty'), onSub(async (req, s) => {
    fresh(req, s);
    if (!s.ta) throw bad('Score it first, then sign off.');
    // Already released (a second click, or two sign-offs sent together): nothing changes, no second notice.
    if (s.status === 'released') return { ok: true, rev: s.rev, already: true };
    dropSnap(s.classId);
    s.status = 'released'; s.signedOffBy = req.user.name; s.releasedAt = new Date().toISOString(); record(req, s, 'signed off and released');
    await store.put('subs', s.id, s);
    await notes.event(await store.get('users', s.userId), 'grades', 'grades', { week: s.week }, { view: 'grades' });
    return { ok: true, rev: s.rev };
  }));
  api.post('/subs/:id/appeal-done', auth('faculty'), onSub(async (req, s) => {
    dropSnap(s.classId);
    if (!s.appeal) throw bad('This work has no open review request.');
    s.appeal.done = true;
    if (req.body?.note) s.appeal.reply = str(req.body.note, 2000);
    record(req, s, 'review request answered');
    await store.put('subs', s.id, s);
    await notes.event(await store.get('users', s.userId), 'grades', 'review', { week: s.week }, { view: 'grades' });
    return { ok: true, rev: s.rev };
  }));
  const totalsCache = new Map();
  async function classTotals(cls) {
    const hit = totalsCache.get(cls.id);
    if (hit && Date.now() - hit.at < 60_000) return hit.data;
    const now = weekOf(cls), P = cls.participation || PART_DEFAULT;
    const [users, stats] = await Promise.all([store.find('users', { classId: cls.id }), store.find('stats', { classId: cls.id })]);
    const byUser = new Map(stats.map((x) => [x.userId, x]));
    const data = new Map(users.filter((u) => u.role === 'student' && !u.disabled).map((u) => [u.id, participation(byUser.get(u.id), now, P).total]));
    totalsCache.set(cls.id, { at: Date.now(), data });
    return data;
  }
  api.get('/me/participation', auth('student'), async (req, res) => {
    const cls = await classOf(req.user);
    const P = cls.participation || PART_DEFAULT;
    const mine = participation(await store.get('stats', req.user.id), weekOf(cls), P);
    const totals = await classTotals(cls);
    const others = [...totals.entries()].filter(([id]) => id !== req.user.id).map(([, t]) => t);
    res.json({ ...mine, rules: P, perWeek: partMax(P), standing: standing(mine.total, others) });
  });
  // First objective-practice answer is immutable. Item, week, and score come from this server's
  // versioned answer key; caller-supplied scores and week numbers are ignored.
  api.post('/me/practice-attempts', auth('student'), async (req, res) => {
    if (!practiceAttemptsEnabled) throw new HttpError(404, 'not_found', 'Practice attempt recording is unavailable.');
    const itemId = str(req.body?.itemId, 80);
    const version = str(req.body?.version, 20);
    if (!itemId || version !== PRACTICE_BANK_VERSION) throw bad('Unknown practice item or version.');
    const entry = objectivePracticeItem(itemId);
    if (!entry || !OBJECTIVE_PRACTICE.includes(entry)) throw bad('This item is not eligible for verified practice recording.');
    const graded = gradeObjectivePractice(entry, req.body?.answer);
    if (!graded.valid) throw bad('The submitted answer is not valid for this practice item.');
    const cls = await classOf(req.user);
    if (!cls || cls.id !== req.user.classId) throw new HttpError(404, 'not_found', 'Enrollment not found.');
    const enrollmentId = `${cls.id}:${req.user.id}`;
    const id = sha256(`${enrollmentId}:${itemId}:${version}`);
    const out = await withLock('practice-attempt:' + id, async () => {
      let record = await store.get('practiceAttempts', id);
      if (!record) {
        record = {
          id, enrollmentId, classId: cls.id, studentId: req.user.id,
          itemId, week: entry.week, version, competency: entry.competency || null, optional: entry.optional === true,
          answer: graded.answer, correct: graded.correct,
          explanation: graded.explanation,
          firstAttemptAt: new Date(clock()).toISOString(),
        };
        await store.put('practiceAttempts', id, record);
      }
      return { recorded: true, firstAttemptRecorded: true, itemId: record.itemId, week: record.week,
        version: record.version, competency: record.competency, optional: record.optional,
        correct: record.correct, explanation: record.explanation || null,
        sameAsFirst: JSON.stringify(record.answer) === JSON.stringify(graded.answer), recordedAt: record.firstAttemptAt };
    });
    res.json(out);
  });
  // Week 1's four-move effort flag is separate from grades, participation, XP and Canvas. Only
  // categorical design choices and word counts cross this endpoint; Stretch It writing stays in
  // the browser. The existing submitted brief is the evidence for Say It.
  api.post('/me/week1-move-effort', auth('student'), async (req, res) => {
    if (!week1MovesEffortEnabled) throw new HttpError(404, 'not_found', 'Week 1 move effort recording is unavailable.');
    const brief = await store.get('subs', `${req.user.id}:w1-build`);
    const hasSubmittedBrief = !!(brief && ['submitted', 'grading', 'released'].includes(brief.status) && typeof brief.text === 'string' && brief.text.trim().length >= 15);
    const evidence = week1MoveEffortEvidence(req.body, hasSubmittedBrief);
    const missing = Object.keys(evidence).filter((move) => !evidence[move]);
    if (missing.length) return res.status(422).json({ recorded: false, missing });

    const id = `${req.user.id}:week1`;
    const record = await withLock('week1-move-effort:' + id, async () => {
      const existing = await store.get('week1MoveEffort', id);
      const result = week1MoveEffortRecord(existing, { id, userId: req.user.id, classId: req.user.classId, completedAt: new Date(clock()).toISOString(), evidence });
      if (!result.duplicate) await store.put('week1MoveEffort', id, result.record);
      return { recorded: true, duplicate: result.duplicate, completedAt: result.record.completedAt };
    });
    res.json(record);
  });
  // Checks a lab answer without sending the expected answer to the browser.
  api.post('/me/check', auth('student'), async (req, res) => {
    if (!checkLimit.hit(req.user.id)) throw new HttpError(429, 'slow_down', 'Too many checks. Wait a few minutes.');
    const cls = await classOf(req.user);
    const key = str(req.body?.key, 40), act = cls.acts?.[key], chk = act?.check;
    if (!chk) throw bad('This activity has no answer check.');
    // Tries are counted here, not in the browser. A right answer stays right; after that, no more guessing.
    const max = Number.isInteger(act.attempts) && act.attempts > 0 ? act.attempts : 10;
    const id = `${req.user.id}:${key}`;
    const out = await withLock('check:' + id, async () => {
    const rec = (await store.get('checks', id)) || { userId: req.user.id, classId: req.user.classId, key, tries: 0, ok: false };
    if (rec.ok) return { ok: true, tries: rec.tries, left: Math.max(0, max - rec.tries) };
    if (rec.tries >= max) throw new HttpError(403, 'no_tries', `You have used all ${max} tries on this check. Ask your TA if you need another.`);
    rec.tries += 1; rec.ok = answerOK(str(req.body.answer, 200), chk.a, chk.tol); rec.at = new Date().toISOString();
    await store.put('checks', id, rec);
    return { ok: rec.ok, tries: rec.tries, left: Math.max(0, max - rec.tries) };
    });
    res.json(out);
  });
 // ---------- small-group discussion & study pods (groups of up to 4 per section) ----------
  // Each section is split into 4-person Study Pods. Before submitting their weekly work, students
  // post their reflection + a compressed WIP screenshot to unlock podmates' work, reply/tag each
  // other, earn +25 Pod XP when >= 3 members check in, or post a "Ping Pod" help request.
  const DGROUP = 4, POD_MIN = 3, dLimit = rateLimiter({ max: 40, windowMs: 10 * 60_000 });
  const MAX_SCREENSHOT_CHARS = 240_000; // ~180 KB compressed JPEG/PNG/WebP data URL
  // Pod XP, the same amounts as shared/gamify.js POD_XP. Each event id is unique per reward, so a sum
  // never counts one reward twice. Practice XP only: it never counts toward a grade.
  const POD_XP = { 'pod-checkin-complete': 25, 'pod-ping-reply': 15, 'pod-ping-solved': 10 };
  const podXpOf = async (userId) => (await store.find('podevents', { userId })).reduce((s, e) => s + (POD_XP[e.kind] || 0), 0);
  const OPEN_PINGS = 2;
  const DEFAULT_PROMPT = 'In your own words: what was the most useful idea this week, and where could a business use it? Give one example.';
  const dWeek = (v) => { const w = Number(v); if (!Number.isInteger(w) || w < 1 || w > 20) throw bad('Unknown week.'); return w; };
  const dPrompt = (cls, w) => (cls.discuss && cls.discuss[w]) || DEFAULT_PROMPT;

  function cleanScreenshot(v) {
    if (!v) return null;
    const s = String(v).trim();
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) throw bad('Screenshot must be a PNG, JPEG, or WebP image.');
    if (s.length > MAX_SCREENSHOT_CHARS) throw new HttpError(413, 'too_big', 'Screenshot is too large (keep under 180 KB).');
    return s;
  }

  async function dGroupOf(u) {
    const prefix = `${u.section || 'all'}-`;
    const assigned = (group) => group && group.startsWith(prefix) && /^[1-9]\d*$/.test(group.slice(prefix.length));
    if (assigned(u.dgroup)) return u.dgroup;
    return withLock(`pod:${u.classId}:${u.section || ''}`, async () => {
      const fresh = await store.get('users', u.id);
      if (!fresh || fresh.disabled || fresh.section !== u.section) throw new HttpError(409, 'changed', 'Your enrollment changed. Refresh your page.');
      if (assigned(fresh.dgroup)) return fresh.dgroup;
      const classmates = await store.find('users', { classId: u.classId });
      const counts = new Map();
      for (const mate of classmates) {
        if (mate.role === 'student' && mate.section === u.section && mate.dgroup) {
          counts.set(mate.dgroup, (counts.get(mate.dgroup) || 0) + 1);
        }
      }
      let i = 1;
      while ((counts.get(prefix + i) || 0) >= DGROUP) i++;
      const group = prefix + i;
      await editUser(u.id, (v) => { v.dgroup = group; });
      return group;
    });
  }

  const postView = (p, me, unlocked = true) => ({
    id: p.id,
    name: p.name,
    kind: p.kind || 'checkin', // 'checkin' (weekly reflection + ss) or 'ping' (troubleshooting help)
    tool: p.tool || null,
    text: p.text,
    screenshot: (unlocked || p.userId === me || p.kind === 'ping') ? (p.screenshot || null) : null,
    tags: p.tags || [],
    status: p.status || (p.kind === 'ping' ? 'open' : null),
    escalatedAt: p.escalatedAt || null,
    replyTo: p.replyTo || null,
    ts: p.ts,
    mine: p.userId === me,
  });

  api.get('/me/discuss/:week', auth('student'), async (req, res) => {
    const w = dWeek(req.params.week), cls = await classOf(req.user), group = await dGroupOf(req.user);
    const posts = await store.find('posts', { classId: req.user.classId, week: w, group });
    const checkins = posts.filter((p) => !p.replyTo && (p.kind || 'checkin') === 'checkin');
    const mine = posts.filter((p) => p.userId === req.user.id);
    const posted = checkins.some((p) => p.userId === req.user.id);
    const ssPosted = checkins.some((p) => p.userId === req.user.id && !!p.screenshot);
    const activeCheckinUsers = new Set(checkins.filter((p) => !!p.screenshot).map((p) => p.userId));
    const podMembers = (await store.find('users', { classId: req.user.classId }))
      .filter((x) => x.role === 'student' && !x.disabled && x.section === req.user.section && x.dgroup === group)
      .map((x) => ({ id: x.id, name: x.name }));
    const visible = posts
      .filter((p) => posted || p.kind === 'ping' || (p.replyTo && posts.some((root) => root.id === p.replyTo && root.kind === 'ping')))
      .sort((a, b) => a.ts.localeCompare(b.ts))
      .map((p) => postView(p, req.user.id, posted));
    res.json({
      week: w,
      prompt: dPrompt(cls, w),
      group,
      maxSize: DGROUP,
      podMembers,
      posted,
      ssPosted,
      checkinCount: activeCheckinUsers.size,
      xpUnlocked: activeCheckinUsers.size >= POD_MIN,
      replies: mine.filter((p) => p.replyTo).length,
      podXp: await podXpOf(req.user.id),
      members: new Set(posts.map((p) => p.userId)).size,
      posts: visible,
    });
  });

  api.post('/me/discuss/:week', auth('student'), async (req, res) => {
    if (!dLimit.hit(req.user.id)) throw new HttpError(429, 'slow_down', 'Too many posts. Wait a few minutes.');
    const w = dWeek(req.params.week), group = await dGroupOf(req.user);
    const text = str(req.body?.text, 1200);
    const replyTo = req.body?.replyTo ? str(req.body.replyTo, 40) : null;
    const kind = req.body?.kind === 'ping' ? 'ping' : 'checkin';
    const tool = kind === 'ping' ? (str(req.body?.tool, 30) || 'Tableau / Lab') : null;
    const screenshot = cleanScreenshot(req.body?.screenshot);

    const posts = await store.find('posts', { classId: req.user.classId, week: w, group });
    const mine = posts.filter((p) => p.userId === req.user.id);

    if (replyTo) {
      const to = posts.find((p) => p.id === replyTo && !p.replyTo);
      if (!to) throw bad('That post is not in your Study Pod.');
      if (to.userId === req.user.id) throw bad('Reply to a podmate, not to yourself.');
      if (to.kind !== 'ping' && !mine.some((p) => !p.replyTo && (p.kind || 'checkin') === 'checkin')) {
        throw bad('Post your own sanity check first.');
      }
      const minWords = to.kind === 'ping' ? 5 : 15;
      if (text.split(/\s+/).filter(Boolean).length < minWords) throw bad(`Write at least ${minWords} words in your reply.`);
    } else if (kind === 'ping') {
      if (mine.filter((p) => p.kind === 'ping' && p.status === 'open').length >= OPEN_PINGS) throw bad('You already have two open questions this week. Mark one solved first.');
      if (text.split(/\s+/).filter(Boolean).length < 8) throw bad('Describe your error or formula issue (at least 8 words).');
    } else {
      if (mine.some((p) => !p.replyTo && (p.kind || 'checkin') === 'checkin')) {
        throw bad('You already posted this week. Reply to podmates instead.');
      }
      if (text.split(/\s+/).filter(Boolean).length < 40) throw bad('Write at least 40 words.');
    }

    const p = {
      id: newId('pst'),
      classId: req.user.classId,
      userId: req.user.id,
      name: req.user.name,
      section: req.user.section || null,
      week: w,
      group,
      kind: replyTo ? 'reply' : kind,
      tool,
      text,
      screenshot,
      tags: [],
      status: !replyTo && kind === 'ping' ? 'open' : null,
      escalatedAt: null,
      replyTo,
      ts: new Date().toISOString(),
    };
    await store.put('posts', p.id, p);

    // Award Pod XP (+25) once >= 3 pod members have posted their weekly screenshot sanity check
    if (!replyTo && kind === 'checkin' && screenshot) {
      const allCheckins = (await store.find('posts', { classId: req.user.classId, week: w, group }))
        .filter((x) => !x.replyTo && (x.kind || 'checkin') === 'checkin' && !!x.screenshot);
      if (allCheckins.length >= POD_MIN) {
        for (const c of allCheckins) {
          await store.create('podevents', `${c.userId}:checkin:${w}`, {
            userId: c.userId,
            classId: req.user.classId,
            group,
            kind: 'pod-checkin-complete',
            week: w,
            ts: new Date().toISOString(),
          });
        }
      }
    }

    // Award Helper XP (+15) when replying to a podmate's Ping Pod help thread
    if (replyTo) {
      const parent = posts.find((x) => x.id === replyTo);
      if (parent && parent.kind === 'ping' && parent.userId !== req.user.id) {
        await store.create('podevents', `${req.user.id}:reply:${parent.id}`, {
          userId: req.user.id,
          classId: req.user.classId,
          group,
          kind: 'pod-ping-reply',
          pingId: parent.id,
          week: w,
          ts: new Date().toISOString(),
        });
      }
    }

    // The author of the post being answered gets a note in the bell (not for replying to yourself).
    if (replyTo) {
      const to = posts.find((x) => x.id === replyTo);
      if (to && to.userId !== req.user.id) await notes.event(await store.get('users', to.userId), 'replies', 'replies', { week: w, from: req.user.name.split(/\s+/)[0], about: req.user.id }, { view: 'discuss' });
    }
    res.status(201).json({ post: postView(p, req.user.id, true) });
  });

  // One-click sanity-check verification tag on a podmate's screenshot post
  api.post('/me/discuss/:week/tag', auth('student'), async (req, res) => {
    const w = dWeek(req.params.week), group = await dGroupOf(req.user);
    const target = await store.get('posts', str(req.body?.postId, 40));
    if (!target || target.classId !== req.user.classId || target.group !== group || target.week !== w || target.replyTo) {
      throw bad('Post not found in your Study Pod.');
    }
    if (target.userId === req.user.id) throw bad('Tag a podmate’s screenshot, not your own.');
    const posts = await store.find('posts', { classId: req.user.classId, week: w, group });
    if (!posts.some((p) => p.userId === req.user.id && !p.replyTo && (p.kind || 'checkin') === 'checkin')) {
      throw bad('Post your own sanity check first.');
    }
    const allowed = new Set(['Looks solid', 'Check labels/fields', 'Same issue here']);
    const tag = str(req.body?.tag, 30);
    if (!allowed.has(tag)) throw bad('Invalid verification tag.');
    target.tags = [...(target.tags || []).filter((t) => t.userId !== req.user.id), { userId: req.user.id, name: req.user.name, tag, ts: new Date().toISOString() }];
    await store.put('posts', target.id, target);
    res.json({ ok: true, tags: target.tags });
  });

  // Mark a Ping Pod question solved (+10 bonus Helper XP) or escalate to TAs after 24 hours
  api.post('/me/discuss/:week/status', auth('student'), async (req, res) => {
    const w = dWeek(req.params.week), group = await dGroupOf(req.user);
    const ping = await store.get('posts', str(req.body?.postId, 40));
    if (!ping || ping.classId !== req.user.classId || ping.group !== group || ping.week !== w || ping.kind !== 'ping') {
      throw bad('Ping post not found in your Study Pod.');
    }
    if (ping.userId !== req.user.id) throw new HttpError(403, 'forbidden', 'Only the student who asked can update this ping.');
    const action = str(req.body?.action, 20);
    if (action === 'solve') {
      if (ping.status === 'solved') throw bad('This question is already marked solved.');
      // The bonus goes to the podmate whose reply solved it, and only to someone who replied.
      const replyId = str(req.body?.replyId, 40), helperArg = str(req.body?.helperUserId, 40);
      const answers = (await store.find('posts', { classId: req.user.classId, week: w, group })).filter((p) => p.replyTo === ping.id && p.userId !== req.user.id);
      const helped = replyId ? answers.find((p) => p.id === replyId) : helperArg ? answers.find((p) => p.userId === helperArg) : null;
      if ((replyId || helperArg) && !helped) throw bad('Choose a podmate\'s reply to this question.');
      ping.status = 'solved';
      ping.solvedBy = helped ? helped.userId : null;
      if (helped) {
        await store.create('podevents', `${helped.userId}:solved:${ping.id}`, {
          userId: helped.userId,
          classId: req.user.classId,
          group,
          kind: 'pod-ping-solved',
          pingId: ping.id,
          week: w,
          ts: new Date().toISOString(),
        });
      }
    } else if (action === 'escalate') {
      if ((Date.now() - Date.parse(ping.ts)) / 3600_000 < 24) {
        throw bad('Give your Study Pod 24 hours to respond before escalating to TAs.');
      }
      ping.status = 'escalated';
      ping.escalatedAt = new Date().toISOString();
    } else {
      throw bad('Unknown status action.');
    }
    await store.put('posts', ping.id, ping);
    res.json({ ok: true, post: postView(ping, req.user.id, true) });
  });

  api.get('/class/discuss/:week', staff, async (req, res) => {
    const w = dWeek(req.params.week), cls = await classOf(req.user);
    let posts = await store.find('posts', { classId: cls.id, week: w });
    const mine = taSections(req.user); if (mine) posts = posts.filter((p) => mine.includes(p.section));
    const groups = {};
    // Screenshots are fetched one at a time when opened (a week of a full class is several MB of images).
    const slim = (p) => ({ ...postView(p, '', true), screenshot: null, hasScreenshot: !!p.screenshot });
    for (const p of posts.sort((a, b) => a.ts.localeCompare(b.ts))) (groups[p.group] = groups[p.group] || []).push({ ...slim(p), userId: p.userId });
    const people = {};
    for (const p of posts) {
      const o = (people[p.userId] = people[p.userId] || { name: p.name, group: p.group, posted: false, ssPosted: false, replies: 0 });
      if (p.replyTo) o.replies += 1;
      else if ((p.kind || 'checkin') === 'checkin') { o.posted = true; if (p.screenshot) o.ssPosted = true; }
    }
    const escalated = posts.filter((p) => p.kind === 'ping' && p.status === 'escalated').map((p) => ({ ...slim(p), userId: p.userId, group: p.group, section: p.section }));
    await sendJson(req, res, { week: w, prompt: dPrompt(cls, w), groups, people: Object.values(people), escalated });
  });

  api.get('/class/discuss/shot/:id', staff, async (req, res) => {
    const p = await store.get('posts', str(req.params.id, 40));
    if (!p || p.classId !== req.user.classId || !inMySections(req.user, p.section) || !p.screenshot) throw new HttpError(404, 'not_found', 'No such screenshot.');
    res.set('Cache-Control', 'private, max-age=600');
    res.json({ id: p.id, screenshot: p.screenshot });
  });

  api.post('/class/discuss', auth('faculty'), async (req, res) => {
    const w = dWeek(req.body?.week), prompt = str(req.body?.prompt, 600);
    const cls = await classOf(req.user); cls.discuss = cls.discuss || {};
    if (prompt) cls.discuss[w] = prompt; else delete cls.discuss[w];
    await store.put('classes', cls.id, cls); dropSnap(cls.id);
    res.json({ week: w, prompt: dPrompt(cls, w) });
  });

  api.post('/class/discuss/remove', staff, async (req, res) => {
    const p = await store.get('posts', str(req.body?.id, 40));
    if (!p || p.classId !== req.user.classId) throw bad('Post not found.');
    // TAs with assigned sections can only remove posts in those sections, same as what they can see.
    if (!inMySections(req.user, p.section)) throw bad('Post not found.');
    await store.del('posts', p.id);
    res.json({ ok: true });
  });
  api.get('/me/grades', auth('student'), async (req, res) => {
    const subs = await store.find('subs', { userId: req.user.id });
    res.json({ subs: subs.map(gradeView) });
  });
  const gradeView = (s) => ({
    key: s.key, week: s.week, title: oldTitle(s) || undefined, submittedAt: s.submittedAt, status: s.status === 'released' ? 'released' : 'pending', text: s.text,
    // what the student sees: received (nobody has looked yet), review (a person or the AI first pass has it), released
    stage: s.status === 'released' ? 'released' : s.status === 'submitted' ? 'received' : 'review',
    ...(s.status === 'released' ? { scores: s.ta, comment: s.comment, rubric: rubricFor(s), reviewedBy: s.reviewedBy, releasedAt: s.releasedAt || s.reviewedAt || null,
      auto: /-lab$/.test(s.key) ? { pts: s.checks?.objective?.pts || 0, max: LAB_AUTO_MAX, items: (s.checks?.items || []).filter((i) => i.auto).map(({ label, pts, max, note }) => ({ label, pts, max, note })) } : null } : {}), appeal: s.appeal || null,
  });

  const csvCell = (v) => { const t = String(v ?? ''); return /[",\n]/.test(t) || /^[=+\-@]/.test(t) ? `"${t.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : t; };
  const sendCsv = (res, name, rows) => {
    res.set('Content-Type', 'text/csv; charset=utf-8');
    // Named by the course's calendar date (servers run in UTC, which is a day ahead in the evening).
    const day = new Date().toLocaleDateString('en-CA', { timeZone: env.COURSE_TZ || 'America/New_York' });
    res.set('Content-Disposition', `attachment; filename="${name}-${day}.csv"`);
    res.send(rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n');
  };
  // Out of 100. For the lab, the server's automatic points count with the TA's judgment points.
  const pct = (s) => { const lab = /-lab$/.test(s.key), o = s.checks?.objective; const max = s.rubric.reduce((a, c) => a + c.max, 0) + (lab ? LAB_AUTO_MAX : 0), got = s.rubric.reduce((a, c) => a + (s.ta?.[c.id] || 0), 0) + (lab && o ? o.pts : 0); return Math.round((got / max) * 100); };
  const gradedKeys = (snap) => [...new Set(snap.subs.map((s) => s.key))].sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1)));
  function releasedGrades(submissions) {
    const grades = new Map();
    for (const sub of submissions) {
      if (sub.status === 'released') grades.set(`${sub.userId}:${sub.key}`, pct(sub));
    }
    return grades;
  }
  api.get('/class/export.csv', staff, async (req, res) => {
    const snap = await snapshot(req.user);
    const keys = gradedKeys(snap);
    const grades = releasedGrades(snap.subs);
    const nWeeks = snap.students[0]?.part?.weeks.length || 0;
    const head = ['Student', 'Email', 'Section', ...keys.map((k) => `${k} (out of 100)`), 'Participation total', 'Participation possible', ...Array.from({ length: nWeeks }, (_, i) => `Participation week ${i + 1}`), 'Last active (days ago)'];
    const rows = snap.students.map((st) => [st.name, st.email, st.section || '', ...keys.map((k) => grades.get(`${st.id}:${k}`) ?? ''),
      st.part?.total ?? '', st.part?.max ?? '', ...(st.part?.weeks || []), st.lastActive]);
    sendCsv(res, 'cai3801-grades', [head, ...rows]);
  });
  // Canvas gradebook import. Canvas matches rows on SIS Login ID; at USF that is usually the NetID,
  // the part of the USF email before the @. Check a few rows in Canvas's preview before you import.
  api.get('/class/export-canvas.csv', auth('faculty'), async (req, res) => {
    const snap = await snapshot(req.user);
    const keys = gradedKeys(snap);
    const grades = releasedGrades(snap.subs);
    const label = (k) => { const m = /^w(\d+)-(\w+)$/.exec(k); return m ? `Studio W${m[1]} ${m[2] === 'lab' ? 'lab' : m[2] === 'build' ? 'assignment' : m[2]}` : k; };
    const head = ['Student', 'ID', 'SIS User ID', 'SIS Login ID', 'Section', 'Studio participation', ...keys.map(label)];
    const possible = ['    Points Possible', '', '', '', '', snap.students[0]?.part?.max ?? '', ...keys.map(() => 100)];
    const rows = snap.students.filter((st) => !st.disabled).map((st) => [st.name, '', '', String(st.email).split('@')[0], st.section || '', st.part?.total ?? '',
      ...keys.map((k) => grades.get(`${st.id}:${k}`) ?? '')]);
    sendCsv(res, 'cai3801-canvas-import', [head, possible, ...rows]);
  });

  app.use('/api/c', api);

  // ---------- pages ----------
  // Files are re-read only when they change on disk. HTML and JS go out gzipped (the Studio is
  // about 550 KB raw, about 150 KB gzipped), which matters on phones and campus Wi-Fi.
  const fileCache = new Map();
  function cached(f) {
    const full = path.join(siteDir, f);
    let st; try { st = fs.statSync(full); } catch { return null; }
    if (!st.isFile()) return null;
    const hit = fileCache.get(full);
    if (hit && hit.mtime === st.mtimeMs) return hit;
    const raw = fs.readFileSync(full);
    const entry = { mtime: st.mtimeMs, raw, text: null, gz: zlib.gzipSync(raw, { level: 6 }) };
    fileCache.set(full, entry);
    return entry;
  }
  const read = (f) => { const e = cached(f); if (!e) throw new Error('missing ' + f); return (e.text ??= e.raw.toString('utf8')); };
  const wantsGzip = (req) => /\bgzip\b/.test(req.get('accept-encoding') || '');
  function sendBody(req, res, type, body, gz) {
    res.type(type); res.vary('Accept-Encoding');
    if (wantsGzip(req)) { res.set('Content-Encoding', 'gzip'); return res.send(gz || zlib.gzipSync(body, { level: 6 })); }
    res.send(body);
  }
  const loginPage = (req, res) => { res.set('Cache-Control', 'no-store'); const e = cached('login.html'); sendBody(req, res, 'html', e.raw, e.gz); };
  for (const p of ['/login', '/setup', '/join', '/join/:code', '/reset', '/invite', '/reset/:t', '/invite/:t', '/forgot', '/privacy']) app.get(p, loginPage);
  async function studio(req, res) {
    const u = await whoIs(req);
    if (!u) return res.redirect(302, '/login');
    const c = await classOf(u);
    const isStaff = u.role !== 'student';
    const [st, comp, lab] = await Promise.all([store.get('state', `${u.id}:studio`), store.get('state', `${u.id}:companion`), store.get('state', `${u.id}:lab`)]);
    const boot = {
      user: publicUser(u), class: publicClass(c, isStaff), state: { studio: st?.data ?? null, companion: comp?.data ?? null, lab: lab?.data ?? null },
      revs: { studio: st?.rev ?? 0, companion: comp?.rev ?? 0, lab: lab?.rev ?? 0 },
      snapshot: isStaff ? liteSnapshot(await snapshot(u)) : null,
      grades: isStaff ? null : (await store.find('subs', { userId: u.id })).map(gradeView),
      podXp: isStaff ? 0 : await podXpOf(u.id),
      assessmentEnabled: !isStaff && assessmentDraftsEnabled,
      practiceAttemptsEnabled: !isStaff && practiceAttemptsEnabled,
      week1MovesEffortEnabled: !isStaff && week1MovesEffortEnabled,
      practiceGapQuestions: !isStaff && practiceAttemptsEnabled ? OBJECTIVE_PRACTICE.filter((entry) => entry.optional === true).map(({ id, week, competency, prompt, options }) => ({ id, week, competency, prompt, options: [...options] })) : [],
      assessmentMonitoringEnabled: isStaff && assessmentDraftsEnabled,
      ai: !!llm,
    };
    const LSEP = String.fromCharCode(0x2028), PSEP = String.fromCharCode(0x2029);
    const json = JSON.stringify(boot).split('<').join('\\u003c').split(LSEP).join('\\u2028').split(PSEP).join('\\u2029');
    const html = read('studio.html').replace('<head>', () => `<head><script>window.CAI_BOOT=${json};</script>`);
    res.set('Cache-Control', 'no-store');
    sendBody(req, res, 'html', Buffer.from(html));
  }
  // The static site's demo pages (the Canvas mock-up and the design blueprint) are not part of the live classroom.
  for (const p of ['/index.html', '/blueprint.html']) app.get(p, (req, res) => res.redirect(302, '/'));
  app.get('/', studio);
  app.get('/studio.html', studio);
  app.get(/\.(html|js|css|json)$/, (req, res, next) => {
    let rel; try { rel = decodeURIComponent(req.path).replace(/^\/+/, ''); } catch { return next(); }
    if (rel.includes('..') || /[\u0000-\u001f\\]/.test(rel)) return next();
    const e = cached(rel); if (!e) return next();
    res.set('Cache-Control', 'public, max-age=600');
    sendBody(req, res, path.extname(rel), e.raw, e.gz);
  });
  app.use(express.static(siteDir, { index: false, maxAge: '10m' }));

  app.use('/api', (req, res) => res.status(404).json({ error: 'not_found', message: 'No such API route.' }));
  app.use((req, res) => res.status(404).type('html').send(NOT_FOUND));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.code, message: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_request', message: 'Body is not valid JSON.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'too_big', message: 'That request is too large.' });
    logger.error(err);
    res.status(500).json({ error: 'internal', message: 'Something went wrong.' });
  });
  return app;
}
