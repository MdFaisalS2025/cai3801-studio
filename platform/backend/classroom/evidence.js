// End-of-term evidence: the 15 competencies for staff, the term report, the week 1 and 14 tests, double marking
// and the class total on the week 14 screen. The sums and the small-group rules are in evidence-math.js.
// Registered by modules.js. ctx is described in docs/FEATURE-CONTRACT.md.
//
// Double marking: a piece is marked twice by two people. The second person is not told the first mark until theirs is
// saved, here or on any other page: app.js asks ctx.blindFor before it sends or changes a submission.
// A record holds marks and ids, never the student's work. Text is read from the version that was handed in.
import { randomInt } from 'node:crypto';
import { competencies } from './canvas-files.js';
import { rubricFor, rubricStamp } from './rubrics.js';
import { GRACE_MS } from './credit.js';
import { analyze, readResults } from './test-results.js';
import { termReport, fromSnapshots, fromSubs, studentLines, classLines, moveShares, callTotal, ownCalls, pairsBy, safeAgreement, withoutName } from './evidence-math.js';

const MAX_DRAW = 20, CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const NOBODY = { size: 0, week: () => false, sub: () => false, piece: () => false };
export const SECOND_MARKER = 'You are the second marker for this piece';
/** A submission as its second marker gets it: the work, and nothing about how it was marked. Only the fields named here go through. */
export function blindView(s) {
  const out = { ta: null, ai: null, comment: '', why: null, reviewedBy: null, blind: SECOND_MARKER };
  for (const k of ['id', 'userId', 'classId', 'name', 'section', 'groupId', 'key', 'week', 'title', 'text', 'textLen', 'aiuse', 'submittedAt', 'status', 'checks', 'case', 'version', 'rev', 'rubric', 'rubricVer', 'rubricRef']) if (s[k] !== undefined) out[k] = s[k];
  if (s.appeal) out.appeal = { at: s.appeal.at, done: !!s.appeal.done }; // what the student wrote may quote the mark
  if (s.history) out.history = s.history.filter((h) => h.role === 'student' && h.action === 'submitted');
  return out;
}

