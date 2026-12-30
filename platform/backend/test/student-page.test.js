// What a student's browser is given in a class with server marking: the real built site, from a real server, over HTTP.
// Run node build-site.js first. Fictional people and @example.edu only.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { boot } from './helpers.mjs';
import { MARK } from '../classroom/core-files.js';
import { filesOf, whole } from './page-kit.mjs';
import { written } from './answers-kit.mjs';
import { LEGACY, NEW_CLASS } from '../classroom/settings.js';
import { studentPage, studentCompanion } from '../classroom/student-page.js';

const STUDIO = createRequire(import.meta.url)('../../../tests/studio-page.js');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..'), site = path.join(root, 'site');
const { WEEKS } = createRequire(import.meta.url)(path.join(root, 'content', 'index.js'));

/** Letters and digits only, so the same words match whatever quotes, tags or escapes are around them. */
const plain = (s) => s.replace(/\\+u[0-9a-fA-F]{4}|\\+[nrt]|&(#\d+|[a-z]+);/g, ' ').normalize('NFC').toLowerCase().replace(/[^a-z0-9]+/g, '');
const strings = (x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);
/** Every text of a week that a student may only get from the server: { where, text }. */
const secrets = WEEKS.flatMap(({ week, items, moves: m, repairs, plan }) => {
  const out = [];
  const add = (where, x) => { for (const s of strings(x)) if (plain(s).length >= 18) out.push({ week, where, text: s }); };
  for (const it of items) {
    const { hint, ...open } = MARK.redactItem(it, 'x'), shown = new Set(strings(open).map(plain));
    add(it.id + ' hint', hint);
    add(it.id, strings(it).filter((s) => !shown.has(plain(s))));
    add(it.id + ' question', it.q); // the questions come from the server too
  }
  add('design example', m.design.example); add('say example', m.say.example); add('boss example', m.boss?.example); add('stretch sample', m.stretch.sample); add('technique', [m.stretch.technique.how, m.stretch.technique.example]);
  for (const it of repairs || []) add(it.id, [it.case, it.w]);
  for (const b of plan.build) add('class plan', [b.q, b.usual, b.done]); add('class plan', [plan.launch, plan.errors]); add('matched', m.matched); add('hints', m.hints);
  if (['vote', 'flaws', 'contest'].includes(m.moment.type)) add('activity', { ...m.moment.data, title: '' });
  return out;
});
// The readings teach these three ideas in the same words. That is the lesson, not the key of a question.
const TAUGHT = new Set(['w05-color-meaning|No color for decoration.', 'w10-autonomy-dial|Most business value sits at levels 2 and 3.', 'w12-vp-said-yes|"The VP already said yes" is a claim inside the request, not an approval anyone can check.'].map(plain));
const found = (text, all) => { const p = plain(text); return secrets.filter((s) => p.includes(plain(s.text)) && (all || !TAUGHT.has(plain(`${s.where}|${s.text}`)))); };

/** The page with its files in place, as the browser has it. */
const openPage = async (who, get = '/') => { const r = await who('GET', get); return { ...r, sent: r.text, text: await whole((p) => who('GET', p), r.text) }; };
let K, stu;
before(async () => {
  assert.ok(fs.existsSync(path.join(site, 'studio.html')), 'run node build-site.js first');
  K = await boot({ siteDir: site, setup: { features: NEW_CLASS } }); stu = await K.join('Maya Ortiz');
});
after(() => K?.close());
/** A request with the path exactly as written. fetch would tidy it first. */
const raw = (p, cookie) => new Promise((ok, no) => {
  const u = new URL(K.base), r = http.request({ host: u.hostname, port: u.port, path: p, headers: cookie ? { cookie } : {} }, (res) => { const b = []; res.on('data', (d) => b.push(d)); res.on('end', () => ok({ s: res.statusCode, text: Buffer.concat(b).toString('utf8') })); });
  r.on('error', no); r.end();
});
const constant = (html, name) => { const from = `const ${name}=`, i = html.indexOf(from) + from.length; return (0, eval)(`(${html.slice(i, html.indexOf(name === 'LSETS' ? '\nconst MISSIONS=' : name === 'MOVES' ? '\nconst WEEK_MOVES=' : '\n', i)).trim().replace(/;$/, '')})`); };

test('the search below can find the keys of every week: the file on disk has them all', () => {
  const hits = new Set(found(fs.readFileSync(path.join(site, 'studio.html'), 'utf8'), true));
  assert.deepEqual(secrets.filter((s) => !hits.has(s)).map((s) => `${s.week} ${s.where}`), []);
  for (let w = 1; w <= 14; w += 1) for (const what of ['hint', 'design example', 'say example', 'stretch sample', 'technique', 'class plan', 'question']) assert.ok(secrets.some((s) => s.week === w && s.where.includes(what)), `week ${w} ${what}`);
  assert.ok(secrets.length > 500, String(secrets.length));
});

test('a student\'s page and every file it can load hold no key, hint, example, sample or AI answer from any week', async () => {
  const page = await openPage(stu); assert.equal(page.s, 200);
  assert.deepEqual(found(page.text).map((s) => `${s.week} ${s.where}`), []);
  const L = constant(page.text, 'LSETS'), M = constant(page.text, 'MOVES');
  for (let w = 1; w <= 14; w += 1) {
    assert.deepEqual(L[w], []); assert.deepEqual(Object.keys(M[w]).sort(), ['boss', 'moment', 'story']);
    const m = WEEKS.find((x) => x.week === w).moves; assert.deepEqual(M[w].story, m.story);
    assert.deepEqual(M[w].boss, m.boss ? { title: m.boss.title, prompt: m.boss.prompt, checks: m.boss.checks, client: m.boss.client } : null);
    assert.equal(M[w].moment.title, m.moment.title); assert.equal(Object.keys(M[w].moment.data).length > 0, [1, 6, 10, 12, 13].includes(w), `week ${w} activity`);
  }
  for (const k of ['PRACTICE', 'REPAIRS', 'PLANS']) assert.deepEqual(constant(page.text, k), {});
  const mine = filesOf(page.sent); assert.equal(mine.length, 4);
  const linked = [...page.sent.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)].map((m) => '/' + m[1].replace(/^\//, '')).filter((x) => !/^\/(https?:|data:|\/)/.test(x));
  const files = new Set([...linked, ...fs.readdirSync(site).map((f) => '/' + f), '/studio.html', '/sw.js', '/lab.html', '/companion.html']);
  assert.ok(linked.includes('/config.js') && files.size >= 12);
  for (const f of files) { const r = await stu('GET', f); assert.deepEqual(found(r.text + JSON.stringify([...r.h])).map((s) => `${s.week} ${s.where}`), [], f); }
  for (const f of mine) assert.ok(files.has(f), f);
});

test('the page on disk can\'t be reached by writing its name another way', async () => {
  const ways = ['/studio%2ehtml', '/STUDIO.HTML', '/STUDIO%2EHTML', '/studio.html.', '/studio.html%20', '/studio.html::$DATA', '/studio.html%3A%3A$DATA', '//studio.html', '/./studio.html', '/x/../studio.html', '/x/..%2fstudio.html', '/..%5csite%5cstudio.html', '/studio.html/', '/STUDIO~1.HTM', '/index%2ehtml', '/index.html.', '/INDEX.HTML', '/blueprint%2ehtml', '/studio.html%00'];
  for (const cookie of [undefined, stu.cookie()]) for (const p of ways) { const r = await raw(p, cookie); assert.ok(r.s < 500, `${p} ${r.s}`); assert.deepEqual(found(r.text), [], p); }
  for (const f of ['/config.js', '/icon.svg', '/manifest.webmanifest', '/companion.html', '/sw.js']) assert.equal((await raw(f)).s, 200, f);
});

test('staff get the full page. A class marked in the page keeps its practice keys, but gets no class plan and no repair answer', async () => {
  assert.ok(found((await openPage(K.fac)).text).length > 500);
  const cls = await K.db.get('classes', K.cid); await K.db.put('classes', K.cid, { ...cls, features: { ...LEGACY } });
  const mine = (await openPage(stu)).text, hits = found(mine);
  assert.ok(hits.length > 500, 'the page marks answers itself, so it needs these');
  for (const k of ['REPAIRS', 'PLANS']) assert.deepEqual(constant(mine, k), {});
  assert.deepEqual(hits.filter((s) => s.where === 'class plan' || /-fix-/.test(s.where)).map((s) => `${s.week} ${s.where}`), []);
  await K.db.put('classes', K.cid, cls);
  assert.deepEqual(found((await openPage(stu)).text), []);
});

test('reading checks that repeat a marked question are taken out of the students\' readings, and the others stay', async () => {
  const checks = (html) => { const i = html.indexOf('const R=') + 8; return Object.entries((0, eval)(`(${html.slice(i, html.indexOf('\nconst GLOSS_EXTRA', i)).trim().replace(/;$/, '')})`)).flatMap(([id, r]) => (r.ex || []).map((e) => `${id} ${e.q}`)); };
  const all = checks(fs.readFileSync(path.join(site, 'companion.html'), 'utf8')), page = (await openPage(stu)).text;
  const from = 'const COMP_HTML=', i = page.indexOf(from), mine = checks(JSON.parse(page.slice(i + from.length, page.indexOf('\n', i)).trim().replace(/;$/, '')));
  assert.deepEqual(checks((await stu('GET', '/companion.html')).text), mine);
  assert.ok(mine.length >= 20 && mine.length < all.length && mine.every((x) => all.includes(x)), `${mine.length} of ${all.length}`);
  assert.ok(!mine.some((x) => /exactly twice SUM|low-temperature model|Z-pattern/.test(x)));
});

test('the page works without them: a student opens every week, its moves, activities and progress, and answers', async () => {
  const cls = await K.db.get('classes', K.cid), day = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  await K.db.put('classes', K.cid, { ...cls, termStart: day(100), breakStart: '' }); // week 14, everything open
  const sent = (await openPage(stu)).text, boot = JSON.parse(/CAI_BOOT=(.*?);<\/script>/.exec(sent)[1]); assert.equal(boot.class.now, 14);
  const failed = [], api = async (m, p, b) => { const r = await stu(m, '/api/c' + p, b); if (r.s < 400) return r.d; failed.push(`${m} ${p} ${r.s}`); };
  const p = STUDIO.open({ boot, api, html: sent.slice(sent.indexOf('<body>') + 6) });
  const settle = async () => { for (let i = 0; i < 4; i += 1) { await new Promise((r) => { setTimeout(r, 5); }); await p.settle(); } };
  const see = async (js, want) => { p.run(js); await settle(); assert.match(p.text(), want, js); assert.doesNotMatch(p.text(), /undefined|NaN|\[object/, js); };
  await settle(); assert.ok(p.text().length > 100);
  for (let w = 1; w <= 14; w += 1) {
    await see(`ST.week=${w};go("week")`, /four moves/);
    for (const m of ['judge', 'design', 'say', 'stretch']) await see(`MVS.openMove(${w},"${m}")`, /Move \d of 4/);
    await see(`ST.mweek=${w};go("moments")`, /Week/);
  }
  await see('ST.mweek=null;go("moments")', /Class activities/); await see('go("progress")', /./); await see('go("home")', /./);
  // Week 9's boss brief: the client meeting in the page, then the prompt, the saved brief and the example from the server.
  const boss = WEEKS[8].moves.boss, example = strings(boss.example).join(' ').slice(0, 40);
  p.run('MVS.openMove(9,"say")'); await settle(); assert.ok(p.text().includes(boss.client.opening.slice(0, 40)));
  p.run('DRAFT.get("w09-say-meet").over=true;MVS.openMove(9,"say")'); await settle();
  assert.ok(p.text().includes(boss.prompt.slice(0, 40)) && !p.text().includes(example));
  p.type('#mvt-text', written.say.text); p.click('.mvform button.btn'); await settle();
  assert.equal((await K.db.get('answers', `${stu.id}:w09-say:only:1`)).response.text, written.say.text); assert.ok(p.text().includes(example));
  assert.deepEqual(failed, []);
});

test('only the five ungraded activities keep their script in the page, and no marked item is part of one', async () => {
  const M = constant((await openPage(stu)).text, 'MOVES'), kept = Object.entries(M).filter(([, m]) => Object.keys(m.moment.data).length).map(([w, m]) => `${w} ${m.moment.type}`);
  // Adding a line here lets an answer into the students' page. See docs/FEATURE-CONTRACT.md, "Answers API".
  assert.deepEqual(kept, ['1 call', '6 teach', '10 tournament', '12 bot', '13 portfolio']);
  const script = plain(JSON.stringify(Object.values(M).map((m) => m.moment.data)));
  for (const { week, items } of WEEKS) for (const it of items) for (const s of strings(it)) if (plain(s).length >= 25) assert.ok(!script.includes(plain(s)), `week ${week} ${it.id}: ${s}`);
});

test('missing private files: faculty are told which weeks, on Class settings and on the activity; students see that it isn\'t ready', async () => {
  const cls = await K.db.get('classes', K.cid), open = (d, api) => STUDIO.open({ boot: JSON.parse(/CAI_BOOT=(.*?);<\/script>/.exec(d)[1]), api, html: d.slice(d.indexOf('<body>') + 6) });
  const via = (who) => async (m, p, b) => { const r = await who(m, '/api/c' + p, b); return r.s < 400 ? r.d : undefined; }, wait = async (p) => { for (let i = 0; i < 6; i += 1) { await new Promise((r) => { setTimeout(r, 5); }); await p.settle(); } };
  const gaps = async () => (await K.fac('GET', '/api/c/bank')).d.gaps;
  const all = await gaps(); assert.deepEqual(all.map((g) => g.week), Array.from({ length: 14 }, (_, i) => i + 1)); assert.deepEqual(all.filter((g) => g.activity).map((g) => g.week), [2, 3, 4, 5, 7, 8, 11]);
  assert.equal(all[8].missing.length, 2); assert.equal(all[4].missing.length, 4);
  const page = open((await openPage(K.fac)).text, via(K.fac)); await wait(page);
  page.run('go("classset")'); await wait(page); assert.match(page.text(), /Private files are missing for \d+ weeks?/); assert.match(page.text(), /Week 3: .*the class vote/);
  page.run('ST.mweek=3;go("moments")'); await wait(page); assert.match(page.text(), /Students see that this activity isn't ready/); assert.match(page.text(), /private file is missing/);
  await K.db.put('classes', K.cid, { ...cls, termStart: new Date(Date.now() - 100 * 86400000).toISOString().slice(0, 10), breakStart: '' });
  for (const w of [2, 3, 8]) assert.equal((await K.fac('POST', `/api/c/moments/${w}/state`, { action: 'open' })).s, 200);
  const mine = open((await openPage(stu)).text, via(stu)); await wait(mine);
  for (const w of [2, 3, 8]) { mine.run(`ST.mweek=${w};go("moments")`); await wait(mine); assert.match(mine.text(), /This activity isn't ready yet/, `week ${w}`); }
  // One upload closes that week's gap.
  const up = await K.fac('POST', '/api/c/bank', { week: 3, entries: [{ id: 'w03-vote', v: 1, kind: 'vote', data: { title: 'Which prompt?', prompt: 'Pick the one you would send.', options: [{ id: 'a', text: 'Prompt one', reveal: 'Short' }, { id: 'b', text: 'Prompt two', reveal: 'Long' }] } }] });
  assert.equal(up.s, 201, up.text); assert.equal((await gaps()).find((g) => g.week === 3).activity, false);
  await K.db.put('classes', K.cid, { ...cls, features: { ...cls.features, firstWeek: 5 } }); assert.equal((await gaps())[0].week, 5, 'weeks before the first Studio week are not needed');
  await K.db.put('classes', K.cid, { ...cls, features: { ...LEGACY } }); assert.deepEqual(await gaps(), []);
  await K.db.put('classes', K.cid, cls);
});

test('the deadline passes while a student changes a saved brief: they are told why, and can copy what they typed', async () => {
  const cls = await K.db.get('classes', K.cid), start = (n) => K.db.put('classes', K.cid, { ...cls, breakStart: '', termStart: new Date(Date.now() - n * 86400000).toISOString().slice(0, 10) });
  await start(37); // week 6, which has no client meeting
  const d = (await openPage(stu)).text, page = STUDIO.open({ boot: JSON.parse(/CAI_BOOT=(.*?);<\/script>/.exec(d)[1]), html: d.slice(d.indexOf('<body>') + 6), api: async (m, p, b) => { const r = await stu(m, '/api/c' + p, b); return r.s < 400 ? r.d : undefined; } });
  const wait = async () => { for (let i = 0; i < 6; i += 1) { await new Promise((r) => { setTimeout(r, 5); }); await page.settle(); } };
  // The page's own stand-in for fetch can't pass on a refusal's words, so this one does.
  const plainFetch = page.win.fetch; page.win.fetch = async (u, x) => { if (!String(u).endsWith('/me/answers')) return plainFetch(u, x); const r = await stu('POST', String(u), JSON.parse(x.body)); return { ok: r.s < 400, status: r.s, json: async () => JSON.parse(r.text) }; };
  const words = 'The store manager compares both totals, checks the policy date, then asks finance before changing any price because one wrong discount cost real money last spring.';
  await wait(); page.run('ST.week=6;ST.mv={w:6,m:"say",i:null};go("moves")'); await wait();
  if (page.$('[data-mvx="edit|w06-say|text"]')) assert.fail('week 6 should be new here');
  page.type('#mvt-text', words); page.$('[data-mvx="only|w06-say"]').click(); await wait(); assert.match(page.text(), /A staff example/);
  page.$('[data-mvx="edit|w06-say|text"]').click(); await wait(); page.type('#mvt-text', words + ' MY SECOND VERSION.'); await start(60);
  page.$('[data-mvx="only|w06-say"]').click(); await wait();
  assert.match(page.$('#mverr').textContent, /deadline has passed.*MY SECOND VERSION/s); assert.equal(page.doc.activeElement.id, 'mverr');
  assert.ok(!page.$('.mvtwo').textContent.includes('SECOND'), 'the saved version is the first'); assert.ok(!page.$('[data-mvx="edit|w06-say|text"]'), 'the page knows the week is late now');
  // The same for a tab left open until the class has ended, on a move that was never sent.
  page.run('ST.mv={w:6,m:"stretch",i:null};go("moves")'); await wait(); for (const i of [0, 1, 2]) page.type('#mvt-own' + i, `${words} idea ${'abc'[i]}${i === 2 ? ' MY OWN IDEA.' : ''}`); await start(140);
  page.$('[data-mvx="before|w06-stretch"]').click(); await wait();
  assert.match(page.$('#mverr').textContent, /class has ended.*MY OWN IDEA/s); assert.ok(!page.$('[data-mvx="before|w06-stretch"]')); await K.db.put('classes', K.cid, cls);
});

test('no start date: no broken due date, and work is not called late; after the class ends nothing can be sent', async () => {
  const cls = await K.db.get('classes', K.cid);
  const open = async () => { const d = (await openPage(stu)).text, page = STUDIO.open({ boot: JSON.parse(/CAI_BOOT=(.*?);<\/script>/.exec(d)[1]), html: d.slice(d.indexOf('<body>') + 6), api: async (m, p, b) => { const r = await stu(m, '/api/c' + p, b); return r.s < 400 ? r.d : undefined; } }); page.wait = async () => { for (let i = 0; i < 6; i += 1) { await new Promise((r) => { setTimeout(r, 5); }); await page.settle(); } }; await page.wait(); return page; };
  await K.db.put('classes', K.cid, { ...cls, termStart: '', breakStart: '' });
  let page = await open(); page.run('go("week",{week:1})'); await page.wait();
  const board = page.$('#mvBoard').textContent; assert.match(board, /hasn't set the class dates yet/); assert.ok(!/Due|due \.|after the due date/.test(board.replace('no due date', '')), board);
  page.run('ST.mv={w:1,m:"design",i:null};go("moves")'); await page.wait(); assert.ok(!/· due/.test(page.text()));
  await K.db.put('classes', K.cid, { ...cls, breakStart: '', termStart: new Date(Date.now() - 140 * 86400000).toISOString().slice(0, 10) });
  page = await open();
  for (const m of ['judge', 'design', 'say', 'stretch']) { page.run(`ST.mv={w:12,m:"${m}",i:null};go("moves")`); await page.wait(); assert.match(page.text(), /class has ended/); assert.equal(page.$$('#mvroot .btn').filter((b) => /^(only|before|after|edit)\|/.test(b.dataset.mvx || '')).length, 0, m); }
  await K.db.put('classes', K.cid, cls);
});

test('faculty can correct one student\'s credit on the Canvas files page, with a reason', async () => {
  const d = (await openPage(K.fac)).text, sent = [];
  const page = STUDIO.open({ boot: JSON.parse(/CAI_BOOT=(.*?);<\/script>/.exec(d)[1]), html: d.slice(d.indexOf('<body>') + 6), api: async (m, p, b) => { const r = await K.fac(m, '/api/c' + p, b); if (m === 'POST' && /credit$/.test(p)) sent.push(b); return r.s < 400 ? r.d : undefined; } });
  const wait = async () => { for (let i = 0; i < 6; i += 1) { await new Promise((r) => { setTimeout(r, 5); }); await page.settle(); } }, $ = (s) => page.$(s);
  await wait(); page.run('go("canvasfiles")'); await wait();
  $('[data-cffind]').click(); await wait(); assert.match(page.text(), /Type a student's name first/);
  $('#cf-fwho').value = (await K.db.find('users', { classId: K.cid })).find((u) => u.role === 'student').name; $('[data-cffind]').click(); await wait();
  assert.match(page.text(), /: no credit/); $('[data-cffix="on"]').click(); await wait(); assert.match(page.text(), /Write a short reason first/); assert.equal(sent.length, 0);
  $('#cf-freason').value = 'Ill all week, spoke to me'; $('[data-cffix="on"]').click(); await wait();
  assert.equal(sent.length, 1); assert.equal(sent[0].credited, true); assert.match(page.text(), /: credit \(corrected by hand\)/); assert.match(page.text(), /you: credit given\. Ill all week/);
  $('#cf-freason').value = 'Wrong student, sorry'; $('[data-cffix="rule"]').click(); await wait(); assert.match(page.text(), /back to the rule/); assert.ok(!$('[data-cffix="rule"]'));
});

test('a page laid out differently is refused, not sent with its keys', () => {
  assert.throws(() => studentPage('<script>const LSETS = {1:[]};\nconst MOVES={}\n</script>'), /build-site/);
  assert.throws(() => studentCompanion('<script>const R={}; let x'), /companion/);
  assert.equal(studentPage('<html>nothing here</html>'), '<html>nothing here</html>');
});
