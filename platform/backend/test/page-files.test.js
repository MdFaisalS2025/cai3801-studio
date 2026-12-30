// The Studio page in pieces: who gets which file, for how long a browser may keep it, and what happens when the page changes.
// Uses the real built site. Run node build-site.js first. Fictional people only.
import '../scripts/account-fetch.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { boot } from './helpers.mjs';
import { filesOf, whole } from './page-kit.mjs';
import { split } from '../classroom/page-files.js';
import { studentPage } from '../classroom/student-page.js';
import { sha256 } from '../classroom/security.js';
import { NEW_CLASS } from '../classroom/settings.js';

const STUDIO = createRequire(import.meta.url)('../../../tests/studio-page.js');
const site = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'site');
const DISK = fs.readFileSync(path.join(site, 'studio.html'), 'utf8');
/** Pieces of the filled-in keys from all over the full page, none of which is in the students' copy. */
const KEYS = (() => {
  const open = studentPage(DISK), out = [];
  for (const from of ['const LSETS=', 'const MOVES=', 'const PRACTICE=']) { const i = DISK.indexOf(from), to = DISK.indexOf(from === 'const LSETS=' ? '\nconst MISSIONS=' : '\n', i); for (let k = i + 200; k < to - 60; k += 400) { const s = DISK.slice(k, k + 60); if (!open.includes(s)) out.push(s); } }
  return out;
})();
const KEY = { test: (s) => KEYS.some((k) => s.includes(k)) }, hasKeys = (s) => assert.ok(KEY.test(s), 'the keys are here'), noKeys = (s, m) => assert.ok(!KEY.test(s), m || 'no keys here');
let K, off, stu, who;
/** One request, exactly as written, with nothing unpacked. */
const ask = (base, p, headers = {}) => new Promise((ok, no) => {
  const u = new URL(base), r = http.request({ host: u.hostname, port: u.port, path: p, headers }, (res) => { const b = []; res.on('data', (d) => b.push(d)); res.on('end', () => { const raw = Buffer.concat(b); ok({ status: res.statusCode, headers: res.headers, raw, text: raw.toString() }); }); });
  r.on('error', no); r.end();
});
const as = (name, more = {}) => ({ ...(name ? { cookie: 'cai_s=' + name } : {}), ...more });
const get = (name, p = '/', more) => ask(K.base, p, as(name, more));
const staffOnly = (html) => filesOf(html).filter((p) => p.startsWith('/app/staff/'));
before(async () => {
  K = await boot({ siteDir: site, setup: { features: { ...NEW_CLASS, groups: true } } }); stu = await K.join('Maya Ortiz');
  off = await boot({ siteDir: site, inner: K.db, env: { STUDIO_FILES: 'off' }, skipSetup: true });
  const person = (id, more) => ({ id, name: 'Fake ' + id, email: id + '@example.test', role: 'ta', sections: ['001'], ferpaTrainedAt: '2026-08-01', createdAt: new Date().toISOString(), ...more });
  const mine = await K.db.get('classes', K.cid); await K.db.put('classes', K.cid, { ...mine, termStart: new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10), breakStart: '' });
  await K.db.put('classes', 'cls_other', { ...(await K.db.get('classes', K.cid)), id: 'cls_other', joinCode: 'ZZZ999' });
  who = { ta: person('usr_ta', { classId: K.cid }), untrained: person('usr_new', { classId: K.cid, ferpaTrainedAt: null }), gone: person('usr_gone', { classId: K.cid, disabled: true }),
    otherTa: person('usr_ota', { classId: 'cls_other' }), otherFac: person('usr_ofac', { classId: 'cls_other', role: 'faculty' }), fac: await K.db.get('users', K.facId), stu: await K.db.get('users', stu.id) };
  for (const [n, u] of Object.entries(who)) { await K.db.put('users', u.id, u); await K.db.put('sessions', sha256(n), { userId: u.id, exp: Date.now() + 3600_000 }); }
});
after(async () => { await K?.close(); await off?.close(); });