export function register(api, ctx) {
  const { store, staffRoute, HttpError, bad, str, withLock, classOf, settingsOf, clock, newId, logger } = ctx;
  if (!staffRoute) return;
  const COMPS = competencies().map(({ id, name }) => ({ id, name }));
  const now = () => new Date(clock()).toISOString(), refuse = (status, code, message) => new HttpError(status, code, message);
  const faculty = { roles: ['faculty'], kind: 'class' };
  const minOf = (cls) => settingsOf(cls).minCell;
  const snaps = async (cid) => (ctx.outcomeSnapshots ? ctx.outcomeSnapshots(cid) : []);
  const people = async (cid) => (await store.find('users', { classId: cid })).filter((u) => u.role === 'student' && !u.disabled);
  const progressIn = async (cid, ids) => (await store.find('progress', { classId: cid })).filter((p) => ids.has(p.userId || p.id));
  const weekNow = (cls) => ctx.weekOf(cls, new Date(clock()));
  const marked = (cls) => settingsOf(cls).serverMarking;

  /* ---------- the 15 competencies ---------- */
  staffRoute('get', '/class/evidence/competencies', { action: 'competency totals' }, async (req, res) => {
    const ids = new Set((await people(req.cls.id)).filter((u) => req.scope.has(u.id)).map((u) => u.id)), min = minOf(req.cls);
    const labs = fromSnapshots(await snaps(req.cls.id)).filter((r) => r.userId && ids.has(r.userId));
    res.json({ min, marked: marked(req.cls), all: req.scope.all, lines: classLines(COMPS, marked(req.cls) ? await progressIn(req.cls.id, ids) : [], labs, min) });
  });
  staffRoute('get', '/students/:uid/competencies', { action: 'open competencies' }, async (req, res) => {
    const id = req.student.id, blind = await ctx.blindFor(req.user), hidden = [];
    // A week this person is second marker for is taken out first, so "latest" falls back to the week before it.
    const copies = (await snaps(req.cls.id)).map((s) => { if (!blind.week(id, s.week)) return s; if (s.rows.some((r) => r.userId === id)) hidden.push(s.week); return { ...s, rows: s.rows.filter((r) => r.userId !== id) }; });
    const labs = fromSnapshots(copies).filter((r) => r.userId === id);
    res.json({ name: req.student.name, ...(hidden.length ? { blind: hidden } : {}), lines: studentLines(COMPS, marked(req.cls) ? await store.get('progress', id) : null, weekNow(req.cls), labs) });
  });

  /* ---------- term report ---------- */
  const noteId = (cid) => cid + ':report', testsId = (cid) => cid + ':tests', movesId = (cid) => cid + ':moves';
  /** Four moves on time, weeks 4 and 5 against 6 to 8. Worked out once, after week 8 is due, so nobody can watch it move. */
  async function moveLine(cls, users) {
    const cid = cls.id, S = settingsOf(cls), no = (why) => ({ shown: false, why });
    if (!S.serverMarking) return null;
    if (S.firstWeek > 4) return no('start');
    const due = [4, 5, 6, 7, 8].map((w) => ctx.dueAt(cls, w));
    if (due.some((d) => d === null) || clock() <= Math.max(...due) + GRACE_MS) return no('wait');
    let d = await store.get('changes', movesId(cid));
    if (!d) {
      const here = users.filter((u) => !(Date.parse(u.createdAt) > due[0])), of = new Map((await store.find('progress', { classId: cid })).map((p) => [p.userId || p.id, p]));
      const got = moveShares(here.map((u) => of.get(u.id) || null), S.minCell);
      if (!got) return no('few');
      d = { classId: cid, kind: 'moves', min: S.minCell, ...got, at: now() };
      if (!await store.create('changes', movesId(cid), d)) d = await store.get('changes', movesId(cid)); // two people opened it at once
    }
    return d.min >= S.minCell ? { shown: true, people: d.people, before: d.before, after: d.after, at: d.at, marksFrom: S.caughtItWeek } : no('few');
  }
  staffRoute('get', '/class/evidence/report', { action: 'term report', ...faculty }, async (req, res) => {
    const cid = req.cls.id, copies = await snaps(cid), min = minOf(req.cls);
    const [subs, users, pieces, notes, tests] = await Promise.all([copies.length ? [] : store.find('subs', { classId: cid }), people(cid), piecesOf(cid), store.get('changes', noteId(cid)), store.get('changes', testsId(cid))]);
    const active = new Set(users.map((u) => u.id)), section = new Map(users.map((u) => [u.id, u.section]));
    const results = copies.length ? fromSnapshots(copies) : fromSubs(subs, rubricFor).filter((r) => active.has(r.who));
    res.json({
      at: now(), className: req.cls.name, term: req.cls.term || '', min, source: copies.length ? 'canvas' : 'studio', weeks: [...new Set(results.map((r) => r.week))].sort((a, b) => a - b),
      lines: termReport({ comps: COMPS, results, sectionOf: (who) => section.get(who) || null, pieces, notes: notes?.notes || {}, min }),
      moves: await moveLine(req.cls, users),
      // A stored result made with a smaller limit than today's is not shown.
      tests: tests && tests.min >= min ? { at: tests.at, ...tests.result } : null,
    });
  });
  staffRoute('post', '/class/evidence/change', { action: 'term report note', ...faculty }, async (req, res) => {
    const comp = COMPS.find((c) => c.id === req.body.comp); if (!comp) throw bad('Choose a competency.');
    const text = str(req.body.text, 400), cid = req.cls.id;
    await withLock('changes:' + noteId(cid), async () => {
      const d = (await store.get('changes', noteId(cid))) || { notes: {} };
      const notes = { ...d.notes }; if (text) notes[comp.id] = text; else delete notes[comp.id];
      await store.put('changes', noteId(cid), { classId: cid, kind: 'report', notes, at: now(), by: req.user.id });
    });
    res.json({ ok: true, text });
  });
  // The files are read, totalled and dropped. Only the totals are kept: no names, ids, questions or single results.
  staffRoute('post', '/class/evidence/tests', { action: 'week 1 and 14 tests', ...faculty }, async (req, res) => {
    const files = (v, w) => { const l = Array.isArray(v) ? v.filter((t) => typeof t === 'string' && t.trim()) : []; if (!l.length || l.length > 8) throw bad(`Choose the week ${w} file.`); return l; };
    const w1 = files(req.body.week1, 1), w14 = files(req.body.week14, 14), min = minOf(req.cls);
    let items = null;
    if (req.body.items) {
      let d; try { d = JSON.parse(req.body.items); } catch { throw bad('The questions file can\'t be read. Choose the quiz JSON file.'); }
      items = new Map((Array.isArray(d?.items) ? d.items : []).filter((it) => it && typeof it.id === 'string').map((it) => [it.id, it]));
      if (!items.size || [...items.values()].some((it) => it.kind !== 'rating' && !['shared', 'A', 'B'].includes(it.set))) throw bad('Every question in the questions file needs a set: shared, A or B.');
    }
    const sets = new Map();
    const read = (list, w) => { const all = new Map(); for (const t of list) { let p; try { p = readResults(t, items, sets); } catch (e) { throw bad(/--items/.test(e.message) ? 'Add the questions file too. It says which version each question belongs to.' : `Week ${w} file: ${e.message}.`); } for (const [id, a] of p) if (!all.has(id)) all.set(id, a); } return all; };
    let r; try { r = analyze({ 1: read(w1, 1), 14: read(w14, 14) }, (id) => (items ? items.get(id)?.set : sets.get(id)), { min, isTask: (id) => items?.get(id)?.role === 'task' }); } catch (e) { if (e.status) throw e; logger.error('test totals', e?.message || e); throw bad('These files can\'t be compared. Check that both weeks use the same student ids.'); }
    // Only people who took both tests. How many took just one is left out, so it can't be worked out from this.
    const pts = (v) => Math.round(v * 100), range = (e) => (e ? { value: pts(e.value), low: pts(e.low), high: pts(e.high) } : null);
    const result = r.change ? { shown: true, people: r.completion.used, balanced: r.balanced, week1: pts(r.uniqueWeek1.value), week14: pts(r.uniqueWeek14.value), change: range(r.change), spread: pts(r.spread), seenBefore: range(r.exposure) } : { shown: false };
    await store.put('changes', testsId(req.cls.id), { classId: req.cls.id, kind: 'tests', min, result, at: now(), by: req.user.id });
    res.json({ tests: { at: now(), ...result } });
  });

  /* ---------- double marking ---------- */
  const piecesOf = (cid) => store.find('doublemarks', { classId: cid });
  const locked = (id, fn) => withLock('doublemark:' + id, fn);
  const pieceIn = async (req) => { const p = await store.get('doublemarks', str(req.params.id, 40)); if (!p || p.classId !== req.user.classId) throw refuse(404, 'not_found', 'That piece is not here.'); return p; };
  const isWork = (s) => s.status === 'released' && s.rubricVer === 4 && s.ta && /-build$/.test(s.key);
  const firstBy = (s) => [...(s.history || [])].reverse().find((h) => /^(reviewed|sent to faculty)/.test(h.action))?.by || null;
  /** In Canvas mode the first mark is that week's copy of the outcome results. */
  const fromCopy = (copies, week, userId, rubric) => {
    const r = copies.find((s) => s.week === week)?.rows.find((x) => x.userId === userId)?.results || {};
    const marks = Object.fromEntries(rubric.filter((c) => typeof r[c.comp]?.met === 'boolean').map((c) => [c.id, +r[c.comp].met]));
    return Object.keys(marks).length === rubric.length ? marks : null;
  };
  const marksIn = (rubric, m) => Object.fromEntries(rubric.map((c) => { const v = m?.[c.id]; if (v !== 0 && v !== 1) throw bad(`Choose met or not met for ${c.name}.`); return [c.id, v]; }));
  const code = () => Array.from({ length: 4 }, () => CODE[randomInt(CODE.length)]).join('');
  const markers = async (cls) => { const staff = (await store.find('users', { classId: cls.id })).filter((u) => u.role !== 'student' && !u.disabled); return Promise.all(staff.map(async (u) => ({ u, scope: await ctx.scopeFor(u, cls) }))); };

  /** What a marker may see. Nothing about the first mark until their own is saved. */
  const forMarker = (p) => ({ id: p.id, code: p.code, week: p.week, source: p.source, cross: !!p.cross, rubric: p.rubric, mine: p.second?.marks || null, note: p.second?.note || '', first: p.second ? p.first?.marks || null : null, settled: p.second ? p.settled || null : null });

  staffRoute('get', '/class/doublemarks', { action: 'double marking list' }, async (req, res) => {
    const all = (await piecesOf(req.cls.id)).sort((a, b) => a.week - b.week || a.drawnAt.localeCompare(b.drawnAt) || a.code.localeCompare(b.code));
    const canvas = settingsOf(req.cls).gradebook === 'canvas', mine = all.filter((p) => p.second?.by === req.user.id || (!p.second && p.to === req.user.id)).map(forMarker);
    if (req.user.role !== 'faculty') return res.json({ canvas, mine });
    const users = new Map((await store.find('users', { classId: req.cls.id })).map((u) => [u.id, u])), min = minOf(req.cls), pairs = pairsBy(all), staff = await markers(req.cls);
    res.json({
      canvas, mine, min, staff: staff.filter(({ scope }) => scope.basis !== 'training').map(({ u }) => ({ id: u.id, name: u.name, role: u.role })),
      done: all.filter((p) => p.first && p.second).length, agreement: COMPS.filter((c) => pairs[c.id]).map((c) => ({ id: c.id, name: c.name, figures: safeAgreement(pairs[c.id], min) })),
      pieces: all.map((p) => ({ ...forMarker(p), hasFirst: !!p.first, student: users.get(p.userId)?.name || 'Deleted account', firstBy: users.get(p.first?.by)?.name || null, to: p.to || null, toName: users.get(p.to)?.name || null, waiting: !p.second })),
    });
  });
  staffRoute('post', '/class/doublemarks/draw', { action: 'draw double marking', ...faculty }, async (req, res) => {
    const week = Number(req.body.week), n = Number(req.body.n), cls = req.cls, cid = cls.id;
    if (!Number.isInteger(week) || week < 1 || week > 14) throw bad('Choose a week from 1 to 14.');
    if (!Number.isInteger(n) || n < 1 || n > MAX_DRAW) throw bad(`Draw 1 to ${MAX_DRAW} pieces at a time.`);
    const out = await withLock('doublemarks:' + cid, async () => {
      const old = await piecesOf(cid), taken = new Set(old.filter((p) => p.week === week).map((p) => p.userId)), codes = new Set(old.map((p) => p.code)), students = await people(cid), active = new Set(students.map((u) => u.id));
      const canvas = settingsOf(cls).gradebook === 'canvas', copies = canvas ? await snaps(cid) : [];
      const rubric = rubricStamp(`w${week}-build`, true, settingsOf(cls).topicRow).rubric, owner = new Map();
      if (canvas && settingsOf(cls).groups) { const g = new Map((await store.find('tagroups', { classId: cid })).map((x) => [x.id, x.ownerTaId])); for (const m of await store.find('tamembers', { classId: cid })) if (m.active && m.userId) owner.set(m.userId, g.get(m.groupId) || null); }
      const pool = canvas
        ? students.filter((u) => !copies.some((s) => s.week === week) || fromCopy(copies, week, u.id, rubric)).map((u) => { const m = fromCopy(copies, week, u.id, rubric); return { userId: u.id, rubric, by: owner.get(u.id) || null, first: m && { marks: m, by: owner.get(u.id) || null, at: now() } }; })
        : (await store.find('subs', { classId: cid })).filter((s) => s.week === week && isWork(s) && active.has(s.userId)).map((s) => ({ userId: s.userId, subId: s.id, ver: s.version || 1, rubric: rubricFor(s), by: firstBy(s), first: { marks: Object.fromEntries(rubricFor(s).map((c) => [c.id, s.ta[c.id]])), by: firstBy(s), at: s.reviewedAt || null } }));
      const left = pool.filter((x) => !taken.has(x.userId)), staff = await markers(cls), made = [];
      while (made.length < n && left.length) {
        const [x] = left.splice(randomInt(left.length), 1);
        // A TA who already sees this student and did not mark it first can take it. Anything else waits for faculty to choose.
        const able = staff.filter(({ u, scope }) => u.role === 'ta' && u.id !== x.by && scope.has(x.userId));
        const { by: _by, ...piece } = x, to = able.length ? able[randomInt(able.length)].u.id : null, id = newId('dbl');
        let c = code(); while (codes.has(c)) c = code(); codes.add(c);
        await store.put('doublemarks', id, { classId: cid, week, code: c, source: canvas ? 'canvas' : 'studio', ...piece, first: piece.first || null, to, cross: false, second: null, settled: null, drawnAt: now(), drawnBy: req.user.id, rev: 1 });
        if (!await store.get('users', x.userId)) { await store.del('doublemarks', id); continue; } // the account went while this ran
        made.push(to);
      }
      return { drawn: made.length, unassigned: made.filter((t) => !t).length };
    });
    if (!out.drawn) throw refuse(409, 'none', settingsOf(cls).gradebook === 'canvas' ? 'There is nothing left to draw for that week. If you saved Canvas outcome results for it, only students with a result on all four lines of the rubric can be drawn.' : 'There is no released work for that week with the met or not met rubric that has not been drawn yet.');
    res.json(out);
  });
  // Blind by rule. While a piece waits for this person's second mark, its first mark is on none of their pages.
  ctx.blindFor = async (user) => {
    if (user.role === 'student') return NOBODY;
    const open = (await piecesOf(user.classId)).filter((p) => p.to === user.id && !p.second && p.userId);
    if (!open.length) return NOBODY;
    const keys = new Set(open.map((p) => p.userId + ':' + p.week)), week = (userId, w) => keys.has(userId + ':' + w);
    return { size: open.length, week, sub: (s) => week(s.userId, s.week) && /-build$/.test(s.key), piece: (p) => open.some((o) => o.id === p.id) };
  };
  const about = { student: async (req) => { const p = await store.get('doublemarks', str(req.params.id, 40)); return p && p.classId === req.user.classId ? p.userId : null; }, missing: 'That piece is not here, or the student has left.' };
  staffRoute('post', '/class/doublemarks/:id/assign', { action: 'assign second marker', roles: ['faculty'], ...about }, async (req, res) => {
    const out = await locked(req.params.id, async () => {
      const p = await pieceIn(req), u = await store.get('users', str(req.body.to, 60));
      if (p.second) throw refuse(409, 'marked', 'The second mark is already saved.');
      if (!u || u.classId !== p.classId || u.role === 'student' || u.disabled) throw bad('Choose someone on the teaching team.');
      if (p.first?.by === u.id || p.first?.enteredBy === u.id) throw bad('This person gave the first mark. Choose someone else.');
      const scope = await ctx.scopeFor(u, req.cls);
      if (scope.basis === 'training') throw bad('Record this TA\'s FERPA training date first.');
      const next = { ...p, to: u.id, cross: !scope.has(p.userId), assignedBy: req.user.id, rev: (p.rev || 0) + 1 };
      await store.put('doublemarks', p.id, next); return next;
    });
    res.json({ ok: true, cross: out.cross });
  });

  /** Opens a piece for its second marker, or for faculty. Someone outside the student's group gets it only when faculty
   *  chose them, without the name, and the log says so. */
  async function openPiece(req) {
    const p = await pieceIn(req);
    if (p.to !== req.user.id && p.second?.by !== req.user.id) throw refuse(404, 'not_found', 'That piece is not here.');
    if (!p.userId) throw refuse(410, 'gone', 'This student has left the course, so there is nothing to mark.');
    if (req.scope.has(p.userId)) { p.sees = await req.needStudent(p.userId); return p; }
    if (!p.cross) throw refuse(404, 'not_found', 'That piece is not here.');
    const row = { classId: p.classId, at: now(), staffId: req.user.id, role: req.user.role, basis: 'assigned', groups: [], sections: null, action: 'open assigned piece', method: req.method, route: '/class/doublemarks/:id', allowed: true, kind: 'student', studentId: p.userId };
    try { if (!await store.create('accesslog', newId('acl'), row)) throw new Error('log id taken'); } catch (e) { logger.error('access log', e?.message || e); throw refuse(503, 'no_log', 'The access log could not be saved, so nothing was opened. Try again in a minute.'); }
    return p;
  }
  staffRoute('get', '/class/doublemarks/:id', { action: 'open double marking', kind: 'class' }, async (req, res) => {
    const p = await openPiece(req), s = await store.get('users', p.userId), ver = p.subId ? await store.get('subver', `${p.subId}:v${p.ver}`) : null;
    const logins = p.subId ? (await store.find('roster', { userId: p.userId })).map((r) => r.sisLoginId).filter(Boolean) : [];
    res.json({ piece: { ...forMarker(p), student: p.sees && p.source === 'canvas' ? s.name : null, text: p.subId ? (ver ? withoutName(ver.text, { name: s.name, email: s.email, logins }) : null) : null } });
  });
  staffRoute('post', '/class/doublemarks/:id/mark', { action: 'save second mark', kind: 'class' }, async (req, res) => {
    const out = await locked(req.params.id, async () => {
      const p = await openPiece(req); delete p.sees;
      if (p.second) throw refuse(409, 'marked', 'Your mark is already saved. Differences are settled by your instructor.');
      const next = { ...p, second: { marks: marksIn(p.rubric, req.body.marks), note: str(req.body.note, 600), by: req.user.id, at: now() }, rev: (p.rev || 0) + 1 };
      await store.put('doublemarks', p.id, next); return next;
    });
    res.json({ piece: forMarker(out) });
  });
  // In Canvas mode the first mark may not be in a saved copy yet, so faculty can type it in.
  staffRoute('post', '/class/doublemarks/:id/first', { action: 'enter first mark', roles: ['faculty'], ...about }, async (req, res) => {
    await locked(req.params.id, async () => {
      const p = await pieceIn(req);
      if (p.first || p.source !== 'canvas') throw refuse(409, 'marked', 'The first mark is already there.');
      if (p.to === req.user.id && !p.second) throw refuse(409, 'yours', 'Save your own mark first, so the first mark can\'t sway it.');
      await store.put('doublemarks', p.id, { ...p, first: { marks: marksIn(p.rubric, req.body.marks), by: null, enteredBy: req.user.id, at: now() }, rev: (p.rev || 0) + 1 });
    });
    res.json({ ok: true });
  });
  staffRoute('post', '/class/doublemarks/:id/settle', { action: 'settle double marking', roles: ['faculty'], ...about }, async (req, res) => {
    await locked(req.params.id, async () => {
      const p = await pieceIn(req);
      if (!p.first || !p.second) throw refuse(409, 'not_ready', 'Both marks are needed first.');
      await store.put('doublemarks', p.id, { ...p, settled: { marks: marksIn(p.rubric, req.body.marks), note: str(req.body.note, 600), by: req.user.id, at: now() }, rev: (p.rev || 0) + 1 });
    });
    res.json({ ok: true });
  });
  staffRoute('post', '/class/doublemarks/:id/remove', { action: 'remove double marking', ...faculty }, async (req, res) => {
    await locked(req.params.id, async () => { const p = await pieceIn(req); if (p.second) throw refuse(409, 'marked', 'This piece has two marks, so it stays in the figures.'); await store.del('doublemarks', p.id); });
    res.json({ ok: true });
  });
  // Someone who leaves: the marks stay for the agreement figures, without the notes, which may quote them. The links to
  // the person come off with every other record's (unlinkPerson in people-data.js).
  ctx.onErase?.push(async function doubleMarks(user) {
    if (user.role !== 'student') return {};
    let n = 0;
    for (const { id } of (await piecesOf(user.classId)).filter((p) => p.userId === user.id)) await locked(id, async () => {
      const p = await store.get('doublemarks', id); if (!p) return;
      n += 1;
      if (!p.first || !p.second) { await store.del('doublemarks', id); return; }
      const clear = (m) => m && { ...m, note: '' };
      await store.put('doublemarks', id, { ...p, second: clear(p.second), settled: clear(p.settled), rev: (p.rev || 0) + 1 });
    });
    return n ? { doublemarks: n } : {};
  });

  /* ---------- the week 14 screen ---------- */
  // Worked out once a day, so nobody can watch the total move when one person answers.
  const days = new Map(); // class -> { day, total }, a promise, so a class that opens the page together shares one count
  /** The one class total of week 14: final calls on an AI's answer, rounded, or null. Class activities show the same one. */
  ctx.classTotal = async (cls) => {
    if (!marked(cls)) return null;
    const min = minOf(cls), day = `${ctx.today()}|${min}`; let hit = days.get(cls.id);
    if (hit?.day !== day) {
      const mine = hit = { day, total: (async () => callTotal(await progressIn(cls.id, new Set((await people(cls.id)).map((u) => u.id))), min))() };
      days.set(cls.id, mine); mine.total.catch(() => { if (days.get(cls.id) === mine) days.delete(cls.id); });
    }
    return hit.total;
  };
  api.get('/me/closing', ctx.auth('student'), async (req, res) => {
    const cls = await classOf(req.user);
    if (!marked(cls)) throw refuse(404, 'not_found', 'No such page.');
    if (weekNow(cls) < 14) return res.json({ open: false });
    res.json({ open: true, total: await ctx.classTotal(cls), mine: ownCalls(await store.get('progress', req.user.id)) });
  });
}
