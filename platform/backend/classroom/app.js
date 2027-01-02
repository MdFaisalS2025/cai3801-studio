// Classroom server: real accounts for one course run outside Canvas and USF sign-in.
//
// Who can do what
//   faculty  creates the class at first run, shares the join code, invites TAs, sees and manages
//            everything in the class, exports grades as CSV.
//   ta       sees and grades the students in their sections, or in their group once TA groups are on (scope.js).
//   student  joins with the class code and their own email and password; sees only their own data.
//
// Pages
//   GET /            the Studio, with this user's data injected (or a redirect to /login)
//   GET /login, /join/:code, /reset, /invite (token after #), /setup   the sign-in page
//   everything else in SITE_DIR is static (lab, companion, blueprint)
//
// API (all under /api/c, JSON). State-changing calls need the header x-cai-csrf: 1 and, once signed in, x-cai-user (NO_PAGE).

import express from 'express';
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  hashPassword, verifyPassword, passwordProblem, newToken, sha256, newId, newJoinCode, normCode,
  normEmail, validEmail, parseCookies, sessionCookie, rateLimiter, passwordQueue, withPlaces, asText, asNumber,
  knownBrowser, rememberBrowser,
} from './security.js';
import { weekOf as weekIn, dueAt as dueIn, defaultBreak, calendarWarnings, dueDates, dueProblem } from './calendar.js';
import { courseZone, localDate, realDate, validZone } from './courseTime.js';
import { READING, cleanEvent } from './events.js';
import { eraseRecords, studentRecords, streamClassExport } from './people-data.js';
import { cleanEntry } from './moments.js';
import { rubricFor, oldTitle, rubricStamp, firstPassPrompt, cleanFirstPass, graderInjection } from './rubrics.js';
import { createNotifier, pushEndpointOk, KINDS as NOTE_KINDS } from './notify.js';
import { queueFilters, queuePage, liteSnapshot } from './staff-views.js';
import { PART_DEFAULT, cleanParticipation, participation, cleanActivities, partMax, answerOK, studentActs, canvasUrlOk } from './participation.js';
import { LEGACY, cleanSettings, settingsOf } from './settings.js';
import { registerModules } from './modules.js';
import { browserEvents, withPractice } from './credit.js';
import { studentPage, studentCompanion, withoutStaffParts } from './student-page.js';
import { makeSets, sendFile } from './page-files.js';
import { createScope, taAll } from './scope.js';
import { SECOND_MARKER, blindView } from './evidence.js';
import { stripAIText, oldAIText, withoutAIText } from './ai-text.js';
import { AI_HOST_COOKIE, connectSrc, aiOpen, firstPassOpen } from './ai-source.js';
import { scrub } from './ai-tasks.js';
import { SAFETY } from './core-files.js';
import { isOpen } from './canvas-files.js';
export { assessmentCompletionSummary } from './assessments.js';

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
/** The only writes that work without saying whose page they come from: signing in and out, joining, links and setup. */
export const NO_PAGE = [/^\/setup$/, /^\/login$/, /^\/logout$/, /^\/join$/, /^\/reset-request$/, /^\/token\/[^/]+$/, /^\/link\/(info|use)$/, /^\/claim\/(info|use)$/];
const KNOWN = 'cai_k', KNOWN_DAYS = 180; // a browser that has signed in before (security.js)
const SMALL_BODY = 20 * 1024, MAX_DEPTH = 60, MAX_DEVICES = 5;
/** Limits on what one address, account or person can do. A test can set lower ones. */
const LIMITS = {
  loginPerIp: 3000, loginPerAccount: 50, // failed sign-ins: from one address in 15 minutes, on one account from anywhere in an hour
  badCode: 1000, signUps: 1000, badLink: 1500, resetPerIp: 1000, // from one address in an hour
  // A page saves each of its three parts at most every 1.5 seconds, which is 40 times a minute each.
  saves: 150, bigKB: 30_000, // for one person in a minute
};
/** Runs before a body is read as JSON. Nothing the pages send is nested deeply, and code that walks such data would run out of stack. */
function notDeep(req, res, buf) {
  let depth = 0, inText = false;
  for (let i = 0; i < buf.length; i += 1) {
    const c = buf[i];
    if (inText) { if (c === 92) i += 1; else if (c === 34) inText = false; }
    else if (c === 34) inText = true;
    else if (c === 91 || c === 123) { if ((depth += 1) > MAX_DEPTH) throw bad('That request is nested too deeply.'); } else if (c === 93 || c === 125) depth -= 1;
  }
}
/** TRUST_PROXY: how many proxies stand in front (on means 1), or their addresses. Without it nobody's word is taken for an address. */
const proxiesOf = (v) => { const s = String(v ?? '').trim().toLowerCase(); return /^(|0|off|false|no|none)$/.test(s) ? false : /^(on|true|yes)$/.test(s) ? 1 : /^\d{1,2}$/.test(s) ? Number(s) : s; };
const DAY = 86400000;
const STATE_APPS = new Set(['studio', 'companion', 'lab']);
const MAX_STATE_BYTES = 900_000;
// A well-formed hash nobody's password matches, used when a sign-in names an unknown email.
const DUMMY_HASH = ['scrypt', 2 ** 15, 8, 3, newToken(16), newToken(32)].join('$');

export class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const bad = (msg, code = 'bad_request') => new HttpError(400, code, msg);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
/** One line of text with no control characters: names end up in CSV files and page titles. */
const oneLine = (v, max) => (typeof v === 'string' ? str(v.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' '), max) : '');

/** "001, 002 ,003" -> ['001','002','003'] (at most 40, each up to 12 characters). */
export function cleanSections(v) {
  const list = (Array.isArray(v) ? v : String(v || '').split(',')).map((x) => String(x).trim().slice(0, 12)).filter(Boolean);
  return list.length ? [...new Set(list)].slice(0, 40) : null;
}

export { weekOf } from './calendar.js';

