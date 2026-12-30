// What the server refuses or leaves out, by class setting: AI text, saved prompts, Study Pods, the AI first
// pass, the AI source and its page rule, and who may close reports. Fictional people, @example.edu emails.
import '../scripts/account-fetch.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createMemoryDocStore, createSqliteDocStore } from '../classroom/store.js';
import { createClassroomApp } from '../classroom/app.js';
import { NEW_CLASS, LEGACY } from '../classroom/settings.js';
import { clearAIText } from '../classroom/ai-text.js';

const site = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-set-'));
fs.writeFileSync(path.join(site, 'studio.html'), '<!doctype html><html><head><title>S</title></head><body>studio</body></html>');
fs.writeFileSync(path.join(site, 'login.html'), '<!doctype html><title>login</title>');
fs.writeFileSync(path.join(site, 'ai-course.json'), JSON.stringify({ parts: {}, prompts: [], facts: [], projects: [], weeks: [] }));
const PW = 'pw-' + Math.random().toString(36).slice(2, 12) + '-long';
const servers = [];
after(() => { servers.forEach((s) => s.close()); });

function client(base) {
  let cookie = '';
  async function call(method, p, body, extra = {}) {
    const headers = { ...(body ? { 'content-type': 'application/json' } : {}), ...(method !== 'GET' ? { 'x-cai-csrf': '1' } : {}), ...(cookie ? { cookie } : {}), ...extra };
    const r = await fetch(base + p, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
    for (const sc of r.headers.getSetCookie()) { const m = /cai_s=([^;]*)/.exec(sc); if (m) cookie = m[1] ? `cai_s=${m[1]}` : ''; }
    const text = await r.text(); let data = text; try { data = JSON.parse(text); } catch { /* a page */ }
    return { status: r.status, data, text, headers: r.headers };
  }
  return { get cookie() { return cookie; }, page: (p, extra) => call('GET', p, null, extra), get: (p) => call('GET', '/api/c' + p), post: (p, b) => call('POST', '/api/c' + p, b || {}), put: (p, b) => call('PUT', '/api/c' + p, b) };
}
const boot = (html) => JSON.parse(/window\.CAI_BOOT=(.*?);<\/script>/.exec(html)[1]);
/** A class on its own server: faculty, one TA for 001, one for 002, and one student in each section. */
async function klass({ newClass = NEW_CLASS, llm = null, store = createMemoryDocStore() } = {}) {
  const app = createClassroomApp({ store, llm, env: { COOKIE_SECURE: 'off', NODE_ENV: 'test', AI_CLASS_DAILY_TOKENS: '2000000', AI_CLASS_TOTAL_TOKENS: '9000000' }, siteDir: site, setupToken: 'code', logger: { error() {} }, newClass });
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); }); servers.push(server);
  const K = { store, base: `http://127.0.0.1:${server.address().port}` };
  K.fac = client(K.base);
  const s = await K.fac.post('/setup', { setupToken: 'code', name: 'Dr. Ada Quinn', email: 'quinn@example.edu', password: PW, sections: '001,002', termStart: new Date(Date.now() - 6 * 7 * 86400000).toISOString().slice(0, 10) });
  assert.equal(s.status, 201); K.cls = s.data.class; K.facId = s.data.user.id;
  const ta = async (name, body) => { const link = (await K.fac.post('/class/ta-invite', body)).data.link, c = client(K.base); const r = await c.post('/link/use', { token: link.split('#')[1], name, email: name.toLowerCase().replace(/\s/g, '') + '@example.edu', password: PW }); c.id = r.data.user.id; return c; };
  K.join = async (name, section, extra = {}) => { const c = client(K.base); const r = await c.post('/join', { code: K.cls.joinCode, name, email: name.toLowerCase().replace(/\s/g, '.') + '@example.edu', password: PW, consent: true, section, ...extra }); assert.equal(r.status, 201, r.text); c.id = r.data.user.id; return c; };
  K.ta1 = await ta('Tee One', { sections: ['001'] }); K.ta2 = await ta('Tee Two', { sections: ['002'] }); K.taAll = await ta('Tee All', { all: true });
  K.stu = await K.join('Maya Ortiz', '001'); K.stu2 = await K.join('Riley Morgan', '002');
  return K;
}
const llm = { id: 'fake', calls: 0, async complete({ json }) { this.calls += 1; return json ? { json: { criteria: [{ id: 'c1', score: 3, evidence: '', confidence: 0.5 }], flag: '' }, text: '{}' } : { text: 'hello' }; } };
const AI_STATE = () => ({ done: { 'w1-read': true }, library: [{ id: 'p1', text: 'WORK final prompt' }], plog: [{ tool: 'tutor', text: 'AITEXT q' }], wfb: { 'w1-reflect': 'AITEXT tip' }, coachDraft: { a: 'AITEXT' },
  prompt: { caption: { text: 'AITEXT', out: 'AITEXT', done: true } }, role: { msgs: [{ who: 'me', t: 'AITEXT' }], brief: 'WORK brief' }, build: { discount: { versions: [{ prompt: 'AITEXT', code: 'AITEXT' }], explain: ['WORK', 'WORK'], done: true } }, verify: { margin: { score: 3, reply: 'AITEXT' } }, trainer: { make: { tries: 1, reply: 'AITEXT' } } });