test('put back together, the page is the built one, to the last character and in the same order', async () => {
  for (const [n, want] of [['stu', studentPage(DISK)], ['fac', DISK], ['ta', DISK]]) {
    const sent = (await get(n)).text; assert.ok(!/<script[^>]*\b(async|defer|type)\b/.test(sent));
    const all = await whole((p) => get(n, p), sent), head = all.indexOf('<head>') + 6, meta = all.indexOf('<meta charset', head);
    assert.equal(all.slice(0, head) + all.slice(meta).replace(/^/, '\n'), want, n);
    assert.equal([...all.slice(head, meta).matchAll(/<script>/g)].length, 2, 'only the person\'s data and the reload message are added');
    assert.ok(sent.length < 600_000 && sent.replace(/window\.CAI_BOOT=.*?<\/script>/, '').length < 6000, n);
  }
});

test('student files: kept for a year under a name that follows the content, and the same bytes in every packing', async () => {
  const sent = (await get('stu')).text, list = filesOf(sent); assert.equal(list.length, 4); assert.deepEqual(staffOnly(sent), []);
  await K.app.locals.warmPage();
  for (const p of list) {
    const plain = await get(null, p), gz = await get(null, p, { 'accept-encoding': 'gzip' }), br = await get(null, p, { 'accept-encoding': 'gzip, deflate, br' });
    assert.deepEqual([plain.status, gz.headers['content-encoding'], br.headers['content-encoding']], [200, 'gzip', 'br'], p);
    assert.ok(zlib.gunzipSync(gz.raw).equals(plain.raw) && zlib.brotliDecompressSync(br.raw).equals(plain.raw) && br.raw.length < gz.raw.length);
    assert.ok(p.includes(sha256(plain.text).slice(0, 20)), 'named by its content');
    assert.deepEqual([plain.headers['cache-control'], plain.headers['x-content-type-options'], plain.headers['cross-origin-resource-policy']], ['private, max-age=31536000, immutable', 'nosniff', 'same-origin']);
    assert.match(plain.headers['content-type'], p.endsWith('.js') ? /^text\/javascript; charset=utf-8/ : /^text\/css; charset=utf-8/); assert.match(plain.headers.vary, /Accept-Encoding/);
    noKeys(plain.text); assert.equal(plain.headers['set-cookie'], undefined);
  }
  const page = await get('stu'); assert.equal(page.headers['cache-control'], 'no-store'); assert.match(page.text, /Maya Ortiz/);
});

test('staff files: refused to a student, a signed-out person and staff of another class, by their exact names', async () => {
  const list = staffOnly((await get('fac')).text); assert.ok(list.length >= 1);
  assert.deepEqual(staffOnly((await get('ta')).text), list);
  hasKeys((await Promise.all(list.map((p) => get('fac', p)))).map((r) => r.text).join('')); assert.ok(KEYS.length > 100);
  for (const p of list) {
    const ok = await get('ta', p); assert.equal(ok.status, 200);
    assert.equal(ok.headers['cache-control'], 'private, no-cache'); assert.match(ok.headers.vary, /Cookie/);
    for (const [n, status] of [[null, 401], ['made-up', 401], ['gone', 401], ['stu', 403], ['untrained', 403], ['otherTa', 404], ['otherFac', 404]]) {
      for (const more of [{}, { 'if-none-match': ok.headers.etag }, { 'if-none-match': '*' }]) {
        const r = await get(n, p, more); assert.equal(r.status, status, `${n} ${JSON.stringify(more)}`);
        assert.equal(r.headers['cache-control'], 'no-store'); assert.ok(r.raw.length < 300 && !KEY.test(r.text));
      }
    }
    // no other way in: not as a student file, not from the site folder, not under another class's address
    const name = p.split('/').pop();
    for (const q of ['/app/' + name, '/' + name, '/app/staff/' + name, `/app/x/../staff/${K.cid}/${name}`, `/app/staff%2f${K.cid}%2f${name}`, `/app//staff/${K.cid}/${name}`, `/APP/STAFF/${K.cid}/${name}`]) {
      const r = await get('stu', q); assert.ok(r.status >= 300 && !KEY.test(r.text), `${q} ${r.status}`);
    }
  }
});

