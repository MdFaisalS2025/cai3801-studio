// Answers marked on the server, weekly credit and the student's progress.
// Registered by modules.js. ctx and the exact shapes are described in docs/FEATURE-CONTRACT.md, "Answers API".
//
// The browser sends an answer and nothing else. The server decides which attempt it is, when it arrived and whether it
// was right. An answer is written once, under an id that names the attempt, so two tabs can't both make a first try.
// The running summary (progress) is written with it. On a store that can't write both at once, the next request
// notices an answer that is newer than the summary and rebuilds it.
//
// What a student is never told early: the hint before a wrong try, the AI's part before their own answer is locked,
// the key before the item is finished, and that a "before" answer was right or wrong until they have decided.
import { MARK, BY_ID, WEEKS, WEEK_MOVES, isCompetency } from './core-files.js';
import { newToken, asNumber } from './security.js';
import {
  MOVES, GRACE_MS, MAX_TRIES, MAX_SAVES, AFTER_END_MS, RULES, opensAt, textProblem, emptyProgress, fold, foldAnswer,
  weekMoves, weekCredit, updateWeek, earnedAt, progressLines, aiRecord, aiOutcome,
} from './credit.js';
import { inChunks } from './groups.js';

const NN = (w) => String(w).padStart(2, '0');
const STAGED = ['call', 'pack', 'eval', 'stretch'], WRITTEN = ['design', 'say', 'stretch', 'prompt'];
const FIELDS = ['user', 'decision', 'fail', 'approver'];
const SEND_ID = /^[A-Za-z0-9_-]{8,64}$/;
const MAX_ANSWER = 12_000;
const PUBLIC = Object.values(BY_ID);
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

