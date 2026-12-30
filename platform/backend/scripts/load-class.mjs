// A class session at full size, against a LOCAL classroom server, in about a minute.
//
//   node scripts/seed-term.mjs --fresh --groups --students 650 --tas 5 --db /somewhere/scale.db
//   node scripts/load-class.mjs --db /somewhere/scale.db [--students 650] [--signins 260] [--start 25] [--work 20]
//
// It copies the seeded file, starts its own server on the copy and on a free port of 127.0.0.1, and measures:
//   start  every student opens the page within --start seconds; --signins of them sign in first
//   work   every student sends two marked answers (loadtest-answers.mjs goes deeper on those), and saves progress and activity, within --work seconds, and one in seven hands something in
//   staff  meanwhile five TAs open the page, the queue, a submission and the contact list, and faculty open the page,
//          the class list, the contact overview and one full export
// It prints p50 and p95 per request, errors, database calls and rows per request, memory and event loop delay.
//
// Safety: it only ever talks to this machine. --url http://127.0.0.1:8080 uses a server you started (everyone then signs
// in, and there are no database or memory numbers). Any other host is refused, and so is a shell with hosted database settings.
import zlib from 'node:zlib';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import { fork } from 'node:child_process';
import { AsyncLocalStorage } from 'node:async_hooks';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { SEED_PASSWORDS } from './seed-term.mjs';
import { BY_ID } from '../classroom/core-files.js';
import { bodies, written } from '../test/answers-kit.mjs';

/** The address to test, or an error when it is not this machine. */
export function loopback(url) {
  const u = new URL(url);
  if (u.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) || u.username) throw new Error('Load tests only run against this machine (http://127.0.0.1 or localhost).');
  return u.origin;
}
const here = path.dirname(fileURLToPath(import.meta.url));
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- the server, in its own process so its memory and delays are its own ----------
/** Counts database calls and rows for each request. Returns { store, handler(app), take() }. */
export function meter() {
  const now = new AsyncLocalStorage(), routes = new Map();
  const add = (k, n) => { const r = now.getStore(); if (r) r[k] += n; };
  const name = (req) => req.method + ' ' + req.url.split('?')[0].replace(/\/(sub|usr|grp|con|w\d+)[^/]*/g, '/:id').replace(/:w\d+-\w+/, '');
  return {
    onRead: (_c, rows) => { add('calls', 1); add('read', rows); },
    wrap: (s) => ({ ...s, ...Object.fromEntries(['put', 'create', 'del', 'putIf'].map((k) => [k, (...a) => { add('calls', 1); add('written', 1); return s[k](...a); }])), writeAll: (l) => { add('calls', 1); add('written', l.length); return s.writeAll(l); }, putMany: (c, d) => { add('calls', 1); add('written', d.length); return s.putMany(c, d); } }),
    handler: (app) => (req, res) => {
      const r = { calls: 0, read: 0, written: 0 }, k = name(req);
      res.on('finish', () => { const t = routes.get(k) || { n: 0, calls: 0, read: 0, written: 0, bytes: 0, maxRead: 0 }; t.n += 1; t.calls += r.calls; t.read += r.read; t.written += r.written; t.maxRead = Math.max(t.maxRead, r.read); t.bytes += Number(res.get?.('content-length') || res.getHeader('content-length') || 0); routes.set(k, t); });
      now.run(r, () => app(req, res));
    },
    take: () => { const out = Object.fromEntries(routes); routes.clear(); return out; },
  };
}
async function serve(db, sessions) {
  const { createSqliteDocStore } = await import('../classroom/store.js');
  const { keepOpen } = await import('../classroom/shutdown.js');
  const { createClassroomApp } = await import('../classroom/app.js');
  const { sha256, newToken } = await import('../classroom/security.js');
  const m = meter(), store = m.wrap(await createSqliteDocStore(db, { onRead: m.onRead }));
  const [cls] = await store.find('classes'), users = await store.find('users', { classId: cls.id }), who = [];
  for (const u of users.filter((x) => !x.disabled)) {
    const token = sessions ? newToken() : null;
    if (token) await store.put('sessions', sha256(token), { userId: u.id, exp: Date.now() + 86400_000, ua: 'load' });
    who.push({ id: u.id, email: u.email, role: u.role, token });
  }
  const app = createClassroomApp({ store, llm: null, env: { COOKIE_SECURE: 'off', NODE_ENV: 'production', NUDGES: 'off' }, siteDir: process.env.SITE_DIR || path.join(here, '..', '..', '..', 'site'), setupToken: null });
  const loop = monitorEventLoopDelay({ resolution: 10 }); loop.enable();
  let peak = 0; setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss); }, 200).unref();
  const server = keepOpen(http.createServer(m.handler(app)));
  server.listen(0, '127.0.0.1', () => process.send({ port: server.address().port, who, weeks: cls.termStart }));
  process.on('message', (msg) => {
    if (msg === 'take') { process.send({ routes: m.take(), rss: process.memoryUsage().rss, peak, cpu: process.cpuUsage(), delay: { p50: loop.percentile(50) / 1e6, p99: loop.percentile(99) / 1e6, max: loop.max / 1e6 } }); loop.reset(); }
    if (msg === 'stop') process.exit(0);
  });
}