test('a staff file is asked for again each time: 304 while signed in, refused after sign-out', async () => {
  const [p] = staffOnly((await get('ta')).text), first = await get('ta', p), again = { 'if-none-match': first.headers.etag, 'accept-encoding': 'gzip' };
  const same = await get('ta', p, again); assert.deepEqual([same.status, same.raw.length], [304, 0]);
  const out = await fetch(K.base + '/api/c/logout', { method: 'POST', headers: { cookie: 'cai_s=ta', 'x-cai-csrf': '1', 'content-type': 'application/json' }, body: '{}' }); assert.equal(out.status, 200);
  assert.equal((await get('ta', p, again)).status, 401);
  assert.equal((await get('stu', p, again)).status, 403, 'someone else on the same browser');
  await K.db.put('sessions', sha256('ta'), { userId: who.ta.id, exp: Date.now() + 3600_000 });
});

test('the access log: the page has its row, a file adds none, a refusal is written down', async () => {
  const rows = () => K.db.find('accesslog', { classId: K.cid }), [p] = staffOnly((await get('fac')).text), n = (await rows()).length;
  await get('fac', p); await get('ta', p); assert.equal((await rows()).length, n);
  const mine = (await rows()).filter((r) => r.action === 'open page file');
  assert.deepEqual([...new Set(mine.map((r) => `${r.staffId} ${r.allowed} ${r.why}`))].sort(), [`${stu.id} false role`, 'usr_new false training'].sort());
  assert.ok((await K.db.find('accesslog', { classId: 'cls_other' })).every((r) => r.allowed === false && r.why === 'missing'));
});

/** A server on its own copy of the built page, which a test can change. */
async function copy(t, change) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-page-')), file = path.join(dir, 'studio.html'); let n = 0;
  const put = (html) => { fs.writeFileSync(file, html); n += 5; fs.utimesSync(file, new Date(), new Date(Date.now() + n * 1000)); };
  fs.writeFileSync(path.join(dir, 'login.html'), '<!doctype html><title>login</title>'); put(change(DISK));
  const x = await boot({ siteDir: dir, setup: { features: NEW_CLASS } }); t.after(() => x.close());
  return { x, put, s: await x.join('Lee Park') };
}

test('a new version: an old file name gets a clear answer that is not kept, and the page names the new ones', async (t) => {
  const { x, put, s } = await copy(t, (h) => h), old = [...filesOf((await s('GET', '/')).text), ...filesOf((await x.fac('GET', '/')).text)];
  for (const p of old) assert.equal((await x.fac('GET', p)).s, 200);
  put(DISK.replace('<style>', '<style>/* new */').replaceAll('\nconst COMP_HTML=', '\n/* new */const COMP_HTML=').replace('/* =================== course model', '/* new =================== course model').replace('\nconst DESK_CSS=', '\n/* new */\nconst DESK_CSS='));
  for (const p of old) { const r = await x.fac('GET', p); assert.deepEqual([r.s, r.h.get('cache-control')], [410, 'no-store'], p); assert.match(r.text, /Reload the page/); }
  const now = filesOf((await s('GET', '/')).text); assert.equal(now.length, 4); assert.ok(now.every((p) => !old.includes(p)));
  for (const p of now) assert.equal((await s('GET', p)).s, 200);
});

test('a page laid out differently goes out whole, still without its keys for students, and the log says so', async (t) => {
  for (const [what, change] of [
    ['a script with attributes', (h) => h.replace('\n<script>\nconst DESK_CSS=', '\n<script data-x="1">\nconst DESK_CSS=')],
    ['no closing tag', (h) => h.replace(/<\/html>\s*$/, '')],
    ['a script tag in an open comment', (h) => h.replace('\nconst DESK_CSS=', '\n/* <!-- <script */const DESK_CSS=')],
    ['text outside the files', (h) => h.replace('</body>\n</html>', `<p>${'x'.repeat(40_000)}</p></body>\n</html>`)],
  ]) await t.test(what, async (t2) => {
    const { x, s } = await copy(t2, change), a = await s('GET', '/'), b = await x.fac('GET', '/');
    assert.deepEqual([a.s, b.s, filesOf(a.text).length, filesOf(b.text).length], [200, 200, 0, 0]);
    noKeys(a.text); hasKeys(b.text); assert.ok(x.logs.some((l) => /laid out differently/.test(l)));
  });
  await t.test('keys that can\'t be taken out: no page for students, and staff still work', async (t2) => {
    const { x, s } = await copy(t2, (h) => h.replace('const PRACTICE=', 'const PRACTICE =')), a = await s('GET', '/'), b = await x.fac('GET', '/');
    assert.equal(a.s, 500); noKeys(a.text); assert.equal(b.s, 200);
    assert.equal(filesOf(b.text).length, staffOnly(b.text).length, 'without a student page there is nothing to call a student file');
    for (const p of staffOnly(b.text)) assert.equal((await s('GET', p)).s, 403);
  });
  assert.equal(split('<!doctype html><html><head></head><body>S</body></html>'), null);
});

