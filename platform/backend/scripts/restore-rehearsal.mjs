// Redeploy and restore rehearsal on THIS computer, with fictional records and a throwaway SQLite file.
// It stands in for the LAUNCH.md staging rehearsal when no hosted environment is available.
//
//   node scripts/restore-rehearsal.mjs            (from platform/backend)
//
// Steps: start a server on a new database -> run the Week 12 rehearsal (setup, TA, student, submit,
// review, release, Canvas file) -> make a fresh invite link -> stop the server abruptly -> start it
// again on the same file ("redeploy") and check sign-in, the grade and the invite -> copy the database
// with SQLite's online backup -> start a SECOND server on the copy and check sign-in, submission
// history, the released grade and the Canvas import file. Prints timings. Deletes its files at the end.

import './account-fetch.mjs';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync, backup } from 'node:sqlite';

const here = path.dirname(fileURLToPath(import.meta.url));
const backend = path.join(here, '..');
const dir = mkdtempSync(path.join(tmpdir(), 'cai-restore-'));
const live = path.join(dir, 'live.db'), copy = path.join(dir, 'restored.db');
const setupToken = 'restore-' + Math.random().toString(36).slice(2, 10);
const pw = 'rehearsal-' + Math.random().toString(36).slice(2, 12);
const PUBLIC_URL = 'https://staging.cai3801.invalid';
const ports = { a: 8850, b: 8851 };
const t0 = Date.now();
const log = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`);
const fail = (m) => { console.log('FAIL ' + m); cleanup(); process.exit(1); };

let procs = [];
function start(db, port) {
  const p = spawn(process.execPath, ['classroom/server.js'], { cwd: backend, env: { ...process.env, CLASS_STORE: 'sqlite', CLASS_DB: db, PORT: String(port), HOST: '127.0.0.1', SETUP_TOKEN: setupToken, PUBLIC_URL, NUDGES: 'off', NODE_ENV: 'production', LLM_PROVIDER: 'none' }, stdio: ['ignore', 'pipe', 'pipe'] });
  p.stderr.on('data', (d) => process.stderr.write('  server: ' + d));
  procs.push(p);
  return p;
}
async function up(port) {
  const s = Date.now();
  for (;;) { try { const r = await fetch(`http://127.0.0.1:${port}/api/c/setup`); if (r.ok) return Date.now() - s; } catch { /* not yet */ } if (Date.now() - s > 20000) fail('server did not start on ' + port); await new Promise((r) => setTimeout(r, 150)); }
}
function cleanup() { for (const p of procs) try { p.kill('SIGKILL'); } catch { /* gone */ } try { rmSync(dir, { recursive: true, force: true }); } catch { /* in use */ } }
function client(port) {
  let cookie = '';
  return async (method, p, body) => {
    const r = await fetch(`http://127.0.0.1:${port}/api/c${p}`, { method, headers: { 'content-type': 'application/json', 'x-cai-csrf': '1', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) { const m = /cai_s=([^;]*)/.exec(sc); if (m) cookie = `cai_s=${m[1]}`; }
    const type = r.headers.get('content-type') || '';
    return { status: r.status, data: type.includes('json') ? await r.json() : await r.text() };
  };
}
async function checkServer(port, label, invite) {
  const fac = client(port), stu = client(port);
  if ((await fac('POST', '/login', { email: 'prof@rehearsal.test', password: pw })).status !== 200) fail(label + ': faculty sign-in');
  if ((await stu('POST', '/login', { email: 'riley@rehearsal.test', password: pw })).status !== 200) fail(label + ': student sign-in');
  const g = (await stu('GET', '/me/grades')).data.subs || [];
  const lab = g.find((x) => x.key === 'w12-lab');
  if (!lab || lab.status !== 'released' || !lab.scores) fail(label + ': released Week 12 grade missing ' + JSON.stringify(lab));
  if (!g.some((x) => x.key === 'w12-lab' && (x.submittedAt || x.at || x.ts))) fail(label + ': submission time missing ' + JSON.stringify(lab));
  const csv = await fac('GET', '/class/export-canvas.csv');
  const row = String(csv.data).split(/\r?\n/).find((l) => l.startsWith('Riley Morgan'));
  if (csv.status !== 200 || !row || !/,\d+\s*$/.test(row)) fail(label + ': Canvas row ' + row);
  if (invite) { const r = await fetch(`http://127.0.0.1:${port}/api/c/token/${invite}`); if (r.status !== 200) fail(label + ': invite link no longer opens (' + r.status + ')'); }
  log(`${label}: sign-in, submission history, released grade and Canvas row all present`);
  return csv.data;
}

try {
  log('1. new database at ' + live);
  const a = start(live, ports.a); log(`   server up in ${await up(ports.a)} ms`);
  log('2. Week 12 rehearsal (fictional people)');
  execFileSync(process.execPath, ['scripts/rehearse.mjs', `http://127.0.0.1:${ports.a}`, setupToken], { cwd: backend, env: { ...process.env, REHEARSAL_PASSWORD: pw }, stdio: 'inherit' });
  const fac = client(ports.a);
  await fac('POST', '/login', { email: 'prof@rehearsal.test', password: pw });
  const inv = await fac('POST', '/class/ta-invite', { all: true });
  const link = inv.data.link || '';
  if (!link.startsWith(PUBLIC_URL + '/')) fail('invite link does not use PUBLIC_URL: ' + link);
  const token = link.split('#').pop();
  log('3. invite link uses PUBLIC_URL: ' + link.replace(token, '<token>'));
  log('4. stop the server abruptly (SIGKILL), then start it again on the same file');
  a.kill('SIGKILL'); await new Promise((r) => a.once('exit', r));
  const sA = Date.now(); start(live, ports.a); await up(ports.a);
  log(`   back up in ${Date.now() - sA} ms`);
  await checkServer(ports.a, 'after redeploy', token);
  log('5. online backup of the live database (server still running)');
  const sB = Date.now();
  const src = new DatabaseSync(live); await backup(src, copy); src.close();
  log(`   backup took ${Date.now() - sB} ms; copy exists: ${existsSync(copy)}`);
  log('6. a second server on the restored copy');
  const sR = Date.now(); start(copy, ports.b); await up(ports.b);
  log(`   restored server up in ${Date.now() - sR} ms`);
  const csv = await checkServer(ports.b, 'restored copy', token);
  log('7. Canvas import preview from the restored copy:');
  console.log(String(csv).split(/\r?\n/).slice(0, 4).map((l) => '   ' + l).join('\n'));
  log('Restore rehearsal passed. Total ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s.');
} catch (e) { fail(e.stack || e.message); }
cleanup();
process.exit(0);