// ---------- the class ----------
async function main() {
  const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
  const num = (n, d, max) => { const v = Number(opt(n, d)); if (!Number.isSafeInteger(v) || v < 0 || v > max) throw new Error(`--${n} must be a whole number up to ${max}.`); return v; };
  if (process.env.TURSO_DATABASE_URL || process.env.GOOGLE_CLOUD_PROJECT) throw new Error('Hosted database settings are present in this shell. Open a clean shell.');
  const N = num('students', 650, 1000), SIGN = num('signins', 260, 1000), START = num('start', 25, 300) * 1000, WORK = num('work', 20, 300) * 1000, url = opt('url', '');
  let base, who, child = null, tmp = null;
  if (url) { base = loopback(url); who = []; for (let i = 0; i < N; i++) who.push({ email: `student${String(i + 1).padStart(3, '0')}.seed@example.test`, role: 'student' }); for (let i = 1; i <= 5; i++) who.push({ email: `ta${i}.seed@example.test`, role: 'ta' }); who.push({ email: 'faculty.seed@example.test', role: 'faculty' }); }
  else {
    const db = path.resolve(opt('db', '')); if (!opt('db', '') || !fs.existsSync(db)) throw new Error('Give a file made by seed-term.mjs with --db.');
    if (path.basename(db) === 'classroom.db') throw new Error('That is the name of a real course database. Use a seeded file.');
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cai-load-')); fs.copyFileSync(db, path.join(tmp, 'load.db'));
    child = fork(fileURLToPath(import.meta.url), ['--serve', path.join(tmp, 'load.db')], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    const hello = await new Promise((ok, no) => { child.once('message', ok); child.once('exit', () => no(new Error('The server did not start.'))); });
    base = loopback(`http://127.0.0.1:${hello.port}`); who = hello.who;
  }
  const take = () => (child ? new Promise((ok) => { child.once('message', ok); child.send('take'); }) : null);
  const times = new Map(), sizes = new Map(), errors = new Map(); let sent = 0;
  // Its own agent: Node's fetch would queue on a few sockets and measure itself.
  const agent = new http.Agent({ keepAlive: true, maxSockets: 700 });
  const plain = (r) => { const b = Buffer.concat(r.chunks); return r.headers['content-encoding'] === 'gzip' ? zlib.gunzipSync(b) : b; };
  async function call(me, label, method, p, body, okay = [200, 201]) {
    const t = performance.now(), data = body ? Buffer.from(JSON.stringify(body)) : null; sent += 1;
    try {
      const r = await new Promise((ok, no) => {
        const q = http.request(base + p, { agent, method, timeout: 60_000, headers: { 'accept-encoding': 'gzip', ...(data ? { 'content-type': 'application/json', 'content-length': data.length } : {}), ...(method === 'GET' ? {} : { 'x-cai-csrf': '1', ...(me.uid || me.id ? { 'x-cai-user': me.uid || me.id } : {}) }), ...(me.token ? { cookie: 'cai_s=' + me.token } : {}) } }, (res) => {
          const chunks = []; let n = 0; res.on('data', (c) => { n += c.length; if (label === 'TA: queue' || /sign in/.test(label)) chunks.push(c); }); res.on('end', () => ok({ status: res.statusCode, n, headers: res.headers, chunks })); res.on('error', no);
        });
        q.on('error', no); q.on('timeout', () => q.destroy(new Error('60 s timeout'))); q.end(data);
      });
      if (!okay.includes(r.status)) throw new Error('status ' + r.status);
      const m = /cai_s=([^;]+)/.exec(String(r.headers['set-cookie'] || '')); if (m) { me.token = m[1]; me.uid = JSON.parse(plain(r)).user.id; }
      if (!times.has(label)) times.set(label, []); times.get(label).push(performance.now() - t); sizes.set(label, r.n);
      return r;
    } catch (e) { const k = `${label}: ${e.message}`; errors.set(k, (errors.get(k) || 0) + 1); return null; }
  }
  const signIn = (me) => { me.token = me.uid = null; return call(me, 'student: sign in', 'POST', '/api/c/login', { email: me.email, password: SEED_PASSWORDS[me.role] }); };
  const students = who.filter((u) => u.role === 'student').slice(0, N), tas = who.filter((u) => u.role === 'ta'), [fac] = who.filter((u) => u.role === 'faculty');
  let seed = 11; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  /** Everyone starts at a time of their own within ms, whether or not earlier requests are back. */
  const spread = (list, ms, fn) => Promise.all(list.map(async (x, i) => { await sleep(rand() * ms); return fn(x, i); }));
  if (url) for (const s of [...tas, fac]) await signIn(s);
  let staffOn = true;
  const loopOf = async (me, wait, steps) => { await sleep(rand() * wait); while (staffOn) for (const s of steps) { if (!staffOn) return; await s(me); await sleep(wait * (0.7 + 0.6 * rand())); } };
  const queue = async (me) => { const r = await call(me, 'TA: queue', 'GET', '/api/c/class/queue?status=todo&limit=50'); if (r) { let b = Buffer.concat(r.chunks); if (r.headers['content-encoding'] === 'gzip') b = zlib.gunzipSync(b); me.open = JSON.parse(b).items?.[0]?.id; } };
  const staff = [
    ...tas.map((t) => loopOf(t, 1500, [(m) => call(m, 'TA: page', 'GET', '/'), queue, (m) => m.open && call(m, 'TA: open work', 'GET', `/api/c/subs/${m.open}`), (m) => call(m, 'TA: contact list', 'GET', '/api/c/class/contacts')])),
    loopOf(fac, 2500, [(m) => call(m, 'faculty: page', 'GET', '/'), (m) => call(m, 'faculty: class list', 'GET', '/api/c/class/snapshot?view=lite'), (m) => call(m, 'faculty: contact overview', 'GET', '/api/c/class/contacts/overview')]),
  ];
  const work = [...Object.values(BY_ID).filter((x) => x.week === 14).map((x, i) => bodies(x.item, i % 4 === 0)[0]), { itemId: 'w14-design', stage: 'only', response: written.design }, { itemId: 'w14-say', stage: 'only', response: written.say }];
  const report = {}, t0 = performance.now();
  await spread(students, START, async (me, i) => {
    if (url || i < SIGN) await signIn(me);
    await call(me, 'student: page', 'GET', '/');
    await Promise.all([call(me, 'student: bell', 'GET', '/api/c/me/notes'), call(me, 'student: participation', 'GET', '/api/c/me/participation')]);
  });
  report.start = await take();
  const exporting = sleep(WORK / 3).then(() => call(fac, 'faculty: full export', 'GET', '/api/c/class/export.json'));
  await spread(students, WORK, async (me, i) => {
    const w = 14, mine = [work[i % work.length], work[(i + 1) % work.length]];
    for (const [k, b] of mine.entries()) await call(me, 'student: send an answer', 'POST', '/api/c/me/answers', { ...b, sendId: `load-send-${i}-${k}` });
    const answers = Object.fromEntries(Array.from({ length: 60 }, (_, k) => [`w${1 + (k % 14)}-a${k}`, 'A short answer in my own words, about one line long.']));
    await call(me, 'student: save progress', 'PUT', '/api/c/me/state/studio', { data: { view: 'week', week: w, done: { [`w${w}-read`]: true }, quiz: {}, reflect: answers, events: [] } });
    await call(me, 'student: save activity', 'POST', '/api/c/me/events', { bid: 'load' + i, events: [{ verb: 'completed', object: `w${w}-practice`, week: w, score: 0.8 }, { verb: 'read', object: 'r-7a', week: w, score: 40 }] });
    if (i % 7 === 0) await call(me, 'student: hand in', 'POST', '/api/c/me/submissions', { key: `w${w}-build`, text: 'The manager should keep the discount at ten percent and check again in four weeks. ' + 'Student ' + i, aiuse: 'None' }, [200, 201, 409]);
  });
  await exporting; staffOn = false; await Promise.all(staff);
  report.work = await take();
  const secs = (performance.now() - t0) / 1000;
  child?.send('stop'); agent.destroy();
  if (tmp) { await new Promise((ok) => child.once('exit', ok)); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); }

  const failed = [...errors.values()].reduce((a, b) => a + b, 0), mb = (n) => Math.round(n / 1048576);
  console.log(`\n${students.length} students, ${tas.length} TAs, ${sent} requests in ${secs.toFixed(0)} s, ${failed} errors (${((100 * failed) / sent).toFixed(2)}%)`);
  for (const [k, n] of errors) console.log(`  ${n} x ${k}`);
  console.log('\n' + 'request'.padEnd(28) + 'count'.padStart(6) + 'p50 ms'.padStart(9) + 'p95 ms'.padStart(9) + 'max ms'.padStart(9) + 'KB sent'.padStart(9));
  for (const [k, a] of [...times].sort()) console.log(k.padEnd(28) + String(a.length).padStart(6) + [pct(a, 0.5), pct(a, 0.95), Math.max(...a)].map((x) => String(Math.round(x)).padStart(9)).join('') + String(Math.round(sizes.get(k) / 1024)).padStart(9));
  if (child) for (const [phase, r] of Object.entries(report)) {
    console.log(`\n${phase}: memory ${mb(r.rss)} MB (peak ${mb(r.peak)}), processor ${((r.cpu.user + r.cpu.system) / 1e6).toFixed(1)} s so far, event loop delay p50 ${r.delay.p50.toFixed(0)} p99 ${r.delay.p99.toFixed(0)} max ${r.delay.max.toFixed(0)} ms`);
    console.log('database per request'.padEnd(40) + 'count'.padStart(6) + 'calls'.padStart(8) + 'rows read'.padStart(11) + 'most'.padStart(8) + 'written'.padStart(9));
    for (const [k, t] of Object.entries(r.routes).sort((a, b) => b[1].read - a[1].read)) console.log(k.padEnd(40) + String(t.n).padStart(6) + (t.calls / t.n).toFixed(1).padStart(8) + Math.round(t.read / t.n).toString().padStart(11) + String(t.maxRead).padStart(8) + (t.written / t.n).toFixed(1).padStart(9));
  }
  process.exit(failed ? 1 : 0);
}
if (process.argv[2] === '--serve' && process.send) await serve(process.argv[3], true);
else if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main().catch((e) => { console.error(e.message); process.exit(2); });
