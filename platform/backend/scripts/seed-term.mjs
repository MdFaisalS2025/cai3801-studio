// Fills a NEW, EMPTY classroom database with a fictional class at the end of a 14-week term, so the
// staff pages can be measured and tested with a realistic amount of data.
//
//   node scripts/seed-term.mjs --fresh --db data-scale/scale.db [--students 600] [--sections 6]
//                              [--tas 3] [--week 14] [--screenshots 13,14] [--seed 7] [--groups]
// --groups adds what a class on TA groups has: a roster, one group per TA, progress records and activity logs.
//
// Then start a server on that file (CLASS_STORE=sqlite CLASS_DB=data-scale/scale.db node classroom/server.js)
// and sign in with the fictional accounts printed at the end.
//
// Safety: it writes only to a local SQLite file (or to a memory store passed in by a test), only with
// --fresh, and only when the database has no accounts yet. It never talks to a running server.
// Every name and email is made up (example.test addresses). Never point it at a real course database.
//
// What it creates: one class with N sections, a faculty account, TAs assigned to sections, students
// spread over the sections and Study Pods, activity summaries for every week, saved progress, AI
// prompts, Study Pod posts, a few reset requests and problem reports, and one submission per student
// per week (most students, most weeks) in a realistic mix of states:
//   weeks 1-11  nearly all graded and released, a few still with faculty, some review requests
//   weeks 12-13 part released, part with faculty, part waiting for a TA
//   week 14     waiting for a TA, some with an AI first pass
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { hashPassword, newJoinCode } from '../classroom/security.js';
import { rubricFor, RUBRIC_VERSION } from '../classroom/rubrics.js';
import { PART_DEFAULT } from '../classroom/participation.js';

// Fictional test passwords for the seeded accounts (a fresh disposable database only).
export const SEED_PASSWORDS = Object.freeze({ faculty: 'seed-faculty-pass-1', ta: 'seed-ta-pass-1', student: 'seed-student-pass-1' });
const DAY = 86400000, WEEK = 7 * DAY;