export function register(api, ctx) {
  const { store, env, clock, auth, HttpError, bad, str, withLock, classOf, sameClass, settingsOf, logger } = ctx;
  const { zone, dueAt, whileActive } = ctx;
  // A class with no real start date has no deadlines (null), so nothing is late and the class never ends by itself.
  const lastCall = (cls, w) => { const d = dueAt(cls, w); return d == null ? Infinity : d + GRACE_MS; };
  const answerLimit = ctx.rateLimiter({ max: Number(env.ANSWER_LIMIT) || 150, windowMs: 10 * 60_000 });
  const readLimit = ctx.rateLimiter({ max: 400, windowMs: 10 * 60_000 });
  const lockOf = (userId) => 'answers:' + userId;
  const refuse = (status, code, message) => new HttpError(status, code, message);

  // The order of shuffled options depends on this secret as well as the student, so it can't be worked back from an account id.
  let secret = null;
  const seedOf = async (userId) => {
    secret ??= (async () => { await store.create('meta', 'answer-order', { secret: newToken() }); return (await store.get('meta', 'answer-order')).secret; })().catch((e) => { secret = null; throw e; });
    return `${await secret}|${userId}`;
  };

  /* ---------- the week's items ---------- */
  const fromIndex = (x) => ({ id: x.id, v: x.v, week: x.week, comp: x.comp, move: x.move, kind: x.item.k, item: x.item });
  /** A private question in the shape of a public one, or null when it is missing or can't be used. */
  function privateItem(e, id, week) {
    if (!e) return null;
    try {
      const d = e.data, k = d.k || 'mcq';
      const item = { ...d, id, v: e.v ?? 1, week, k, comp: isCompetency(d.comp) ? d.comp : /-creative$/.test(id) ? 'creativity' : 'critical', move: 'judge', measured: MARK.MEASURED.includes(k) };
      MARK.redactItem(item, 'check'); const key = MARK.revealItem(item);
      if ((item.o && item.o.length < 2) || (!['prompt', 'eval', 'ledger'].includes(k) && (key.a === undefined || (Array.isArray(key.a) && key.a.includes(undefined))))) throw new Error('no key');
      return { id, v: item.v, week, comp: item.comp, move: 'judge', kind: k, item };
    } catch { logger.error(`answers: private question ${id} can't be used. Check its file.`); return null; }
  }
  ctx.usableItem = (e, id, week) => !!privateItem(e, id, week);
  async function bankEntry(cls, week, name, kind) {
    if (!ctx.bankItem) return null;
    const e = await ctx.bankItem(cls.id, `w${NN(week)}-${name}`);
    if (e || name === 'creative' || !ctx.bankList) return e || null;
    return (await ctx.bankList(cls.id, { week, kind }))[0] || null; // a file may give it any id; there is one a week
  }
  /** Everything one week holds for a class: { list, written, notOpened, def }. */
  async function weekOfClass(cls, week) {
    const n = NN(week), moves = WEEK_MOVES[week] || {}, notOpened = [];
    const list = PUBLIC.filter((x) => x.week === week).map(fromIndex);
    const quiz = cls.acts?.[`w${week}-practice`]?.quiz;
    if (quiz) { const id = `w${n}-own`, item = { ...quiz, id, v: 1, week, k: 'mcq', move: 'judge', measured: true }; list.unshift({ id, v: 1, week, comp: null, move: 'judge', kind: 'mcq', item }); }
    const [creative, matched, idea] = await Promise.all([bankEntry(cls, week, 'creative', 'item'), bankEntry(cls, week, 'matched', 'matched'), bankEntry(cls, week, 'stretch', 'stretch')]);
    for (const [name, e] of [['creative', creative], ['matched', matched]]) { const it = privateItem(e, `w${n}-${name}`, week); if (it) list.push(it); else if (name === 'creative' || moves.matched || e) notOpened.push(`w${n}-${name}`); }
    const text = typeof idea?.data?.idea === 'string' && idea.data.idea.trim() ? idea.data.idea : null;
    if (!text) notOpened.push(`w${n}-stretch`);
    const write = (kind, comp, item, more) => ({ id: `w${n}-${kind}`, v: 1, week, comp, move: kind, kind, item: { k: kind, ...item }, rule: RULES[kind], ...more });
    const d = moves.design || {}, say = moves.say || {}, boss = moves.boss, st = moves.stretch || {};
    const written = {
      design: write('design', 'design', { task: d.task, fields: d.fields, checks: d.checks }, { example: d.example }),
      // A boss brief takes the place of that week's "Say it".
      say: write('say', 'communication', boss ? { boss: true, title: boss.title, reader: say.reader, prompt: boss.prompt, checks: boss.checks } : { reader: say.reader, prompt: say.prompt, checks: say.checks }, { example: boss ? boss.example : say.example }),
      stretch: write('stretch', 'creativity', { problem: idea?.data?.problem || st.problem, limit: idea?.data?.limit || st.limit }, { idea: text, technique: st.technique || null }),
    };
    const required = week < settingsOf(cls).firstWeek ? [] : MOVES.filter((m) => (WEEKS[week]?.requiredMoves || MOVES).includes(m));
    return { list, written, notOpened, def: { week, required, judge: list.map((x) => x.id), idea: !!text } };
  }
  /** The week's "Stretch it" task and the AI's idea, for ideas.js. */
  ctx.stretchOf = async (cls, week) => { const { item, idea } = (await weekOfClass(cls, week)).written.stretch; return { problem: item.problem, limit: item.limit, idea }; };
  const itemIn = (W, id) => W.list.find((x) => x.id === id) || Object.values(W.written).find((x) => x.id === id) || null;

  /* ---------- the summary ---------- */
  async function rebuildLocked(userId, cls) {
    const [answers, fixes] = await Promise.all([store.find('answers', { userId }), store.find('creditfixes', { userId })]);
    if (!answers.length && !fixes.length) return null;
    const p = fold(answers);
    for (const f of fixes.sort((a, b) => a.n - b.n)) { const w = (p.weeks[f.week] ??= {}); if (f.credited === null) delete w.fix; else w.fix = f.credited; }
    for (const w of Object.keys(p.weeks)) updateWeek(p, (await weekOfClass(cls, +w)).def, dueAt(cls, +w));
    return save(userId, cls.id, p);
  }
  /** Saves a new answer, the summary and a decided first answer: together where the store can do that. Otherwise the new
   *  answer goes first, and a summary that was missed is rebuilt. False when that attempt was already saved. */
  async function saveAnswer(id, rec, p, before) {
    if (store.writeAll) return store.writeAll([{ coll: 'answers', id, doc: rec, create: true }, { coll: 'progress', id: p.userId, doc: p }, ...(before ? [{ coll: 'answers', id: before.id, doc: before }] : [])]);
    if (!await store.create('answers', id, rec)) return false;
    await store.put('progress', p.userId, p);
    if (before) await store.put('answers', before.id, before);
    return true;
  }
  async function save(userId, classId, p) { return store.put('progress', userId, { ...p, userId, classId }); }
  /**
   * Credit once earned stays. Credit is worked out from the due date and what the week needs, so before either changes
   * (dates, a private file, an instructor's quick check) and when a credit file is made, this marks the credit students have
   * now as earned. The mark is `completes` on the answer that finished the week, the same one an answer in time gets, so the
   * summary can still be made again from the answers and it goes when the account goes. One read of the class; only
   * students with credit that is not marked yet cost more. Returns the weeks it marked: [{ week, n }].
   */
  const erasing = new Set(); // being deleted: their answers must not be written back
  ctx.onErase?.push(async function keptCredit(user) { erasing.add(user.id); await withLock(lockOf(user.id), async () => {}); });
  ctx.keepCredit = async (cls, { weeks = null } = {}) => {
    if (!cls || !settingsOf(cls).serverMarking) return [];
    const defs = new Map(), n = {}, defOf = (w) => defs.get(w) || defs.set(w, weekOfClass(cls, w).then((W) => W.def)).get(w);
    const due = async (p) => { const out = []; for (const w of Object.keys(p.weeks || {}).map(Number)) if ((!weeks || weeks.includes(w)) && !p.weeks[w].earned) { const def = await defOf(w), at = earnedAt(p, def, dueAt(cls, w)); if (at) out.push({ w, def, at }); } return out; };
    const todo = []; for (const p of await store.find('progress', { classId: cls.id })) if ((await due(p)).length) todo.push(p.userId);
    await inChunks(todo, (userId) => withLock(lockOf(userId), async () => {
      if (erasing.has(userId) || !await store.get('users', userId)) return;
      const p = await store.get('progress', userId), writes = [];
      for (const { w, def, at } of p ? await due(p) : []) {
        const last = (await store.find('answers', {}, { prefix: `${userId}:w${NN(w)}-` })).find((r) => r.at === at && (r.counts || r.move === 'stretch'));
        if (!last) { logger.error(`answers: week ${w} credit has no answer to keep it on`); continue; }
        writes.push({ coll: 'answers', id: last.id, doc: { ...last, completes: true } });
        p.weeks[w].earned = at; updateWeek(p, def, dueAt(cls, w)); n[w] = (n[w] || 0) + 1;
      }
      if (!writes.length) return;
      writes.push({ coll: 'progress', id: userId, doc: p });
      if (store.writeAll) await store.writeAll(writes); else { for (const x of writes.slice(0, -1)) await store.put('answers', x.id, x.doc); await store.put('progress', userId, p); } // answers first: the summary can be made again from them
    }), 20);
    return Object.entries(n).map(([w, k]) => ({ week: +w, n: k }));
  };
  /** Makes a student's progress record again from their saved answers and credit corrections. */
  ctx.rebuildProgress = async (userId) => {
    const u = await store.get('users', userId), cls = u && await classOf(u);
    return cls ? whileActive(userId, () => withLock(lockOf(userId), () => rebuildLocked(userId, cls))) : null;
  };
  ctx.progressOf = async (userId) => (await store.get('progress', userId)) || { ...emptyProgress(), userId };
  const publicMoves = (c) => Object.fromEntries(MOVES.map((m) => [m, { done: c.moves[m].done, need: c.moves[m].need, have: c.moves[m].have }]));
  const creditView = (def, c) => ({ week: def.week, required: def.required, moves: publicMoves(c), credited: c.credited, late: c.late, corrected: c.corrected });
  /** One week for one student: { week, required, moves, credited, late, corrected, at }. at is when the last move was finished. */
  ctx.creditFor = async (userId, week) => {
    const u = await store.get('users', userId), cls = u && await classOf(u);
    if (!cls || !WEEKS[week]) throw new Error('creditFor needs a student in a class and a week from 1 to 14');
    const [W, p] = await Promise.all([weekOfClass(cls, week), ctx.progressOf(userId)]);
    const c = weekCredit(p, W.def, dueAt(cls, week));
    return { ...creditView(W.def, c), at: c.at };
  };

  /* ---------- what a student sees ---------- */
  function markOf(it, r) {
    if (WRITTEN.includes(it.kind) && it.kind !== 'prompt') return { correct: null, detail: {} };
    if (it.kind === 'eval' && r.stage === 'before') { const want = new Map(MARK.evalResults(it.item).map((x) => [x.id, x.who])); return { correct: [...want].every(([id, who]) => r.response.sort[id] === who), detail: {} }; }
    if (it.kind === 'pack' && r.stage === 'before') return { correct: !!MARK.packReply(it.item, r.response.sel)?.ok, detail: {} };
    return MARK.markItem(it.item, r.stage, r.response);
  }
  function attemptView(it, r, done) {
    // Which parts were right would give the key away, so it is worked out again only once the item is finished.
    const detail = done && r.v === it.v ? markOf(it, r).detail : {};
    return { stage: r.stage, attempt: r.attempt, response: r.response, correct: r.stage === 'before' && !done ? null : r.correct, detail, at: r.at };
  }
  const isDone = (it, recs) => recs.some((r) => r.done) || (it.kind === 'stretch' && !it.idea && recs.length > 0);
  function aiPart(it, before) {
    if (!before) return null;
    if (it.kind === 'call') return MARK.aiFor(it.item);
    if (it.kind === 'eval') return { cases: MARK.evalResults(it.item) };
    if (it.kind === 'pack') return MARK.packReply(it.item, before.response.sel);
    return it.kind === 'stretch' && it.idea ? { idea: it.idea, technique: it.technique } : null;
  }
  function viewOf(it, records, seed, limit) {
    const recs = [...records].sort((a, b) => a.seq - b.seq), done = isDone(it, recs), marked = !WRITTEN.includes(it.kind), staged = STAGED.includes(it.kind);
    const before = recs.filter((r) => r.stage === 'before').pop() || null, tries = recs.filter((r) => r.stage !== 'before');
    let item = it.item, hint = null;
    if (!['design', 'say', 'stretch'].includes(it.kind)) {
      ({ hint = null, ...item } = MARK.redactItem(it.item, seed));
      if (staged || !marked || !tries.length || tries[0].correct !== false) hint = null;
    }
    const reveal = !done || it.kind === 'stretch' ? null : it.example !== undefined ? { example: it.example } : MARK.revealItem(it.item);
    return {
      id: it.id, v: it.v, week: it.week, comp: it.comp, move: it.move, item, attempts: recs.map((r) => attemptView(it, r, done)),
      left: marked && done ? 0 : Math.max(0, (!marked ? MAX_SAVES : staged ? 1 : MAX_TRIES) - tries.length),
      done, locked: !!before, hint, ai: aiPart(it, before), reveal, late: !!recs.length && Date.parse(recs[0].at) > limit, ...(it.rule ? { rule: it.rule } : {}),
    };
  }
  /** True two weeks after the last deadline, when saved work can only be read. */
  ctx.courseEnded = (cls) => clock() > when(cls, 14).end;
  // Without a start date the course is in week 1, the same as ctx.weekOf says.
  const isOpen = (cls, week, t, now) => (t.opens === null ? week <= ctx.weekOf(cls) : now >= t.opens);
  const when = (cls, week) => ({ opens: opensAt(cls, week, zone), due: dueAt(cls, week), limit: lastCall(cls, week), end: lastCall(cls, 14) + AFTER_END_MS });
  const itemsFrom = (list) => { const m = new Map(); for (const r of list) { if (!m.has(r.itemId)) m.set(r.itemId, []); m.get(r.itemId).push(r); } return m; };

  /** The week page for one person. Faculty can look at any week early. */
  ctx.weekView = async (user, week) => {
    const cls = await classOf(user), now = clock(), t = when(cls, week), W = await weekOfClass(cls, week);
    const [seed, answers, stored] = await Promise.all([seedOf(user.id), store.find('answers', { userId: user.id }), store.get('progress', user.id)]);
    let p = stored || emptyProgress();
    if (answers.length !== (p.n || 0)) p = await whileActive(user.id, () => withLock(lockOf(user.id), () => rebuildLocked(user.id, cls))) || p;
    const c = weekCredit(p, W.def, t.due), open = isOpen(cls, week, t, now) || user.role === 'faculty', mine = itemsFrom(answers);
    const view = (it) => viewOf(it, mine.get(it.id) || [], seed, t.limit);
    const common = user.role === 'student' ? await ctx.commonIdea?.(cls, user.id, week) : null;
    return {
      ...(typeof common === 'boolean' ? { commonIdea: common } : {}),
      week, now, opensAt: t.opens, dueAt: t.due, open, late: now > t.limit, ended: now > t.end, required: W.def.required,
      items: open ? W.list.map(view) : [], written: open ? Object.fromEntries(Object.entries(W.written).map(([k, it]) => [k, view(it)])) : null,
      notOpened: open ? W.notOpened : [], moves: publicMoves(c), credited: c.credited, corrected: c.corrected,
    };
  };

  /* ---------- saving an answer ---------- */
  const text = (v, max, name) => { if (typeof v !== 'string') throw bad(`${name} is missing.`); if (v.trim().length > max) throw refuse(413, 'too_long', `${name} is too long. Keep it under ${max.toLocaleString('en-US')} characters.`); return v.trim(); };
  const enough = (kind, v) => { const p = textProblem(kind, v); if (p) throw refuse(400, 'too_short', p); };
  const short = (v) => (typeof v === 'string' ? v.slice(0, 200) : typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  const list = (v) => (Array.isArray(v) ? v.slice(0, 40).map(short) : undefined);
  const map = (v) => (isObj(v) ? Object.fromEntries(Object.entries(v).slice(0, 40).filter(([k]) => /^o[a-z0-9]+$/.test(k)).map(([k, x]) => [k, short(x)])) : undefined);
  /** Keeps only the parts this kind of answer has, with the student's locked part put back. */
  function clean(it, stage, r, before) {
    const locked = before?.response || {};
    switch (it.kind) {
      case 'design': { if (!isObj(r.fields)) throw bad('Fill in the design card first.'); const f = Object.fromEntries(FIELDS.map((k) => [k, text(r.fields[k] ?? '', 1000, 'One of the boxes')])); enough('design', f); return { fields: f }; }
      case 'say': { const t = text(r.text, 4000, 'Your brief'); enough('say', t); return { text: t, checks: (it.item.checks || []).map((_, i) => Array.isArray(r.checks) && r.checks[i] === true) }; }
      case 'stretch': {
        // own keeps the three ideas as one text too: older answers have only that, and ideas.js compares it
        if (stage === 'before') { const ideas = (Array.isArray(r.ideas) ? r.ideas : []).slice(0, 3).map((x) => text(x, 500, 'One of your ideas')); enough('idea', ideas); return { ideas, own: ideas.join('\n') }; }
        const better = text(r.better, 1500, 'The idea you pushed further'); enough('better', better);
        const ground = text(r.ground, 500, 'The detail from Dana\'s business'); enough('ground', ground);
        if (!['kept', 'changed', 'rejected'].includes(r.ai)) throw bad('Choose which idea you would send.');
        const why = text(r.why, 1500, 'Your reason'); enough('why', why);
        return { ...(locked.ideas ? { ideas: locked.ideas } : {}), own: locked.own, better, ground, ai: r.ai, why };
      }
      case 'prompt': { const t = text(r.text, 4000, 'Your prompt'); enough('prompt', t); return { text: t }; }
      case 'teach': { const t = text(r.text, 2000, 'Your explanation'); enough('teach', t); return { pick: short(r.pick), text: t }; }
      case 'mcq': case 'spot': return { pick: short(r.pick) };
      case 'multi': return { sel: list(r.sel) };
      case 'blank': return { val: short(r.val) };
      case 'match': return { sel: map(r.sel) };
      case 'order': return { order: list(r.order) };
      case 'call': return { pick: short(r.pick), ...(r.calc != null && r.calc !== '' ? { calc: short(r.calc) } : locked.calc != null ? { calc: locked.calc } : {}) };
      case 'pack': return stage === 'before' ? { sel: list(r.sel) } : { sel: locked.sel, stress: short(r.stress), shown: r.shown === true };
      case 'eval': return stage === 'before' ? { sort: map(r.sort) } : { sort: locked.sort, num: list(r.num), pick: short(r.pick), fix: short(r.fix) };
      case 'ledger': return { num: list(r.num), pick: short(r.pick) };
      default: throw bad('This question can\'t be answered here.');
    }
  }
  const ASK = {
    pick: 'Choose an answer first.', sel: 'Finish your choices first.', val: 'Type an answer first.', order: 'Put every step in order first.', calc: 'Type a number for the calculation.',
    stress: 'Answer the follow-up question too.', sort: 'Decide every order first.', num: 'Fill in every number first.', fix: 'Choose what you would fix.', text: 'Write an answer first.',
  };
  function check(it, stage, response) {
    let error = null, out = { correct: null, detail: {} };
    if (it.kind === 'pack' && stage === 'before') { if (!MARK.packReply(it.item, response.sel)) error = 'sel'; }
    else if (it.kind === 'eval' && stage === 'before') { if (MARK.markItem(it.item, stage, response).detail.error === 'sort') error = 'sort'; }
    else if (!['design', 'say', 'stretch'].includes(it.kind)) { out = MARK.markItem(it.item, stage, response); error = out.detail.error; }
    if (error) throw refuse(400, 'incomplete', `${ASK[error] || 'This answer is not complete.'} If you did, the question has changed: reload the page and answer again.`);
    return out;
  }

  /** One saved answer: { answer, view, moves, credited }. body: { itemId, stage, response, sendId }. */
  ctx.recordAnswer = async (user, body) => {
    const arrived = clock(), itemId = str(body?.itemId, 80), stage = body?.stage, sendId = body?.sendId;
    if (!MARK.STAGES.includes(stage)) throw bad('The stage must be before, after or only.');
    if (typeof sendId !== 'string' || !SEND_ID.test(sendId)) throw bad('This answer has no send id. Reload the page and try again.');
    if (!isObj(body.response)) throw bad('Write or choose an answer first.');
    if (JSON.stringify(body.response).length > MAX_ANSWER) throw refuse(413, 'too_long', 'This answer is too long. Make it shorter and send it again.');
    const week = Number((/^w(0[1-9]|1[0-4])-/.exec(itemId) || [])[1]);
    const gone = () => refuse(404, 'not_found', 'This question is not in the course right now. Reload the page.');
    if (!week) throw gone();
    const seed = await seedOf(user.id);
    return whileActive(user.id, () => withLock(lockOf(user.id), async () => {
      const cls = await classOf(user), W = await weekOfClass(cls, week), it = itemIn(W, itemId), t = when(cls, week);
      if (!it) throw gone();
      const reply = (recs, r, p) => { const c = weekCredit(p, W.def, t.due); return { answer: attemptView(it, r, isDone(it, recs)), view: viewOf(it, recs, seed, t.limit), moves: publicMoves(c), credited: c.credited }; };
      const id = (s, n) => `${user.id}:${itemId}:${s}:${n}`;
      let p = await ctx.progressOf(user.id);
      for (let round = 0; ; round += 1) {
        const has = p.items[itemId] || { before: 0, tries: 0 }, staged = STAGED.includes(it.kind), marked = !WRITTEN.includes(it.kind), last = staged ? 'after' : 'only';
        const ids = [...Array.from({ length: has.before }, (_, i) => id('before', i + 1)), ...Array.from({ length: has.tries }, (_, i) => id(last, i + 1))];
        const recs = (await Promise.all(ids.map((x) => store.get('answers', x)))).filter(Boolean);
        // The same send again: a retry after a lost reply, even one that arrives after the deadline.
        const same = recs.find((r) => r.sendId === sendId);
        if (same) return reply(recs, same, p);
        const attempt = (stage === 'before' ? has.before : has.tries) + 1;
        // A saved answer the summary doesn't know about: the server stopped before it was counted.
        const missed = stage === 'after' && !has.before ? id('before', 1) : id(stage, attempt);
        if (await store.get('answers', missed)) {
          if (round) throw refuse(409, 'busy', 'Another tab is saving the same question. Try again.');
          p = await rebuildLocked(user.id, cls) || p; continue;
        }
        const stop = (code, message) => Object.assign(refuse(409, code, message), { view: viewOf(it, recs, seed, t.limit) });
        if (!isOpen(cls, week, t, arrived)) throw refuse(403, 'not_open', `Week ${week} is not open yet.`);
        if (arrived > t.end) throw refuse(403, 'ended', 'The class has ended. You can still read your work.');
        if (!answerLimit.hit(user.id)) throw refuse(429, 'slow_down', 'That is a lot of answers in a short time. Wait a few minutes, then send this again.');
        const before = recs.filter((r) => r.stage === 'before').pop() || null;
        if (staged && stage === 'only') throw bad('Save your own answer first, then your final one.');
        if (!staged && stage !== 'only') throw bad('This question takes one answer, not two.');
        // A changed question can't be finished with options from its old version, so the first part is asked again.
        const outdated = !!before && before.v !== it.v && !has.tries && ['pack', 'eval'].includes(it.kind);
        if (stage === 'before' && has.before && !outdated) throw stop('locked', 'Your first answer is already saved and can\'t be changed.');
        if (stage === 'after' && (!before || outdated)) throw refuse(409, 'own_first', 'Save your own answer first.');
        if (stage === 'after' && it.kind === 'stretch' && !it.idea) throw stop('not_opened', 'The AI idea is not open yet. Your own idea is saved.');
        if (marked && stage !== 'before' && isDone(it, recs)) throw stop('finished', 'You have finished this question.');
        if (!marked && has.tries && arrived > t.limit) throw stop('closed', 'The deadline has passed, so saved work can\'t be changed.');
        if (!marked && has.tries >= MAX_SAVES) throw stop('finished', `You have saved this ${MAX_SAVES} times. Your last version is kept.`);

        const response = clean(it, stage, body.response, before), { correct } = check(it, stage, response);
        const final = stage !== 'before', at = new Date(arrived).toISOString();
        const rec = {
          userId: user.id, classId: cls.id, itemId, stage, attempt, v: it.v, week, comp: it.comp, move: it.move, response, at, sendId, seq: p.seq + 1, wk: ctx.weekOf(cls, new Date(arrived)),
          // Not stored for a "before" answer: the student's own download would show it. It is filled in once they decide.
          correct: final ? correct : null,
        };
        if (final) rec.counts = true;
        if (final && (!marked || staged || correct || attempt >= MAX_TRIES)) rec.done = true;
        if (arrived > t.limit) rec.late = true;
        let own = null;
        if (final && marked) {
          if (it.kind === 'call') { own = before.v === it.v ? markOf(it, before).correct : null; const how = aiOutcome(it.item.ai.pick === it.item.a, correct, response.pick === MARK.aiFor(it.item).pick); if (how) rec.ai = how; }
          const first = it.kind === 'call' ? own : attempt === 1 ? correct : null;
          if (it.item.measured && typeof first === 'boolean') rec.first = first ? 1 : 0;
          if (staged && it.kind !== 'call' && before.v === it.v) own = markOf(it, before).correct;
        }
        const next = foldAnswer(p, rec), c = weekCredit(next, W.def, t.due);
        const doneNow = t.due !== null && W.def.required.length > 0 && W.def.required.every((m) => c[m]) && !c.late;
        if (doneNow && !next.weeks[week].earned) { rec.completes = true; next.weeks[week].earned = at; }
        updateWeek(next, W.def, t.due);
        if (typeof own === 'boolean') before.correct = own;
        // Insert only: if another server saved this attempt first, start again from what is there.
        if (!await saveAnswer(id(stage, attempt), rec, { ...next, userId: user.id, classId: cls.id }, typeof own === 'boolean' ? before : null)) { if (round) throw refuse(409, 'busy', 'Another tab is saving the same question. Try again.'); p = await rebuildLocked(user.id, cls) || p; continue; }
        ctx.patchSnap(cls.id, { progress: { ...next, userId: user.id, classId: cls.id } }); // one row, not the whole class again
        return reply([...recs, rec], rec, next);
      }
    }));
  };

  /* ---------- routes ---------- */
  const weekParam = (v) => { const w = asNumber(v); if (!Number.isInteger(w) || w < 1 || w > 14) throw bad('Choose a week from 1 to 14.'); return w; };
  const marking = async (req, res, next) => { if (!settingsOf(await classOf(req.user)).serverMarking) throw refuse(404, 'not_found', 'No such page.'); next(); };
  api.get('/me/weeks/:n', auth(), marking, async (req, res) => {
    const w = weekParam(req.params.n);
    if (!readLimit.hit(req.user.id)) throw refuse(429, 'slow_down', 'Too many page loads. Wait a few minutes.');
    res.json(await ctx.weekView(req.user, w));
  });
  api.post('/me/answers', auth('student'), marking, async (req, res) => {
    try { res.json(await ctx.recordAnswer(req.user, req.body)); } catch (e) {
      if (!e.view) throw e;
      res.status(e.status).json({ error: e.code, message: e.message, view: e.view });
    }
  });
  api.get('/me/progress', auth('student'), marking, async (req, res) => {
    if (!readLimit.hit(req.user.id)) throw refuse(429, 'slow_down', 'Too many page loads. Wait a few minutes.');
    const cls = await classOf(req.user), now = ctx.weekOf(cls, new Date(clock())), p = await ctx.progressOf(req.user.id);
    const weeks = await Promise.all(Array.from({ length: now }, async (_, i) => { const { def } = await weekOfClass(cls, i + 1); return creditView(def, weekCredit(p, def, dueAt(cls, i + 1))); }));
    res.json({ lines: progressLines(p, now), weeks, ai: aiRecord(p), ended: clock() > when(cls, 14).end });
  });

  /** How many of a week's required moves a student still has to do, as Home counts them. Credit is not looked at. */
  ctx.movesLeft = async (user, cls, week) => {
    if (!settingsOf(cls).serverMarking) return 0;
    const [{ def }, p] = await Promise.all([weekOfClass(cls, week), ctx.progressOf(user.id)]), m = weekMoves(p, def);
    return def.required.filter((k) => !m[k].done).length;
  };

  // Faculty only: give or take away a week's credit by hand, with a reason. credited null goes back to the rule.
  // Each correction is a new record in "creditfixes", which is never changed.
  const correct = async (req, res) => {
    const student = req.student || await sameClass(req, req.params.uid), cls = await classOf(req.user), week = weekParam(req.body?.week);
    if (student.role !== 'student') throw refuse(404, 'not_found', 'No such student in your class.');
    if (!settingsOf(cls).serverMarking) throw refuse(404, 'not_found', 'No such page.');
    if (![true, false, null].includes(req.body.credited)) throw bad('Say if the week gets credit.');
    const reason = str(req.body.reason, 500); if (reason.length < 5) throw bad('Write a short reason.');
    if (week < settingsOf(cls).firstWeek) throw bad(`The Studio starts in week ${settingsOf(cls).firstWeek}. Earlier weeks have no credit here.`);
    await withLock(lockOf(student.id), async () => {
      if (!await store.get('users', student.id)) throw refuse(404, 'not_found', 'No such student in your class.');
      const n = (await store.find('creditfixes', { userId: student.id })).length + 1;
      if (!await store.create('creditfixes', `${student.id}:${n}`, { userId: student.id, classId: cls.id, week, credited: req.body.credited, reason, by: req.user.id, at: new Date(clock()).toISOString(), n })) throw refuse(409, 'busy', 'Someone else just changed this. Try again.');
      await rebuildLocked(student.id, cls);
    });
    ctx.dropSnap(cls.id);
    res.json(await history(student.id, week));
  };
  const history = async (userId, week) => ({ ...await ctx.creditFor(userId, week), changes: (await store.find('creditfixes', { userId })).filter((f) => f.week === week).sort((a, b) => a.n - b.n).map(({ credited, reason, by, at }) => ({ credited, reason, by, at })) });
  const look = async (req, res) => { const student = req.student || await sameClass(req, req.params.uid); if (student.role !== 'student') throw refuse(404, 'not_found', 'No such student in your class.'); res.json(await history(student.id, weekParam(req.query.week))); };
  const faculty = (method, action, h) => (ctx.staffRoute ? ctx.staffRoute(method, '/students/:uid/credit', { action, roles: ['faculty'] }, h) : api[method]('/students/:uid/credit', auth('faculty'), h));
  faculty('get', 'open credit', look);
  faculty('post', 'correct credit', correct);

  // The page works out practice XP from this, never from its own saved copy.
  ctx.bootParts.push(async (user, cls) => {
    if (user.role !== 'student' || !cls || !settingsOf(cls).serverMarking) return {};
    const { weeks } = await ctx.progressOf(user.id);
    return { practice: Object.fromEntries(Object.entries(weeks).map(([w, x]) => [w, { done: !!x.judge, score: x.answered ? Math.round((x.right / x.answered) * 100) / 100 : null }])) };
  });
}
