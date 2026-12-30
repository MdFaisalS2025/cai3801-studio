// A class of 650 works on week 12 at the same time, against a server and a throwaway SQLite file on this computer.
//   node scripts/loadtest-answers.mjs [students=650] [minutes=3]
// First every student opens the week and answers at the pace of finishing the whole week in that many minutes. Only the
// first 30 seconds are run, to keep the check short. Then the whole class sends one answer within 10 seconds. Earlier
// weeks are filled in first, so records are nearly as large as they get. It starts its own server on a free port and
// never touches a real class.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createSqliteDocStore } from '../classroom/store.js';
import { createClassroomApp } from '../classroom/app.js';
import { NEW_CLASS } from '../classroom/settings.js';
import { sha256 } from '../classroom/security.js';
import { BY_ID } from '../classroom/core-files.js';
import { bodies, written, sid } from '../test/answers-kit.mjs';

const WEEK = 12, NOW = Date.parse('2027-04-08T19:00:00-04:00'), FIRST = Date.parse('2027-01-13T12:00:00-05:00');
const token = (i) => `load-session-${i}`;
const work = (w) => { const n = String(w).padStart(2, '0'); return [
  ...Object.values(BY_ID).filter((x) => x.week === w).flatMap((x, i) => bodies(x.item, i % 4 === 0)),
  { itemId: `w${n}-design`, stage: 'only', response: written.design }, { itemId: `w${n}-say`, stage: 'only', response: written.say }, { itemId: `w${n}-stretch`, stage: 'before', response: written.own }]; };

