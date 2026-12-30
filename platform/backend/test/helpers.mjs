// A classroom server for tests, on a store that can be slowed down or made to fail.
import '../scripts/account-fetch.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMemoryDocStore } from '../classroom/store.js';
import { createClassroomApp } from '../classroom/app.js';

/** Wraps a store. ctl.delay: ms added to every call. ctl.fail(op, coll, args): return true to make that call fail.
 *  ctl.before(op, coll, args): awaited first, so a test can hold one call. ctl.calls counts "op:coll". */
export function faultyStore(inner = createMemoryDocStore()) {
  const ctl = { delay: 0, fail: null, before: null, calls: {}, inner };
  const store = { kind: inner.kind, async close() { ctl.closed = true; return inner.close(); } };
  for (const op of ['get', 'put', 'create', 'putIf', 'putMany', 'del', 'find']) {
    store[op] = async (...a) => {
      const n = `${op}:${a[0]}`; ctl.calls[n] = (ctl.calls[n] || 0) + 1;
      if (ctl.before) await ctl.before(op, a[0], a);
      if (ctl.fail?.(op, a[0], a)) throw new Error('database down');
      const wait = () => new Promise((r) => setTimeout(r, ctl.delay));
      // A read sees the data as it was when it arrived at the database, and the answer takes time to come back.
      if (op === 'get' || op === 'find') { const v = await inner[op](...a); if (ctl.delay) await wait(); return v; }
      if (ctl.delay) await wait();
      return inner[op](...a);
    };
  }
  return { store, ctl };
}

const site = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-hard-'));
fs.writeFileSync(path.join(site, 'studio.html'), '<!doctype html><html><head></head><body>studio</body></html>');
fs.writeFileSync(path.join(site, 'ai-course.json'), JSON.stringify({ parts: {}, prompts: [], facts: [], projects: [], weeks: [] }));
fs.writeFileSync(path.join(site, 'login.html'), '<!doctype html><title>login</title>');
export const PW = 'fictional pass phrase 1';

export async function boot({ llm = null, env = {}, clock, inner, siteDir = site, setup = {}, skipSetup = false, limits } = {}) {
  const { store, ctl } = faultyStore(inner);
  const logs = [];
  const logger = Object.fromEntries(['error', 'warn', 'log'].map((k) => [k, (...a) => logs.push(a.map(String).join(' '))]));
  const app = createClassroomApp({ store, llm, env: { NODE_ENV: 'test', COOKIE_SECURE: 'off', AI_CLASS_DAILY_TOKENS: '2000000', AI_CLASS_TOTAL_TOKENS: '9000000', ...env }, siteDir, setupToken: 's', logger, ...(limits ? { limits } : {}), ...(clock ? { clock } : {}) });
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const client = () => {
    let ck = '', known = ''; // the session, and the cookie of a browser that has signed in before
    const c = async (method, p, body, h = {}) => {
      const r = await fetch(base + p, { method, redirect: 'manual', headers: { 'content-type': 'application/json', 'x-cai-csrf': '1', ...(ck || known ? { cookie: [ck, known].filter(Boolean).join('; ') } : {}), ...h }, body: body === undefined ? undefined : JSON.stringify(body) });
      const m = /cai_s=([^;]*)/.exec(r.headers.get('set-cookie') || ''); if (m) ck = `cai_s=${m[1]}`;
      const k = /cai_k=([^;]*)/.exec(r.headers.get('set-cookie') || ''); if (k) known = `cai_k=${k[1]}`;
      const text = await r.text(); let data = text; try { data = JSON.parse(text); } catch { /* not JSON */ }
      return { s: r.status, d: data, text, h: r.headers };
    };
    c.cookie = () => ck; c.known = (v) => (v === undefined ? known : (known = v));
    return c;
  };
  const fac = client();
  const x = { app, server, base, store, ctl, db: ctl.inner, logs, client, fac, close: () => new Promise((r) => { server.close(r); server.closeAllConnections(); }) };
  if (skipSetup) return x;
  const st = await fac('POST', '/api/c/setup', { setupToken: 's', name: 'Prof Example', email: 'prof@example.test', password: PW, sections: '001,002', ...setup });
  if (st.s !== 201) { await x.close(); throw new Error('setup: ' + st.text); }
  Object.assign(x, { cid: st.d.class.id, code: st.d.class.joinCode, facId: st.d.user.id, setup: st.d });
  let n = 0;
  x.join = async (name = 'Ann Example', section = '001', email = `s${++n}@example.test`) => {
    const c = client();
    const r = await c('POST', '/api/c/join', { code: x.code, name, email, password: PW, consent: true, section });
    c.res = r; c.id = r.d.user?.id; c.email = email;
    return c;
  };
  return x;
}
export const later = (ms) => new Promise((r) => setTimeout(r, ms));
export const WORK = 'A long enough piece of work about a sales forecast.';
