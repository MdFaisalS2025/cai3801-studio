// Saving answers over HTTP to a server in another process, with a database file: two tabs, retries, and a server that
// dies in the middle of a save. Fictional people only.
import '../scripts/account-fetch.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSqliteDocStore } from '../classroom/store.js';
import { BY_ID } from '../classroom/core-files.js';
import { fold } from '../classroom/credit.js';
import { bodies, response, written, sid } from './answers-kit.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-http-')), PW = 'fictional pass phrase 1', running = new Set();
const IN_TIME = Date.parse('2027-01-13T12:00:00-05:00'), LATE = Date.parse('2027-01-20T12:00:00-05:00');
after(() => running.forEach((c) => c.kill('SIGKILL')));

async function start(db, env = {}) {
  const child = spawn(process.execPath, [fileURLToPath(new URL('./answers-server.mjs', import.meta.url))], { env: { ...process.env, DB: db, NOW: String(IN_TIME), ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
  running.add(child); const gone = new Promise((r) => { child.once('exit', () => { running.delete(child); r(); }); });
  const port = await new Promise((ok, no) => { let s = ''; child.stdout.on('data', (d) => { s += d; const m = /PORT (\d+)/.exec(s); if (m) ok(m[1]); }); child.once('exit', () => no(new Error('the server did not start'))); });
  return { base: `http://127.0.0.1:${port}/api/c`, gone, stop: () => { child.kill('SIGKILL'); return gone; } };
}
/** cookie: one signed-in browser. Two tabs share it. */
async function call(S, cookie, method, p, body) {
  const r = await fetch(S.base + p, { method, headers: { 'content-type': 'application/json', 'x-cai-csrf': '1', cookie }, body: body && JSON.stringify(body) });
  return { status: r.status, data: await r.json(), cookie: /cai_s=[^;]*/.exec(r.headers.get('set-cookie') || '')?.[0] };
}
async function classOn(db, env) {
  const S = await start(db, env), made = await call(S, '', 'POST', '/setup', { setupToken: 's', name: 'Dr. Ada Quinn', email: 'quinn@example.edu', password: PW, termStart: '2027-01-11', breakStart: '2027-03-15' });
  assert.equal(made.status, 201); const joined = await call(S, '', 'POST', '/join', { code: made.data.class.joinCode, name: 'Maya Ortiz', email: 'maya@example.edu', password: PW, consent: true, section: '001' });
  assert.equal(joined.status, 201); return { S, cookie: joined.cookie, id: joined.data.user.id };
}
/** What is in the file once the server is gone, and whether the summary is exactly the sum of the answers. */
async function saved(db, userId) {
  const store = await createSqliteDocStore(db), answers = await store.find('answers', { userId }), p = await store.get('progress', userId); await store.close();
  return { answers, p, agrees: () => { const f = fold(answers); assert.deepEqual([p.seq, p.n, p.items], [f.seq, f.n, f.items]); } };
}
const item = Object.values(BY_ID).find((x) => x.week === 1 && x.item.k === 'mcq').item, call1 = Object.values(BY_ID).find((x) => x.week === 1 && x.item.k === 'call').item;

test('two tabs over HTTP: one first try, one locked first call, and every answer kept', async () => {
  const db = path.join(dir, 'tabs.db'), K = await classOn(db), send = (b) => call(K.S, K.cookie, 'POST', '/me/answers', b);
  const two = await Promise.all([send({ itemId: item.id, stage: 'only', response: response(item, 'only', true), sendId: sid() }), send({ itemId: item.id, stage: 'only', response: response(item, 'only', true), sendId: sid() })]);
  assert.deepEqual(two.map((r) => [r.status, r.data.answer.attempt]).sort(), [[200, 1], [200, 2]]);
  const first = await Promise.all([false, true].map((wrong) => send({ itemId: call1.id, stage: 'before', response: response(call1, 'before', wrong), sendId: sid() })));
  assert.deepEqual(first.map((r) => r.status).sort(), [200, 409]);
  const lost = first.find((r) => r.status === 409), won = first.find((r) => r.status === 200);
  assert.equal(lost.data.error, 'locked'); assert.deepEqual(lost.data.view.attempts[0].response, won.data.answer.response, 'the losing tab is shown what was saved');
  // Different questions from two tabs at once: nothing is lost from the summary.
  const rest = Object.values(BY_ID).filter((x) => x.week === 1 && x.item.k !== 'call' && x.id !== item.id).flatMap((x) => bodies(x.item, false).slice(0, 1));
  assert.ok((await Promise.all(rest.map((b) => send({ ...b, sendId: sid() })))).every((r) => r.status === 200));
  await K.S.stop(); const A = await saved(db, K.id); assert.equal(A.answers.length, 3 + rest.length); A.agrees();
});

test('the same sendId over HTTP is saved once: five at once, after a lost reply, and after the deadline', async () => {
  const db = path.join(dir, 'retry.db'), K = await classOn(db), body = { itemId: item.id, stage: 'only', response: response(item, 'only', true), sendId: sid() }, send = (b, S = K.S) => call(S, K.cookie, 'POST', '/me/answers', b);
  const five = await Promise.all(Array.from({ length: 5 }, () => send(body))); for (const r of five) { assert.equal(r.status, 200); assert.deepEqual(r.data, five[0].data); }
  // The connection drops as soon as the answer is on its way.
  const say = { itemId: 'w01-say', stage: 'only', response: written.say, sendId: sid() }, u = new URL(K.S.base + '/me/answers');
  await new Promise((done) => { const text = JSON.stringify(say), r = http.request(u, { method: 'POST', headers: { 'x-cai-user': K.id, 'content-type': 'application/json', 'content-length': Buffer.byteLength(text), 'x-cai-csrf': '1', cookie: K.cookie } }); r.on('error', done); r.on('close', done); r.end(text, () => setTimeout(() => r.destroy(), 1)); });
  const again = await send(say); assert.equal(again.status, 200); assert.equal(again.data.answer.attempt, 1);
  await K.S.stop();
  const later = await start(db, { NOW: String(LATE) }), late = await send(say, later);
  assert.equal(late.status, 200); assert.deepEqual(late.data.answer, again.data.answer); assert.equal(late.data.view.late, false);
  const other = await send({ ...say, sendId: sid() }, later); assert.deepEqual([other.status, other.data.error], [409, 'closed']);
  await later.stop(); const A = await saved(db, K.id); assert.equal(A.answers.length, 2); A.agrees();
});

for (const [STOP, words, before] of [['inside', 'before the save is complete, so nothing was saved', 0], ['after', 'after the save and before the reply', 1], ['between', 'between the answer and the summary, on a store without transactions', 1]]) {
  test(`the server dies ${words}: sending again saves it once`, async () => {
    const db = path.join(dir, STOP + '.db'), K = await classOn(db, { STOP, STOP_ITEM: 'w01-say' }), say = { itemId: 'w01-say', stage: 'only', response: written.say, sendId: sid() };
    assert.equal((await call(K.S, K.cookie, 'POST', '/me/answers', { itemId: 'w01-design', stage: 'only', response: written.design, sendId: sid() })).status, 200);
    await assert.rejects(call(K.S, K.cookie, 'POST', '/me/answers', say), 'the student gets no reply'); await K.S.gone;
    const mid = await saved(db, K.id); assert.equal(mid.answers.filter((a) => a.itemId === 'w01-say').length, before); assert.ok(mid.answers.some((a) => a.itemId === 'w01-design'));
    const S = await start(db), r = await call(S, K.cookie, 'POST', '/me/answers', say); assert.equal(r.status, 200); assert.equal(r.data.answer.attempt, 1);
    const w = (await call(S, K.cookie, 'GET', '/me/weeks/1')).data; assert.deepEqual([w.moves.design.done, w.moves.say.done, w.written.say.attempts.length], [true, true, 1]);
    await S.stop(); const A = await saved(db, K.id); assert.equal(A.answers.length, 2); A.agrees();
  });
}

test('a server stopped at any moment under load: every confirmed answer is there, once, and the summary is right', async () => {
  const db = path.join(dir, 'kill.db'), K = await classOn(db), ok = new Set(); let S = K.S;
  const list = Object.values(BY_ID).filter((x) => x.week === 1).flatMap((x) => bodies(x.item, true)).map((b) => ({ ...b, sendId: sid() })), todo = new Map(); // each question's own answers go in order
  for (const b of list) todo.set(b.itemId, [...(todo.get(b.itemId) || []), b]);
  for (let round = 0; round < 6 && [...todo.values()].some((l) => l.length); round += 1) {
    const kill = round < 5 ? setTimeout(() => S.stop(), 4 + round * 9) : null;
    await Promise.all([...todo.values()].map(async (l) => { while (l.length) { let r; try { r = await call(S, K.cookie, 'POST', '/me/answers', l[0]); } catch { return; } assert.equal(r.status, 200, JSON.stringify(r.data)); ok.add(l.shift().sendId); } }));
    if (kill) { await S.gone; const A = await saved(db, K.id), ids = A.answers.map((a) => a.sendId); assert.equal(new Set(ids).size, ids.length); for (const x of ok) assert.ok(ids.includes(x), 'a confirmed answer is missing'); if (A.p) A.agrees(); S = await start(db); }
  }
  assert.equal(ok.size, list.length); await S.stop(); const A = await saved(db, K.id); assert.equal(A.answers.length, list.length); A.agrees();
});