for (const [name, newClass] of [['a new class', NEW_CLASS], ['a class with today\'s settings', LEGACY]]) {
  test(`AI text sent to the server is dropped before it is stored, whatever the student chose: ${name}`, async () => {
    const K = await klass({ newClass });
    for (const promptConsent of [true, false, undefined]) {
      const s = await K.join('Kid ' + String(promptConsent), '001', { promptConsent });
      assert.equal((await s.put('/me/state/studio', { data: AI_STATE() })).status, 200);
      assert.equal((await s.put('/me/state/lab', { data: { memo: { text: 'WORK', review: { verdict: 'AITEXT' } }, plan: 1 } })).status, 200);
      assert.equal((await s.put('/me/state/companion', { data: { turns: [{ content: 'AITEXT' }], notes: ['WORK'] } })).status, 200);
      for (const app of ['studio', 'lab', 'companion']) {
        const kept = JSON.stringify(await K.store.get('state', `${s.id}:${app}`));
        assert.ok(!kept.includes('AITEXT'), kept); assert.ok(kept.includes('WORK'), kept);
      }
    }
  });
}

test('AI text stored before this rule goes back to its student once, and to nobody else', async () => {
  const K = await klass({ newClass: LEGACY });
  const key = `${K.stu.id}:studio`;
  await K.store.put('state', key, { userId: K.stu.id, classId: K.cls.id, app: 'studio', data: AI_STATE(), rev: 3 });
  const views = { own: await K.stu.get('/me/state/studio'), page: await K.stu.page('/'), export: await K.stu.get('/me/export'), records: await K.fac.get('/class/export.json'), stale: await K.stu.put('/me/state/studio', { data: {}, baseRev: 1 }) };
  assert.equal(views.stale.status, 409);
  const mine = ['page', 'export']; // the page moves it to the browser, and the download has it until then
  for (const [k, v] of Object.entries(views)) { assert.equal(v.text.includes('AITEXT'), mine.includes(k), k); assert.ok(v.text.includes('WORK'), k + ' keeps the student\'s work'); }
  const bootOf = async (c) => JSON.parse(/window\.CAI_BOOT=(.*?);<\/script>/.exec((await c.page('/')).text)[1]), rec = () => K.store.get('state', key);
  assert.ok(!JSON.stringify((await bootOf(K.stu)).state).includes('AITEXT'));
  // the first save doesn't lose it, nor does the one after
  for (const baseRev of [3, 4]) assert.equal((await K.stu.put('/me/state/studio', { data: { done: { n: baseRev } }, baseRev })).status, 200);
  assert.ok(!JSON.stringify((await rec()).data).includes('AITEXT'));
  const old = (await bootOf(K.stu)).oldText.studio; assert.equal(old.build.discount.versions[0].code, 'AITEXT'); assert.equal(old.plog.length, 1);
  assert.equal((await K.stu.get('/me/export')).data.state[0].oldText.plog[0].text, 'AITEXT q');
  for (const [who, p] of [[K.fac, '/class/export.json'], [K.fac, '/class/snapshot'], [K.ta1, '/class/snapshot'], [K.stu, '/me/state/studio'], [K.stu2, '/me/export']]) { const r = await who.get(p); assert.equal(r.status, 200, p); assert.ok(!r.text.includes('AITEXT') && !r.text.includes('oldText'), p); }
  // saying no to saved prompts takes the old prompts too; then the page says it has kept the rest
  await K.stu.post('/me/consent', { prompts: false }); assert.equal((await rec()).oldText.plog, undefined);
  assert.equal((await K.stu2.post('/me/state/studio/kept')).status, 200); assert.ok((await rec()).oldText, 'only your own');
  assert.equal((await K.stu.post('/me/state/nope/kept')).status, 400);
  const rev = (await rec()).rev; assert.equal((await K.stu.post('/me/state/studio/kept')).status, 200);
  assert.ok(!JSON.stringify(await rec()).includes('AITEXT')); assert.equal((await rec()).rev, rev, 'the page can go on saving');
  assert.equal((await bootOf(K.stu)).oldText, undefined); assert.equal((await K.stu.get('/me/export')).data.state[0].oldText, undefined);
  // also when the page says so before its first save
  await K.store.put('state', key, { userId: K.stu.id, classId: K.cls.id, app: 'studio', data: AI_STATE(), rev: 9 });
  await K.stu.post('/me/state/studio/kept'); assert.ok(!JSON.stringify(await rec()).includes('AITEXT')); assert.ok(JSON.stringify(await rec()).includes('WORK final prompt'));
});