const FIRST = ['Avery', 'Blake', 'Casey', 'Devon', 'Emery', 'Finley', 'Gray', 'Harper', 'Indigo', 'Jules', 'Kai', 'Logan', 'Morgan', 'Noel', 'Oakley', 'Parker', 'Quinn', 'Reese', 'Sage', 'Taylor', 'Umi', 'Vale', 'Winter', 'Xen', 'Yael', 'Zion', 'Ari', 'Bo', 'Cam', 'Dale'];
const LAST = ['Abbott', 'Brook', 'Crane', 'Dunmore', 'Ellison', 'Fairley', 'Gable', 'Hollis', 'Ivers', 'Jarvis', 'Keane', 'Lowry', 'Marsh', 'Nolan', 'Orwell', 'Pryce', 'Quill', 'Rowe', 'Sutter', 'Thorne'];
const SENT = [
  'The store manager has to decide whether to keep the weekend discount or end it next quarter.',
  'I compared the forecast with last year and the error was about nine percent on average.',
  'The model is good at ranking stores but it cannot tell us why sales moved.',
  'A workflow fits here because the steps are the same each week and a person approves the price.',
  'One risk is that the data leaves out online orders, so the totals look smaller than they are.',
  'I would run a pilot in six stores with six matched stores as a comparison group.',
  'The dashboard should lead with the decision and put the method in a short note below.',
  'The agent suggested a deeper discount, but that broke the policy cap, so I overruled it.',
  'Customers in the north region bought less after the change, which may be the weather.',
  'My recommendation is to keep the discount at ten percent and check again in four weeks.',
  'I am not sure the survey sample is large enough to trust the satisfaction numbers.',
  'The VP needs one number first: expected profit change per store per week.',
];
const PROMPTS = [
  'Explain the difference between a workflow and an agent using a grocery example.',
  'What does MASE mean and when is it better than percent error?',
  'Give me three questions to ask before trusting a forecast for staffing.',
  'Rewrite this caption for a VP in two sentences using only these numbers.',
  'Check my reasoning: if sales rose after the discount, did the discount cause it?',
  'What is prompt injection and how would it show up in a customer email bot?',
  'Summarize the reading on decision trees in five bullet points for a manager.',
];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Seeds `store`. Returns the fictional logins and a summary of what was written. */
export async function seedTerm(store, opts = {}) {
  const N = opts.students ?? 600, NSEC = opts.sections ?? 6, NTA = opts.tas ?? 3;
  const shotWeeks = new Set(opts.screenshots ?? [13, 14]);
  const shotBytes = opts.screenshotBytes ?? 30_000;
  const rand = rng(opts.seed ?? 7);
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const chance = (p) => rand() < p;
  const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  let idn = 0; const id = (p) => `${p}_seed${(idn++).toString(36).padStart(6, '0')}`;

  if ((await store.find('users')).length) throw new Error('This database already has accounts. seed-term only fills an empty database.');

  const now = opts.now ?? Date.now();
  const nowWeek = opts.week ?? 14;
  // termStart so that today falls in week `nowWeek`, two days into it
  const termStartMs = now - (nowWeek - 1) * WEEK - 2 * DAY;
  const termStart = new Date(termStartMs).toISOString().slice(0, 10);
  const iso = (ms) => new Date(Math.min(ms, now - 60_000)).toISOString();
  const weekStart = (w) => termStartMs + (w - 1) * WEEK;

  const sections = Array.from({ length: NSEC }, (_, i) => String(i + 1).padStart(3, '0'));
  const hashes = {
    faculty: await hashPassword(SEED_PASSWORDS.faculty), ta: await hashPassword(SEED_PASSWORDS.ta), student: await hashPassword(SEED_PASSWORDS.student),
  };
  const counts = {};
  const put = async (coll, docId, doc) => { counts[coll] = (counts[coll] || 0) + 1; await store.put(coll, docId, doc); };

  const out = await (store.batch ? store.batch.bind(store) : (fn) => fn())(async () => {
    const cls = {
      id: id('cls'), name: 'CAI 3801 (seeded test class)', term: 'Spring 2027', termStart, breakStart: '', instructor: 'Dr. Faye Example',
      joinCode: newJoinCode(), joinOpen: false, aiDailyLimit: 150, createdAt: iso(termStartMs - 7 * DAY), sections, participation: { ...PART_DEFAULT },
    };
    cls.classId = cls.id;
    const fac = { id: id('usr'), email: 'faculty.seed@example.test', name: 'Faye Example', role: 'faculty', classId: cls.id, pw: hashes.faculty, createdAt: cls.createdAt };
    cls.ownerId = fac.id;
    await put('classes', cls.id, cls);
    await put('users', fac.id, fac);
    await store.create('emails', fac.email, { userId: fac.id, at: fac.createdAt });
    await store.create('meta', 'setup', { at: fac.createdAt, userId: fac.id });

    // TAs: each covers an equal share of the sections
    const tas = [];
    for (let t = 0; t < NTA; t++) {
      const mine = sections.filter((_, i) => i % NTA === t);
      const u = { id: id('usr'), email: `ta${t + 1}.seed@example.test`, name: `${FIRST[(t * 7 + 3) % FIRST.length]} ${LAST[(t * 3 + 11) % LAST.length]} (TA)`, role: 'ta', classId: cls.id, sections: mine, pw: hashes.ta, createdAt: iso(termStartMs - 3 * DAY) };
      tas.push(u); await put('users', u.id, u); await store.create('emails', u.email, { userId: u.id, at: u.createdAt });
    }
    const taFor = (sec) => tas.find((t) => t.sections.includes(sec)) || tas[0];

    const students = [];
    const podFill = new Map();
    for (let i = 0; i < N; i++) {
      const section = sections[i % NSEC];
      const name = `${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length) % LAST.length]}${i >= FIRST.length * LAST.length ? ' ' + (i + 1) : ''}`;
      const pod = Math.floor((podFill.get(section) || 0) / 4) + 1; podFill.set(section, (podFill.get(section) || 0) + 1);
      const joined = weekStart(1) + int(0, 9) * DAY;
      // engagement: most students steady, some fading, a few gone
      const kind = rand(); const fade = kind < 0.08 ? int(4, 10) : kind < 0.2 ? int(10, 13) : 99;
      const u = {
        id: id('usr'), email: `student${String(i + 1).padStart(3, '0')}.seed@example.test`, name, role: 'student', classId: cls.id, section, dgroup: `${section}-${pod}`,
        pw: hashes.student, createdAt: iso(joined), consentAt: iso(joined), lastSeen: iso(fade < 99 ? weekStart(fade) + int(0, 6) * DAY : now - int(0, 3) * DAY - int(0, 20) * 3600_000),
        ...(chance(0.12) ? { promptConsent: false, promptConsentAt: iso(joined) } : chance(0.5) ? { promptConsent: true, promptConsentAt: iso(joined) } : {}),
        ...(i % 150 === 149 ? { disabled: true } : {}),
      };
      students.push({ u, fade });
      await put('users', u.id, u);
      await store.create('emails', u.email, { userId: u.id, at: u.createdAt });
    }

    // TA groups: one per TA, students dealt out in turn. A few people on the roster have no account yet.
    if (opts.groups) {
      const gids = tas.map((t, i) => 'grp_seed' + (i + 1));
      for (const [i, t] of tas.entries()) {
        await store.put('users', t.id, { ...t, ferpaTrainedAt: iso(termStartMs - 5 * DAY).slice(0, 10) });
        await put('tagroups', gids[i], { id: gids[i], classId: cls.id, name: `Group ${i + 1}`, ownerTaId: t.id, cover: null, rev: 1 });
      }
      for (let i = 0; i < N + 5; i++) {
        const u = students[i]?.u, login = u ? u.email.split('@')[0] : 'noaccount' + i;
        if (u) { u.sisLoginId = login; await store.put('users', u.id, u); }
        await put('roster', `${cls.id}:${login}`, { classId: cls.id, sisLoginId: login, name: u?.name || `New Student ${i}`, section: u?.section || sections[0], status: 'active', userId: u?.id || null });
        await put('tamembers', `${cls.id}:${login}`, { classId: cls.id, sisLoginId: login, groupId: gids[i % NTA], active: true, userId: u?.id || null, comfort: null });
      }
      await store.put('classes', cls.id, { ...cls, groupsState: { status: 'fixed' }, features: { groups: true, serverMarking: true } });
    }

    let subsN = 0;
    const statusFor = (w) => {
      const r = rand();
      if (w <= 11) return r < 0.96 ? 'released' : r < 0.985 ? 'faculty' : 'ai_suggested';
      if (w === 12) return r < 0.7 ? 'released' : r < 0.78 ? 'faculty' : 'ai_suggested';
      if (w === 13) return r < 0.35 ? 'released' : r < 0.42 ? 'faculty' : 'ai_suggested';
      return r < 0.45 ? 'ai_suggested' : 'submitted';
    };
    const memo = (n) => Array.from({ length: n }, () => pick(SENT)).join(' ');
    const fakeShot = () => {
      // random bytes do not compress, like a real JPEG
      const b = Buffer.alloc(Math.floor(shotBytes * 0.75)); for (let k = 0; k < b.length; k++) b[k] = Math.floor(rand() * 256);
      return 'data:image/jpeg;base64,' + b.toString('base64');
    };

    for (const { u, fade } of students) {
      const stat = { userId: u.id, classId: cls.id, weeks: {}, read: {}, quiz: {}, tutorQ: 0, lastTs: null };
      const plog = [];
      for (let w = 1; w <= nowWeek; w++) {
        const active = w < fade && chance(w === nowWeek ? 0.7 : 0.93);
        if (!active) continue;
        const ws = weekStart(w);
        // activity summary: read, practice, reflect, build
        const done = [`w${w}-read`];
        if (chance(0.9)) { done.push(`w${w}-practice`); stat.quiz[`w${w}-practice`] = Math.round(rand() * 100) / 100; }
        if (chance(0.8)) done.push(`w${w}-reflect`);
        stat.read[w] = { [`r-${Math.min(9, Math.ceil(w / 2))}a`]: int(60, 900) };
        stat.tutorQ += int(0, 4);
        // the build or lab for the week
        const submits = w < nowWeek || chance(0.75);
        const key = w === 12 ? 'w12-lab' : `w${w}-build`;
        if (submits) {
          done.push(key);
          const rubric = rubricFor({ key, rubricVer: RUBRIC_VERSION });
          const status = statusFor(w);
          const at = ws + int(1, 6) * DAY + int(0, 23) * 3600_000;
          const text = memo(int(8, 18));
          const ai = status === 'submitted' || chance(0.35) && status !== 'ai_suggested' ? null : {
            crit: rubric.map((c) => { const v = Math.max(c.min ?? 1, Math.min(c.max, int(2, c.max))); return { id: c.id, ai: v, conf: Math.round((0.45 + rand() * 0.55) * 100) / 100, evidence: pick(SENT).slice(0, 80) }; }),
            flags: chance(0.02) ? ['asks the grader for a high score'] : [], by: 'ta-key',
          };
          const ta = taFor(u.section);
          const graded = status === 'released' || status === 'faculty';
          const scores = graded ? Object.fromEntries(rubric.map((c) => { const a = ai?.crit.find((x) => x.id === c.id)?.ai; return [c.id, Math.max(c.min ?? 1, Math.min(c.max, a != null && chance(0.7) ? a : int(2, c.max)))]; })) : null;
          const reviewedAt = graded ? at + int(1, 5) * DAY : null;
          const history = [{ at: iso(at), by: u.id, role: 'student', action: 'submitted', version: 1 }];
          if (ai) history.push({ at: iso(at + DAY), by: ta.id, name: ta.name, role: 'ta', action: 'AI first pass', status: 'ai_suggested' });
          if (graded) history.push({ at: iso(reviewedAt), by: ta.id, name: ta.name, role: 'ta', action: status === 'faculty' ? 'sent to faculty: low AI confidence' : 'reviewed and released', status });
          const sub = {
            userId: u.id, classId: cls.id, name: u.name, section: u.section, key, week: w, text, aiuse: pick(['None', 'Ideas', 'Drafting', 'Checking']), submittedAt: iso(at),
            status, ai, ta: scores, comment: graded ? 'Clear decision up front. Next time, tie each number to its source and say what the data cannot show. ' + pick(SENT) : '',
            reviewedBy: graded ? ta.name : undefined, reviewedAt: graded ? iso(reviewedAt) : undefined, acceptedAI: false,
            why: status === 'faculty' ? pick(['low AI confidence', 'TA and AI differ by 2+', 'flagged']) : null,
            releasedAt: status === 'released' ? iso(reviewedAt) : undefined, rubricId: graded ? rubric.map((c) => c.id + ':' + c.name).join('|') : undefined,
            case: null, checks: null, version: 1, rubricVer: RUBRIC_VERSION, rev: history.length, history,
          };
          if (key === 'w12-lab') {
            const pts = int(30, 69);
            sub.checks = { core: 'seed', state: 'Ohio', caseId: 'SEED-' + u.id.slice(-6), objective: { pts, max: 69 }, manualMax: 31, flags: [], identity: [],
              items: Array.from({ length: 10 }, (_, k) => ({ k: 'i' + k, step: 'Step ' + (k + 1), label: 'Check ' + (k + 1), max: 7, auto: k < 8, pts: k < 8 ? int(3, 7) : null, note: '' })), agent: [], evidence: {} };
            sub.case = { student: { name: u.name }, state: 'Ohio', answers: { memo: text }, steps: Array.from({ length: 30 }, (_, k) => ({ k, note: pick(SENT) })) };
          }
          if (status === 'released' && chance(w <= 11 ? 0.025 : 0.04)) {
            const done2 = w <= 10 && chance(0.6);
            sub.appeal = { at: iso(reviewedAt + DAY), note: chance(0.7) ? 'I think my evidence section met the rubric. Could you look again?' : '', done: done2, ...(done2 ? { reply: 'Looked again. The score stands; see the note on evidence.' } : {}) };
            sub.history.push({ at: sub.appeal.at, by: u.id, role: 'student', action: 'review requested' }); sub.rev += 1;
          }
          const sid = `${u.id}:${key}`;
          await put('subs', sid, sub);
          await store.create('subver', `${sid}:v1`, { userId: u.id, classId: cls.id, key, version: 1, at: sub.submittedAt, text, aiuse: sub.aiuse, case: sub.case, checks: sub.checks });
          subsN += 1;
        }
        stat.weeks[w] = done;
        stat.lastTs = iso(ws + int(0, 6) * DAY);
        // AI prompts (only for students who allow them to be saved)
        if (u.promptConsent !== false) {
          for (let k = int(0, 3); k > 0; k--) {
            const p = { userId: u.id, classId: cls.id, name: u.name, tool: pick(['tutor', 'promptlab', 'builder']), text: pick(PROMPTS) + ' ' + memo(int(0, 3)), week: w, score: int(20, 95), dims: null, ie: false, intent: '', words: 0, key: '', ts: iso(ws + int(0, 6) * DAY) };
            await put('prompts', id('prm'), p); plog.push({ tool: p.tool, text: p.text, week: w, score: p.score });
          }
        }
        // Study Pod: a weekly check-in from most active students, replies from some
        if (chance(0.75)) {
          const pid = id('pst');
          await put('posts', pid, { id: pid, classId: cls.id, userId: u.id, name: u.name, section: u.section, week: w, group: u.dgroup, kind: 'checkin', tool: null, text: memo(5), screenshot: shotWeeks.has(w) ? fakeShot() : null, tags: [], status: null, escalatedAt: null, replyTo: null, ts: iso(ws + int(1, 5) * DAY) });
          if (chance(0.05)) {
            const qid = id('pst'), esc = chance(0.3);
            await put('posts', qid, { id: qid, classId: cls.id, userId: u.id, name: u.name, section: u.section, week: w, group: u.dgroup, kind: 'ping', tool: 'Formula / Logic', text: 'My forecast error column shows a divide by zero error on every row, what did I miss?', screenshot: null, tags: [], status: esc ? 'escalated' : 'open', escalatedAt: esc ? iso(ws + 3 * DAY) : null, replyTo: null, ts: iso(ws + 2 * DAY) });
          }
        }
      }
      await put('stats', u.id, stat);
      if (opts.groups) {
        const weeks = {}, items = {};
        for (const [w, l] of Object.entries(stat.weeks)) {
          const n = Math.min(4, l.length), at = iso(weekStart(+w) + 3 * DAY);
          weeks[w] = { startedAt: at, judge: n > 0, design: n > 1, say: n > 2, stretch: n > 3, credited: n === 4, at: n === 4 ? at : null };
          for (let k = 0; k < 9; k++) items[`w${w.padStart(2, '0')}-item${k}`] = { week: +w, move: 'judge', before: 0, tries: 1, at, done: true, first: chance(0.7) ? 1 : 0, wk: +w };
          for (let k = 0; k < 3; k++) await put('evlog', id('evl'), { userId: u.id, classId: cls.id, ts: at, events: l.map((o) => ({ verb: 'completed', object: o, week: +w, ts: at })), bid: null });
        }
        await put('progress', u.id, { userId: u.id, classId: cls.id, seq: 1, items, weeks });
      }
      await put('state', `${u.id}:studio`, { userId: u.id, classId: cls.id, app: 'studio', rev: nowWeek, updatedAt: stat.lastTs || u.createdAt,
        data: { view: 'home', week: nowWeek, done: Object.fromEntries(Object.values(stat.weeks).flat().map((k) => [k, true])), quiz: {}, reflect: Object.fromEntries(Object.keys(stat.weeks).map((w) => [`w${w}-reflect`, memo(3)])), events: [], plog } });
    }
    // replies inside each pod, to the first check-in of each week
    const posts = await store.find('posts', { classId: cls.id });
    const byPod = new Map();
    for (const p of posts) { const k = p.week + '|' + p.group; if (!byPod.has(k)) byPod.set(k, []); byPod.get(k).push(p); }
    for (const list of byPod.values()) {
      const root = list.find((p) => p.kind === 'checkin'); if (!root) continue;
      for (const p of list) {
        if (p === root || p.kind !== 'checkin' || !chance(0.5)) continue;
        const rid = id('pst');
        await put('posts', rid, { id: rid, classId: cls.id, userId: p.userId, name: p.name, section: p.section, week: p.week, group: p.group, kind: 'reply', tool: null, text: memo(2), screenshot: null, tags: [], status: null, escalatedAt: null, replyTo: root.id, ts: iso(Date.parse(root.ts) + 3600_000) });
      }
    }
    // a few password reset requests and problem reports
    for (const { u } of students.slice(0, 5)) await put('resetreq', u.id, { userId: u.id, classId: cls.id, name: u.name, email: u.email, section: u.section, role: 'student', at: iso(now - int(1, 48) * 3600_000) });
    for (let k = 0; k < 4; k++) { const { u } = students[(k * 37) % students.length]; await put('reports', id('rep'), { userId: u.id, classId: cls.id, name: u.name, role: 'student', view: 'week', text: 'The reading timer stopped when I switched tabs.', at: iso(now - k * DAY), done: false }); }
    return { classId: cls.id, termStart, subs: subsN };
  });
  return {
    ...out, counts,
    logins: { faculty: 'faculty.seed@example.test', tas: (await store.find('users')).filter((u) => u.role === 'ta').map((u) => ({ email: u.email, sections: u.sections })), student: 'student001.seed@example.test' },
  };
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (name) => args.includes('--' + name);
  const opt = (name, d) => { const i = args.indexOf('--' + name); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
  if (!flag('fresh')) { console.error('Refusing to run without --fresh. This script fills a NEW, EMPTY database with fictional data.\nusage: node scripts/seed-term.mjs --fresh --db <new file.db> [--students 600] [--sections 6] [--tas 3] [--screenshots 13,14]'); process.exit(2); }
  const kind = process.env.CLASS_STORE || 'sqlite';
  if (kind !== 'sqlite') { console.error(`Refusing: seed-term writes only to a local SQLite file, not CLASS_STORE=${kind}.`); process.exit(2); }
  if (process.env.TURSO_DATABASE_URL || process.env.GOOGLE_CLOUD_PROJECT) { console.error('Refusing: hosted database settings are present in this shell. Open a clean shell.'); process.exit(2); }
  const db = opt('db', process.env.CLASS_DB);
  if (!db) { console.error('Give the new database file with --db.'); process.exit(2); }
  const file = path.resolve(db);
  if (fs.existsSync(file) && fs.statSync(file).size > 0) { console.error(`Refusing: ${file} already exists. Use a new file name, or delete the old disposable file first.`); process.exit(2); }
  const { createSqliteDocStore } = await import('../classroom/store.js');
  const store = await createSqliteDocStore(file);
  const num = (v, d) => { const n = Number(v); if (v === undefined) return d; if (!Number.isSafeInteger(n) || n < 1 || n > 5000) throw new Error('Counts must be whole numbers from 1 to 5000.'); return n; };
  const t0 = performance.now();
  const r = await seedTerm(store, {
    week: Math.min(14, num(opt('week'), 14)), students: num(opt('students'), 600), sections: num(opt('sections'), 6), tas: num(opt('tas'), 3), seed: num(opt('seed'), 7), groups: flag('groups'),
    screenshots: String(opt('screenshots', '13,14')).split(',').map(Number).filter(Boolean),
  });
  await store.close();
  console.log(`Seeded ${file} in ${((performance.now() - t0) / 1000).toFixed(1)} s (term started ${r.termStart}, now week ${Math.min(14, num(opt('week'), 14))}).`);
  console.log('Records:', Object.entries(r.counts).map(([k, v]) => `${k} ${v}`).join(', '));
  console.log(`Faculty: ${r.logins.faculty}`);
  for (const t of r.logins.tas) console.log(`TA: ${t.email} (sections ${t.sections.join(', ')})`);
  console.log(`A student: ${r.logins.student}`);
  console.log('Passwords: see SEED_PASSWORDS in scripts/seed-term.mjs (fictional, for this disposable database only).');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
