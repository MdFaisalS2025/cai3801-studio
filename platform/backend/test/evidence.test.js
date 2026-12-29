// Term evidence: the sums, the small-group rules, double marking, the tests and the week 14 total. Fictional people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boot, WORK, PW } from './helpers.mjs';
import { agreement, moveShares, callTotal, classLines, fromSnapshots, fromSubs, safeAgreement, split, step, studentLines, tens, termReport, withoutName } from '../classroom/evidence-math.js';

const COMPS = [{ id: 'a', name: 'Skill A' }, { id: 'b', name: 'Skill B' }];
const range = (n) => Array.from({ length: n }, (_, i) => i);
/** n people; early and late are functions of the person's number. */
const results = (n, early, late, comp = 'a') => range(n).flatMap((i) => [{ who: 'p' + i, week: 3, comp, met: early(i), fresh: true }, { who: 'p' + i, week: 10, comp, met: late(i), fresh: true }]);

/* ---------- sums ---------- */
test('agreement: percent, and a measure that allows for luck', () => {
  // 20 pairs: 10 both met, 5 both not met, 5 differ (first met, second not). Kappa by hand: po .75, pe .75*.5+.25*.5 = .5, so .5.
  const p = [...range(10).map(() => [true, true]), ...range(5).map(() => [false, false]), ...range(5).map(() => [true, false])];
  assert.deepEqual(agreement(p), { n: 20, percent: 0.75, kappa: 0.5, few: false });
  assert.equal(agreement(p.slice(0, 19)).few, true);
  assert.equal(agreement(range(30).map(() => [true, true])).kappa, null, 'every mark the same says nothing about luck');
  assert.deepEqual(agreement([]), { n: 0, percent: null, kappa: null, few: true });
});
test('agreement is hidden until it covers enough different students', () => {
  const list = (people) => range(30).map((i) => ({ who: 'p' + (i % people), pair: [true, i % 2 === 0] }));
  assert.equal(safeAgreement(list(9), 10), null); assert.equal(safeAgreement(list(10), 10).n, 30);
});
test('counts are rounded, ends are blunted, and a split with one small part is left out as a whole', () => {
  assert.equal(tens(9, 10), null); assert.equal(tens(47, 10), 50); assert.equal(tens(14, 10), 10);
  assert.equal(step(1).text, '90% or more'); assert.equal(step(0).text, 'under 10%'); assert.equal(step(0.52).text, 'about 50%');
  assert.equal(split([20, 20, 9], 10), null); assert.equal(split([20, 20, 0], 10), null); assert.equal(split([20, 20, 10], 10).length, 3);
});

test('term report: the same people early and late, with where they moved', () => {
  const r = termReport({ comps: COMPS, results: [...results(60, (i) => i < 25, (i) => i >= 10 && i < 55), { who: 'only-early', week: 2, comp: 'a', met: true, fresh: true }], min: 10 })[0];
  // early met 25 of 60, late met 45 of 60. Up: 25..54 = 30. Down: 0..9 = 10. Same: 20.
  assert.equal(r.people, 60); assert.equal(r.early.text, 'about 40%'); assert.equal(r.late.text, 'about 75%');
  assert.deepEqual(Object.values(r.moved).map((x) => x.text), ['about 50%', 'about 35%', 'about 15%']);
  assert.equal(r.results, 120);
});
test('term report: fewer than the class limit shows nothing at all', () => {
  const [a, b] = termReport({ comps: COMPS, results: results(9, () => true, () => true), notes: { b: 'New lab data' }, min: 10 });
  assert.deepEqual([a.shown, a.results, a.early, b.shown, b.change], [false, null, undefined, false, 'New lab data']);
  assert.equal(termReport({ comps: COMPS, results: results(24, () => true, () => true), min: 25 })[0].shown, false, 'a class may ask for more than 10');
});
test('a small section cannot be worked out by subtraction: section spread needs every section to be large enough', () => {
  const run = (cut) => termReport({ comps: COMPS, results: results(60, () => true, (i) => i % 2 === 0), sectionOf: (w) => (+w.slice(1) < cut ? '001' : '002'), min: 10 })[0];
  assert.equal(run(9).sections, null); assert.equal(run(51).sections, null);
  assert.deepEqual(run(30).sections, { low: step(0.5), high: step(0.5) });
  const none = termReport({ comps: COMPS, results: results(60, () => true, () => true), sectionOf: (w) => (+w.slice(1) < 57 ? '001' : null), min: 10 })[0];
  assert.equal(none.sections, null, 'people without a section count as a section of their own');
});
test('one more person joining never moves a shown number by one', () => {
  const at = (n) => termReport({ comps: COMPS, results: results(n, () => false, (i) => i < 30), min: 10 })[0];
  const [x, y] = [at(56), at(57)]; assert.deepEqual([x.people, x.late, x.results], [y.people, y.late, y.results]);
});
test('Canvas copies: a repeated result is not a new piece, and only released met or not met work counts here', () => {
  const row = (met) => ({ userId: 'u1', results: { a: { score: 1, met } } });
  const l = fromSnapshots([{ week: 4, rows: [row(true)] }, { week: 2, rows: [row(false)] }, { week: 3, rows: [row(false)] }]);
  assert.deepEqual(l.map((r) => [r.week, r.met, r.fresh]), [[2, false, true], [3, false, false], [4, true, true]]);
  const sub = { key: 'w3-build', week: 3, userId: 'u', status: 'released', rubricVer: 4, ta: { s1: 1, s2: 0 } }, rub = () => [{ id: 's1', comp: 'a' }, { id: 's2', comp: 'b' }];
  assert.equal(fromSubs([sub, { ...sub, rubricVer: 3 }, { ...sub, status: 'faculty' }], rub).length, 2);
});