test('clearing old AI text: counts first, then clears only that text', async () => {
  const store = createMemoryDocStore();
  await store.put('state', 'u1:studio', { userId: 'u1', classId: 'c', app: 'studio', data: AI_STATE(), rev: 4 });
  await store.put('state', 'u2:studio', { userId: 'u2', classId: 'c', app: 'studio', data: { done: {} }, rev: 1 });
  await store.put('state', 'u1:lab', { userId: 'u1', classId: 'c', app: 'lab', data: { memo: { text: 'WORK', review: { verdict: 'AITEXT' } } }, rev: 2 });
  await store.put('prompts', 'prm1', { userId: 'u1', classId: 'c', text: 'said yes to saving' });
  await store.put('state', 'u3:studio', { userId: 'u3', classId: 'c', app: 'studio', data: { done: {} }, oldText: { wfb: { a: 'AITEXT' } }, rev: 2 });
  const dry = await clearAIText(store);
  assert.deepEqual({ ...dry, kinds: undefined }, { applied: false, records: 4, withText: 3, people: 2, cleared: 0, savedPrompts: 1, kinds: undefined });
  assert.equal(dry.kinds['studio.plog'], 1); assert.equal(dry.kinds['lab.memo'], 1);
  assert.ok(!JSON.stringify(dry).includes('AITEXT'));
  assert.ok(JSON.stringify(await store.get('state', 'u1:studio')).includes('AITEXT'), 'a count changes nothing');
  assert.equal((await clearAIText(store, { apply: true })).cleared, 3);
  const s = await store.get('state', 'u1:studio');
  assert.ok(!JSON.stringify(s).includes('AITEXT')); assert.ok(JSON.stringify(s).includes('WORK final prompt')); assert.equal(s.rev, 4);
  assert.equal((await store.get('prompts', 'prm1')).text, 'said yes to saving', 'prompts saved with a yes are only counted');
  assert.equal((await clearAIText(store)).withText, 0);
});

test('the clear-ai-text script only counts unless it is told to apply', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cls-clr-')), 'c.db'), backend = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const open = async (fn) => { const s = await createSqliteDocStore(file); try { return await fn(s); } finally { await s.close(); } };
  await open((s) => s.put('state', 'u1:studio', { userId: 'u1', classId: 'c', app: 'studio', data: AI_STATE(), rev: 1 }));
  const run = (...a) => execFileSync(process.execPath, ['scripts/clear-ai-text.mjs', ...a], { cwd: backend, env: { ...process.env, CLASS_STORE: 'sqlite', CLASS_DB: file }, encoding: 'utf8' });
  const has = () => open(async (s) => JSON.stringify(await s.get('state', 'u1:studio')).includes('AITEXT'));
  assert.match(run(), /nothing was changed/i); assert.equal(await has(), true);
  assert.match(run('--dry-run'), /nothing was changed/i); assert.equal(await has(), true);
  assert.throws(() => run('--aply'), /Unknown option|Command failed/); assert.equal(await has(), true);
  assert.throws(() => run('--apply', '--dry-run'), /Command failed/); assert.equal(await has(), true);
  assert.match(run('--apply'), /cleared/i); assert.equal(await has(), false);
});