test('a class marked in the page: its students get the one page as before, and no staff file', async () => {
  const c = await K.db.get('classes', K.cid); await K.db.put('classes', K.cid, { ...c, features: { ...c.features, serverMarking: false } });
  try { const r = await get('stu'); assert.equal(r.status, 200); assert.deepEqual(filesOf(r.text), []); } finally { await K.db.put('classes', K.cid, c); }
});

test('the page as one file and in pieces: every page of every role shows the same', async () => {
  for (const n of ['stu', 'ta', 'fac']) {
    const seen = [], me = JSON.parse(/CAI_BOOT=(.*?);<\/script>/.exec((await get(n)).text)[1]); // the same data for both, so only the page can differ
    for (const base of [off.base, K.base]) {
      const sent = await ask(base, '/', as(n)); assert.equal(filesOf(sent.text).length > 0, base === K.base);
      const html = await whole((p) => ask(base, p, as(n)), sent.text);
      const api = async (m, p) => { if (m !== 'GET') return {}; const r = await get(n, '/api/c' + p); return r.status < 400 ? JSON.parse(r.text) : undefined; };
      const p = STUDIO.open({ boot: me, api, html: html.slice(html.indexOf('<body>') + 6) }), views = JSON.parse(p.run('JSON.stringify(PERSONAS[ST.persona].nav.map((x) => x[0]))')), out = {};
      await p.settle(); assert.ok(views.length > 5, views.join());
      for (const v of views) { p.run(`go(${JSON.stringify(v)})`); for (let i = 0; i < 3; i += 1) { await new Promise((r) => { setTimeout(r, 5); }); await p.settle(); } out[v] = p.text(); assert.ok(out[v].length > 20, v); assert.doesNotMatch(out[v], /undefined|NaN|\[object/, `${n} ${v}`); }
      seen.push(out);
    }
    assert.deepEqual(seen[1], seen[0], n);
  }
});

test('the reload message: only for these files, only while the page loads, and it stops the rest', async () => {
  const guard = /<script>(\(function\(\)\{addEventListener\("error".*?)<\/script>/s.exec((await get('stu')).text.replace(/<script>window\.CAI_BOOT=.*?<\/script>/, ''))[1];
  const run = (tagName, src, readyState) => {
    let on, stopped = 0; const btn = { focus() {} }, body = {}, document = { readyState, body, querySelector: () => btn };
    new Function('addEventListener', 'window', 'document', 'location', guard)((t, f, cap) => { assert.deepEqual([t, cap], ['error', true]); on = f; }, { stop: () => { stopped += 1; } }, document, { origin: 'https://s.example', reload() { stopped += 10; } });
    on({ target: { tagName, src } }); btn.onclick?.(); return { stopped, html: body.innerHTML || '' };
  };
  const r = run('SCRIPT', 'https://s.example/app/studio.x.js', 'loading'); assert.equal(r.stopped, 11); assert.match(r.html, /Your saved work is safe/);
  for (const a of [['SCRIPT', 'https://s.example/config.js', 'loading'], ['IMG', 'https://s.example/app/x', 'loading'], ['SCRIPT', 'https://s.example/app/studio.x.js', 'complete'], ['SCRIPT', 'https://other.example/app/a.js', 'loading']]) assert.deepEqual(run(...a), { stopped: 0, html: '' });
});

test('the service worker keeps nothing', () => { assert.doesNotMatch(fs.readFileSync(path.join(site, 'sw.js'), 'utf8'), /\bcaches\b|["']fetch["']|indexedDB/); });