test('competencies: thin evidence is said, and labs stay on their own line', () => {
  const progress = (n, first = 1) => ({ items: Object.fromEntries(range(n).map((i) => ['i' + i, { week: 2, wk: 2, comp: 'a', first }])) });
  const lab = [{ who: 'u', userId: 'u', comp: 'a', week: 3, met: false }, { who: 'u', userId: 'u', comp: 'b', week: 4, met: true }];
  const [a, b] = studentLines(COMPS, progress(10), 5, lab);
  assert.deepEqual(a, { id: 'a', name: 'Skill A', answered: 10, enough: true, right: 100, lab: { met: false, week: 3 } }, 'a missed lab does not lower the answers');
  assert.deepEqual([b.enough, b.right, b.lab], [false, null, { met: true, week: 4 }]);
  const nine = studentLines(COMPS, progress(9), 5)[0]; assert.deepEqual([nine.enough, nine.right], [false, null]);
  const cls = classLines(COMPS, range(9).map(() => progress(4)), [], 10); assert.equal(cls[0].enough, false); assert.equal(cls[0].answers, undefined);
  const big = classLines(COMPS, range(20).map((i) => progress(4, i < 15 ? 1 : 0)), [], 10)[0];
  assert.deepEqual([big.people, big.answers, big.right.text, big.middle.low.text, big.lab], [20, 80, 'about 75%', '90% or more', null]);
});
test('the class total of calls is rounded and hidden for a small class', () => {
  const p = (n) => ({ items: Object.fromEntries(range(n).map((i) => ['c' + i, { ai: 'caught' }])) });
  assert.equal(callTotal(range(9).map(() => p(5)), 10), null);
  assert.equal(callTotal([...range(9).map(() => p(5)), p(0)], 10), null, 'someone with no calls does not count');
  assert.equal(callTotal(range(12).map(() => p(7)), 10), 80); assert.equal(callTotal(range(300).map(() => p(13)), 10), 3900);
});
test('four moves on time, weeks 4 and 5 against 6 to 8: whole class, rounded, and nothing under the limit', () => {
  const wk = (ok, late = false) => ({ judge: true, design: true, say: true, stretch: ok, late }), weeks = (early, late) => ({ 4: wk(early), 5: wk(early), 6: wk(late), 7: wk(late), 8: wk(late) });
  // Of 40 people, 10 finish the early weeks and 26 the later ones. Someone with no record counts as not finished.
  const list = [...range(39).map((i) => ({ weeks: weeks(i < 10, i < 26) })), null];
  assert.deepEqual(moveShares(list, 10), { people: 40, before: { v: 0.25, text: 'about 25%' }, after: { v: 0.65, text: 'about 65%' } });
  assert.equal(moveShares(list.slice(0, 9), 10), null); assert.equal(moveShares(list, 41), null);
  const late = range(20).map(() => ({ weeks: { ...weeks(true, true), 8: wk(true, true) } })); assert.equal(moveShares(late, 10).after.text, 'about 65%', 'late work is not on time');
  assert.equal(moveShares(range(20).map((i) => ({ weeks: { ...weeks(false, false), 4: wk(i < 10) } })), 10).before.text, 'about 25%', 'one of the two weeks is half');
});
test('names and logins come out of the text', () => {
  const who = { name: "Zoë O'Neil", email: 'zoneil@example.edu', logins: ['zon3'] };
  assert.equal(withoutName("Zoë O'Neil (zon3, zoneil@example.edu) wrote this. ZOË again. Zoëtrope stays.", who), '[name] ([name], [name]) wrote this. [name] again. Zoëtrope stays.');
  assert.equal(withoutName('Nothing here.', {}), 'Nothing here.');
});