test('named prompts: a new class stores none and shows none; a class with today\'s settings keeps the student\'s choice', async () => {
  const K = await klass(), body = { prompts: [{ tool: 'promptlab', text: 'AITEXT caption', week: 1 }] };
  assert.equal((await K.stu.post('/me/prompts', body)).data.stored, 0);
  assert.equal((await K.store.find('prompts')).length, 0);
  // prompts saved while the class still collected them are not shown after it stops
  await K.store.put('prompts', 'old', { userId: K.stu.id, classId: K.cls.id, name: 'Maya Ortiz', text: 'AITEXT old', tool: 'tutor' });
  for (const c of [K.fac, K.ta1]) for (const p of ['/class/snapshot', '/class/snapshot?view=lite']) { const r = await c.get(p); assert.deepEqual(r.data.prompts, []); assert.ok(!r.text.includes('AITEXT')); }
  assert.ok(!(await K.fac.get('/class/export.json')).text.includes('AITEXT'));
  assert.ok((await K.stu.get('/me/export')).text.includes('AITEXT old'), 'the student can still download their own');
  assert.equal((await K.stu.get('/join/' + K.cls.joinCode)).data.savePrompts, false, 'the sign-up page does not ask');
  const L = await klass({ newClass: LEGACY });
  assert.equal((await L.stu.post('/me/prompts', body)).data.stored, 0, 'nothing is saved until the student says yes');
  await L.stu.post('/me/consent', { prompts: true });
  await L.stu.post('/me/prompts', body); assert.equal((await L.store.find('prompts')).length, 1);
  await L.stu.post('/me/consent', { prompts: false }); assert.equal((await L.stu.post('/me/prompts', body)).data.stored, 0);
  assert.equal((await L.stu.get('/join/' + L.cls.joinCode)).data.savePrompts, true);
});

test('Study Pods off: every route answers 404, and nothing about pods is sent; earned Pod XP stays', async () => {
  const K = await klass();
  const post = { id: 'pst1', classId: K.cls.id, userId: K.stu.id, name: 'Maya Ortiz', section: '001', week: 1, group: '001-1', kind: 'checkin', text: 'PODTEXT', screenshot: 'data:image/png;base64,AA', tags: [], replyTo: null, ts: new Date().toISOString() };
  await K.store.put('posts', 'pst1', post);
  await K.store.put('notes', 'n1', { userId: K.stu.id, classId: K.cls.id, kind: 'replies', title: 'Riley answered you', body: '', at: new Date().toISOString(), read: false });
  await K.store.put('notes', 'n2', { userId: K.stu.id, classId: K.cls.id, kind: 'announce', title: 'From Dr. Quinn', body: '', at: new Date().toISOString(), read: false });
  await K.store.put('podevents', `${K.stu.id}:checkin:1`, { userId: K.stu.id, classId: K.cls.id, kind: 'pod-checkin-complete' });
  const routes = [[K.stu, 'get', '/me/discuss/1'], [K.stu, 'post', '/me/discuss/1'], [K.stu, 'post', '/me/discuss/1/tag'], [K.stu, 'post', '/me/discuss/1/status'],
    [K.ta1, 'get', '/class/discuss/1'], [K.fac, 'get', '/class/discuss/1'], [K.ta1, 'get', '/class/discuss/shot/pst1'], [K.fac, 'post', '/class/discuss'], [K.ta1, 'post', '/class/discuss/remove']];
  for (const [c, m, p] of routes) assert.equal((await c[m](p, { id: 'pst1', postId: 'pst1', week: 1, prompt: 'x', text: 'x' })).status, 404, `${m} ${p}`);
  assert.equal((await K.store.get('posts', 'pst1')).text, 'PODTEXT', 'nothing was deleted');
  assert.equal((await K.stu.get('/me/export')).data.posts, undefined); assert.equal((await K.fac.get('/class/export.json')).data.posts, undefined);
  const notes = (await K.stu.get('/me/notes')).data; assert.deepEqual(notes.notes.map((n) => n.kind), ['announce']); assert.equal(notes.unread, 1);
  assert.equal(boot((await K.stu.page('/')).text).podXp, 25);
  assert.equal((await K.fac.post('/class/features', { pods: true })).status, 200);
  assert.equal((await K.stu.get('/me/discuss/1')).status, 200, 'and back on');
});