if (!isMainThread) {
  const { file, dir, N } = workerData, store = await createSqliteDocStore(file);
  let now = FIRST;
  const at = new Date().toISOString();
  await store.put('classes', 'c1', { classId: 'c1', name: 'Load class', term: 'Test', termStart: '2027-01-11', breakStart: '2027-03-15', dues: {}, joinCode: 'LOAD-TEST', features: NEW_CLASS });
  await store.batch(async () => {
    for (let i = 0; i <= N; i++) {
      const id = i ? `usr_load_${i}` : 'usr_fac';
      await store.put('users', id, { classId: 'c1', role: i ? 'student' : 'faculty', name: `Load Person ${i}`, email: `load${i}@example.test`, section: '001', createdAt: at, lastSeen: at });
      await store.put('sessions', sha256(token(i)), { userId: id, exp: Date.now() + 3600_000 });
    }
  });
  const server = createClassroomApp({ store, env: { NODE_ENV: 'test', COOKIE_SECURE: 'off', ANSWER_LIMIT: '1000' }, siteDir: dir, clock: () => now }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  parentPort.postMessage({ port: server.address().port });
  parentPort.on('message', async (m) => {
    if (m === 'earlier weeks') { now = NOW; await store.batch(async () => { // everyone gets a copy of the first student's earlier work
      const list = await store.find('answers', { userId: 'usr_load_1' }), p = await store.get('progress', 'usr_load_1');
      for (let i = 2; i <= N; i++) { const userId = `usr_load_${i}`; for (const a of list) await store.put('answers', a.id.replace('usr_load_1:', userId + ':'), { ...a, userId }); await store.put('progress', userId, { ...p, userId }); }
    }); parentPort.postMessage({ earlier: true }); }
    if (typeof m === 'number') { now = m; parentPort.postMessage({ clock: true }); }
    if (m === 'stop') { server.close(); server.closeAllConnections(); const rows = (await store.find('answers', { classId: 'c1' })).filter((a) => a.week === WEEK).length; await store.close(); parentPort.postMessage({ rows }); parentPort.close(); }
  });
} else {
  const N = Number(process.argv[2] || 650), MINUTES = Number(process.argv[3] || 3);
  if (!Number.isInteger(N) || N < 2 || !(MINUTES > 0 && MINUTES <= 60)) throw new Error('Use: node scripts/loadtest-answers.mjs [students] [minutes]');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cai-load-'));
  fs.writeFileSync(path.join(dir, 'studio.html'), '<html><head></head></html>');
  const server = new Worker(new URL(import.meta.url), { workerData: { file: path.join(dir, 'load.db'), dir, N } });
  server.on('error', (e) => { console.error(e); process.exit(1); });
  const reply = (m) => new Promise((r) => { server.once('message', r); if (m !== undefined) server.postMessage(m); });
  const { port } = await reply(), agent = new http.Agent({ keepAlive: true, maxSockets: 200 }), times = {}, errors = [];
  const call = (i, name, method, p, body) => new Promise((done) => {
    const t = performance.now(), data = body && JSON.stringify(body);
    const req = http.request({ host: '127.0.0.1', port, method, path: '/api/c' + p, agent, headers: { cookie: `cai_s=${token(i)}`, 'x-cai-csrf': '1', 'x-cai-user': i ? `usr_load_${i}` : 'usr_fac', ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}) } }, (r) => {
      let s = ''; r.setEncoding('utf8'); r.on('data', (d) => { s += d; }); r.on('end', () => { (times[name] ??= []).push(performance.now() - t); if (r.statusCode !== 200) errors.push(`${name} ${r.statusCode} ${s.slice(0, 120)}`); done(s); });
    });
    req.on('error', (e) => { errors.push(`${name} ${e.message}`); done(''); });
    req.end(data);
  });
  const t0 = performance.now();
  // The first student really does weeks 1 to 11. Everyone else gets a copy.
  for (let w = 1; w < WEEK; w++) { await reply(FIRST + (w - 1 + (w > 9 ? 1 : 0)) * 7 * 86400000); for (const b of work(w)) await call(1, 'earlier', 'POST', '/me/answers', { ...b, sendId: sid() }); }
  if (errors.length) throw new Error(errors[0]);
  delete times.earlier;
  await reply('earlier weeks');
  console.log(`${N} students with ${WEEK - 1} earlier weeks ready in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  const list = work(WEEK), wait = (ms) => new Promise((r) => { setTimeout(r, Math.max(0, ms)); });
  const everyone = async (seconds, fn) => { const start = performance.now(); await Promise.all(Array.from({ length: N }, async (_, k) => { await wait((k / N) * seconds * 1000); await fn(k + 1, start); })); return (performance.now() - start) / 1000; };
  const step = (MINUTES * 60_000) / (list.length + 1), sent = Array(N + 1).fill(0);
  const send = (i, name) => call(i, name, 'POST', '/me/answers', { ...list[sent[i]++], sendId: sid() });
  const took = await everyone(step / 1000, async (i, start) => {
    const begin = performance.now();
    await call(i, 'open the week', 'GET', `/me/weeks/${WEEK}`);
    for (let n = 1; n <= list.length - 1; n++) { if (begin + n * step - start > 30_000) break; await wait(begin + n * step - performance.now()); await send(i, 'send an answer'); }
    await call(i, 'open progress', 'GET', '/me/progress');
  });
  const burst = await everyone(10, (i) => send(i, 'all in 10 seconds'));
  await call(0, 'staff class list', 'GET', '/class/snapshot?view=lite');
  const { rows } = await reply('stop'), want = sent.reduce((a, b) => a + b);
  const total = Object.values(times).reduce((a, x) => a + x.length, 0), pct = (a, q) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(q * a.length))];
  console.log(`${total} requests: ${Math.round((total - N - 1) / took)} a second for ${took.toFixed(0)} s, then ${N} answers in ${burst.toFixed(1)} s. ${errors.length} errors. ${rows} answers saved of ${want}.`);
  if (errors.length) console.log(errors.slice(0, 5).join('\n'));
  console.log('step'.padEnd(20) + 'count    median ms  p95 ms');
  for (const [k, a] of Object.entries(times)) console.log(k.padEnd(20) + String(a.length).padEnd(9) + pct(a, 0.5).toFixed(1).padEnd(11) + pct(a, 0.95).toFixed(1));
  agent.destroy(); await server.terminate(); fs.rmSync(dir, { recursive: true, force: true });
  process.exitCode = errors.length || rows !== want ? 1 : 0;
}