/* ---------- the server ---------- */
const MARKS = { s1: 1, s2: 1, s3: 0, s4: 1 };
async function room(t, features = {}) {
  let now = Date.parse('2027-02-10T15:00:00Z');
  const x = await boot({ clock: () => now }); t.after(x.close);
  x.at = (iso) => { now = Date.parse(iso); };
  x.ok = async (c, m, p, b) => { const r = await c(m, '/api/c' + p, b); assert.ok(r.s < 300, `${m} ${p}: ${r.s} ${r.text}`); return r.d; };
  await x.ok(x.fac, 'POST', '/class/features', { metRubric: true, serverMarking: true, ...features });
  /** What the server sent. For the page itself, only the class data in it, not the page's own code. */
  x.sent = async (c, u) => { const r = await c('GET', u); return u === '/' ? { ...r, text: r.text.match(/window\.CAI_BOOT=(.*?);<\/script>/s)[1] } : r; };
  x.ta = async (name, sections) => {
    const link = (await x.ok(x.fac, 'POST', '/class/ta-invite', { sections })).link, c = x.client();
    const r = await c('POST', '/api/c/link/use', { token: link.split('#')[1], name, email: name.split(' ')[0].toLowerCase() + '@example.test', password: PW }); assert.equal(r.s, 200, r.text);
    c.id = r.d.user.id; const d = await x.fac('POST', `/api/c/class/staff/${c.id}/training`, { date: '2027-01-05' }); assert.equal(d.s, 200, d.text); return c;
  };
  /** Hands in week 3 work and has faculty (or a TA) release it. */
  x.graded = async (s, by = x.fac, text = WORK) => {
    await x.ok(s, 'POST', '/me/submissions', { key: 'w3-build', text, aiuse: 'None' });
    const id = encodeURIComponent(s.id + ':w3-build'), rev = (await x.ok(by, 'GET', '/subs/' + id)).sub.rev;
    await x.ok(by, 'POST', `/subs/${id}/review`, { scores: MARKS, comment: 'Clear work, well sourced.', rev });
  };
  return x;
}

test('double marking: the second marker never gets the first mark before saving theirs', async (t) => {
  const x = await room(t), tia = await x.ta('Tia One', ['001']), ann = await x.join('Ann Zimmer', '001');
  await x.graded(ann, x.fac, 'Ann Zimmer says the forecast is 12 percent too high, and checked it twice.');
  assert.equal((await tia('POST', '/api/c/class/doublemarks/draw', { week: 3, n: 1 })).s, 403);
  assert.deepEqual(await x.ok(x.fac, 'POST', '/class/doublemarks/draw', { week: 3, n: 5 }), { drawn: 1, unassigned: 0 });
  assert.equal((await x.fac('POST', '/api/c/class/doublemarks/draw', { week: 3, n: 5 })).s, 409, 'nobody is drawn twice for a week');
  const list = await tia('GET', '/api/c/class/doublemarks'), id = list.d.mine[0].id;
  assert.deepEqual(Object.keys(list.d).sort(), ['canvas', 'mine']); assert.equal(list.d.mine[0].first, null); assert.ok(!/Zimmer/.test(list.text));
  const fl = (await x.ok(x.fac, 'GET', '/class/doublemarks')).pieces[0]; assert.equal(fl.first, null); assert.equal(fl.hasFirst, true); assert.equal(fl.toName, 'Tia One');
  const open = await tia('GET', '/api/c/class/doublemarks/' + id);
  assert.equal(open.d.piece.first, null); assert.match(open.d.piece.text, /12 percent/); assert.ok(!/Ann|Zimmer/.test(open.text)); assert.equal(open.d.piece.rubric.length, 4);
  assert.equal((await tia('POST', `/api/c/class/doublemarks/${id}/mark`, { marks: { s1: 1 } })).s, 400);
  assert.equal((await x.fac('POST', `/api/c/class/doublemarks/${id}/settle`, { marks: MARKS })).s, 409);
  const done = await x.ok(tia, 'POST', `/class/doublemarks/${id}/mark`, { marks: { ...MARKS, s3: 1 }, note: 'The memo names its source.' });
  assert.deepEqual(done.piece.first, MARKS);
  assert.equal((await tia('POST', `/api/c/class/doublemarks/${id}/mark`, { marks: MARKS })).s, 409, 'a mark is not changed after the first is seen');
  assert.equal((await tia('POST', `/api/c/class/doublemarks/${id}/settle`, { marks: MARKS })).s, 403);
  await x.ok(x.fac, 'POST', `/class/doublemarks/${id}/settle`, { marks: MARKS, note: 'Kept the first mark.' });
  assert.equal((await x.db.get('subs', ann.id + ':w3-build')).ta.s3, 0, 'settling never changes the grade');
  assert.equal((await x.ok(x.fac, 'GET', '/class/doublemarks')).agreement[0].figures, null, 'one student is too few to show');
  assert.equal((await x.fac('POST', `/api/c/class/doublemarks/${id}/remove`)).s, 409);
  assert.equal((await ann('GET', '/api/c/class/doublemarks')).s, 403);
});