test('AI first pass off: refused for faculty and TAs, with or without an AI on the server', async () => {
  const K = await klass({ newClass: { ...NEW_CLASS, gradebook: 'studio', metRubric: false }, llm }), n = llm.calls;
  assert.equal((await K.stu.post('/me/submissions', { key: 'w1-build', text: 'The policy decides, and unclear cases go to a person.' })).status, 201);
  const id = encodeURIComponent(`${K.stu.id}:w1-build`);
  for (const c of [K.fac, K.ta1]) for (const body of [{}, { json: { criteria: [] } }]) assert.equal((await c.post(`/subs/${id}/ai`, body)).status, 403);
  assert.equal(llm.calls, n); assert.equal((await K.store.get('subs', `${K.stu.id}:w1-build`)).ai, null);
  assert.equal(boot((await K.fac.page('/')).text).aiGrade, false);
  for (const aiSource of ['off', 'student']) {
    await K.fac.post('/class/features', { aiGrading: true, aiSource });
    assert.equal((await K.ta1.post(`/subs/${id}/ai`)).status, 403, 'the server\'s model runs only when faculty chose it: ' + aiSource);
  }
  await K.fac.post('/class/features', { aiSource: 'usf' });
  assert.equal((await K.ta1.post(`/subs/${id}/ai`)).status, 200);
});

test('a TA\'s own AI key is never used on student work: a result made in the browser is refused', async () => {
  const K = await klass({ newClass: { ...LEGACY, aiSource: 'usf' } });
  await K.stu.post('/me/submissions', { key: 'w1-build', text: 'The policy decides, and unclear cases go to a person.' });
  for (const c of [K.ta1, K.fac]) { const r = await c.post(`/subs/${encodeURIComponent(K.stu.id + ':w1-build')}/ai`, { json: { criteria: [{ id: 'c1', score: 5, evidence: 'x', confidence: 1 }] } }); assert.equal(r.status, 403); assert.equal(r.data.error, 'own_key'); }
  assert.equal((await K.store.get('subs', `${K.stu.id}:w1-build`)).ai, null);
});

test('no class standing anywhere: only the student\'s own points', async () => {
  const K = await klass();
  for (let i = 0; i < 6; i++) await K.join('Extra Person' + 'abcdef'[i], '001');
  await K.stu.post('/me/events', { events: [{ verb: 'completed', object: 'w1-reflect', week: 1 }] });
  const r = await K.stu.get('/me/participation');
  assert.equal(r.data.standing, undefined); assert.equal(r.data.weeks[0].reflected, true);
  assert.ok(!/Top |Bottom|half|pct|band/.test(r.text), r.text);
});

const say = { messages: [{ role: 'user', content: 'hi' }] };
test('the open AI relay is closed for every class that chose an AI source; the course AI answers named tasks', async () => {
  const K = await klass({ llm }), n = llm.calls;
  for (const aiSource of ['student', 'off']) {
    assert.equal((await K.fac.post('/class/features', { aiSource })).data.settings.aiSource, aiSource);
    for (const c of [K.stu, K.ta1, K.fac]) assert.equal((await c.post('/ai', say)).status, 403, aiSource);
    assert.equal(boot((await K.stu.page('/')).text).ai, false);
  }
  assert.equal(llm.calls, n);
  await K.fac.post('/class/features', { aiSource: 'usf' });
  assert.equal((await K.stu.post('/ai', say)).status, 403);
  assert.equal((await K.stu.post('/ai/task', { task: 'general', fields: { question: 'What is a pivot table?' } })).data.text, 'hello');
  assert.equal(boot((await K.stu.page('/')).text).ai, true);
});

test('a class made before settings existed keeps the relay, but only if the server has a model', async () => {
  for (const model of [llm, null]) {
    const K = await klass({ llm: model }), c = await K.store.get('classes', K.cls.id); delete c.features; await K.store.put('classes', c.id, c);
    assert.equal((await K.stu.post('/ai', say)).status, model ? 200 : 503);
    if (!model) continue;
    // another setting changed later does not turn it off; choosing a source does
    await K.fac.post('/class/features', { goalTarget: 70 }); assert.equal((await K.stu.post('/ai', say)).status, 200);
    await K.fac.post('/class/features', { aiSource: 'student' }); assert.equal((await K.stu.post('/ai', say)).status, 403);
  }
});