export function createClassroomApp({ store, llm, env = process.env, siteDir, logger = console, setupToken, clock = () => Date.now(), newClass = LEGACY, limits = {} }) {
  const app = express();
  app.disable('x-powered-by');
  let proxies = proxiesOf(env.TRUST_PROXY), warned = false;
  try { app.set('trust proxy', proxies); } catch { proxies = false; app.set('trust proxy', false); logger.error('TRUST_PROXY is not a number of proxies or a list of addresses. No proxy is trusted.'); }
  app.use((req, res, next) => {
    if (proxies === false && !warned && (req.headers['x-forwarded-for'] || req.headers['x-forwarded-proto'] || req.headers.forwarded)) {
      warned = true;
      logger.error('WARNING: a request came through a proxy, but TRUST_PROXY is not set. If this server is behind a proxy (Cloud Run, Render, a tunnel), everyone now looks like one address and links may start with http. Set TRUST_PROXY=1, then follow "Check the addresses" in LAUNCH.md. If there is no proxy, somebody made the header up and it was ignored.');
    }
    next();
  });
  const secureCookies = env.COOKIE_SECURE ? env.COOKIE_SECURE === 'on' : false;
  const loginLimit = rateLimiter({ max: 8, windowMs: 15 * 60_000, now: clock });
  // Campus Wi-Fi puts hundreds of students behind one address, so per-network limits are generous. They count only real
  // failed tries: nothing malformed, and nothing another limit already refused.
  const most = { ...LIMITS, ...limits }, HOUR = 60 * 60_000;
  const loginPerIp = rateLimiter({ max: most.loginPerIp, windowMs: 15 * 60_000, now: clock });
  const loginPerAccount = rateLimiter({ max: most.loginPerAccount, windowMs: HOUR, now: clock });
  const badCode = rateLimiter({ max: most.badCode, windowMs: HOUR, now: clock }), signUps = rateLimiter({ max: most.signUps, windowMs: HOUR, now: clock });
  // Weeks, due dates and "today" follow the course's time zone, wherever the server runs.
  const zone = courseZone(env);
  if (env.COURSE_TZ && env.COURSE_TZ !== zone) logger.error(`COURSE_TZ "${env.COURSE_TZ}" is not a time zone. Using ${zone}.`);
  const weekOf = (cls, now = new Date(clock())) => weekIn(cls, now, zone);
  const dueAt = (cls, week) => dueIn(cls, week, zone);
  const today = () => localDate(clock(), zone);

  const CSP = "frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'";
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      // Pages may only call this server. studio() below adds the AI companies when students may use their own key.
      'Content-Security-Policy': CSP + "; connect-src 'self'",
      // Not enforced yet: the pages use inline scripts, and this shows whether anything else runs before a rule is set.
      'Content-Security-Policy-Report-Only': "script-src 'self' 'unsafe-inline'; report-uri /api/csp-report",
      'X-Robots-Tag': 'noindex, nofollow',
    });
    if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  });
  const cspLimit = rateLimiter({ max: 20, windowMs: 60 * 60_000 });
  app.post('/api/csp-report', express.json({ limit: '10kb', type: () => true }), (req, res) => {
    // Only the rule and the site of the script are logged, never the page address or a code sample.
    const r = req.body?.['csp-report'] || {};
    let from = str(r['blocked-uri'], 200); try { from = new URL(from).origin; } catch { from = from.replace(/[^a-z-]/gi, '').slice(0, 20); }
    if (r['violated-directive'] && cspLimit.hit('all')) logger.error('csp report', str(r['violated-directive'], 60).replace(/[^a-z0-9 -]/gi, ''), from);
    res.status(204).end();
  });
  // Reading a large body holds up everyone else, so who is asking is checked first. Signed out, a body is small. Signed in
  // it can be 1 MB, and faculty can send whole-course files to the two places that take them.
  const json = (limit) => express.json({ limit, verify: notDeep });
  const small = json(SMALL_BODY), usual = json('1mb'), FILES = [['/api/c/canvas-files', json('4mb')], ['/api/c/class/evidence/tests', json('8mb')]];
  const bigBodies = rateLimiter({ max: most.bigKB, windowMs: 60_000, now: clock });
  const SIGNED_OUT = /^\/api\/c\/(login|logout|join|setup|reset-request|link|token|claim)(\/|$)/i;
  app.use(async (req, res, next) => {
    const size = req.headers['content-length'];
    if (Number(size) <= SMALL_BODY || (size === undefined && req.headers['transfer-encoding'] === undefined)) return small(req, res, next);
    const u = await whoIs(req);
    if (!u) return size === undefined || SIGNED_OUT.test(req.path) ? small(req, res, next) : next(new HttpError(401, 'unauthenticated', 'Please sign in.'));
    if (!bigBodies.hit(u.id, Math.ceil((Number(size) || 1024 * 1024) / 1024))) return next(new HttpError(429, 'slow_down', 'Too much was sent at once. Wait a minute.'));
    const at = req.path.toLowerCase(), file = u.role === 'faculty' && FILES.find(([p]) => at === p || at.startsWith(p + '/'));
    return (file ? file[1] : usual)(req, res, next);
  });
  // A request without a JSON object as its body reads as an empty one, so a route can say what is missing.
  app.use((req, res, next) => { if (!req.body || typeof req.body !== 'object') req.body = {}; next(); });
  // Can this server do its job? It asks the database one small question. /healthz only says the process is up.
  let ready = { at: 0, ok: false };
  app.get('/readyz', async (req, res) => {
    if (Date.now() - ready.at > 5000) {
      let t; const slow = new Promise((_, no) => { t = setTimeout(() => no(new Error('timed out')), 3000); });
      const ok = await Promise.race([store.get('meta', 'setup'), slow]).then(() => true, (e) => { logger.error('readyz', e?.message || e); return false; }).finally(() => clearTimeout(t));
      ready = { at: Date.now(), ok };
    }
    res.set('Cache-Control', 'no-store').status(ready.ok ? 200 : 503).json({ ok: ready.ok, store: store.kind });
  });
  app.get('/healthz', (req, res) => res.json({ ok: true, store: store.kind, llm: llm?.id || 'none' }));
  app.get('/robots.txt', (req, res) => res.type('text').send('User-agent: *\nDisallow: /\n'));

  // ---------- sessions ----------
  async function startSession(res, req, user) {
    const token = newToken();
    await whileActive(user.id, () => store.put('sessions', sha256(token), { userId: user.id, exp: Date.now() + SESSION_DAYS * DAY, ua: str(req.get('user-agent'), 120) }));
    res.append('Set-Cookie', sessionCookie(COOKIE, token, { secure: secureCookies || req.secure, maxAgeSec: SESSION_DAYS * 86400 }));
    await remember(res, req, user);
  }
  // Made once and kept in the database, like the push key, so browsers stay known after a restart.
  let knownKey = null;
  const keyForKnown = () => (knownKey ??= (async () => { const k = newToken(); return await store.create('meta', 'known-key', { key: k }) ? k : (await store.get('meta', 'known-key')).key; })().catch((e) => { knownKey = null; throw e; }));
  /** Marks this browser as one that has signed in to this account, with the account's present password. */
  async function remember(res, req, user) {
    const value = rememberBrowser(await keyForKnown(), parseCookies(req.headers.cookie)[KNOWN], user);
    res.append('Set-Cookie', sessionCookie(KNOWN, value, { secure: secureCookies || req.secure, maxAgeSec: KNOWN_DAYS * 86400, path: '/api/c' }));
  }
  /** The browser's id if it has signed in to this account before. Other people's wrong passwords then don't count against it. */
  async function knownFor(req, user) { const v = parseCookies(req.headers.cookie)[KNOWN]; return v && user ? knownBrowser(await keyForKnown(), v, user) : null; }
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
  const publicUser = (u, cls) => ({ id: u.id, name: u.name, email: u.email, role: u.role, classId: u.classId, section: u.section || null, sections: u.sections || [], allSections: taAll(u, cls), promptConsent: typeof u.promptConsent === 'boolean' ? u.promptConsent : null, notify: notePrefs(u) });
  /** Every change to a class record goes through here: fn changes the fresh record, one change at a time. If fn throws,
   *  nothing is saved. Returns the saved record. */
  const editClass = (id, fn) => withLock('class:' + id, async () => {
    const c = await store.get('classes', id);
    if (!c) throw new HttpError(404, 'not_found', 'No such class.');
    await fn(c); await store.put('classes', id, c);
    return c;
  });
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
  // code: include the class code. Only faculty need it: with it, anyone can make a student account.
  const publicClass = (c, staff, code = false) => c && ({
    id: c.id, name: c.name, term: c.term, termStart: c.termStart, ...(c.breakStart === undefined ? {} : { breakStart: c.breakStart }), now: weekOf(c),
    instructor: c.instructor, aiDailyLimit: c.aiDailyLimit, sections: c.sections && c.sections.length ? c.sections : ['001'],
    acts: staff ? (c.acts || {}) : studentActs(c.acts, settingsOf(c).serverMarking), participation: c.participation || PART_DEFAULT, dues: c.dues || {}, dueDates: dueDates(c), features: settingsOf(c), // dues: what the instructor typed. dueDates: what counts
    ...(staff ? { rosterOnly: !!c.rosterOnly, warnings: calendarWarnings(c) } : {}),
    ...(code ? { joinCode: c.joinCode, joinOpen: c.joinOpen } : {}),
  });

  // Expired sessions and one-time links are removed once an hour. ctx.sweeps: feature modules add async (cls) => {}.
  const sweeps = [];
  async function sweep() {
    const now = Date.now();
    for (const coll of ['sessions', 'tokens', 'tokenuse', 'nudgelog']) for (const d of await store.find(coll)) if (d.exp < now - DAY) await store.del(coll, d.id);
    // the bell keeps 60 days of notes
    for (const d of await store.find('notes')) if (Date.parse(d.at) < now - 60 * DAY) await store.del('notes', d.id);
    // Feature jobs, one class at a time. One that fails is logged and the rest still run.
    for (const cls of await store.find('classes')) for (const job of sweeps) await job(cls).catch((e) => logger.error('sweep', job.name, e?.message || e));
  }
  // emails/<address> says which account owns an address. It is created in one step, so two sign-ups with
  // the same email at the same moment can't both win. Accounts made before this existed are added once.
  let emailsReady = null;
  const ensureEmails = () => (emailsReady ??= (async () => {
    if (await store.get('meta', 'emails-ready')) return;
    for (const u of await store.find('users')) if (u.email) await store.create('emails', u.email, { userId: u.id, at: u.createdAt || null });
    await store.put('meta', 'emails-ready', { at: new Date().toISOString() });
  })().catch((e) => { emailsReady = null; throw e; })); // a database error is tried again next time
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
  const notes = createNotifier({ store, env, logger, clock, later: (p) => later(p), devices: MAX_DEVICES });
  app.locals.notes = notes;
  // Work that goes on after the answer was sent. A clean stop waits for it (shutdown.js).
  const background = new Set(); app.locals.background = background;
  const later = (p) => { const q = p.catch((e) => logger.error('background', e?.message || e)).finally(() => background.delete(q)); background.add(q); };
  // Students' reminders, then the TAs' contact list reminders (caseload.js).
  const remind = async () => (await notes.nudges(weekOf, ctx.movesLeft)) + (await ctx.contactReminders());
  if (env.NODE_ENV !== 'test' && env.NUDGES !== 'off') setInterval(() => remind().catch((e) => logger.error('nudges', e?.message || e)), 3600_000).unref();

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
  // On a shared computer a page can stay open after someone else signs in, and its requests then carry the new
  // sign-in's cookie. So a page says whose it is (x-cai-user, the account's id), and a request from one person's page
  // never reads or writes another person's account. Every write must say it, apart from the ones that work without
  // an account. Links (downloads) and the sign-in page only read, and can't or needn't say it.
  api.use(async (req, res, next) => {
    const page = req.get('x-cai-user'), read = req.method === 'GET' || req.method === 'HEAD';
    if (page === undefined && (read || NO_PAGE.some((p) => p.test(req.path)))) return next();
    req.who = await whoIs(req);
    if (!req.who) return next(); // not signed in: the route answers that
    if (page === undefined) throw new HttpError(409, 'old_page', 'This page is out of date. Reload it and try again.');
    if (page !== req.who.id) throw new HttpError(409, 'other_account', 'Someone else signed in in this browser. Sign in again.');
    next();
  });
  const authFor = (roles) => async (req, res, next) => {
    const u = req.who || await whoIs(req);
    if (!u) return next(new HttpError(401, 'unauthenticated', 'Please sign in.'));
    if (roles.length && !roles.includes(u.role)) return next(new HttpError(403, 'forbidden', 'You do not have access to that.'));
    req.user = u;
    next();
  };
  // The staff routes test reads this: a route open only to staff has to go through staffRoute.
  const auth = (...roles) => Object.assign(authFor(roles), { roles });
  const staff = auth('faculty', 'ta');
  // Who may see which student, and the access log (scope.js). Every staff route below is added with staffRoute.
  const { scopeFor, staffRoute, staffPage, staffFile, dropSizes, courseTz } = createScope({ api, store, clock, auth, HttpError, env, logger, withLock });
  /** Canvas mode: submissions and grades live only in Canvas, so the Studio refuses to take or change them. */
  const refuseInCanvasMode = async (user) => {
    if (settingsOf(await classOf(user)).gradebook === 'canvas') throw new HttpError(409, 'canvas_mode', 'This class uses Canvas for submissions and grades. Do this in Canvas.');
  };
  const sameClass = async (req, uid) => {
    const s = await store.get('users', uid);
    if (!s || s.classId !== req.user.classId) throw new HttpError(404, 'not_found', 'No such student in your class.');
    return s;
  };

  /** A date from a form: '' when it was left empty, an error when it is not a real date. */
  const dateField = (v, what) => { if (v === undefined || v === null || v === '') return ''; if (!realDate(v)) throw bad(`${what} is not a real date.`); return v; };

  // first run
  // meta/setup names the first account. Once a course is set up it stays set up, so the answer is remembered.
  // A database from before meta/setup existed, or a setup that stopped halfway, is settled by looking for any account.
  let setupDone = false;
  const isSetUp = async () => {
    if (setupDone) return true;
    const m = await store.get('meta', 'setup');
    return (setupDone = (!!m?.userId && !!await store.get('users', m.userId)) || (await store.find('users', {}, { newest: 1 })).length > 0);
  };
  // The address this server sees for whoever asks, and nothing about anyone else: "Check the addresses" in LAUNCH.md.
  api.get('/my-address', (req, res) => res.json({ address: req.ip, proxies }));
  api.get('/setup', async (req, res) => res.json({ needsSetup: !await isSetUp() }));
  api.post('/setup', async (req, res) => {
    if (await isSetUp()) throw new HttpError(409, 'done', 'Setup is already done. Sign in instead.');
    if (!setupToken || str(req.body.setupToken, 200) !== setupToken) throw new HttpError(403, 'bad_token', 'The setup code is incorrect. Check SETUP_TOKEN in the server configuration, or the startup log for an automatically generated code.');
    const email = normEmail(req.body.email), name = oneLine(req.body.name, 80);
    if (!validEmail(email)) throw bad('Enter a valid email.');
    if (!name) throw bad('Enter your name.');
    const p = passwordProblem(req.body.password, email); if (p) throw bad(p);
    const termStart = dateField(req.body.termStart, 'The first day of week 1') || '2027-01-11';
    const breakStart = req.body.breakStart === undefined ? defaultBreak(termStart) : dateField(req.body.breakStart, 'The week with no classes');
    const cls = {
      id: newId('cls'), name: oneLine(req.body.className, 120) || 'CAI 3801: AI & Analytics for Organizations',
      term: str(req.body.term, 40) || 'Spring 2027', termStart, breakStart,
      instructor: name, joinCode: newJoinCode(), joinOpen: true, aiDailyLimit: 150, createdAt: new Date().toISOString(),
      sections: cleanSections(req.body.sections) || ['001'],
      features: { ...newClass, ...cleanSettings(req.body.features) },
      // A class made with today's defaults: no TA is class-wide unless that was chosen, and importing a roster turns class codes off.
      ...(newClass === LEGACY ? {} : { newRules: true }),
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
    res.status(201).json({ user: publicUser(u), class: publicClass(cls, true, true) });
  });

  const busy = () => new HttpError(503, 'busy', 'Many people are signing in right now. Wait a few seconds and try again.');
  // One address can hold three quarters of the queue, so people elsewhere, and browsers already known, still get in.
  const fromHere = (req) => [`from ${req.ip}`, Math.ceil(passwordQueue.max * 0.75)];
  const hashFor = (req, pw) => withPlaces([fromHere(req)], () => hashPassword(pw));
  api.post('/login', async (req, res) => {
    const email = normEmail(req.body.email);
    if (email.length > 254) throw bad('Enter a valid email.');
    const password = asText(req.body.password), wrong = () => new HttpError(401, 'bad_login', 'That email and password do not match.');
    if (!validEmail(email)) throw wrong(); // no account can have it, so it costs nobody anything
    // Checked first, so waiting out a rush doesn't use up a person's tries.
    if (passwordQueue.full()) throw busy();
    const account = async () => (await store.find('users', { email }))[0];
    // A browser that has signed in to this account before has its own count, and the account has two
    // places in the queue for all such browsers, so signing in often can't collect more.
    const known = parseCookies(req.headers.cookie)[KNOWN] ? await knownFor(req, await account()) : null;
    const key = known ? `known ${known}|${email}` : `${req.ip}|${email}`;
    if (loginLimit.full(key)) throw new HttpError(429, 'slow_down', 'Too many tries. Wait 15 minutes, or ask your TA for a reset link.');
    if (!known && loginPerAccount.full(email)) throw new HttpError(429, 'slow_down', 'Too many tries on this account. Use a browser you have signed in with before, wait an hour, or ask your TA for a reset link.');
    if (!known && loginPerIp.full(req.ip)) throw new HttpError(429, 'slow_down', 'Too many failed sign-ins from this network. Try again in a few minutes.');
    const u = await withPlaces(known ? [[`known ${email}`, 2]] : [[`email ${email}`, 4], fromHere(req)], async () => {
      loginLimit.hit(key); // before the answer is known, so tries sent together all count
      try {
        const x = await account();
        // Hash even when there is no such account, so response time doesn't reveal who has one.
        return await verifyPassword(password, x?.pw || DUMMY_HASH) && x && !x.disabled ? x : null;
      } catch (e) { loginLimit.undo(key); throw e; }
    });
    if (!u) { if (!known) { loginPerIp.hit(req.ip); loginPerAccount.hit(email); } throw wrong(); }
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
    res.json({ user: publicUser(req.user, c), class: publicClass(c, req.user.role !== 'student', req.user.role === 'faculty') });
  });

  // join with a class code (off once the class signs people up from its Canvas roster, see roster.js)
  const ROSTER_ONLY = () => new HttpError(403, 'roster_only', 'This class adds students from its Canvas roster. Use the personal link your instructor sent you, or ask them for a new one.');
  /** The class for a code. Wrong codes are limited for each address. A right one always works, so guesses by someone else at
   *  the same address never keep a student out. There are 31^8 codes: a limit on right ones would protect nothing. */
  async function classByCode(req, typed) {
    const code = normCode(typed), wrong = new HttpError(404, 'bad_code', 'That class code is not open. Check it with your instructor.');
    if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) throw wrong;
    const [c] = await store.find('classes', { joinCode: code });
    if (!c && !badCode.hit(req.ip)) throw new HttpError(429, 'slow_down', 'Too many wrong codes from this network. Check the code with your instructor.');
    if (!c || !c.joinOpen) throw wrong;
    if (c.rosterOnly) throw ROSTER_ONLY();
    return c;
  }
  api.get('/join/:code', async (req, res) => {
    const c = await classByCode(req, req.params.code);
    res.json({ className: c.name, term: c.term, instructor: c.instructor, sections: c.sections && c.sections.length ? c.sections : ['001'], savePrompts: !settingsOf(c).serverMarking });
  });
  api.post('/join', async (req, res) => {
    const c = await classByCode(req, req.body.code);
    if (signUps.full(req.ip)) throw new HttpError(429, 'slow_down', 'Too many sign-ups from this network. Try again later.');
    const email = normEmail(req.body.email), name = oneLine(req.body.name, 80);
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
    const wanted = asText(req.body.section), section = secs.includes(wanted) ? wanted : (secs.length === 1 ? secs[0] : null);
    if (!section) throw bad('Choose your section.');
    const promptConsent = typeof req.body.promptConsent === 'boolean' ? req.body.promptConsent : null;
    const u = { id: newId('usr'), email, name, role: 'student', classId: c.id, section, pw: await hashFor(req, req.body.password), createdAt: new Date().toISOString(), consentAt: req.body.consent ? new Date().toISOString() : null, ...(promptConsent === null ? {} : { promptConsent, promptConsentAt: new Date().toISOString() }) };
    if (!u.consentAt) throw bad('Please confirm you have read how your data is used.');
    await claimEmail(email, u.id, 'That email already has an account. Sign in, or ask your TA for a reset link.');
    await store.put('users', u.id, u); signUps.hit(req.ip);
    dropSnap(c.id); ctx.dropNames(c.id);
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
      const pw = await hashFor(req, req.body.password); // before the link is spent, in case the server is too busy to hash
      await consume();
      u = await editUser(u.id, (v) => { v.pw = pw; });
      for (const s of await store.find('sessions', { userId: u.id })) await store.del('sessions', s.id);
      await revokeLinks(u.classId, (x) => x.kind === 'reset' && x.userId === u.id);
    } else if (t.kind === 'ta-invite') {
      const email = normEmail(req.body.email), name = oneLine(req.body.name, 80);
      if (!validEmail(email)) throw bad('Enter a valid email.');
      if (name.length < 2) throw bad('Enter your name.');
      const p = passwordProblem(req.body.password, email); if (p) throw bad(p);
      if ((await store.find('users', { email })).length) throw new HttpError(409, 'exists', 'That email already has an account.');
      // The invite decides the TA's reach: the sections the professor chose, or the whole class.
      u = { id: newId('usr'), email, name, role: 'ta', classId: t.classId, sections: Array.isArray(t.sections) ? t.sections : [], allSections: t.all === true, pw: await hashFor(req, req.body.password), createdAt: new Date().toISOString() };
      await claimEmail(email, u.id, 'That email already has an account.');
      try { await consume(); } catch (e) { await releaseEmail(email, u.id); throw e; }
      await store.put('users', u.id, u);
    } else throw bad('Unknown link.');
    t.used = new Date().toISOString();
    await store.put('tokens', id, t);
    dropSnap(t.classId); ctx.dropNames(t.classId); // a new TA shows on the roster right away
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

  const resetLimit = rateLimiter({ max: most.resetPerIp, windowMs: HOUR, now: clock });
  const resetPerEmail = rateLimiter({ max: 3, windowMs: HOUR, now: clock });
  api.post('/reset-request', async (req, res) => {
    const email = normEmail(req.body.email);
    if (email.length > 254) throw bad('Enter a valid email.');
    const slow = () => new HttpError(429, 'slow_down', 'Too many requests. Try again later.');
    if (!validEmail(email)) return res.json({ ok: true });
    if (!resetPerEmail.hit(email)) throw slow();
    const [u] = await store.find('users', { email });
    // Counted the same whether or not there is an account, or the limit itself would say so.
    if (!await knownFor(req, u) && !resetLimit.hit(req.ip)) throw slow();
    if (u && !u.disabled) {
      await whileActive(u.id, (v) => store.put('resetreq', v.id, { userId: v.id, classId: v.classId, name: v.name, email: v.email, section: v.section || null, role: v.role, at: new Date().toISOString(), note: str(req.body.note, 200) })).catch((e) => { if (e.status !== 401) throw e; }); // the account was just turned off
      dropSnap(u.classId);
    }
    // Same answer either way, so this can't be used to find out who has an account.
    res.json({ ok: true });
  });

  // Each check takes a place in the queue everyone signs in through, so a person has one at a time and 8 tries in 15 minutes.
  const passwordLimit = rateLimiter({ max: 8, windowMs: 15 * 60_000, now: clock }), changing = new Set();
  api.post('/me/password', auth(), async (req, res) => {
    const me = req.user.id, current = asText(req.body.current);
    if (changing.has(me)) throw new HttpError(429, 'slow_down', 'Your last try is still being checked. Wait a moment.');
    if (!passwordLimit.hit(me)) throw new HttpError(429, 'slow_down', 'Too many tries. Wait 15 minutes.');
    changing.add(me);
    let pw;
    try {
      if (!await verifyPassword(current, req.user.pw)) throw new HttpError(400, 'bad_password', 'Your current password is wrong.');
      const p = passwordProblem(req.body.password, req.user.email); if (p) throw bad(p);
      pw = await hashPassword(req.body.password);
    } catch (e) { if (e.code === 'busy') passwordLimit.undo(me); throw e; } finally { changing.delete(me); }
    passwordLimit.reset(me);
    const u = await editUser(me, (v) => { v.pw = pw; });
    if (u) await remember(res, req, u);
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
  /** Changes one class record the same way. If fn throws, nothing is saved. */
  /** Saves something for a person who may be in the middle of being deleted. fn gets a fresh copy of the account.
   *  Deletion turns the account off first and then waits for these, so no record is written after it looked. */
  const writing = new Map();
  async function whileActive(userId, fn) {
    const p = (async () => {
      const u = await store.get('users', userId);
      if (!u || u.disabled) throw new HttpError(401, 'unauthenticated', 'Please sign in.');
      return fn(u);
    })();
    const set = writing.get(userId) || new Set(); writing.set(userId, set); set.add(p);
    try { return await p; } finally { set.delete(p); if (!set.size && writing.get(userId) === set) writing.delete(userId); }
  }
  /** Deletes unused one-time links in a class that match. */
  async function revokeLinks(classId, match) {
    for (const t of await store.find('tokens', { classId })) if (!t.used && match(t)) await store.del('tokens', t.id);
  }
  // ---------- the student's own data ----------
  api.get('/me/state/:app', auth(), async (req, res) => {
    if (!STATE_APPS.has(req.params.app)) throw bad('Unknown app.');
    const s = await store.get('state', `${req.user.id}:${req.params.app}`);
    res.json({ data: stripAIText(req.params.app, s?.data ?? null), rev: s?.rev ?? 0 });
  });
  const saveLimit = rateLimiter({ max: most.saves, windowMs: 60_000, now: clock });
  api.put('/me/state/:app', auth(), async (req, res) => {
    // The page keeps the work and sends it again (putState in studio-server.js).
    if (!saveLimit.hit(req.user.id)) throw new HttpError(429, 'slow_down', 'Too many saves. The page will try again in a moment.');
    if (!STATE_APPS.has(req.params.app)) throw bad('Unknown app.');
    if (!req.body?.data || typeof req.body.data !== 'object' || Array.isArray(req.body.data)) throw bad('No data.');
    // AI chats, prompts and replies stay in the student's browser, for every class and whatever they chose at
    // sign-up. The page leaves them out; the server drops them again in case a page is old (core/ai-text.js).
    const data = stripAIText(req.params.app, req.body.data);
    if (JSON.stringify(data).length > MAX_STATE_BYTES) throw new HttpError(413, 'too_big', 'Saved progress is too large.');
    const id = `${req.user.id}:${req.params.app}`;
    // baseRev is the revision this browser last loaded or saved. If the server has moved on (another tab or
    // device saved since), the save is refused with the newer copy, instead of silently replacing it.
    const base = req.body?.baseRev;
    const out = await whileActive(req.user.id, () => withLock('state:' + id, async () => {
      const prev = await store.get('state', id);
      if (Number.isInteger(base) && prev && prev.rev !== base) return { stale: true, rev: prev.rev, data: stripAIText(req.params.app, prev.data), updatedAt: prev.updatedAt };
      const rev = (prev?.rev || 0) + 1, oldText = oldAIText(prev); // from an older version: kept until their browser has it
      await store.put('state', id, { userId: req.user.id, classId: req.user.classId, app: req.params.app, data, rev, ...(oldText ? { oldText } : {}), updatedAt: new Date().toISOString() });
      return { rev };
    }));
    if (out.stale) return res.status(409).json({ error: 'stale', message: 'This was saved from another tab or device since you opened it.', rev: out.rev, data: out.data, updatedAt: out.updatedAt });
    res.json(out);
  });
  // The page has kept the older AI text (boot.oldText) in the browser, so the server's copy goes.
  api.post('/me/state/:app/kept', auth(), async (req, res) => {
    if (!STATE_APPS.has(req.params.app)) throw bad('Unknown app.');
    const id = `${req.user.id}:${req.params.app}`;
    await whileActive(req.user.id, () => withLock('state:' + id, async () => { const s = await store.get('state', id); if (oldAIText(s)) await store.put('state', id, withoutAIText(s)); }));
    res.json({ ok: true });
  });
  // One request at a time per key (a student's stats, a student's answer check), so two requests sent
  // together can't both read the old record and each save their own copy. This works for one server
  // process, which is how the free hosting runs; several instances would need a database-level check.
  /* withLock is defined with the other helpers, above */
  const checkLimit = rateLimiter({ max: 40, windowMs: 10 * 60_000 });
  // The page sends activity at most every 1.5 seconds, a prompt when one is sent to the AI, and a submission on a click.
  const eventLimit = rateLimiter({ max: 600, windowMs: 10 * 60_000 });
  const promptLimit = rateLimiter({ max: 200, windowMs: 10 * 60_000 });
  const submitLimit = rateLimiter({ max: 60, windowMs: 10 * 60_000 });
  // Two writes per batch, whatever its size: the raw batch (kept for export and research) and the
  // student's running summary, which is all the staff pages need. Keeps us inside free database quotas.
  api.post('/me/events', auth(), async (req, res) => {
    if (!eventLimit.hit(req.user.id)) throw new HttpError(429, 'slow_down', 'Too many updates. Wait a few minutes.');
    const ts = new Date().toISOString();
    let list = (Array.isArray(req.body?.events) ? req.body.events.slice(0, 50) : []).map((e) => cleanEvent(e, ts)).filter(Boolean);
    // With server marking, practice counts from the saved answers (credit.js), so the browser can't report it.
    if (settingsOf(await classOf(req.user)).serverMarking) list = browserEvents(list);
    if (!list.length) return res.json({ ok: true, n: 0 });
    // bid: the browser's id for this batch. It resends the same batch, with the same id, until it gets an
    // answer, so a batch that arrived but whose answer was lost is not counted twice.
    const bid = str(req.body?.bid, 40);
    const dup = await whileActive(req.user.id, () => withLock('stats:' + req.user.id, async () => {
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
      // cleanEvent (events.js) has already checked the object and the week.
      if (e.verb === 'read' && READING.test(e.object) && e.score != null) {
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
    }));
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
          if (st?.data?.plog || st?.oldText?.plog) { delete st.data?.plog; delete st.oldText?.plog; await store.put('state', st.id, st); }
        });
      }
      dropSnap(u.classId);
    }
    res.json({ user: publicUser(u) });
  });
  api.post('/me/prompts', auth('student'), async (req, res) => {
    // Only classes from before server marking still collect prompts, and only with the student's yes.
    if (req.user.promptConsent !== true || settingsOf(await classOf(req.user)).serverMarking) return res.json({ ok: true, stored: 0 });
    if (!promptLimit.hit(req.user.id)) throw new HttpError(429, 'slow_down', 'Too many prompts. Wait a few minutes.');
    const list = Array.isArray(req.body?.prompts) ? req.body.prompts.slice(0, 20) : [];
    await whileActive(req.user.id, async () => {
    for (const p of list) {
      if (!p || typeof p !== 'object') continue;
      const text = str(p.text, 4000); if (!text) continue;
      await store.put('prompts', newId('prm'), {
        userId: req.user.id, classId: req.user.classId, name: req.user.name, tool: str(p.tool, 30), text,
        week: Number.isInteger(p.week) ? p.week : null, score: typeof p.score === 'number' ? p.score : null,
        dims: p.dims && typeof p.dims === 'object' ? p.dims : null, ie: !!p.ie, intent: str(p.intent, 12), words: Number(p.words) || 0, key: str(p.key, 40), ts: new Date().toISOString(),
      });
    }
    });
    res.json({ ok: true });
  });
  // The lab case carries the time it was exported, which differs on every click; compare without it.
  const caseKey = (k) => (k ? JSON.stringify({ ...k, exportedAt: null }) : null);
  const sameWork = (prev, text, aiuse, kase) => prev.text === text && prev.aiuse === aiuse && caseKey(prev.case) === caseKey(kase);
  api.post('/me/submissions', auth('student'), async (req, res) => {
    if (!submitLimit.hit(req.user.id)) throw new HttpError(429, 'slow_down', 'Too many submissions. Wait a few minutes.');
    await refuseInCanvasMode(req.user);
    const key = str(req.body.key, 40);
    if (!/^w([1-9]|1[0-4])-(build|reflect)$|^w12-lab$/.test(key)) throw bad('Unknown activity.');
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
    const sub = await whileActive(req.user.id, (me) => withLock('sub:' + id, async () => {
      await refuseInCanvasMode(req.user); // again here, in case faculty switched while this request waited
      const prev = await store.get('subs', id);
      if (prev && prev.status === 'released') throw new HttpError(409, 'released', 'This was already graded. Ask for a human review instead.');
      // The same work again (a double click, or a retry after the answer was lost) is not a new version.
      if (prev && prev.status !== 'closed' && sameWork(prev, text, str(req.body.aiuse, 20) || 'None', kase)) return prev;
      const version = (prev?.version || 0) + 1, at = new Date().toISOString();
      const S = settingsOf(await classOf(req.user)), stamp = rubricStamp(key, S.metRubric, S.topicRow);
      const next = {
        ...(prev || {}), userId: req.user.id, classId: req.user.classId, name: me.name, section: me.section || null, key, week: Number(key.slice(1).split('-')[0]),
        text, aiuse: str(req.body.aiuse, 20) || 'None', submittedAt: at, status: 'submitted', ai: null, ta: null, comment: prev?.comment || '',
        case: kase, checks, version, ...stamp, rev: (prev?.rev || 0) + 1,
        history: [...(prev?.history || []), { at, by: req.user.id, role: 'student', action: 'submitted', version }].slice(-40),
      };
      // Each version is written once and never changed, so what was submitted can always be shown.
      // If this version number is already there, it came from a try that failed before the submission was
      // saved (the student was never told it worked), so it is replaced with what is being saved now.
      const ver = { userId: req.user.id, classId: req.user.classId, key, version, at, text, aiuse: next.aiuse, case: kase, checks, ...stamp };
      if (!await store.create('subver', `${id}:v${version}`, ver)) await store.put('subver', `${id}:v${version}`, ver);
      await store.put('subs', id, next);
      return next;
    }));
    patchSnap(req.user.classId, { sub: { ...sub, id } });
    res.status(201).json({ ok: true, submittedAt: sub.submittedAt, status: sub.status, version: sub.version, checks: sub.checks ? { objective: sub.checks.objective } : null });
  });
  const MAX_APPEALS = 2;
  // Week 12 in Canvas mode: tells a student what is missing from their case before they hand it in on Canvas.
  // It is not graded, nothing is stored, and no points or answers go back.
  api.post('/me/case-check', auth('student'), async (req, res) => {
    if (!checkLimit.hit(req.user.id)) throw new HttpError(429, 'slow_down', 'Too many checks. Wait a few minutes.');
    const x = req.body?.case;
    if (!x || typeof x !== 'object' || JSON.stringify(x).length > MAX_CASE_BYTES) throw bad('The lab case could not be read. Open the Discount Desk and try again.');
    const r = caseChecks(x, req.user);
    if (r.error) throw bad('The lab case could not be read: ' + r.error);
    const S = CASE.stateFromExport(x), empty = (v) => !String(v || '').trim(), asks = CASE.requests(S.state, S.caseId || CASE.caseIdFor(S.name, S.state));
    const left = asks.filter((q) => !S.gd.final[q.id]).length;
    const problems = [
      ...r.identity.map((t) => (/^case is for/.test(t) ? `The name in the case is "${String(x.student?.name || '').slice(0, 80)}", but your account is "${req.user.name}".`
        : /^practice case/.test(t) ? 'This is a practice case on Texas. Do the lab on your assigned state.' : /^state /.test(t) ? "The state doesn't match your last name. Check the state on the first step." : "The case ID doesn't belong to your account.")),
      ...(empty(S.fc.q4) ? ['Question 4 is empty.'] : []), ...(empty(S.wi.q7) ? ['Question 7 is empty.'] : []),
      ...(left ? [`${left} agent ${left === 1 ? 'request has' : 'requests have'} no decision.`] : []),
      ...(empty(S.memo.text) ? ['The memo is empty.'] : []), ...(empty(S.reflect) ? ['The reflection is empty.'] : []),
    ];
    res.json({ ok: !problems.length, problems });
  });
  api.post('/me/submissions/:key/appeal', auth('student'), async (req, res) => {
    await refuseInCanvasMode(req.user);
    const id = `${req.user.id}:${str(req.params.key, 40)}`;
    const sub = await whileActive(req.user.id, () => withLock('sub:' + id, async () => {
      const s = await store.get('subs', id);
      if (!s || s.status !== 'released') throw bad('You can ask for a review once a grade is released.');
      if (s.appeal && !s.appeal.done) throw new HttpError(409, 'open', 'Your review request is already with your instructor.');
      const past = s.appeals || [];
      if (s.appeal && past.length + 1 >= MAX_APPEALS) throw new HttpError(409, 'no_appeals', `You have asked for ${MAX_APPEALS} reviews of this work. Talk to your instructor if something is still wrong.`);
      // Earlier requests and the written answers to them are kept.
      if (s.appeal) s.appeals = [...past, s.appeal];
      s.appeal = { at: new Date().toISOString(), note: str(req.body.note, 1000), done: false };
      s.rev = (s.rev || 0) + 1; s.history = [...(s.history || []), { at: s.appeal.at, by: req.user.id, role: 'student', action: 'review requested' }].slice(-40);
      await store.put('subs', s.id, s);
      return s;
    }));
    for (const f of (await store.find('users', { classId: sub.classId })).filter((u) => u.role === 'faculty')) await notes.event(f, 'staff', 'appeal', { from: req.user.name, week: sub.week, about: req.user.id }, { view: 'calib' });
    patchSnap(sub.classId, { sub });
    res.json({ ok: true });
  });
  /** What a download may hold, given the class's settings: { skip: collections left out, view: changes one record }.
   *  own: the person's own file, which keeps prompts they saved before the class changed, and has the AI text an older
   *  version stored (oldText) until their browser has it. In any other file that text is taken out. */
  const visibleIn = (cls, own = false) => {
    const { pods, serverMarking } = settingsOf(cls);
    // How many questions a student asked the tutor is for the student. Staff get class bands (packs.js, ai-gateway.js).
    const noTutor = { stats: ({ tutorQ: _q, ...d }) => d, evlog: (d) => { const events = (d.events || []).filter((e) => e.verb !== 'asked'); return events.length ? { ...d, events } : null; } };
    return {
      skip: new Set([...(pods ? [] : ['posts', 'podevents']), ...(serverMarking && !own ? ['prompts'] : [])]),
      view: (coll, d) => (!own && noTutor[coll] ? noTutor[coll](d) : coll === 'state' ? { ...withoutAIText(d), ...(own && oldAIText(d) ? { oldText: oldAIText(d) } : {}) } : coll === 'momententries' ? cleanEntry(d) : coll === 'notes' && !pods && d.kind === 'replies' ? null : d),
    };
  };
  api.get('/me/export', auth(), async (req, res) => {
    const records = await studentRecords(store, req.user.id, visibleIn(await classOf(req.user), true));
    res.set('Content-Disposition', 'attachment; filename="my-cai3801-data.json"');
    const { createdAt, lastSeen, consentAt, promptConsentAt, sisLoginId } = req.user; // what the privacy page says is kept about the account
    res.json({ account: { ...publicUser(req.user), createdAt, lastSeen, consentAt, promptConsentAt, sisLoginId }, ...records });
  });

  // ---------- notifications ----------
  api.get('/me/notes', auth(), async (req, res) => {
    const { pods } = settingsOf(await classOf(req.user));
    const list = (await store.find('notes', { userId: req.user.id })).filter((n) => pods || n.kind !== 'replies').sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40);
    res.json({ notes: list.map(({ classId, userId, ...n }) => n), unread: list.filter((n) => !n.read).length, prefs: notePrefs(req.user) });
  });
  api.post('/me/notes/read', auth(), async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((x) => str(x, 40)).slice(0, 100) : null;
    for (const n of await store.find('notes', { userId: req.user.id })) if (!n.read && (!ids || ids.includes(n.id))) { n.read = true; await store.put('notes', n.id, n); }
    res.json({ ok: true });
  });
  // The browser's time zone by name. Pages from before this sent only an offset, which is kept until they send a name.
  const saveZone = (n, b) => {
    if (validZone(b?.zone)) { n.zone = b.zone; delete n.tz; }
    else if (!n.zone && Number.isInteger(b?.tz) && Math.abs(b.tz) <= 840) n.tz = b.tz;
  };
  api.post('/me/notify-prefs', auth(), async (req, res) => {
    const u = await editUser(req.user.id, (v) => {
      v.notify = v.notify || {};
      if (Array.isArray(req.body?.mute)) v.notify.mute = req.body.mute.filter((k) => NOTE_KINDS.includes(k));
      if (typeof req.body?.quiet === 'boolean') v.notify.quiet = req.body.quiet;
      if (['playful', 'plain'].includes(req.body?.tone)) v.notify.tone = req.body.tone;
      saveZone(v.notify, req.body);
    });
    res.json({ prefs: notePrefs(u) });
  });
  api.get('/push/key', auth(), async (req, res) => res.json({ publicKey: (await notes.vapid()).publicKey }));
  api.post('/me/push', auth(), async (req, res) => {
    const sub = req.body?.subscription;
    if (!pushEndpointOk(sub?.endpoint) || !sub?.keys?.p256dh || !sub?.keys?.auth || JSON.stringify(sub).length > 2000) throw bad('That browser subscription is not valid.');
    await whileActive(req.user.id, () => withLock('push:' + req.user.id, async () => {
      const id = sha256(sub.endpoint);
      await store.put('pushsubs', id, { userId: req.user.id, classId: req.user.classId, sub: { endpoint: sub.endpoint, keys: { p256dh: str(sub.keys.p256dh, 200), auth: str(sub.keys.auth, 100) } }, at: new Date().toISOString() });
      const others = (await store.find('pushsubs', { userId: req.user.id })).filter((d) => d.id !== id).sort((a, b) => String(b.at).localeCompare(String(a.at)));
      for (const d of others.slice(MAX_DEVICES - 1)) await store.del('pushsubs', d.id);
    }));
    const u = await editUser(req.user.id, (v) => {
      v.notify = { ...(v.notify || {}), push: true };
      saveZone(v.notify, req.body);
    });
    res.json({ prefs: notePrefs(u) });
  });
  api.post('/me/push/off', auth(), async (req, res) => {
    // With an endpoint, only that device. Without one (an older page), all of them.
    const all = await store.find('pushsubs', { userId: req.user.id }), one = typeof req.body?.endpoint === 'string' ? sha256(req.body.endpoint) : null;
    const gone = all.filter((d) => !one || d.id === one);
    for (const d of gone) await store.del('pushsubs', d.id);
    const u = await editUser(req.user.id, (v) => { v.notify = { ...(v.notify || {}), push: gone.length < all.length }; });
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
  const otherSection = (req) => (req.scope.sections && req.body?.section && !req.scope.sections.includes(asText(req.body.section)) && req.scope.basis === 'sections' ? bad('Pick one of your sections.') : null);
  staffRoute('post', '/class/announce', { action: 'announce', deny: otherSection }, async (req, res) => {
    const text = str(req.body?.text, 280); if (text.length < 5) throw bad('Write a little more.');
    const section = req.body?.section ? asText(req.body.section) : null;
    const mine = taSections(req.user), byGroup = req.scope.basis === 'groups';
    if (byGroup ? !req.scope.userIds.size : mine && (!section || !mine.includes(section))) throw bad(byGroup ? 'You have no students yet.' : 'Pick one of your sections.');
    // sendId: the page's id for this message. If the answer was lost and the page sends it again, nobody hears twice.
    const sendId = str(req.body?.sendId, 60), key = sendId ? sha256(`${req.user.id}:${sendId}`).slice(0, 24) : null;
    const out = await withLock('announce:' + req.user.id, async () => {
      const log = key && await store.get('nudgelog', 'send:' + key);
      if (log?.done) return { sent: log.sent, dup: true };
      if (!announceLimit.hit(req.user.id)) throw new HttpError(429, 'slow_down', 'Ten announcements an hour is the limit.');
      const entry = { userId: req.user.id, classId: req.user.classId, at: new Date().toISOString(), exp: Date.now() + 2 * DAY };
      if (key && !log) await store.put('nudgelog', 'send:' + key, { ...entry, done: false });
      const users = (await store.find('users', { classId: req.user.classId })).filter((u) => u.role === 'student' && !u.disabled && req.scope.has(u.id) && (!section || u.section === section));
      const { pushing } = await notes.broadcast(users, 'announce', 'announce', { from: req.user.name, text, about: req.user.id }, { view: 'home' }, { key, retry: !!log });
      if (key) await store.put('nudgelog', 'send:' + key, { ...entry, done: true, sent: users.length });
      later(pushing());
      return { sent: users.length };
    });
    res.json(out);
  });
  // For Cloud Scheduler (or any cron): runs the reminder job once. Off unless CRON_TOKEN is set.
  app.post('/api/c/cron/nudges', async (req, res) => {
    if (!env.CRON_TOKEN || req.get('x-cron-token') !== env.CRON_TOKEN) return res.status(404).json({ error: 'not_found', message: 'No such API route.' });
    await sweep(); // on a server that sleeps, the hourly cleanup above never gets its turn
    res.json({ sent: await remind() });
  });

  // ---------- problem reports during testing ----------
  const reportLimit = rateLimiter({ max: 20, windowMs: 60 * 60_000 });
  api.post('/report', auth(), async (req, res) => {
    if (!reportLimit.hit(req.user.id)) throw new HttpError(429, 'slow_down', 'Thanks, we have your reports. Try again later.');
    const text = str(req.body.text, 2000); if (text.length < 5) throw bad('Tell us a little more.');
    await whileActive(req.user.id, () => store.put('reports', newId('rep'), { classId: req.user.classId, userId: req.user.id, name: req.user.name, role: req.user.role, view: str(req.body.view, 40), ua: str(req.get('user-agent'), 160), text, at: new Date().toISOString(), done: false }));
    dropSnap(req.user.classId);
    res.status(201).json({ ok: true });
  });
  // A TA can close their own report or one from a student they can see.
  staffRoute('post', '/reports/:id/done', { action: 'close report', own: true, missing: 'No such report.', student: async (req) => { const r = await store.get('reports', req.params.id); return r && r.classId === req.user.classId ? r.userId : null; } }, async (req, res) => {
    const r = await store.get('reports', req.params.id);
    if (!r || r.classId !== req.user.classId) throw new HttpError(404, 'not_found', 'No such report.');
    r.done = true; r.doneBy = req.user.name;
    await store.put('reports', r.id, r);
    dropSnap(r.classId);
    res.json({ ok: true });
  });

  // ---------- staff ----------
  // Staff pages share one snapshot per class for up to 60 seconds, so ten TAs refreshing don't
  // multiply database reads. Any grading action clears it.
  // dropSnap(classId) goes AFTER the write. It also starts a new generation, so a build that read the old
  // records and finishes later is not kept. People who ask while a build is running share it.
  // One student's answer or submission doesn't need a new build: patchSnap(classId, { progress } or { sub }) puts just
  // that row in, also AFTER the write. A build that is running gets it too, so nothing is missed.
  const generation = new Map();
  function perClass(build) {
    const cache = new Map(), running = new Map();
    return {
      drop: (cid) => cache.delete(cid),
      /** change(data) gives the new data, or null when the row can't be placed, and then everything is read again. */
      patch(cid, change) {
        const hit = cache.get(cid), now = running.get(cid);
        if (now) now.changes.push(change);
        if (!hit) return;
        const data = change(hit.data);
        if (data) hit.data = data; else dropSnap(cid);
      },
      async get(cid) {
        const hit = cache.get(cid);
        if (hit && Date.now() - hit.at < 60_000) return hit.data;
        const gen = generation.get(cid) || 0, now = running.get(cid);
        if (now && now.gen === gen) return now.promise;
        const mine = { gen, promise: null, changes: [] };
        mine.promise = (async () => {
          try {
            let data = await build(cid), whole = true;
            for (const change of mine.changes) { const next = change(data); if (next) data = next; else whole = false; }
            if (whole && (generation.get(cid) || 0) === gen) cache.set(cid, { at: Date.now(), data });
            return data;
          } finally { if (running.get(cid) === mine) running.delete(cid); }
        })();
        running.set(cid, mine);
        return mine.promise;
      },
    };
  }
  const snaps = perClass(buildSnapshot);
  const dropSnap = (cid) => { generation.set(cid, (generation.get(cid) || 0) + 1); snaps.drop(cid); dropSizes(cid); };
  const patchSnap = (cid, { progress, sub }) => snaps.patch(cid, (data) => (sub ? data.rows.withSub(data, sub) : data.rows.withProgress(data, progress)));
  // ?view=lite leaves out the submission list (the staff pages page through it with /class/queue).
  staffRoute('get', '/class/snapshot', { action: 'class list' }, async (req, res) => { const snap = await snapshot(req.user); await sendJson(req, res, req.query.view === 'lite' ? liteSnapshot(snap) : snap); });
  // The grading queue, a page at a time: ?section=&week=&status=all|todo|faculty|released|appeal&q=&ta=&sort=conf|date|name&limit=&cursor=
  staffRoute('get', '/class/queue', { action: 'grading queue' }, async (req, res) => await sendJson(req, res, queuePage(await snapshot(req.user), queueFilters(req.query))));
  // Large JSON goes out gzipped when the browser accepts it (staff lists at the end of term are megabytes raw).
  async function sendJson(req, res, obj) {
    const body = Buffer.from(JSON.stringify(obj));
    if (body.length < 8192 || !wantsGzip(req)) return res.type('json').send(body);
    const gz = await new Promise((ok, fail) => zlib.gzip(body, { level: 5 }, (e, b) => (e ? fail(e) : ok(b))));
    res.type('json').vary('Accept-Encoding').set('Content-Encoding', 'gzip').send(gz);
  }
  // A TA's reach is explicit: all sections, or the sections the professor ticked (none ticked = no students).
  // TAs made before this setting existed keep the class-wide reach they had (no allSections field, no sections).
  // With TA groups on, sections decide nothing, so these answer "none" for a TA. New code asks req.scope.has(userId).
  const taSections = (user) => (user.role !== 'ta' ? null : user.scope ? user.scope.sections : taAll(user) ? null : (user.sections || []));
  const inMySections = (user, section) => { const secs = taSections(user); return !secs || secs.includes(section || null); };
  /** The class as one staff member may see it, by who is in their scope now. */
  async function snapshot(user) {
    const all = await snaps.get(user.classId);
    const scope = user.scope || await scopeFor(user);
    const blind = await ctx.blindFor(user), hide = (list) => (blind.size ? list.map((s) => (blind.sub(s) ? blindView(s) : s)) : list);
    if (user.role === 'faculty') return blind.size ? { ...all, subs: hide(all.subs), secondMarks: blind.size } : all;
    const { joinCode, joinOpen, ...cls } = all.class, base = { ...all, class: cls }; // the class code is for faculty
    // The reports a TA sees are the ones they may close (/reports/:id/done): their own and their students'. Password help
    // for staff is faculty business. With groups on, faculty send the
    // reset links, because a TA holding one could sign in as the student.
    const reports = base.reports.filter((r) => r.userId === user.id || (r.role === 'student' && scope.has(r.userId)));
    const resets = scope.basis === 'groups' ? [] : base.resets.filter((r) => r.role === 'student' && scope.has(r.userId));
    const mine = (list, id) => (scope.all ? list : list.filter((x) => scope.has(x[id])));
    return { ...base, reports, resets, students: mine(base.students, 'id'), subs: hide(mine(base.subs, 'userId')), ...(blind.size ? { secondMarks: blind.size } : {}), prompts: mine(base.prompts, 'userId'), ...(scope.basis === 'groups' ? { groups: scope.groups } : {}) };
  }
  async function buildSnapshot(cid) {
    const cls = await store.get('classes', cid), named = !settingsOf(cls).serverMarking; // no named prompts with server marking, so they are not read
    const [users, stats, prompts, subs, resets, reports] = await Promise.all([
      store.find('users', { classId: cid }), store.find('stats', { classId: cid }), named ? store.find('prompts', { classId: cid }, { newest: 2000 }) : [],
      store.find('subs', { classId: cid }), store.find('resetreq', { classId: cid }), store.find('reports', { classId: cid }, { newest: 200 }),
    ]);
    const now = weekOf(cls);
    const P = cls.participation || PART_DEFAULT;
    const statOf = new Map(stats.map((x) => [x.userId, x]));
    const progressOf = new Map(named ? [] : (await store.find('progress', { classId: cid })).map((x) => [x.userId, x]));
    // With TA groups on, each student and submission carries its group, so faculty can filter by TA.
    const owned = settingsOf(cls).groups ? await store.find('tagroups', { classId: cid }) : null;
    const groupOf = new Map(owned ? (await store.find('tamembers', { classId: cid })).filter((m) => m.active && m.userId).map((m) => [m.userId, m.groupId]) : []);
    const pupils = users.filter((u) => u.role === 'student'), place = new Map(pupils.map((u, i) => [u.id, i]));
    const studentRow = (u, progress) => {
      const st = (named ? statOf.get(u.id) : withPractice(statOf.get(u.id), progress, cls.markedFrom)) || { weeks: {}, tutorQ: 0, quiz: {}, lastTs: null };
      const weeks = Array.from({ length: now }, (_, i) => Math.min(4, (st.weeks[i + 1] || []).length));
      const last = [st.lastTs, u.lastSeen, u.createdAt].filter(Boolean).sort().pop();
      return {
        id: u.id, name: u.name, email: u.email, section: u.section || null, ...(owned ? { groupId: groupOf.get(u.id) || null } : {}), disabled: !!u.disabled, createdAt: u.createdAt, lastSeen: u.lastSeen || null,
        weeks, lastActive: Math.floor((Date.now() - Date.parse(last)) / DAY), quiz: st.quiz || {}, // how often someone asks the tutor is left out: it is theirs
        part: (() => { const p = participation(st, now, P, settingsOf(cls).firstWeek); return { weeks: p.weeks.map((x) => x.pts), readMin: p.weeks.map((x) => x.readMin), total: p.total, max: p.max }; })(),
      };
    };
    const students = pupils.map((u) => studentRow(u, progressOf.get(u.id)));
    const staffList = users.filter((u) => u.role !== 'student').map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, sections: u.sections || [], allSections: taAll(u, cls), ...(owned ? { groupIds: owned.filter((g) => g.ownerTaId === u.id).map((g) => g.id) } : {}), disabled: !!u.disabled }));
    const sectionOf = new Map(users.map((u) => [u.id, u.section || null]));
    const subRow = (s) => {
      const slim = s.status === 'released' && !(s.appeal && !s.appeal.done);
      // The full lab case is fetched with the submission; the snapshot carries only its check totals.
      const { case: _case, history: _h, ...rest } = s;
      return { ...rest, text: slim ? null : s.text, textLen: (s.text || '').length, section: sectionOf.get(s.userId) || s.section || null, ...(owned ? { groupId: groupOf.get(s.userId) || null } : {}), rubric: rubricFor(s), checks: s.checks ? { objective: s.checks.objective, flags: s.checks.flags, error: s.checks.error } : null };
    };
    const data = {
      class: publicClass(cls, true, true), oldOrder: subs.some((s) => oldTitle(s)), students, staff: staffList,
      // Prompt text is trimmed and graded work leaves out its text (fetched on demand), so the staff
      // page stays small at the end of term: 600 students x 14 weeks of work would otherwise be 20+ MB.
      // A class with server marking has no named prompts at all, including any saved before it changed.
      prompts: prompts.map((p) => (p.text && p.text.length > 1500 ? { ...p, text: p.text.slice(0, 1500) + '…' } : p)),
      subs: subs.map(subRow),
      resets: resets.map(({ userId, name, email, section, role, at }) => ({ userId, name, email, section, role, at })),
      reports: reports.filter((r) => !r.done).reverse(),
    };
    // For patchSnap: the same row makers, so a changed row is the row a new build would give. Not enumerable, so it is
    // never sent, and never copied into what a TA gets. A row is only replaced by the same or a newer version.
    const keep = (d) => Object.defineProperty(d, 'rows', { value: {
      withProgress(d0, p) {
        const i = place.get(p.userId); if (i === undefined || named) return null;
        if ((progressOf.get(p.userId)?.seq || 0) > (p.seq || 0)) return d0;
        progressOf.set(p.userId, p);
        const list = d0.students.slice(); list[i] = studentRow(pupils[i], p);
        return keep({ ...d0, students: list });
      },
      withSub(d0, s) {
        if (!place.has(s.userId)) return null;
        const i = d0.subs.findIndex((x) => x.id === s.id), list = d0.subs.slice();
        if (i >= 0 && (list[i].rev || 0) > (s.rev || 0)) return d0;
        if (i >= 0) list[i] = subRow(s); else list.push(subRow(s));
        return keep({ ...d0, subs: list, oldOrder: d0.oldOrder || !!oldTitle(s) });
      },
    } });
    return keep(data);
  }
  // With TA groups on, a TA holding a student's reset link could sign in as that student, so only faculty get one.
  const groupsRule = (msg) => (req) => (req.scope.basis === 'groups' ? new HttpError(403, 'faculty_only', msg) : null);
  staffRoute('post', '/students/:uid/reset-link', { action: 'reset link', deny: groupsRule('Your instructor sends reset links in this class. Ask them to send one to this student.') }, async (req, res) => {
    const s = req.student;
    if (s.disabled) throw bad('This account is turned off. Turn it on first.');
    const link = await makeLink(req, 'reset', { userId: s.id }, 48);
    await store.del('resetreq', s.id);
    dropSnap(s.classId);
    res.json({ link, expiresInHours: 48 });
  });
  staffRoute('post', '/students/:uid/active', { action: 'account on or off', roles: ['faculty'] }, async (req, res) => {
    const s = req.student;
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
  staffRoute('post', '/students/:uid/section', { action: 'change section', own: true, deny: groupsRule('Your instructor changes sections in this class.'), check: (req) => (req.user.role === 'faculty' ? null
    : req.student.role !== 'student' ? new HttpError(403, 'forbidden', 'Only faculty assign TAs.')
    : inMySections(req.user, asText(req.body.section)) ? null : new HttpError(403, 'forbidden', 'Only faculty can move students outside your sections.')) }, async (req, res) => {
    const s = req.student, c = req.cls;
    const secs = c.sections && c.sections.length ? c.sections : ['001'];
    if (s.role === 'student') {
      const to = asText(req.body.section);
      if (!secs.includes(to)) throw bad('Unknown section.');
      Object.assign(s, await editUser(s.id, (v) => { if (v.section !== to) delete v.dgroup; v.section = to; }));
    } else {
      const all = req.body.all === true;
      const next = all ? [] : (Array.isArray(req.body.sections) ? req.body.sections : []).map(String).filter((x) => secs.includes(x));
      const was = JSON.stringify([taAll(s), s.sections || []]);
      Object.assign(s, await editUser(s.id, (v) => { v.sections = next; v.allSections = all; }));
      // Reset links a TA made for their old sections stop working when their sections change.
      if (was !== JSON.stringify([all, next])) await revokeLinks(s.classId, (t) => t.kind === 'reset' && t.by === s.id);
    }
    // Under each submission's lock and from a fresh copy, so a grade being saved now is not undone.
    if (s.role === 'student') for (const { id } of await store.find('subs', { userId: s.id })) {
      await withLock('sub:' + id, async () => {
        const sub = await store.get('subs', id);
        if (!sub || sub.section === s.section) return;
        sub.section = s.section; sub.rev = (sub.rev || 0) + 1;
        await store.put('subs', id, sub);
      });
    }
    dropSnap(s.classId);
    res.json({ ok: true });
  });
  staffRoute('post', '/students/:uid/delete', { action: 'delete account', roles: ['faculty'] }, async (req, res) => {
    const s = req.student;
    if (s.id === req.user.id) throw bad("You can't delete your own account here.");
    if (asText(req.body.confirm) !== s.email) throw bad('Type the email address to confirm.');
    const { removed, failed } = await eraseUser(s);
    // The audit record says a deletion happened, by whom and when, without keeping who was deleted.
    await store.put('audit', newId('aud'), { classId: s.classId, action: failed.length ? 'account deletion incomplete' : 'account deleted', role: s.role, section: s.section || null, by: req.user.id, byName: req.user.name, at: new Date().toISOString(), removed, ...(failed.length ? { failed } : {}) });
    dropSnap(s.classId);
    if (failed.length) return res.status(500).json({ error: 'incomplete', message: `The account is turned off and its records are deleted, but one part did not finish (${failed.join(', ')}). Delete it again to finish.`, removed, failed });
    res.json({ ok: true, removed });
  });
  /** Removes one person from every collection (collections.js says how). Returns counts per collection. */
  async function eraseUser(s) {
    // Off first: signed-in devices stop here, and saves already under way finish before the records are read.
    await editUser(s.id, (v) => { v.disabled = true; });
    await Promise.allSettled([...(writing.get(s.id) || [])]);
    const failed = [], counts = {};
    for (const [i, hook] of onErase.entries()) {
      try { for (const [coll, n] of Object.entries((await hook(s)) || {})) counts[coll] = (counts[coll] || 0) + n; } catch (e) { const name = hook.part || hook.name || `part ${i + 1}`; logger.error('erase hook', name, e?.message || e); failed.push(name); }
    }
    const removed = await eraseRecords(store, s); // skips what eraseRoster covers
    for (const [coll, n] of Object.entries(counts)) removed[coll] = (removed[coll] || 0) + n;
    // The roster row links the person to other lists, so it stays until every hook above has finished.
    if (!failed.length) try { await ctx.eraseRoster(s); } catch (e) { logger.error('erase roster', e?.message || e); failed.push('roster'); } // roster row, group place, account links and group history (roster.js)
    // If a feature could not let go of this person, the account stays (turned off) so the deletion can be run again.
    if (!failed.length) {
      await releaseEmail(s.email, s.id);
      await withLock('user:' + s.id, () => store.del('users', s.id));
    }
    return { removed, failed };
  }
  const onErase = []; // feature modules add async (user) => ({ collection: count }), or nothing to count. Also ctx.eraseHooks.
  staffRoute('get', '/class/export.json', { action: 'export class records', roles: ['faculty'] }, async (req, res) => {
    const cid = req.user.classId;
    // A copy of the class's records for keeping or research. It is not a backup: it can't be restored and has
    // no passwords. Back up the database itself (see BACKEND.md).
    const head = { exportedAt: new Date().toISOString(), class: await store.get('classes', cid) };
    const all = visibleIn(head.class), blind = await ctx.blindFor(req.user);
    // A piece waiting for this person's own second mark goes into their copy without the first one.
    const hide = (coll, d) => (coll === 'subs' && blind.sub(d) ? blindView(d) : coll === 'doublemarks' && blind.piece(d) ? { ...d, first: null, blind: SECOND_MARKER } : d);
    const seen = blind.size ? { ...all, view: (coll, d) => { const v = all.view(coll, d); return v && hide(coll, v); } } : all;
    res.type('json').set('Content-Disposition', `attachment; filename="cai3801-class-data-${today()}.json"`);
    try { await streamClassExport(res, store, cid, head, seen); }
    catch (e) { logger.error('class export', e?.message || e); res.destroy(); } // a cut-off download shows as failed, not as a short file
  });
  staffRoute('post', '/class/ta-invite', { action: 'invite TA', roles: ['faculty'], kind: 'class' }, async (req, res) => {
    const c = await classOf(req.user), secs = c.sections && c.sections.length ? c.sections : ['001'];
    const all = req.body?.all === true;
    const chosen = all ? [] : (Array.isArray(req.body?.sections) ? req.body.sections : []).map(String).filter((x) => secs.includes(x));
    if (!all && !chosen.length) throw bad('Choose the TA\'s sections, or All sections.');
    res.json({ link: await makeLink(req, 'ta-invite', { sections: chosen, all }, 7 * 24), expiresInHours: 168 });
  });
  // Pending TA invites (unused, not expired), so the professor can see and cancel them.
  staffRoute('get', '/class/ta-invites', { action: 'TA invites', roles: ['faculty'], kind: 'class' }, async (req, res) => {
    const now = Date.now();
    const list = (await store.find('tokens', { classId: req.user.classId })).filter((t) => t.kind === 'ta-invite' && !t.used && t.exp > now)
      .map((t) => ({ id: t.id.slice(0, 12), at: t.at || null, expires: new Date(t.exp).toISOString(), all: t.all === true, sections: t.sections || [] }));
    res.json({ invites: list });
  });
  staffRoute('post', '/class/ta-invites/revoke', { action: 'cancel TA invite', roles: ['faculty'], kind: 'class' }, async (req, res) => {
    const id = str(req.body?.id, 12);
    if (id.length < 12) throw bad('Unknown invite.');
    await revokeLinks(req.user.classId, (t) => t.kind === 'ta-invite' && t.id.startsWith(id));
    res.json({ ok: true });
  });
  staffRoute('post', '/class/settings', { action: 'class settings', roles: ['faculty'], kind: 'class' }, async (req, res) => {
    const termStart = dateField(req.body.termStart, 'The first day of week 1'), breakStart = dateField(req.body.breakStart, 'The week with no classes');
    // Credit students have now stays when dates move, earlier or later (ctx.keepCredit), and work the new dates bring in time is credited.
    const dates = Boolean(termStart) || typeof req.body.breakStart === 'string' || req.body.dues !== undefined;
    if (dates) await ctx.keepCredit?.(req.cls);
    const c = await editClass(req.user.classId, (c) => {
      if (req.body.newCode) c.joinCode = newJoinCode();
      if (typeof req.body.joinOpen === 'boolean') c.joinOpen = req.body.joinOpen;
      if (Number.isInteger(req.body.aiDailyLimit)) c.aiDailyLimit = Math.max(0, Math.min(1000, req.body.aiDailyLimit));
      if (termStart) c.termStart = termStart;
      if (typeof req.body.breakStart === 'string') c.breakStart = breakStart;
      if (req.body.name) c.name = oneLine(req.body.name, 120) || c.name;
      if (req.body.sections !== undefined) { const secs = cleanSections(req.body.sections); if (!secs) throw bad('Add at least one section.'); c.sections = secs; }
      // Due dates are optional, one per week. A week without one is due on its last day. Only a date that changes is
      // checked, so one that was stored before this rule doesn't stop other changes.
      if (req.body.dues !== undefined) {
        // dueWeeks: only these weeks changed, so a week saved in another tab stays.
        const was = c.dues || {}, only = Array.isArray(req.body.dueWeeks) ? req.body.dueWeeks.map(String) : null, sent = cleanDues(req.body.dues);
        c.dues = only ? { ...Object.fromEntries(Object.entries(was).filter(([w]) => !only.includes(w))), ...Object.fromEntries(Object.entries(sent).filter(([w]) => only.includes(w))) } : sent;
        for (const w of Object.keys(c.dues)) if (c.dues[w] !== was[w]) { const p = dueProblem(c, +w); if (p) throw bad(p); }
      }
      if (req.body.participation !== undefined) c.participation = cleanParticipation(req.body.participation, c.participation || PART_DEFAULT);
    });
    const credited = dates ? await ctx.keepCredit?.(c) || [] : [];
    dropSnap(c.id);
    res.json({ class: publicClass(c, true, req.user.role === 'faculty'), credited }); // credited: [{ week, n }], students the new dates gave credit
  });

  // Ends all open work before a class moves to Canvas. Faculty send the number they were shown, so work that arrived since is not closed unseen.
  staffRoute('post', '/class/submissions/close', { action: 'close open submissions', roles: ['faculty'] }, async (req, res) => {
    const cid = req.user.classId, open = (await store.find('subs', { classId: cid })).filter(isOpen);
    if (req.body?.count !== open.length) throw new HttpError(409, 'changed', `${open.length} ${open.length === 1 ? 'submission is' : 'submissions are'} open now. Check the number and try again.`);
    let closed = 0;
    for (const { id } of open) await withLock('sub:' + id, async () => {
      const s = await store.get('subs', id);
      if (!s || !isOpen(s)) return;
      if (s.appeal && !s.appeal.done) s.appeal = { ...s.appeal, done: true, reply: s.appeal.reply || 'Closed because the class moved to Canvas. Ask your instructor there.' };
      if (s.status !== 'released') s.status = 'closed';
      record(req, s, 'closed: the class moved to Canvas');
      await store.put('subs', s.id, s); closed += 1;
    });
    dropSnap(cid);
    res.json({ ok: true, closed });
  });

  // Class features: what the class uses and where AI comes from (settings.js has the list). Only the settings
  // sent here change. Each route checks its own setting, so turning one off closes the route as well.
  staffRoute('post', '/class/features', { action: 'class features', roles: ['faculty'], kind: 'class' }, async (req, res) => {
    const next = cleanSettings(req.body);
    if (!Object.keys(next).length) throw bad('Nothing to change. Check the setting and its value.');
    // Changing who TAs can see has checks of its own (groups.js). They pass first, or none of these settings is saved.
    const { groups, ...rest } = next, turn = groups !== undefined && groups !== settingsOf(req.cls).groups;
    // A class with open work can't move to Canvas: nobody could finish that work.
    const openWork = async (x) => {
      if (next.gradebook !== 'canvas' || settingsOf(x).gradebook === 'canvas') return;
      const n = (await store.find('subs', { classId: x.id })).filter(isOpen).length;
      if (n) throw new HttpError(409, 'open_work', `${n} ${n === 1 ? 'submission is' : 'submissions are'} still open here. Release or close ${n === 1 ? 'it' : 'them'} first, then switch to Canvas.`);
    };
    await openWork(req.cls);
    // From this week practice points come from marked answers. Points for practice before it stay (withPractice in credit.js).
    if (next.serverMarking && !settingsOf(req.cls).serverMarking) await editClass(req.user.classId, async (x) => { await openWork(x); x.markedFrom = weekOf(x); });
    const c = turn ? await ctx.switchGroups(req, next) : await editClass(req.user.classId, async (x) => { await openWork(x); x.features = { ...(x.features || {}), ...rest }; });
    if (next.firstWeek !== undefined) await ctx.keepCredit?.(c); // weeks that count from now on are credited from what is already done
    dropSnap(c.id);
    res.json({ settings: settingsOf(c), class: publicClass(c, true, true) });
  });

  // What each activity allows (AI use, attempts, points, prompt limit, steps and an answer check).
  staffRoute('post', '/class/activities', { action: 'activity settings', roles: ['faculty'], kind: 'class' }, async (req, res) => {
    for (const [k, a] of Object.entries(req.body?.acts && typeof req.body.acts === 'object' ? req.body.acts : {})) if (a?.canvasUrl && !canvasUrlOk(a.canvasUrl)) throw bad(`The Canvas link for week ${parseInt(k.slice(1), 10) || '?'} must start with https:// and be a Canvas address.`);
    const sent = cleanActivities(req.body?.acts), only = Array.isArray(req.body?.only) ? new Set(req.body.only.map(String)) : null;
    // only: the activities this save is about. The rest stay as they are now, also when another tab just saved them.
    const merged = (have) => (only ? { ...Object.fromEntries(Object.entries(have || {}).filter(([k]) => !only.has(k))), ...Object.fromEntries(Object.entries(sent).filter(([k]) => only.has(k))) } : sent);
    const acts = merged(req.cls.acts);
    if (JSON.stringify(acts).length > 60_000) throw new HttpError(413, 'too_big', 'Too many settings.');
    if (JSON.stringify(acts) !== JSON.stringify(req.cls.acts || {})) await ctx.keepCredit?.(req.cls); // a new quick check must not take credit away
    const c = await editClass(req.user.classId, (x) => { x.acts = merged(x.acts); });
    dropSnap(c.id);
    res.json({ class: publicClass(c, true, req.user.role === 'faculty') });
  });

  // grading
  async function subInClass(req) {
    const s = await store.get('subs', req.params.id);
    if (!s || s.classId !== req.user.classId || !req.scope.has(s.userId)) throw new HttpError(404, 'not_found', 'No such submission.');
    return s;
  }
  // Whose submission it is, for the access rule and the log.
  const subOf = { missing: 'No such submission.', student: async (req) => { const s = await store.get('subs', req.params.id); return s && s.classId === req.user.classId ? s.userId : null; } };
  // rev: the submission's revision when the grader opened it. If it changed since (the student resubmitted,
  // or another grader acted), the action is refused so it can't replace the newer state.
  const fresh = (req, s) => {
    const r = req.body?.rev;
    if (Number.isInteger(r) && r !== (s.rev || 0)) throw new HttpError(409, 'changed', 'This submission changed since you opened it. Reload it and check again.');
  };
  const record = (req, s, action) => { s.rev = (s.rev || 0) + 1; s.history = [...(s.history || []), { at: new Date().toISOString(), by: req.user.id, name: req.user.name, role: req.user.role, action, status: s.status }].slice(-40); };
  // A second marker who graded, signed off or answered a review here would see or change the first mark before giving theirs.
  const notSecond = async (req, s) => { if ((await ctx.blindFor(req.user)).sub(s)) throw new HttpError(409, 'second_marker', `${SECOND_MARKER}. Save your mark in Term evidence first.`); };
  const onSub = (fn) => async (req, res) => { await refuseInCanvasMode(req.user); const out = await withLock('sub:' + req.params.id, async () => { const s = await subInClass(req); await notSecond(req, s); const r = await fn(req, s); patchSnap(s.classId, { sub: s }); return r; }); res.json(out); };
  staffRoute('get', '/subs/:id', { action: 'open submission', ...subOf }, async (req, res) => {
    const s = await subInClass(req), sub = { ...s, rubric: rubricFor(s) };
    res.json({ sub: (await ctx.blindFor(req.user)).sub(s) ? blindView(sub) : sub });
  });
  // Once work is sent to faculty or released, only faculty can change it. Flags never clear.
  const mayGrade = async (req) => { const s = await store.get('subs', req.params.id); try { await notSecond(req, s); taMayGrade(req, s); return null; } catch (e) { return e; } }; // so the log says refused
  const taMayGrade = (req, s) => {
    if (req.user.role === 'faculty') return;
    if (s.status === 'faculty') throw new HttpError(409, 'with_faculty', 'This work is waiting for the instructor. Only they can change it now.');
    if (s.status === 'released') throw new HttpError(409, 'released', 'This grade is already released. Ask the instructor to change it.');
  };
  // The model can take a minute, so it is asked before the submission is locked. If the work changed meanwhile, the
  // answer is about the older version and is not saved.
  staffRoute('post', '/subs/:id/ai', { action: 'AI first pass', ...subOf, check: mayGrade }, async (req, res) => {
    await refuseInCanvasMode(req.user);
    const opened = await subInClass(req); // mayGrade has already refused a second marker
    if (!firstPassOpen(await classOf(req.user))) throw new HttpError(403, 'ai_grading_off', 'This class does not use AI on student work.');
    // Student work never goes through someone's personal AI account, so a result made in the browser is not taken.
    if (req.body?.json) throw new HttpError(403, 'own_key', 'Your own AI key can\'t be used on student work.');
    taMayGrade(req, opened); fresh(req, opened);
    const rubric = rubricFor(opened);
    let json;
    if (ctx.aiMissing.length) throw new HttpError(503, 'no_ai', 'This server has no AI. Score this one yourself.');
    ctx.aiTurn(req.user);// before the text is read, like every other AI request (ai-gateway.js)
    // The person reading it matters more than a draft score, and the text stays on this server.
    if (SAFETY.needsHelp(opened.text)) throw new HttpError(409, 'read_first', 'This work has words that can mean someone is in danger, so the AI did not get it. Please read it yourself now.');
    // Inside the same limits as every other AI request, and without the student's name (ai-gateway.js).
    try {
      const by = await store.get('users', opened.userId);
      json = (await ctx.aiRun({ user: req.user, cls: await classOf(req.user), task: 'firstpass', turn: true, messages: [{ role: 'user', content: firstPassPrompt(rubric, scrub(opened.text, by || {})) }], json: true, maxTokens: 4000, slow: true, allowed: async () => firstPassOpen(await classOf(req.user)) })).json;
    } catch (err) {
      if (['ai_limit', 'slow_down', 'ai_budget'].includes(err?.code)) throw err;
      throw new HttpError(502, 'ai_error', 'The AI did not answer. Score this one yourself, or try again.');
    }
    // An answer with no usable score would otherwise show up as a row of made-up threes. A flag on its own is kept:
    // flagged work goes to faculty.
    const scored = (Array.isArray(json?.criteria) ? json.criteria : []).some((x) => x && x.score != null && x.score !== '' && Number.isFinite(+x.score) && rubric.some((c) => c.id === x.id));
    if (!scored && !str(json?.flag, 160)) throw new HttpError(502, 'ai_error', 'The AI answer had no scores for this rubric. Try again.');
    const out = await withLock('sub:' + opened.id, async () => {
      await refuseInCanvasMode(req.user); // again here, in case faculty switched while the model answered
      const s = await subInClass(req);
      if ((s.rev || 0) !== (opened.rev || 0)) throw new HttpError(409, 'changed', 'This submission changed since you opened it. Reload it and check again.');
      const before = s.ai?.flags || [];
      s.ai = cleanFirstPass(rubric, json, s.text);
      s.ai.flags = [...new Set([...before, ...s.ai.flags])];
      s.ai.by = 'server';
      s.status = 'ai_suggested'; record(req, s, 'AI first pass');
      await store.put('subs', s.id, s);
      patchSnap(s.classId, { sub: s });
      return { sub: { ...s, rubric } };
    });
    res.json(out);
  });
  staffRoute('post', '/subs/:id/review', { action: 'grade', ...subOf, check: mayGrade }, onSub(async (req, s) => {
    taMayGrade(req, s); fresh(req, s);
    const rubric = rubricFor(s);
    const scores = {};
    for (const c of rubric) {
      const given = req.body?.scores?.[c.id], v = given == null || given === '' ? NaN : Number(given);
      const lo = c.min ?? 1;
      if (c.scale === 'met' && v !== 0 && v !== 1) throw bad(`Choose met or not met for ${c.name}.`);
      if (!Number.isInteger(v) || v < lo || v > c.max) throw bad(`Score for ${c.name} must be ${lo} to ${c.max}.`);
      scores[c.id] = v;
    }
    const comment = str(req.body.comment, 5000);
    if (comment.length < 10) throw bad('Add feedback for the student.');
    s.ta = scores; s.comment = comment; s.reviewedBy = req.user.name; s.reviewedAt = new Date().toISOString(); s.acceptedAI = !!req.body.acceptedAI;
    const lowConf = (s.ai?.crit || []).some((c) => c.conf < 0.6);
    // On met or not met rows the largest gap is 1, so two rows that differ count as one big gap.
    const off = (s.ai?.crit || []).map((c) => Math.abs((scores[c.id] ?? c.ai) - c.ai)), met = rubric.every((c) => c.scale === 'met');
    const gap = met ? off.filter(Boolean).length >= 2 : off.some((d) => d >= 2);
    const flagged = (s.ai?.flags?.length || 0) > 0 || !!graderInjection(s.text);
    const idFlag = (s.checks?.identity?.length || 0) > 0;
    const why = req.user.role === 'faculty' ? null : (idFlag ? 'lab case may not be this student\'s' : flagged ? 'flagged' : lowConf ? 'low AI confidence' : gap ? (met ? 'TA and AI differ on 2 or more rows' : 'TA and AI differ by 2+') : null);
    s.status = why ? 'faculty' : 'released'; s.why = why; if (!why) s.releasedAt = new Date().toISOString();
    s.rubricId = rubric.map((c) => c.id + ':' + c.name).join('|');
    record(req, s, why ? 'sent to faculty: ' + why : 'reviewed and released');
    await store.put('subs', s.id, s);
    if (!why) await notes.event(await store.get('users', s.userId), 'grades', 'grades', { week: s.week }, { view: 'grades' });
    return { sub: { ...s, rubric } };
  }));
  staffRoute('post', '/subs/:id/signoff', { action: 'sign off', roles: ['faculty'], ...subOf }, onSub(async (req, s) => {
    fresh(req, s);
    if (!s.ta) throw bad('Score it first, then sign off.');
    // Already released (a second click, or two sign-offs sent together): nothing changes, no second notice.
    if (s.status === 'released') return { ok: true, rev: s.rev, already: true };
    s.status = 'released'; s.signedOffBy = req.user.name; s.releasedAt = new Date().toISOString(); record(req, s, 'signed off and released');
    await store.put('subs', s.id, s);
    await notes.event(await store.get('users', s.userId), 'grades', 'grades', { week: s.week }, { view: 'grades' });
    return { ok: true, rev: s.rev };
  }));
  staffRoute('post', '/subs/:id/appeal-done', { action: 'answer review request', roles: ['faculty'], ...subOf }, onSub(async (req, s) => {
    if (!s.appeal) throw bad('This work has no open review request.');
    s.appeal.done = true;
    if (req.body?.note) s.appeal.reply = str(req.body.note, 2000);
    record(req, s, 'review request answered');
    await store.put('subs', s.id, s);
    await notes.event(await store.get('users', s.userId), 'grades', 'review', { week: s.week }, { view: 'grades' });
    return { ok: true, rev: s.rev };
  }));
  api.get('/me/participation', auth('student'), async (req, res) => {
    const cls = await classOf(req.user);
    const P = cls.participation || PART_DEFAULT;
    let stats = await store.get('stats', req.user.id);
    if (settingsOf(cls).serverMarking) stats = withPractice(stats, await store.get('progress', req.user.id), cls.markedFrom);
    const mine = participation(stats, weekOf(cls), P, settingsOf(cls).firstWeek);
    res.json({ ...mine, rules: P, perWeek: partMax(P) });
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
    const out = await whileActive(req.user.id, () => withLock('check:' + id, async () => {
    const rec = (await store.get('checks', id)) || { userId: req.user.id, classId: req.user.classId, key, tries: 0, ok: false };
    if (rec.ok) return { ok: true, tries: rec.tries, left: Math.max(0, max - rec.tries) };
    if (rec.tries >= max) throw new HttpError(403, 'no_tries', `You have used all ${max} tries on this check. Ask your TA if you need another.`);
    rec.tries += 1; rec.ok = answerOK(str(req.body.answer, 200), chk.a, chk.tol); rec.at = new Date().toISOString();
    await store.put('checks', id, rec);
    return { ok: rec.ok, tries: rec.tries, left: Math.max(0, max - rec.tries) };
    }));
    res.json(out);
  });
 // ---------- small-group discussion & study pods (groups of up to 4 per section) ----------
  // Each section is split into 4-person Study Pods. Before submitting their weekly work, students
  // post their reflection + a compressed WIP screenshot to unlock podmates' work, reply/tag each
  // other, earn +25 Pod XP when >= 3 members check in, or post a "Ping Pod" help request.
  /** The accounts a person's group can come from: their own section, not the whole class. */
  const sectionMates = (u) => store.find('users', { classId: u.classId, ...(typeof u.section === 'string' ? { section: u.section } : {}) });
  // Every pod route is closed when the class doesn't use pods. Posts and earned Pod XP are kept.
  const podsOn = async (req, res, next) => { if (!settingsOf(await classOf(req.user)).pods) throw new HttpError(404, 'not_found', 'No such page.'); next(); };
  const podsOff = (req) => (settingsOf(req.cls).pods ? null : new HttpError(404, 'not_found', 'No such page.')); // the same rule for staff routes
  const DGROUP = 4, POD_MIN = 3, dLimit = rateLimiter({ max: 40, windowMs: 10 * 60_000 });
  const MAX_SCREENSHOT_CHARS = 240_000; // ~180 KB compressed JPEG/PNG/WebP data URL
  // Pod XP, the same amounts as shared/gamify.js POD_XP. Each event id is unique per reward, so a sum
  // never counts one reward twice. Practice XP only: it never counts toward a grade.
  const POD_XP = { 'pod-checkin-complete': 25, 'pod-ping-reply': 15, 'pod-ping-solved': 10 };
  const podXpOf = async (userId) => (await store.find('podevents', { userId })).reduce((s, e) => s + (POD_XP[e.kind] || 0), 0);
  const OPEN_PINGS = 2;
  const DEFAULT_PROMPT = 'In your own words: what was the most useful idea this week, and where could a business use it? Give one example.';
  const dWeek = (v) => { const w = asNumber(v); if (!Number.isInteger(w) || w < 1 || w > 20) throw bad('Unknown week.'); return w; };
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
      const classmates = await sectionMates(u);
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

  api.get('/me/discuss/:week', auth('student'), podsOn, async (req, res) => {
    const w = dWeek(req.params.week), cls = await classOf(req.user), group = await dGroupOf(req.user);
    const posts = await store.find('posts', { classId: req.user.classId, week: w, group });
    const checkins = posts.filter((p) => !p.replyTo && (p.kind || 'checkin') === 'checkin');
    const mine = posts.filter((p) => p.userId === req.user.id);
    const posted = checkins.some((p) => p.userId === req.user.id);
    const ssPosted = checkins.some((p) => p.userId === req.user.id && !!p.screenshot);
    const activeCheckinUsers = new Set(checkins.filter((p) => !!p.screenshot).map((p) => p.userId));
    const podMembers = (await sectionMates(req.user))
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

  api.post('/me/discuss/:week', auth('student'), podsOn, async (req, res) => {
    if (!dLimit.hit(req.user.id)) throw new HttpError(429, 'slow_down', 'Too many posts. Wait a few minutes.');
    const w = dWeek(req.params.week), group = await dGroupOf(req.user);
    const text = str(req.body?.text, 1200);
    const replyTo = req.body?.replyTo ? str(req.body.replyTo, 40) : null;
    const kind = req.body?.kind === 'ping' ? 'ping' : 'checkin';
    const tool = kind === 'ping' ? (str(req.body?.tool, 30) || 'Lab / Build') : null;
    const screenshot = cleanScreenshot(req.body?.screenshot);

    const posts = await store.find('posts', { classId: req.user.classId, week: w, group });
    const mine = posts.filter((p) => p.userId === req.user.id);

    if (replyTo) {
      const to = posts.find((p) => p.id === replyTo && !p.replyTo);
      if (!to) throw bad('That post is not in your Study Pod.');
      if (to.userId === req.user.id) throw bad('Reply to a podmate, not to yourself.');
      if (to.kind !== 'ping' && !mine.some((p) => !p.replyTo && (p.kind || 'checkin') === 'checkin')) {
        throw bad('Share your own draft first.');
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
    await whileActive(req.user.id, () => store.put('posts', p.id, p));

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
  api.post('/me/discuss/:week/tag', auth('student'), podsOn, async (req, res) => {
    const w = dWeek(req.params.week), group = await dGroupOf(req.user);
    const target = await store.get('posts', str(req.body?.postId, 40));
    if (!target || target.classId !== req.user.classId || target.group !== group || target.week !== w || target.replyTo) {
      throw bad('Post not found in your Study Pod.');
    }
    if (target.userId === req.user.id) throw bad('Tag a podmate’s screenshot, not your own.');
    const posts = await store.find('posts', { classId: req.user.classId, week: w, group });
    if (!posts.some((p) => p.userId === req.user.id && !p.replyTo && (p.kind || 'checkin') === 'checkin')) {
      throw bad('Share your own draft first.');
    }
    const allowed = new Set(['Looks solid', 'Check labels/fields', 'Same issue here']);
    const tag = str(req.body?.tag, 30);
    if (!allowed.has(tag)) throw bad('Choose one of the tags shown.');
    const tags = await withLock('post:' + target.id, async () => { // two podmates can tag the same post at once
      const now = await store.get('posts', target.id); if (!now) throw bad('Post not found in your Study Pod.');
      now.tags = [...(now.tags || []).filter((t) => t.userId !== req.user.id), { userId: req.user.id, name: req.user.name, tag, ts: new Date().toISOString() }];
      await store.put('posts', now.id, now);
      return now.tags;
    });
    res.json({ ok: true, tags });
  });

  // Mark a Ping Pod question solved (+10 bonus Helper XP) or escalate to TAs after 24 hours
  api.post('/me/discuss/:week/status', auth('student'), podsOn, async (req, res) => {
    const w = dWeek(req.params.week), group = await dGroupOf(req.user);
    const ping = await store.get('posts', str(req.body?.postId, 40));
    if (!ping || ping.classId !== req.user.classId || ping.group !== group || ping.week !== w || ping.kind !== 'ping') {
      throw bad('That question is not in your Study Pod.');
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
      if (ping.status !== 'open') throw bad(ping.status === 'solved' ? 'This question is already marked solved.' : 'Your TA already has this question.');
      if ((Date.now() - Date.parse(ping.ts)) / 3600_000 < 24) {
        throw bad('Give your Study Pod 24 hours to answer before you ask a TA.');
      }
      ping.status = 'escalated';
      ping.escalatedAt = new Date().toISOString();
    } else {
      throw bad('Unknown status action.');
    }
    await store.put('posts', ping.id, ping);
    res.json({ ok: true, post: postView(ping, req.user.id, true) });
  });

  const postOf = (find) => ({ student: async (req) => { const p = await store.get('posts', str(find(req), 40)); return p && p.classId === req.user.classId ? p.userId : null; } });
  staffRoute('get', '/class/discuss/:week', { action: 'discussion', deny: podsOff }, async (req, res) => {
    const w = dWeek(req.params.week), cls = await classOf(req.user);
    let posts = await store.find('posts', { classId: cls.id, week: w });
    if (!req.scope.all) posts = posts.filter((p) => req.scope.has(p.userId));
    // A post shows its author's section now, not the one they posted from.
    const now = new Map((await store.find('users', { classId: cls.id })).map((u) => [u.id, u.section || null]));
    posts = posts.map((p) => ({ ...p, section: now.has(p.userId) ? now.get(p.userId) : p.section }));
    const groups = {};
    // Screenshots are fetched one at a time when opened (a week of a full class is several MB of images).
    // Tags carry the names of podmates, who can be in another TA's group: those are only counted.
    const slim = (p) => { const tags = (p.tags || []).filter((t) => req.scope.has(t.userId)); return { ...postView(p, '', true), tags, hiddenTags: (p.tags || []).length - tags.length, screenshot: null, hasScreenshot: !!p.screenshot }; };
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

  staffRoute('get', '/class/discuss/shot/:id', { action: 'open screenshot', deny: podsOff, missing: 'No such screenshot.', ...postOf((req) => req.params.id) }, async (req, res) => {
    const p = await store.get('posts', str(req.params.id, 40));
    if (!p || p.classId !== req.user.classId || !p.screenshot) throw new HttpError(404, 'not_found', 'No such screenshot.');
    res.set('Cache-Control', 'private, max-age=600');
    res.json({ id: p.id, screenshot: p.screenshot });
  });

  staffRoute('post', '/class/discuss', { action: 'discussion question', deny: podsOff, roles: ['faculty'], kind: 'class' }, async (req, res) => {
    const w = dWeek(req.body?.week), prompt = str(req.body?.prompt, 600);
    const cls = await editClass(req.user.classId, (c) => { c.discuss = c.discuss || {}; if (prompt) c.discuss[w] = prompt; else delete c.discuss[w]; });
    dropSnap(cls.id);
    res.json({ week: w, prompt: dPrompt(cls, w) });
  });

  staffRoute('post', '/class/discuss/remove', { action: 'remove post', deny: podsOff, missing: 'Post not found.', ...postOf((req) => req.body?.id) }, async (req, res) => {
    const p = await store.get('posts', str(req.body?.id, 40));
    if (!p || p.classId !== req.user.classId) throw bad('Post not found.');
    const replies = p.replyTo ? [] : (await store.find('posts', { classId: p.classId, week: p.week, group: p.group })).filter((r) => r.replyTo === p.id);
    // removing a question removes its replies, so the TA must be allowed to remove each of them
    if (!req.scope.all && replies.some((r) => !req.scope.has(r.userId))) throw new HttpError(403, 'forbidden', "A reply here is from a student who isn't in your group. Ask your instructor to remove this question.");
    for (const r of replies) await store.del('posts', r.id);
    await store.del('posts', p.id);
    res.json({ ok: true });
  });
  api.get('/me/grades', auth('student'), async (req, res) => {
    const subs = await store.find('subs', { userId: req.user.id });
    res.json({ subs: subs.map(gradeView) });
  });
  const gradeView = (s) => ({
    key: s.key, week: s.week, title: oldTitle(s) || undefined, submittedAt: s.submittedAt, status: s.status === 'released' ? 'released' : 'pending', text: s.text,
    // what the student sees: received (nobody has looked yet), review (a person or the AI first pass has it), released, closed (the class moved to Canvas)
    stage: s.status === 'released' || s.status === 'closed' ? s.status : s.status === 'submitted' ? 'received' : 'review',
    ...(s.status === 'released' ? { scores: s.ta, comment: s.comment, rubric: rubricFor(s), reviewedBy: s.reviewedBy, releasedAt: s.releasedAt || s.reviewedAt || null,
      auto: /-lab$/.test(s.key) ? { pts: s.checks?.objective?.pts || 0, max: LAB_AUTO_MAX, items: (s.checks?.items || []).filter((i) => i.auto).map(({ label, pts, max, note }) => ({ label, pts, max, note })) } : null } : {}), appeal: s.appeal || null, pastAppeals: s.appeals || [],
  });

  // Canvas looks for its points row by this exact cell, spaces included.
  const csvCell = (v) => { const t = String(v ?? ''); return t !== '    Points Possible' && (/[",\n\r\t]|^\s|\s$/.test(t) || /^[=+\-@]/.test(t)) ? `"${t.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : t; };
  const sendCsv = (res, name, rows) => {
    res.set('Content-Type', 'text/csv; charset=utf-8');
    // Named by the course's calendar date (servers run in UTC, which is a day ahead in the evening).
    res.set('Content-Disposition', `attachment; filename="${name}-${today()}.csv"`);
    res.send(rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n');
  };
  // Out of 100. For the lab, the server's automatic points count with the TA's judgment points.
  const pct = (s) => { const lab = /-lab$/.test(s.key), o = s.checks?.objective; const max = s.rubric.reduce((a, c) => a + c.max, 0) + (lab ? LAB_AUTO_MAX : 0), got = s.rubric.reduce((a, c) => a + (s.ta?.[c.id] || 0), 0) + (lab && o ? o.pts : 0); return Math.round((got / max) * 100); };
  const gradedKeys = (snap) => [...new Set(snap.subs.map((s) => s.key))].sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1)));
  function releasedGrades(submissions) {
    const grades = new Map();
    for (const sub of submissions) {
      if (sub.blind || sub.status === 'released') grades.set(`${sub.userId}:${sub.key}`, sub.blind || pct(sub));
    }
    return grades;
  }
  staffRoute('get', '/class/export.csv', { action: 'export grades' }, async (req, res) => {
    const snap = await snapshot(req.user);
    const keys = gradedKeys(snap);
    const grades = releasedGrades(snap.subs);
    const nWeeks = snap.students[0]?.part?.weeks.length || 0;
    const head = ['Student', 'Email', 'Section', ...keys.map((k) => `${k} (out of 100)`), 'Participation total', 'Participation possible', ...Array.from({ length: nWeeks }, (_, i) => `Participation week ${i + 1}`), 'Last active (days ago)'];
    const rows = snap.students.map((st) => [st.name, st.email, st.section || '', ...keys.map((k) => grades.get(`${st.id}:${k}`) ?? ''),
      st.part?.total ?? '', st.part?.max ?? '', ...(st.part?.weeks || []), st.lastActive]);
    sendCsv(res, 'cai3801-grades', [head, ...rows]);
  });
  // Canvas gradebook import. Canvas matches rows on SIS Login ID. With a roster, only the login the roster gave an account
  // is used, and an account that is not matched gets an empty cell: the name in an email could be another student's login,
  // and the grade would go to them. Without a roster all we have is the part of the email before the @, which at USF is
  // usually the NetID, and two accounts with the same one both stay empty. Check a few rows in Canvas's preview first.
  staffRoute('get', '/class/export-canvas.csv', { action: 'export for Canvas', roles: ['faculty'] }, async (req, res) => {
    const snap = await snapshot(req.user), canvas = settingsOf(await classOf(req.user)).gradebook === 'canvas';
    // With a grade missing, this file would look complete in Canvas and not be.
    if (snap.subs.some((s) => s.blind)) throw new HttpError(409, 'second_marker', 'You still have a second mark to give, so one of these grades is hidden from you. Save your mark in Term evidence, then make this file.');
    // A class that grades in Canvas can still take over the grades it released here before: those columns only, no participation.
    const grades = releasedGrades(snap.subs), has = new Set([...grades.keys()].map((k) => k.slice(k.indexOf(':') + 1)));
    const keys = gradedKeys(snap).filter((k) => !canvas || has.has(k)), part = canvas ? [] : [1];
    if (canvas && !keys.length) await refuseInCanvasMode(req.user);
    const label = (k) => { const m = /^w(\d+)-(\w+)$/.exec(k); return m ? `Studio W${m[1]} ${m[2] === 'lab' ? 'lab' : m[2] === 'build' ? 'assignment' : m[2]}` : k; };
    const head = ['Student', 'ID', 'SIS User ID', 'SIS Login ID', 'Section', ...part.map(() => 'Studio participation'), ...keys.map(label)];
    const possible = ['    Points Possible', '', '', '', '', ...part.map(() => snap.students[0]?.part?.max ?? ''), ...keys.map(() => 100)];
    const roster = await store.find('roster', { classId: req.user.classId }), given = new Map(roster.filter((r) => r.userId).map((r) => [r.userId, r.sisLoginId]));
    const local = (st) => String(st.email).split('@')[0].toLowerCase(), seen = new Map(); for (const st of snap.students) seen.set(local(st), (seen.get(local(st)) || 0) + 1);
    const loginOf = (st) => (roster.length ? given.get(st.id) || '' : seen.get(local(st)) > 1 ? '' : String(st.email).split('@')[0]);
    const rows = snap.students.filter((st) => !st.disabled && loginOf(st)).map((st) => [st.name, '', '', loginOf(st), st.section || '', ...part.map(() => st.part?.total ?? ''),
      ...keys.map((k) => grades.get(`${st.id}:${k}`) ?? '')]);
    sendCsv(res, 'cai3801-canvas-import', [head, possible, ...rows]);
  });

  // Feature modules (one file each) add their routes here. bootParts lets a module add data to the page it is served with.
  const bootParts = []; app.locals.bootParts = bootParts; app.locals.onErase = onErase;
  const ctx = { most, sweeps, store, env, llm, caseCore: CASE, logger, clock, auth, staff, HttpError, bad, str, newId, rateLimiter, withLock, classOf, sameClass, editUser, publicUser, settingsOf, weekOf, snapshot, dropSnap, patchSnap, inMySections, taSections, sendCsv, sendJson, notes, hashPassword, hashFor, passwordProblem, claimEmail, startSession, siteDir, bootParts, editClass, whileActive, dueAt, today, zone, oneLine, realDate, later, onErase, scopeFor, staffRoute, courseTz, publicClass, releaseEmail, eraseHooks: onErase };
  registerModules(api, ctx);
  app.locals.api = api; // for the test that walks every route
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
  // The Studio page is about 1.2 MB and the same for everyone except the person's own data near the top. Compressing all
  // of it on every load would hold up everyone else, so the two shared parts are compressed once per file and only the
  // person's part is compressed for them. Joined, the three are one ordinary gzip stream. Only shared text is kept.
  const deflate = (buf, last) => new Promise((ok, no) => { zlib.deflateRaw(buf, { level: 6, finishFlush: last ? zlib.constants.Z_FINISH : zlib.constants.Z_FULL_FLUSH }, (e, out) => (e ? no(e) : ok(out))); });
  const shells = new WeakMap(); // by file entry, so a changed file starts again
  function shellOf(html, entry, kind) {
    const both = shells.get(entry) || {}; shells.set(entry, both);
    return (both[kind] ??= (async () => {
      const at = html.indexOf('<head>') + 6; if (at < 6) throw new Error('studio.html has no <head>');
      const top = Buffer.from(html.slice(0, at)), rest = Buffer.from(html.slice(at));
      return { top, rest, topZ: await deflate(top), restZ: await deflate(rest, true) };
    })().catch((e) => { delete both[kind]; throw e; }));
  }
  async function sendPage(req, res, shell, script) {
    const mine = Buffer.from(script); res.type('html').vary('Accept-Encoding');
    if (!wantsGzip(req)) return res.send(Buffer.concat([shell.top, mine, shell.rest]));
    const mid = await deflate(mine), end = Buffer.alloc(8);
    end.writeUInt32LE(zlib.crc32(shell.rest, zlib.crc32(mine, zlib.crc32(shell.top))), 0);
    end.writeUInt32LE((shell.top.length + mine.length + shell.rest.length) >>> 0, 4);
    res.set('Content-Encoding', 'gzip').send(Buffer.concat([Buffer.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 255]), shell.topZ, mid, shell.restZ, end]));
  }
  async function sendSmall(req, res, html) {
    res.type('html').vary('Accept-Encoding');
    if (!wantsGzip(req)) return res.send(html);
    const gz = await new Promise((ok, no) => { zlib.gzip(html, { level: 6 }, (e, b) => (e ? no(e) : ok(b))); });
    res.set('Content-Encoding', 'gzip').send(gz);
  }
  const loginPage = (req, res) => { res.set('Cache-Control', 'no-store'); const e = cached('login.html'); sendBody(req, res, 'html', e.raw, e.gz); };
  for (const p of ['/login', '/setup', '/join', '/join/:code', '/reset', '/invite', '/reset/:t', '/invite/:t', '/claim', '/forgot', '/privacy']) app.get(p, loginPage);
  const studentHtml = () => { const text = read('studio.html'), e = cached('studio.html'); return (e.student ??= studentPage(text)); }; // student-page.js
  const markedHtml = () => { const text = read('studio.html'), e = cached('studio.html'); return (e.marked ??= withoutStaffParts(text)); };
  // Its large scripts and styles go out as files of their own (page-files.js). STUDIO_FILES=off sends one page again.
  const inFiles = env.STUDIO_FILES !== 'off'; let squeeze = false;
  function pageFiles() { // kept with the file, so a new build gives new names
    const full = read('studio.html'), e = cached('studio.html');
    if (e.sets) return e.sets;
    let student = null; try { student = studentHtml(); } catch (err) { logger.error('student page', err?.message || err); } // then students get no page at all, see studio()
    e.sets = makeSets({ full, student, warn: (m) => logger.error('page files', m) });
    e.sets.then((s) => squeeze && s.squeeze()).catch((err) => { e.sets = null; logger.error('page files', err?.message || err); });
    return e.sets;
  }
  /** server.js calls this once it is listening, so the first visitor doesn't wait. */
  app.locals.warmPage = async () => { squeeze = true; if (inFiles) await (await pageFiles()).squeeze(); };
  async function smallPage(isStaff, noKeys, classId) {
    if (!inFiles || !(isStaff || noKeys)) return null; // a student whose class is marked in the page gets the keys in it, never as a file
    try { const s = await pageFiles(); return isStaff ? s.staffPage(classId) : s.student(); }
    catch (e) { logger.error('page files', e?.message || e); return null; }
  }
  const noFile = (res) => res.set('Cache-Control', 'no-store').status(410).type('text').send('The Studio was updated. Reload the page.');
  app.get('/app/:name', async (req, res) => {
    const f = inFiles && (await pageFiles()).open.get(req.params.name); if (!f) return noFile(res);
    res.set('Cache-Control', 'private, max-age=31536000, immutable'); sendFile(req, res, f);
  });
  app.get('/app/staff/:cid/:name', async (req, res) => {
    res.set('Cache-Control', 'no-store'); // for every refusal
    const u = await whoIs(req); if (!u) throw new HttpError(401, 'signed_out', 'Sign in first.');
    await staffFile(u, await classOf(u), req.params.cid);
    const f = inFiles && (await pageFiles()).staff.get(req.params.name); if (!f) return noFile(res);
    res.set('Cache-Control', 'private, no-cache').vary('Cookie'); sendFile(req, res, f);
  });
  /** { oldText: { app: text } } when an older version stored AI text: the page moves it to the browser (studio-server.js). */
  const oldTextOf = (records) => { const l = Object.entries(records).map(([a, s]) => [a, oldAIText(s)]).filter((x) => x[1]); return l.length ? { oldText: Object.fromEntries(l) } : {}; };
  async function studio(req, res) {
    const u = await whoIs(req);
    if (!u) return res.redirect(302, '/login');
    const c = await classOf(u);
    const isStaff = u.role !== 'student';
    if (isStaff) await staffPage(u, c);
    const [st, comp, lab] = await Promise.all([store.get('state', `${u.id}:studio`), store.get('state', `${u.id}:companion`), store.get('state', `${u.id}:lab`)]);
    const boot = {
      user: publicUser(u, c), class: publicClass(c, isStaff, u.role === 'faculty'), state: { studio: stripAIText('studio', st?.data ?? null), companion: stripAIText('companion', comp?.data ?? null), lab: stripAIText('lab', lab?.data ?? null) },
      revs: { studio: st?.rev ?? 0, companion: comp?.rev ?? 0, lab: lab?.rev ?? 0 },
      ...oldTextOf({ studio: st, companion: comp, lab }),
      snapshot: isStaff ? liteSnapshot(await snapshot(u)) : null,
      grades: isStaff ? null : (await store.find('subs', { userId: u.id })).map(gradeView),
      podXp: isStaff ? 0 : await podXpOf(u.id),
      // ai: the course AI answers in the page. aiGrade: it may also write a first pass on submitted work.
      ai: !ctx.aiMissing.length && aiOpen(c), aiGrade: isStaff && !ctx.aiMissing.length && firstPassOpen(c),
      ...(u.role === 'faculty' ? { aiMissing: ctx.aiMissing } : {}), // settings the course AI still needs
    };
    // One feature failing must not keep a person out of the course. The page hides what is named in bootErrors.
    for (const [i, part] of bootParts.entries()) {
      try { Object.assign(boot, await part(u, c)); }
      catch (e) { const name = part.part || part.name || `part ${i + 1}`; logger.error('boot part', name, e?.message || e); (boot.bootErrors ??= []).push(name); }
    }
    const LSEP = String.fromCharCode(0x2028), PSEP = String.fromCharCode(0x2029);
    const json = JSON.stringify(boot).split('<').join('\\u003c').split(LSEP).join('\\u2028').split(PSEP).join('\\u2029');
    const noKeys = !isStaff && settingsOf(c).serverMarking, small = await smallPage(isStaff, noKeys, c.id), script = `<script>window.CAI_BOOT=${json};</script>`;
    res.set({ 'Cache-Control': 'no-store', 'Content-Security-Policy': `${CSP}; connect-src ${connectSrc(c, parseCookies(req.headers.cookie)[AI_HOST_COOKIE])}` });
    if (small) return sendSmall(req, res, small.replace('<head>', () => '<head>' + script));
    const html = noKeys ? studentHtml() : isStaff ? read('studio.html') : markedHtml();
    await sendPage(req, res, await shellOf(html, cached('studio.html'), noKeys ? 'student' : isStaff ? 'full' : 'marked'), script);
  }
  // The static site's demo pages (the Canvas mock-up and the design blueprint) are not part of the live classroom.
  // studio.html on disk (and index.html, the same page) holds the practice keys, so it only goes out through studio() above. The name must match a file
  // exactly: Windows also opens "STUDIO.HTML", "studio.html." and "studio.html::$DATA".
  const NOT_FILES = ['studio.html', 'index.html', 'waypoint.html', 'blueprint.html'];
  const siteFile = (req) => {
    let rel; try { rel = decodeURIComponent(req.path).replace(/^\/+/, ''); } catch { return null; }
    if (NOT_FILES.includes(rel.toLowerCase())) return null;
    try { return fs.readdirSync(siteDir).includes(rel) ? rel : null; } catch { return null; }
  };
  for (const p of ['/index.html', '/waypoint.html', '/blueprint.html']) app.get(p, (req, res) => res.redirect(302, '/'));
  studio.staffAction = 'open page'; // staffPage above checks the scope and writes the log
  app.get('/', studio);
  app.get('/studio.html', studio);
  app.get(/\.(html|js|css|json)$/, (req, res, next) => {
    const rel = siteFile(req), e = rel && cached(rel); if (!e) return next();
    res.set('Cache-Control', 'public, max-age=600');
    // Anyone can open this file, so it is always the students' copy.
    if (rel === 'companion.html') { e.student ??= Buffer.from(studentCompanion(read(rel))); return sendBody(req, res, 'html', e.student, (e.studentGz ??= zlib.gzipSync(e.student, { level: 6 }))); }
    sendBody(req, res, path.extname(rel), e.raw, e.gz);
  });
  const files = express.static(siteDir, { index: false, maxAge: '10m' });
  app.use((req, res, next) => (siteFile(req) ? files(req, res, next) : next()));

  app.use('/api', (req, res) => res.status(404).json({ error: 'not_found', message: 'No such API route.' }));
  app.use((req, res) => res.status(404).type('html').send(NOT_FOUND));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.code === 'busy') { res.set('Retry-After', '10'); err = err instanceof HttpError ? err : busy(); } // eslint-disable-line no-ex-assign
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.code, message: err.message });
    // An object where text or a number belongs ({"week":{"toString":1}}) is a mistake in the request.
    if (err.code === 'not_text' || (err instanceof TypeError && err.message === 'Cannot convert object to primitive value')) return res.status(400).json({ error: 'bad_request', message: 'Something in that request has the wrong form.' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_request', message: 'Body is not valid JSON.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'too_big', message: 'That request is too large.' });
    // A broken address or an encoding nobody uses: Express names these itself, and they are the sender's mistake.
    if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'bad_request', message: 'That request could not be read.' });
    logger.error(err);
    res.status(500).json({ error: 'internal', message: 'Something went wrong.' });
  });
  return app;
}