test('a marker from another section: only when faculty choose them, without the name, and the log says so', async (t) => {
  const x = await room(t), tia = await x.ta('Tia One', ['001']), bo = await x.ta('Bo Two', ['002']), ann = await x.join('Ann Zimmer', '001');
  await x.graded(ann, tia, 'Ann Zimmer checked the forecast twice with the source table.');
  assert.deepEqual(await x.ok(x.fac, 'POST', '/class/doublemarks/draw', { week: 3, n: 1 }), { drawn: 1, unassigned: 1 }, 'the TA who marked it first is never the second marker');
  const p = (await x.ok(x.fac, 'GET', '/class/doublemarks')).pieces[0], path = '/api/c/class/doublemarks/' + p.id;
  assert.equal((await bo('GET', path)).s, 404);
  assert.equal((await x.fac('POST', path + '/assign', { to: tia.id })).s, 400);
  assert.deepEqual((await x.fac('POST', path + '/assign', { to: bo.id })).d, { ok: true, cross: true });
  assert.equal((await tia('GET', path)).s, 404);
  const seen = await bo('GET', path); assert.equal(seen.s, 200, seen.text); assert.ok(!seen.text.includes(ann.id) && !/Ann|Zimmer/.test(seen.text)); assert.match(seen.d.piece.text, /source table/);
  const row = (await x.db.find('accesslog')).find((r) => r.basis === 'assigned');
  assert.deepEqual([row.staffId, row.studentId, row.allowed, row.action], [bo.id, ann.id, true, 'open assigned piece']);
  // No log, no piece.
  x.ctl.fail = (op, coll, a) => op === 'create' && coll === 'accesslog' && a[2]?.basis === 'assigned';
  const shut = await bo('GET', path); assert.equal(shut.s, 503); assert.ok(!/source table/.test(shut.text)); x.ctl.fail = null;
  assert.equal((await bo('POST', path + '/mark', { marks: MARKS, note: 'Ann should name the table.' })).s, 200);
  // Handing in again later does not change what is marked, and leaving removes the link to the person.
  await x.ok(x.fac, 'POST', `/students/${ann.id}/delete`, { confirm: ann.email });
  const left = await x.db.get('doublemarks', p.id); assert.ok(left && !JSON.stringify(left).includes(ann.id)); assert.deepEqual([left.second.marks, left.second.note, left.userId, left.subId], [MARKS, '', null, null], 'the notes go in evidence.js, the links in people-data.js');
});

test('faculty as second marker is not shown the first mark either, and piece text stays with the version drawn', async (t) => {
  const x = await room(t), tia = await x.ta('Tia One', ['001']), ann = await x.join('Ann Zimmer', '001');
  await x.graded(ann, tia); await x.ok(x.fac, 'POST', '/class/doublemarks/draw', { week: 3, n: 1 });
  const id = (await x.ok(x.fac, 'GET', '/class/doublemarks')).pieces[0].id;
  assert.equal((await x.ok(x.fac, 'POST', `/class/doublemarks/${id}/assign`, { to: x.facId })).cross, false);
  const l = await x.ok(x.fac, 'GET', '/class/doublemarks'); assert.equal(l.pieces[0].first, null); assert.equal(l.mine[0].first, null);
  assert.equal((await x.ok(x.fac, 'GET', '/class/doublemarks/' + id)).piece.first, null);
  // A marker who could see the student when chosen loses the piece when the student moves away.
  const bo = await x.ta('Bo Two', ['001']); await x.ok(x.fac, 'POST', `/class/doublemarks/${id}/assign`, { to: bo.id }); assert.equal((await bo('GET', '/api/c/class/doublemarks/' + id)).s, 200);
  await x.ok(x.fac, 'POST', `/students/${ann.id}/section`, { section: '002' }); assert.equal((await bo('GET', '/api/c/class/doublemarks/' + id)).s, 404);
});