test('class features: faculty only, unknown values dropped, the rest kept', async () => {
  const K = await klass();
  for (const c of [K.stu, K.ta1, client(K.base)]) assert.ok([401, 403].includes((await c.post('/class/features', { pods: true })).status));
  assert.equal((await K.fac.post('/class/features', { aiSource: 'chatgpt', junk: 1 })).status, 400);
  const r = await K.fac.post('/class/features', { aiSource: 'off', minCell: 2, junk: 1 });
  assert.deepEqual(r.data.settings, { ...NEW_CLASS, aiSource: 'off' });
  assert.equal(r.data.class.features.aiSource, 'off');
  assert.equal((await K.stu.get('/session')).data.class.features.aiSource, 'off');
  assert.equal((await K.store.get('classes', K.cls.id)).features.junk, undefined);
});

const connect = (r) => (/connect-src ([^;]*)/.exec(r.headers.get('content-security-policy')) || [])[1];
test('page rule: AI companies can be reached only when students may use their own key', async () => {
  const K = await klass(), hosts = [...fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../studio-ai.js'), 'utf8').matchAll(/(?:base:|const GEM=)"(https:\/\/[^/"]+)/g)].map((m) => m[1]).sort();
  assert.equal(hosts.length, 6);
  assert.deepEqual(connect(await K.stu.page('/')).split(' ').sort(), ["'self'", ...hosts].sort(), 'exactly the companies in studio-ai.js');
  for (const aiSource of ['usf', 'off']) { await K.fac.post('/class/features', { aiSource }); for (const c of [K.stu, K.ta1, K.fac]) assert.equal(connect(await c.page('/', { cookie: c.cookie + '; cai_ai_host=https%3A%2F%2Fai.example.edu' })), "'self'"); }
  assert.equal(connect(await client(K.base).page('/login')), "'self'");
  assert.match((await K.stu.page('/')).headers.get('content-security-policy'), /frame-ancestors 'self'; base-uri 'self'; form-action 'self'/);
});

test('page rule: a custom AI address the person saved is allowed for them, and nothing else gets in', async () => {
  const K = await klass(), at = async (v) => connect(await K.stu.page('/', { cookie: `${K.stu.cookie}; cai_ai_host=${encodeURIComponent(v)}` })).split(' ');
  const plain = (await at('')).length;
  for (const ok of ['https://ai.example.edu', 'http://localhost:11434', 'http://127.0.0.1:8000']) assert.ok((await at(ok)).includes(ok), ok);
  for (const no of ['http://ai.example.edu', 'https:', '*', "https://a.example; script-src *", 'https://*.example.edu', "'unsafe-inline'", 'https://a.example/path', 'https://u:p@a.example', 'x']) assert.equal((await at(no)).length, plain, no);
});

test('problem reports: faculty close any; a TA closes only their own or their students\'', async () => {
  const K = await klass(), made = {};
  for (const [k, c] of Object.entries({ stu: K.stu, stu2: K.stu2, ta1: K.ta1, ta2: K.ta2, fac: K.fac })) { await c.post('/report', { text: 'Problem from ' + k }); made[k] = (await K.store.find('reports')).find((r) => r.text.endsWith(' ' + k)).id; }
  const close = async (c, k) => (await c.post(`/reports/${made[k]}/done`)).status;
  for (const k of ['stu2', 'ta2', 'fac']) assert.equal(await close(K.ta1, k), 404, k);
  assert.equal(await close(K.taAll, 'ta2'), 404, 'a TA with all sections still can\'t close staff reports');
  assert.equal(await close(K.stu, 'stu'), 403);
  assert.ok((await K.store.find('reports')).every((r) => !r.done));
  assert.equal(await close(K.ta1, 'stu'), 200); assert.equal(await close(K.ta1, 'ta1'), 200); assert.equal(await close(K.fac, 'ta2'), 200);
  // after a transfer the new section's TA has the student's reports, and the old one does not
  await K.fac.post(`/students/${K.stu2.id}/section`, { section: '001' });
  assert.equal(await close(K.ta2, 'stu2'), 404); assert.equal(await close(K.ta1, 'stu2'), 200);
});

test('problem reports: each TA is shown exactly the ones they may close', async () => {
  const K = await klass();
  for (const [k, c] of Object.entries({ stu: K.stu, stu2: K.stu2, ta1: K.ta1, ta2: K.ta2, fac: K.fac })) await c.post('/report', { text: 'Problem from ' + k });
  const sees = async (c, q = '') => (await c.get('/class/snapshot' + q)).data.reports.map((r) => r.text.split(' ').pop()).sort();
  for (const q of ['', '?view=lite']) {
    assert.deepEqual(await sees(K.fac, q), ['fac', 'stu', 'stu2', 'ta1', 'ta2']);
    assert.deepEqual(await sees(K.ta1, q), ['stu', 'ta1']); assert.deepEqual(await sees(K.ta2, q), ['stu2', 'ta2']);
    assert.deepEqual(await sees(K.taAll, q), ['stu', 'stu2']);
  }
  for (const c of [K.ta1, K.ta2, K.taAll]) for (const r of (await c.get('/class/snapshot')).data.reports) assert.equal((await c.post(`/reports/${r.id}/done`)).status, 200);
  assert.deepEqual(await sees(K.ta1), []); assert.deepEqual(await sees(K.fac), ['fac']);
});

test('AI-use list: the server stores and returns only date, tool, week and score', async () => {
  const K = await klass(), ok = { d: '2027-03-01', t: 'tutor', w: 7, s: null };
  await K.stu.put('/me/state/studio', { data: { done: {}, aiuselog: [{ ...ok, text: 'AITEXT' }, { ...ok, d: 'AITEXT' }, { ...ok, t: 'AITEXT' }, { ...ok, s: 'AITEXT' }, 'AITEXT'] } });
  assert.deepEqual((await K.store.get('state', `${K.stu.id}:studio`)).data.aiuselog, [ok]);
  assert.deepEqual((await K.stu.get('/me/state/studio')).data.data.aiuselog, [ok]);
  assert.ok(!(await K.stu.page('/')).text.includes('AITEXT'));
  await K.stu.put('/me/state/studio', { data: { done: {}, aiuselog: 'AITEXT ' + 'x'.repeat(100) }, baseRev: 1 });
  assert.ok(!JSON.stringify(await K.store.get('state', `${K.stu.id}:studio`)).includes('AITEXT'));
});

test('password-reset requests from staff are shown to faculty only', async () => {
  const K = await klass(), anon = client(K.base);
  for (const email of ['quinn@example.edu', 'teetwo@example.edu', 'maya.ortiz@example.edu', 'riley.morgan@example.edu']) await anon.post('/reset-request', { email });
  const who = async (c, q = '') => (await c.get('/class/snapshot' + q)).data.resets.map((r) => r.email).sort();
  assert.equal((await who(K.fac)).length, 4);
  for (const q of ['', '?view=lite']) { assert.deepEqual(await who(K.ta1, q), ['maya.ortiz@example.edu']); assert.deepEqual(await who(K.taAll, q), ['maya.ortiz@example.edu', 'riley.morgan@example.edu']); }
});

test('discussion posts follow the student\'s section now, not the one they posted from', async () => {
  const K = await klass({ newClass: LEGACY });
  const p = (await K.stu.post('/me/discuss/1', { text: 'word '.repeat(45), screenshot: 'data:image/png;base64,AAAA' })).data.post;
  const sees = async (c) => Object.values((await c.get('/class/discuss/1')).data.groups).flat().some((x) => x.id === p.id);
  const shot = async (c) => (await c.get('/class/discuss/shot/' + p.id)).status;
  assert.deepEqual([await sees(K.ta1), await sees(K.ta2), await shot(K.ta1), await shot(K.ta2)], [true, false, 200, 404]);
  await K.fac.post(`/students/${K.stu.id}/section`, { section: '002' });
  assert.deepEqual([await sees(K.ta1), await sees(K.ta2), await shot(K.ta1), await shot(K.ta2)], [false, true, 404, 200]);
  assert.equal((await K.ta1.post('/class/discuss/remove', { id: p.id })).status, 404);
  assert.equal((await K.ta2.post('/class/discuss/remove', { id: p.id })).status, 200);
});

test('every class setting is read somewhere: a switch that does nothing is a broken promise', async () => {
  const fs = await import('node:fs'), { LEGACY } = await import('../classroom/settings.js'), dir = new URL('../classroom/', import.meta.url), root = new URL('../../../', import.meta.url);
  const code = [...fs.readdirSync(dir).filter((f) => f.endsWith('.js') && f !== 'settings.js').map((f) => new URL(f, dir)), ...fs.readdirSync(root).filter((f) => /^studio-(?!settings)[a-z]+\.js$/.test(f)).map((f) => new URL(f, root))]
    .map((f) => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')).join('\n');
  for (const k of Object.keys(LEGACY)) assert.ok(new RegExp(`\\b${k}\\b`).test(code), k + ' is offered but never used');
});