/* Blind by rule: until the second mark is saved, the first one is nowhere this person can look. */
const LINE = 'You are the second marker for this piece';
const FIRST = /Clear work, well sourced|"ta":\{|"scores":\{|TA and AI differ|Quoted by the model|asked about the score/;
/** Every place a staff member can read about submissions. */
const PLACES = ['/api/c/class/snapshot', '/api/c/class/snapshot?view=lite', '/api/c/class/queue', '/api/c/class/queue?status=released', '/api/c/class/export.csv', '/api/c/class/doublemarks', '/'];
async function blindRoom(t) {
  const x = await room(t), tia = await x.ta('Tia One', ['001']), bo = await x.ta('Bo Two', ['001']), ann = await x.join('Ann Zimmer', '001'), id = ann.id + ':w3-build', sub = '/api/c/subs/' + encodeURIComponent(id);
  await x.graded(ann, bo);
  const s = await x.db.get('subs', id); // as it looks after an AI first pass, a disagreement and a review request
  await x.db.put('subs', id, { ...s, why: 'TA and AI differ on 2 or more rows', ai: { crit: ['s1', 's2', 's3', 's4'].map((c) => ({ id: c, ai: 1, conf: 0.9, evidence: 'Quoted by the model' })), flags: [], by: 'server' }, appeal: { at: '2027-02-09T10:00:00Z', note: 'I asked about the score on row three' } });
  await x.ok(x.fac, 'POST', '/class/settings', {}); // drops the shared class list, so the row above is read
  await x.ok(x.fac, 'POST', '/class/doublemarks/draw', { week: 3, n: 1 });
  const p = (await x.ok(x.fac, 'GET', '/class/doublemarks')).pieces[0]; assert.equal(p.toName, 'Tia One');
  return { x, tia, bo, ann, id, sub, piece: p.id };
}
test('while a second mark is waiting, its marker finds the first mark nowhere and cannot grade the piece', async (t) => {
  const { x, tia, bo, ann, sub, piece } = await blindRoom(t);
  const other = await bo('GET', sub); assert.match(other.text, FIRST, 'the control: someone who is not the second marker does see it'); assert.match((await bo('GET', '/api/c/class/queue')).text, /"ta":\{/);
  for (const u of [...PLACES, sub]) { const r = await x.sent(tia, u); assert.equal(r.s, 200, u); assert.ok(!FIRST.test(r.text), `${u}: ${r.text.match(FIRST)}`); if (!/doublemarks/.test(u)) assert.ok(r.text.includes(LINE), u + ' says why'); }
  const full = (await tia('GET', sub)).d.sub; assert.equal(full.text, WORK, 'the work itself is there'); assert.equal(full.ta, null); assert.equal(full.ai, null); assert.ok(!JSON.stringify(full.history || []).includes('Bo Two')); assert.equal(full.reviewedBy, null);
  assert.deepEqual((await tia('GET', '/api/c/class/snapshot?view=lite')).d.calib, [], 'one mark in the agreement figures would give it away');
  const rev = full.rev;
  for (const [what, body] of [['review', { scores: MARKS, comment: 'I would mark it like this.', rev }], ['ai', { rev }]]) { const r = await tia('POST', `${sub}/${what}`, body); assert.equal(r.s, 409, what); assert.equal(r.d.error, 'second_marker', what); assert.match(r.d.message, new RegExp(LINE)); }
  assert.equal((await x.db.get('subs', ann.id + ':w3-build')).reviewedBy, 'Bo Two');
  await x.ok(tia, 'POST', `/class/doublemarks/${piece}/mark`, { marks: MARKS });
  const after = await tia('GET', sub); assert.match(after.text, FIRST, 'and it is all there once they finish'); assert.equal(after.d.sub.blind, undefined);
  assert.match((await tia('GET', '/api/c/class/queue')).text, /"ta":\{/); assert.ok(!(await tia('GET', '/api/c/class/export.csv')).text.includes(LINE));
});
test('the same rule for faculty: every download, sign off and review requests too', async (t) => {
  const { x, tia, sub, piece, id } = await blindRoom(t);
  assert.match((await x.fac('GET', '/api/c/class/export.json')).text, FIRST, 'the control'); assert.equal((await x.fac('GET', '/api/c/class/export-canvas.csv')).s, 200);
  await x.ok(x.fac, 'POST', `/class/doublemarks/${piece}/assign`, { to: x.facId });
  assert.match((await tia('GET', sub)).text, FIRST, 'the TA is no longer the second marker');
  for (const u of [...PLACES, sub, '/api/c/class/export.json']) { const r = await x.sent(x.fac, u); assert.equal(r.s, 200, u); assert.ok(!FIRST.test(r.text), `${u}: ${r.text.match(FIRST)}`); if (!/doublemarks/.test(u)) assert.ok(r.text.includes(LINE), u + ' says why'); }
  const j = (await x.fac('GET', '/api/c/class/export.json')).d; assert.equal(j.doublemarks[0].first, null); assert.equal(j.subs.length, 1); assert.equal(j.subs[0].text, WORK);
  // A gradebook file with a missing grade could be imported by mistake, so there is none until the mark is saved.
  const cv = await x.fac('GET', '/api/c/class/export-canvas.csv'); assert.equal(cv.s, 409); assert.equal(cv.d.error, 'second_marker');
  const rev = (await x.db.get('subs', id)).rev;
  for (const [what, body] of [['review', { scores: MARKS, comment: 'I would mark it like this.', rev }], ['signoff', { rev }], ['appeal-done', {}], ['ai', { rev }]]) assert.equal((await x.fac('POST', `${sub}/${what}`, body)).d.error, 'second_marker', what);
  await x.ok(x.fac, 'POST', `/class/doublemarks/${piece}/mark`, { marks: MARKS });
  assert.equal((await x.fac('GET', '/api/c/class/export-canvas.csv')).s, 200); assert.match((await x.fac('GET', '/api/c/class/export.json')).text, FIRST); assert.equal((await x.fac('POST', sub + '/appeal-done', {})).s, 200);
});
test('Canvas mode is blind too: the saved results of that week are left out of the student page', async (t) => {
  const x = await room(t, { gradebook: 'canvas' }), tia = await x.ta('Tia One', ['001']), ann = await x.join('Ann Zimmer', '001');
  const rub = (await import('../classroom/rubrics.js')).rubricStamp('w3-build', true).rubric, copy = (week, met) => ({ classId: x.cid, kind: 'outcomes', week, at: '2027-02-08T10:00:00Z', outcomes: [], rows: [{ sisLoginId: 'annz', results: Object.fromEntries(rub.map((c) => [c.comp, { score: 1, mastery: 1, met }])) }] });
  await x.db.put('roster', x.cid + ':annz', { classId: x.cid, userId: ann.id, sisLoginId: 'annz', name: 'Ann Zimmer', section: '001' });
  await x.db.put('canvasdata', x.cid + ':outcomes:w2', copy(2, false)); await x.db.put('canvasdata', x.cid + ':outcomes:w3', copy(3, true));
  const labs = async () => { const r = await x.ok(tia, 'GET', `/students/${ann.id}/competencies`); return [r.blind || null, ...new Set(r.lines.filter((l) => l.lab).map((l) => l.lab.week))]; };
  assert.deepEqual(await labs(), [null, 3]);
  await x.ok(x.fac, 'POST', '/class/doublemarks/draw', { week: 3, n: 1 }); const p = (await x.ok(x.fac, 'GET', '/class/doublemarks')).pieces[0]; assert.equal(p.hasFirst, true);
  assert.deepEqual(await labs(), [[3], 2]);
  await x.ok(tia, 'POST', `/class/doublemarks/${p.id}/mark`, { marks: MARKS }); assert.deepEqual(await labs(), [null, 3]);
});

test('Canvas mode: no work is stored, the first mark can be typed in by faculty, and never by its second marker first', async (t) => {
  const x = await room(t, { gradebook: 'canvas' }), tia = await x.ta('Tia One', ['001']); await x.join('Ann Zimmer', '001');
  await x.ok(x.fac, 'POST', '/class/doublemarks/draw', { week: 3, n: 1 });
  const p = (await x.ok(x.fac, 'GET', '/class/doublemarks')).pieces[0]; assert.equal(p.hasFirst, false); assert.equal(p.source, 'canvas'); assert.equal(p.to, tia.id);
  assert.equal((await x.ok(tia, 'GET', '/class/doublemarks/' + p.id)).piece.text, null);
  await x.ok(x.fac, 'POST', `/class/doublemarks/${p.id}/assign`, { to: x.facId });
  assert.equal((await x.fac('POST', `/api/c/class/doublemarks/${p.id}/first`, { marks: MARKS })).s, 409);
  await x.ok(x.fac, 'POST', `/class/doublemarks/${p.id}/assign`, { to: tia.id });
  await x.ok(x.fac, 'POST', `/class/doublemarks/${p.id}/first`, { marks: MARKS });
  assert.deepEqual((await x.ok(tia, 'POST', `/class/doublemarks/${p.id}/mark`, { marks: MARKS })).piece.first, MARKS);
});

test('competencies follow the TA scope, and a student outside it is not there', async (t) => {
  const x = await room(t), tia = await x.ta('Tia One', ['001']), ann = await x.join('Ann Zimmer', '001'), bob = await x.join('Bob Quill', '002');
  await x.db.put('progress', ann.id, { userId: ann.id, classId: x.cid, items: Object.fromEntries(range(10).map((i) => ['i' + i, { week: 2, wk: 2, comp: 'critical', first: 1 }])) });
  const r = await x.ok(tia, 'GET', `/students/${ann.id}/competencies`); assert.equal(r.lines.length, 15); assert.deepEqual(r.lines.filter((l) => l.enough).map((l) => [l.id, l.right]), [['critical', 100]]);
  assert.equal((await tia('GET', `/api/c/students/${bob.id}/competencies`)).s, 404);
  const c = await x.ok(tia, 'GET', '/class/evidence/competencies'); assert.equal(c.lines.length, 15); assert.ok(c.lines.every((l) => !l.enough));
  // Twelve students in the other section have plenty of answers. Faculty see a figure, this TA doesn't.
  for (const i of range(12)) { const id = 'usr_two' + i; await x.db.put('users', id, { id, classId: x.cid, role: 'student', name: 'Fake ' + i, email: `t${i}@example.test`, section: '002' }); await x.db.put('progress', id, { userId: id, classId: x.cid, items: { q: { week: 2, wk: 2, comp: 'critical', first: 1 } } }); }
  const seen = async (who) => (await x.ok(who, 'GET', '/class/evidence/competencies')).lines.filter((l) => l.enough).map((l) => l.id);
  assert.deepEqual(await seen(x.fac), ['critical']); assert.deepEqual(await seen(tia), []);
  assert.equal((await tia('GET', '/api/c/class/evidence/report')).s, 403);
});

test('the report, one change made, and the week 1 and 14 totals keep no names, ids or rows', async (t) => {
  const x = await room(t);
  assert.equal((await x.fac('POST', '/api/c/class/evidence/change', { comp: 'nope', text: 'x' })).s, 400);
  const lines = (await x.ok(x.fac, 'GET', '/class/evidence/report')).lines; assert.equal(lines.length, 15);
  await x.ok(x.fac, 'POST', '/class/evidence/change', { comp: lines[2].id, text: 'Added a second source check in week 6.' });
  // Half see version A first, half version B. Everyone gets more right in week 14.
  const csv = (w, n) => 'student,item,correct,set\n' + range(n).flatMap((p) => range(20).map((i) => { const set = i < 8 ? 'shared' : (p % 2 === 0) === (w === 1) ? 'A' : 'B'; return `person-${p},${set[0]}${i},${+((p * 7 + i * 3) % 10 < (w === 1 ? 4 : 6))},${set}`; })).join('\n');
  const bad = await x.fac('POST', '/api/c/class/evidence/tests', { week1: ['nonsense'], week14: ['nonsense'] }); assert.equal(bad.s, 400, bad.text); assert.match(bad.d.message, /Week 1 file/);
  assert.equal((await x.fac('POST', '/api/c/class/evidence/tests', { week1: [csv(1, 5)] })).s, 400);
  const canvas = await x.fac('POST', '/api/c/class/evidence/tests', { week1: ['id,1: Q,1.0\n5,a,1.0'], week14: [csv(14, 40)] }); assert.match(canvas.d.message, /questions file/);
  assert.deepEqual((await x.ok(x.fac, 'POST', '/class/evidence/tests', { week1: [csv(1, 9)], week14: [csv(14, 9)] })).tests.shown, false, 'nine people: nothing at all');
  const r = (await x.ok(x.fac, 'POST', '/class/evidence/tests', { week1: [csv(1, 64)], week14: [csv(14, 60)] })).tests;
  assert.deepEqual([r.shown, r.people, r.balanced], [true, 60, true]); assert.ok(r.change.value > 10 && r.change.low <= r.change.value && r.week14 - r.week1 === r.change.value, JSON.stringify(r));
  assert.deepEqual((await x.ok(x.fac, 'GET', '/class/evidence/report')).tests, r);
  const kept = JSON.stringify(await x.db.find('changes')); assert.ok(!/person-|"s\d|student,item/.test(kept), 'only totals are stored');
  await x.ok(x.fac, 'POST', '/class/features', { minCell: 40 }); assert.equal((await x.ok(x.fac, 'GET', '/class/evidence/report')).tests, null, 'made with a smaller limit, so not shown');
  assert.equal((await x.ok(x.fac, 'GET', '/class/evidence/report')).lines[2].change, 'Added a second source check in week 6.');
});

test('the four-move comparison: after week 8, faculty only, worked out once, and not from people who joined later', async (t) => {
  const x = await room(t), tia = await x.ta('Tia One', ['001']), moves = async () => (await x.ok(x.fac, 'GET', '/class/evidence/report')).moves;
  const wk = (ok) => ({ judge: true, design: true, say: true, stretch: ok, late: false }), add = async (i, early, late, createdAt = '2027-01-10T00:00:00Z') => { const id = 'usr_mv' + i; await x.db.put('users', id, { id, classId: x.cid, role: 'student', name: 'Fake ' + i, email: `m${i}@example.test`, section: '001', createdAt }); await x.db.put('progress', id, { userId: id, classId: x.cid, items: {}, weeks: { 4: wk(early), 5: wk(early), 6: wk(late), 7: wk(late), 8: wk(late) } }); };
  for (const i of range(9)) await add(i, false, true);
  assert.deepEqual(await moves(), { shown: false, why: 'wait' });
  x.at('2027-03-07T15:00:00Z'); assert.equal((await moves()).why, 'wait', 'week 8 is due that night');
  x.at('2027-03-08T15:00:00Z'); assert.deepEqual(await moves(), { shown: false, why: 'few' }); assert.equal((await x.db.find('changes')).length, 0, 'too few is not stored');
  await add(9, true, true); for (const i of range(10)) await add('late' + i, true, false, '2027-02-20T00:00:00Z');
  const r = await moves(); assert.deepEqual([r.shown, r.people, r.before.text, r.after.text, r.marksFrom], [true, 10, 'about 10%', '90% or more', 6]);
  for (const i of range(10)) await add(i, true, false);
  assert.deepEqual(await moves(), r, 'worked out once'); assert.ok(!/usr_|Fake/.test(JSON.stringify(await x.db.find('changes'))));
  assert.equal((await tia('GET', '/api/c/class/evidence/report')).s, 403);
  // The weekly summary lists what staff changed week by week. Stored totals are not among them.
  assert.deepEqual((await x.ok(x.fac, 'GET', '/class/weekly/8')).changes, []);
  await x.ok(x.fac, 'POST', '/class/features', { minCell: 40 }); assert.equal((await moves()).why, 'few', 'made with a smaller limit, so not shown');
  await x.ok(x.fac, 'POST', '/class/features', { firstWeek: 6 }); assert.equal((await moves()).why, 'start');
  await x.ok(x.fac, 'POST', '/class/features', { serverMarking: false }); assert.equal(await moves(), null);
});

test('the week 14 total: shown from week 14, once a day, and only in a class with server marking', async (t) => {
  const x = await room(t), ann = await x.join('Ann Zimmer', '001');
  assert.deepEqual(await x.ok(ann, 'GET', '/me/closing'), { open: false });
  for (const i of range(12)) { const id = i ? 'usr_fake' + i : ann.id; if (i) await x.db.put('users', id, { id, classId: x.cid, role: 'student', name: 'Fake ' + i, email: `f${i}@example.test`, section: '001' }); await x.db.put('progress', id, { userId: id, classId: x.cid, items: Object.fromEntries(range(7).map((k) => ['c' + k, { week: 1, ai: k < 3 ? 'caught' : 'trusted' }])) }); }
  x.at('2027-05-01T15:00:00Z');
  const r = await x.ok(ann, 'GET', '/me/closing'); assert.deepEqual(r, { open: true, total: 80, mine: { calls: 7, caught: 3, trusted: 4 } });
  await x.db.put('progress', 'usr_fake1', { userId: 'usr_fake1', classId: x.cid, items: {} }); await x.db.put('progress', 'usr_fake2', { userId: 'usr_fake2', classId: x.cid, items: {} });
  assert.equal((await x.ok(ann, 'GET', '/me/closing')).total, 80, 'the same all day'); x.at('2027-05-02T15:00:00Z'); assert.equal((await x.ok(ann, 'GET', '/me/closing')).total, 70, 'and counted again the next day');
  await x.ok(x.fac, 'POST', '/class/features', { serverMarking: false }); assert.equal((await ann('GET', '/api/c/me/closing')).s, 404);
  assert.equal((await x.fac('GET', '/api/c/me/closing')).s, 403);
});
