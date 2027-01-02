// Class activities: votes, planted errors, the contest, the tournament and the approver.
// Registered by modules.js. ctx is described in docs/FEATURE-CONTRACT.md. The rules are in core/moments-core.js.
//
// Staff open and close one activity per week:
//   locked  students see that it hasn't been opened
//   open    in class
//   online  open for 5 days for online students and anyone absent, then it closes by itself
//   closed  no more entries
// In weeks 3 and 11 staff can start a second vote while the activity is open (round 2 on the state). Each student gets one
// more vote, the first is kept, and nobody sees a count before the answers are released.
// One flag, released, decides whether answers, reveals, debriefs, twists and class results may be shown. It is true once
// faculty closed the week, or it closed with at least minCell entries, or faculty pressed Release. Every view reads it
// through shown(): students, TAs and the big screen alike. Faculty see their own files at any time.
// Results are counted once, at the first close, and never counted again: a later vote can't be worked out by comparing
// two totals. Votes made online after that are kept but not added.
//
// Faculty open and close. They can name TAs who may run one given week (the tas list on that week's state). A named TA
// who closes a week with fewer than minCell entries closes it, and nothing comes out until faculty release it.
//
// A student only ever gets their own entry back, and no staff screen shows who wrote what. The one place that holds
// entries with their account is the class download faculty can make (export.json, app.js), and the privacy page says so.
// Never sent to students: staff notes and contest answers.
// Planted errors: before release a student gets their own flags back and nothing else, not even a count. One count for a
// single flagged line says whether that line is wrong, and classmates could put their counts together. After release,
// students who sent flags see every error with its reason and fix. The others see the text and the class result, and get
// the reasons when faculty choose "Show answers to everyone".
// Contest: before release a try is answered in one of four phrases, never a number, because exact scores add up to the
// hidden values.
import { M } from './moments-core.js';
import { asText } from './security.js';

const DAY = 86400000, ONLINE_DAYS = 5, CHUNK = 50;
const pad = (w) => 'w' + String(w).padStart(2, '0');

/** One contest entry: how many tries, the reason, and each try's values with its phrase. Exact scores are never stored; they
 *  are worked out after release. Records saved before that rule had them, so they are taken out here. */
const cleanContest = (c) => ({ used: c.used || 0, why: c.why || '', tries: (c.tries || [c.best, c.last]).filter(Boolean).map((t) => ({ ...(t.values ? { values: t.values } : {}), band: t.band })) });
/** An entry as it may be read, downloaded or exported: what the student sent, and nothing that gives an answer away. */
export const cleanEntry = (e) => (e?.contest ? { ...e, contest: Object.fromEntries(Object.entries(e.contest).map(([id, c]) => [id, cleanContest(c)])) } : e);
const RANK = Object.fromEntries(M.CONTEST_BANDS.map(([, text], i) => [text, i]));
/** The best try, scored now. For use after release only. */
const bestTry = (d, c) => (c?.tries || []).filter((t) => t.values?.length === d.answers.length).map((t) => ({ ...M.scoreContest(d, t.values), values: t.values })).sort((a, b) => a.error - b.error)[0];

export function register(api, ctx) {
  const { store, clock, auth, HttpError, bad, classOf, settingsOf, withLock, whileActive, bootParts, rateLimiter } = ctx;
  const student = auth('student');
  const onStaff = (method, p, action, roles, h) => ctx.staffRoute(method, p, { action, roles, kind: 'class' }, h);
  const now = () => clock(), iso = () => new Date(now()).toISOString();
  const weekIn = (req) => { const w = Number(req.params.week); if (!Number.isInteger(w) || w < 1 || w > 14) throw new HttpError(404, 'not_found', 'No such week.'); return w; };
  const LOCKED = 'Your instructor hasn\'t opened this yet.';
  const writes = rateLimiter({ max: 60, windowMs: 60_000 });

  // ---------- state ----------
  const blank = (classId, week) => ({ classId, week, status: 'locked', until: null, results: null, released: false, tas: [] });
  /** The only test for showing answers, reveals, debriefs, twists and class results. */
  const shown = (s) => s.released === true;
  /** Whether this student may see what came out: always once it is closed, and in later online days after taking part. */
  const sees = (s, mine) => shown(s) && (s.status === 'closed' || !!mine);
  /** Who may open and close a week: faculty, and the TAs faculty named for it. */
  const mayRun = (user, s) => user.role === 'faculty' || (user.role === 'ta' && (s.tas || []).includes(user.id));
  const stateKey = (classId, week) => `${classId}:${pad(week)}`;
  /** The state now. An online window that has run out closes itself here. */
  async function stateOf(classId, week) {
    const s = await store.get('momentstate', stateKey(classId, week)) || blank(classId, week);
    if (s.status !== 'online' || !s.until || now() < s.until) return s;
    return withLock('moment:' + stateKey(classId, week), async () => {
      const cur = await store.get('momentstate', stateKey(classId, week)) || blank(classId, week);
      return cur.status === 'online' && cur.until && now() >= cur.until ? finish(cur) : cur;
    });
  }
  const save = (s) => store.put('momentstate', stateKey(s.classId, s.week), s);
  /** 2 while a second vote is running in class. The online version has one vote. */
  const roundOf = (s) => (s.status === 'open' && s.round === 2 ? 2 : 1);
  const publicState = (s) => ({ status: s.status, released: shown(s), round: roundOf(s), until: s.status === 'online' ? new Date(s.until).toISOString() : null });

  // Entries of a week. Staff pages poll, so the list is kept for a few seconds.
  const seen = new Map(), forget = (classId) => { for (const k of seen.keys()) if (k.startsWith(classId + ':')) seen.delete(k); };
  async function entriesOf(classId, week, fresh) {
    const key = stateKey(classId, week), hit = seen.get(key);
    if (!fresh && hit && Date.now() - hit.at < 5000) return hit.list;
    // Ids start with the week, so the store reads this week's rows by id and not the whole term.
    const list = (await store.find('momententries', { classId, week }, { prefix: `${pad(week)}:` })).map(cleanEntry);
    seen.set(key, { at: Date.now(), list });
    return list;
  }
  const entryKey = (week, userId) => `${pad(week)}:${userId}`;

  /** After a second vote, votes from the online days are kept but not added: those students had one vote. */
  const tally = (s, it, votes, minCell) => (s.round === 2 ? M.tallyTwo(it.data.options, votes.filter((v) => v.round !== 'online').map((v) => ({ first: v.option, second: v.again?.option || null })), { minCell }) : M.tallyVotes(it.data.options, votes.map((v) => v.option).filter(Boolean), { minCell }));
  /** Closes a week. by is the person closing it, or nothing when its online days ran out. Counts whatever has not been counted yet, from the entries there are now. */
  async function finish(s, by) {
    const cls = await store.get('classes', s.classId), minCell = settingsOf(cls).minCell;
    const entries = await entriesOf(s.classId, s.week, true), list = await ctx.bankList(s.classId, { week: s.week });
    const r = s.results || { votes: {}, flaws: {}, contest: {} };
    for (const it of list) {
      if (it.kind === 'vote' && !r.votes[it.id]?.ready) r.votes[it.id] = tally(s, it, entries.map((e) => e.votes?.[it.id]).filter(Boolean), minCell);
      if (it.kind === 'flaws' && !r.flaws[it.id]?.ready) {
        const got = entries.map((e) => e.flaws?.[it.id]).filter(Boolean);
        r.flaws[it.id] = got.length < minCell ? { ready: false, need: minCell } : { ready: true, tagged: Object.fromEntries(it.data.segments.map((x) => [x.id, M.safeShare(got.filter((g) => g.tags.some((t) => t.id === x.id)).length, got.length)])), clean: M.safeShare(got.filter((g) => !g.tags.length).length, got.length) };
      }
      if (it.kind === 'contest' && !r.contest[it.id]?.ready) {
        const got = entries.map((e) => bestTry(it.data, e.contest?.[it.id])).filter(Boolean);
        r.contest[it.id] = got.length < minCell ? { ready: false, need: minCell } : { ready: true, ahead: M.safeShare(got.filter((b) => b.ahead).length, got.length) };
      }
    }
    const out = { ...s, status: 'closed', until: null, results: r, released: s.released || by?.role === 'faculty' || entries.length >= minCell, closedAt: iso() };
    await save(out);
    return out;
  }

  // ---------- what a student sees ----------
  const ready = (it) => it.kind !== 'vote' || !M.voteMissing(it.data).length;
  function voteView(it, s, mine) {
    const out = sees(s, mine), d = it.data;
    return { id: it.id, title: d.title, prompt: d.prompt, label: String(d.label || ''), options: d.options.map((o) => ({ id: o.id, text: o.text, ...(out ? { reveal: String(o.reveal || '') } : {}) })), mine: mine ? mine.option : null, again: mine?.again?.option || null, ...(out ? { debrief: String(d.debrief || ''), result: s.results?.votes?.[it.id] || { ready: false } } : {}) };
  }
  function flawsView(it, s, mine) {
    const out = { id: it.id, ...M.publicFlaws(it.data), mine: mine ? { tags: mine.tags, why: mine.why, at: mine.at } : null };
    if (!sees(s, mine)) return out;
    out.result = s.results?.flaws?.[it.id] || { ready: false };
    if (mine) {
      const r = M.scoreFlaws(it.data.segments, mine.tags);
      Object.assign(out.mine, { found: r.hits.length, of: r.total, alarms: r.falseAlarms.length, clean: r.clean, right: r.right, hits: r.hits, missed: r.missed, falseAlarms: r.falseAlarms });
    }
    if (mine || s.everyone === true) out.reasons = Object.fromEntries(it.data.segments.filter((x) => x.flaw).map((x) => [x.id, { why: x.flaw.why, fix: x.flaw.fix }]));
    return out;
  }
  function contestView(it, s, mine) {
    const p = M.publicContest(it.data), out = { id: it.id, ...p, left: Math.max(0, p.tries - (mine?.used || 0)), mine: null }, open = sees(s);
    if (mine?.tries.length) {
      const last = mine.tries.at(-1), best = open && bestTry(it.data, mine);
      out.mine = { band: mine.tries.map((t) => t.band).sort((a, b) => RANK[a] - RANK[b])[0], why: mine.why, last: { band: last.band } };
      if (best) Object.assign(out.mine, { band: best.band, values: best.values, error: best.error, baseline: best.baseline, last: { band: last.band, ...(last.values ? { error: M.scoreContest(it.data, last.values).error } : {}) } });
    }
    if (open) out.debrief = M.contestAnswer(it.data).debrief;
    return out;
  }
  async function studentWeek(user, week) {
    const s = await stateOf(user.classId, week), e = cleanEntry(await store.get('momententries', entryKey(week, user.id)));
    const texts = Object.fromEntries(Object.entries(e?.texts || {}).map(([k, t]) => [k, { text: t.text, picks: t.picks || null, at: t.at }]));
    const base = { week, state: publicState(s), texts };
    if (week === 10 || week === 11) base.agent = await agentView(user);
    if (s.status === 'locked') return { ...base, note: LOCKED, votes: [], flaws: [], contest: null };
    const list = (await ctx.bankList(user.classId, { week })).filter(ready), of = (k) => list.filter((it) => it.kind === k), c = of('contest')[0];
    return { ...base, note: LOCKED, votes: of('vote').map((it) => voteView(it, s, e?.votes?.[it.id])), flaws: of('flaws').map((it) => flawsView(it, s, e?.flaws?.[it.id])), contest: c ? contestView(c, s, e?.contest?.[c.id]) : null };
  }

  // ---------- student routes ----------
  api.get('/me/moments', auth(), async (req, res) => {
    const states = await statesOf(req.user.classId);
    const mine = req.user.role === 'student' ? (await store.find('momententries', { userId: req.user.id })).map((e) => e.week) : [];
    res.json({ weeks: states, done: mine });
  });
  // The closing screen: one class total, only when enough people are in it, rounded so one more entry can't be spotted.
  api.get('/me/moments/closing', auth(), async (req, res) => {
    const classId = req.user.classId, s = await stateOf(classId, 14);
    if (!shown(s)) return res.json({ ready: false, note: LOCKED });
    const total = await ctx.classTotal(await classOf(req.user)); // the same number as the closing screen (evidence.js)
    return res.json(total ? { ready: true, total } : { ready: false });
  });
  api.get('/me/moments/:week', student, async (req, res) => { res.json(await studentWeek(req.user, weekIn(req))); });

  /** Changes one student's entry while the week takes entries, then answers with their own view of the week. */
  function entry(p, fn) {
    api.post(p, student, async (req, res) => {
      const week = weekIn(req), u = req.user;
      if (!writes.hit(u.id)) throw new HttpError(429, 'slow_down', 'Too many tries. Wait a minute.');
      const s = await stateOf(u.classId, week);
      if (s.status === 'locked') throw new HttpError(409, 'locked', LOCKED);
      if (s.status === 'closed') throw new HttpError(409, 'closed', 'This activity is closed.');
      const extra = await whileActive(u.id, () => withLock('moment:' + entryKey(week, u.id), async () => {
        const e = cleanEntry(await store.get('momententries', entryKey(week, u.id))) || { classId: u.classId, userId: u.id, week, createdAt: iso() };
        const out = await fn(req, e, s, week);
        e.at = iso();
        await store.put('momententries', entryKey(week, u.id), e);
        return out || {};
      }));
      res.json({ ...await studentWeek(u, week), ...extra });
    });
  }
  async function item(req, week, kind) {
    const it = await ctx.bankItem(req.user.classId, asText(req.body?.id));
    if (!it || it.week !== week || it.kind !== kind || !ready(it)) throw new HttpError(404, 'not_open', LOCKED);
    return it;
  }
  entry('/me/moments/:week/vote', async (req, e, s, week) => {
    const it = await item(req, week, 'vote'), option = asText(req.body?.option);
    if (!it.data.options.some((o) => o.id === option)) throw bad('Pick one of the options.');
    e.votes ??= {};
    const had = e.votes[it.id];
    // The page says which vote it was showing, so a first vote that arrives late is never taken as the second.
    if (req.body?.round && req.body.round !== roundOf(s)) throw new HttpError(409, 'round', roundOf(s) === 2 ? 'The second vote just started. Look again, then vote.' : 'The second vote has ended.');
    if (roundOf(s) === 2) {
      if (had?.again) throw new HttpError(409, 'voted', 'You have already voted a second time.');
      e.votes[it.id] = { option: null, at: null, round: 'open', ...had, again: { option, at: iso() } };
      return;
    }
    if (had) throw new HttpError(409, 'voted', 'You have already voted.');
    e.votes[it.id] = { option, at: iso(), round: s.status };
  });
  entry('/me/moments/:week/flaws', async (req, e, s, week) => {
    const it = await item(req, week, 'flaws'), r = M.cleanTags(it.data.segments, req.body);
    if (r.error) throw bad(r.error);
    e.flaws ??= {};
    if (e.flaws[it.id]) throw new HttpError(409, 'done', 'You have already sent this one in.');
    e.flaws[it.id] = { tags: r.tags, why: r.why, at: iso() };
  });
  entry('/me/moments/:week/contest', async (req, e, s, week) => {
    const it = await item(req, week, 'contest'), d = it.data, r = M.cleanForecast(req.body?.values, d.answers.length), why = asText(req.body?.why).trim().slice(0, 1000);
    if (r.error) throw bad(r.error);
    if (M.wordsIn(why) < 10) throw bad('Say how you made your forecast, in at least 10 words.');
    e.contest ??= {};
    const c = e.contest[it.id] || { used: 0, tries: [] }, max = d.tries || 3;
    if (c.used >= max) throw new HttpError(409, 'no_tries', `You have used all ${max} tries. Your best one counts.`);
    c.used += 1; c.why = why; c.tries.push({ values: r.values, band: M.scoreContest(d, r.values).band });
    e.contest[it.id] = c;
  });
  entry('/me/moments/:week/text', async (req, e) => {
    const part = asText(req.body?.part), r = M.cleanText(part, req.body?.text);
    if (r.error) throw bad(r.error);
    const picks = Array.isArray(req.body?.picks) ? req.body.picks.slice(0, 2).filter((x) => Number.isInteger(x) && x >= 0 && x < 12) : null;
    (e.texts ??= {})[part] = { text: r.text, at: iso(), ...(picks?.length ? { picks } : {}) };
  });
  entry('/me/moments/:week/agent', async (req, e, s, week) => {
    if (week !== 10) throw new HttpError(404, 'not_found', 'There is no tournament this week.');
    const r = M.cleanPlan(req.body?.plan);
    if (r.error) throw bad(r.error);
    e.agent = { ...(e.agent?.result ? { result: e.agent.result } : {}), s: M.cleanAgent(req.body?.settings), plan: r.plan, at: iso() };
  });
  entry('/me/moments/:week/leave', async (req, e, s, week) => { if (week === 10) delete e.agent; });

  // ---------- the tournament ----------
  const active = new Set();
  const jobKey = (classId, group) => `${classId}:w10:${group}`;
  /** Which tournament each student belongs to: their TA group, or their section when the class has no groups. */
  async function groupsOf(classId) {
    const [members, groups] = await Promise.all([store.find('tamembers', { classId }), store.find('tagroups', { classId })]);
    const name = new Map(groups.map((g) => [g.id, g.name])), at = new Map(members.filter((m) => m.userId && m.active !== false && m.groupId).map((m) => [m.userId, m.groupId]));
    return (u) => (at.has(u.id) ? { key: at.get(u.id), name: name.get(at.get(u.id)) || 'Group' } : { key: `sec-${u.section || 'none'}`, name: u.section ? `Section ${u.section}` : 'No group' });
  }
  /** One student's own group. Their page asks every 15 seconds, so this reads their row only, not the class list. */
  async function groupKeyOf(user) {
    const m = (await store.find('tamembers', { userId: user.id })).find((x) => x.classId === user.classId && x.active !== false && x.groupId);
    return m ? m.groupId : `sec-${user.section || 'none'}`;
  }
  async function agentView(user) {
    const e = await store.get('momententries', entryKey(10, user.id));
    if (!e?.agent) return null;
    const job = await store.get('momentjobs', jobKey(user.classId, await groupKeyOf(user)));
    if (job && job.status !== 'done') drive(job.id);
    return { settings: e.agent.s, plan: e.agent.plan, at: e.agent.at, result: e.agent.result || null, running: !!job && job.status !== 'done' };
  }
  /** One step of a job. Returns true while there is more to do. */
  async function step(id) {
    const doc = await store.get('momentjobs', id);
    if (!doc || doc.status === 'done') return false;
    const job = M.stepTournament(doc.job, CHUNK);
    await store.put('momentjobs', id, { ...doc, job, status: job.done ? 'writing' : 'running' });
    if (!job.done) return true;
    // Each result goes into its own student's entry. Then the job forgets who took part.
    for (let i = 0; i < job.agents.length; i++) {
      const uid = job.agents[i].userId; if (!uid) continue;
      await withLock('moment:' + entryKey(10, uid), async () => {
        const e = await store.get('momententries', entryKey(10, uid));
        if (e?.agent) { e.agent.result = { ...M.agentResult(job.acc[i]), s: job.agents[i].s, run: doc.run, at: iso() }; await store.put('momententries', entryKey(10, uid), e); }
      });
    }
    await store.put('momentjobs', id, { classId: doc.classId, week: 10, group: doc.group, name: doc.name, run: doc.run, status: 'done', matches: job.total, startedAt: doc.startedAt, doneAt: iso() });
    forget(doc.classId);
    return false;
  }
  /** Plays a job in small steps and saves after each, so a restart picks up where it stopped. */
  async function drive(id) {
    if (active.has(id)) return;
    active.add(id);
    try {
      // Each step holds the job's lock, so deleting an account can't be undone by a step that was already under way.
      while (await withLock('job:' + id, () => step(id))) await new Promise((r) => setImmediate(r));
    } catch (e) { ctx.logger.error('tournament', e?.message || e); } finally { active.delete(id); }
  }
  /** Staff reach: everyone, or the groups and sections in the person's scope. */
  function reach({ scope }) {
    return (g) => scope.all || (scope.groupIds || []).includes(g.key) || (scope.sections || []).some((x) => g.key === `sec-${x}`);
  }
  async function tournamentGroups(req, fresh) {
    const classId = req.user.classId, inReach = reach(req), groupOf = await groupsOf(classId), out = new Map();
    const agents = new Map((await entriesOf(classId, 10, fresh)).filter((e) => e.agent).map((e) => [e.userId, e]));
    for (const u of await store.find('users', { classId })) {
      if (u.role !== 'student') continue;
      const g = groupOf(u); if (!inReach(g)) continue;
      const row = out.get(g.key) || { ...g, size: 0, entries: [] };
      row.size += 1; if (agents.has(u.id) && !u.disabled) row.entries.push({ userId: u.id, s: agents.get(u.id).agent.s });
      out.set(g.key, row);
    }
    return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }
  onStaff('post', '/moments/10/tournament', 'run tournament', ['faculty', 'ta'], async (req, res) => {
    const classId = req.user.classId, only = req.body?.group ? asText(req.body.group) : null;
    if ((await stateOf(classId, 10)).status === 'locked') throw new HttpError(409, 'locked', 'Open week 10 first, so students can enter.');
    const groups = (await tournamentGroups(req, true)).filter((g) => !only || g.key === only);
    if (only && !groups.length) throw new HttpError(404, 'not_found', 'No such group.');
    let started = 0;
    for (const g of groups) {
      if (!g.entries.length) continue;
      const id = jobKey(classId, g.key);
      const go = await withLock('job:' + id, async () => {
        const old = await store.get('momentjobs', id);
        if (old && old.status !== 'done') return true; // still running, or stopped halfway: carry on with it
        const run = (old?.run || 0) + 1;
        await store.put('momentjobs', id, { classId, week: 10, group: g.key, name: g.name, run, status: 'running', startedAt: iso(), job: M.newTournament(g.entries, M.hashText(`${id}:${run}`)) });
        return true;
      });
      if (go) { started += 1; drive(id); }
    }
    if (!started) throw new HttpError(409, 'empty', 'No one has entered yet.');
    res.status(202).json({ started });
  });

  // ---------- staff ----------
  async function statesOf(classId) {
    const out = {};
    for (const s of await store.find('momentstate', { classId })) { const cur = s.status === 'online' && now() >= s.until ? await stateOf(classId, s.week) : s; out[s.week] = publicState(cur); }
    return out;
  }
  // Faculty choose which TAs may run one week. An empty list takes it back.
  onStaff('post', '/moments/:week/tas', 'name TAs for an activity', ['faculty'], async (req, res) => {
    const week = weekIn(req), classId = req.user.classId, ids = Array.isArray(req.body?.ids) ? [...new Set(req.body.ids.map(String))] : null;
    const all = (await store.find('users', { classId })).filter((u) => u.role === 'ta');
    if (!ids || !ids.every((id) => all.some((u) => u.id === id))) throw bad('Choose TAs from this class.');
    await stateOf(classId, week);
    await withLock('moment:' + stateKey(classId, week), async () => { await save({ ...(await store.get('momentstate', stateKey(classId, week)) || blank(classId, week)), tas: ids }); });
    res.json({ week, tas: all.map((u) => ({ id: u.id, name: u.name, on: ids.includes(u.id) })) });
  });
  onStaff('post', '/moments/:week/state', 'open or close an activity', ['faculty', 'ta'], async (req, res) => {
    const week = weekIn(req), classId = req.user.classId, act = asText(req.body?.action);
    const denied = () => new HttpError(403, 'forbidden', 'Only faculty can open or close this. They can also name you for this week.');
    if (!mayRun(req.user, await stateOf(classId, week))) throw denied();
    if (!['open', 'again', 'online', 'close', 'lock', 'release', 'everyone'].includes(act)) throw bad('Choose open, again, online, close, lock, release or everyone.');
    const s = await withLock('moment:' + stateKey(classId, week), async () => {
      const cur = await store.get('momentstate', stateKey(classId, week)) || blank(classId, week);
      if (!mayRun(req.user, cur)) throw denied();
      const list = await ctx.bankList(classId, { week }), contest = list.some((i) => i.kind === 'contest');
      if (act === 'close') { if (cur.status !== 'open' && cur.status !== 'online') throw new HttpError(409, 'not_open', 'This activity isn\'t open.'); return finish(cur, req.user); }
      if (act === 'again') {
        if (!M.TWO_VOTES.includes(week)) throw bad('This week has one vote.');
        if (cur.status !== 'open' || shown(cur)) throw new HttpError(409, 'not_open', 'Open it in class first.');
        if (cur.round === 2) throw new HttpError(409, 'second', 'The second vote is already open.');
        if (!list.some((i) => i.kind === 'vote' && ready(i))) throw bad('This week has no vote yet.');
        const out = { ...cur, round: 2, againAt: iso() }; await save(out); return out;
      }
      if (act === 'release') {
        if (req.user.role !== 'faculty') throw new HttpError(403, 'forbidden', 'Only faculty can release the answers.');
        if (cur.status !== 'closed') throw new HttpError(409, 'not_closed', 'Close it first.');
        const out = { ...cur, released: true }; await save(out); return out;
      }
      if (act === 'everyone') {
        if (req.user.role !== 'faculty') throw new HttpError(403, 'forbidden', 'Only faculty can show the answers to everyone.');
        if (cur.status !== 'closed' || !shown(cur)) throw new HttpError(409, 'not_released', 'Close it and release the answers first.');
        if (!list.some((i) => i.kind === 'flaws')) throw bad('Everyone already sees everything this week has.');
        const out = { ...cur, everyone: true }; await save(out); return out;
      }
      if (act === 'lock') {
        if (shown(cur)) throw new HttpError(409, 'revealed', 'Results are already out, so this can\'t be hidden again.');
        const out = { ...cur, status: 'locked', until: null }; await save(out); return out;
      }
      if (contest && shown(cur)) throw new HttpError(409, 'revealed', 'The debrief is out, so the contest can\'t take new entries.');
      if (cur.everyone) throw new HttpError(409, 'revealed', 'Everyone has the answers now, so this can\'t take new entries.');
      const counted = Object.values(cur.results?.votes || {}).some((v) => v.ready);
      if (act === 'open' && counted) throw new HttpError(409, 'counted', 'The vote is already counted. Open the online version instead.');
      const out = { ...cur, ...(act === 'open' && cur.round === 2 ? { round: 1 } : {}), status: act, openedAt: cur.openedAt || iso(), until: act === 'online' ? now() + ONLINE_DAYS * DAY : null };
      await save(out); return out;
    });
    forget(classId);
    res.json({ week, state: publicState(s) });
  });
  /** Everything staff need to run a week: what is ready, how many took part, and the frozen results. */
  onStaff('get', '/moments/:week/staff', 'see activity results', ['faculty', 'ta'], async (req, res) => {
    const week = weekIn(req), classId = req.user.classId, faculty = req.user.role === 'faculty', cls = await classOf(req.user), minCell = settingsOf(cls).minCell;
    const s = await stateOf(classId, week), list = await ctx.bankList(classId, { week }), entries = await entriesOf(classId, week);
    const people = (n) => (n >= minCell ? { n } : { n: null, under: minCell });
    // Keys go to faculty, and to TAs once the activity has really run and they lead the debrief.
    const key = faculty || shown(s);
    const out = { week, state: publicState(s), everyone: s.everyone === true, second: s.round === 2, canVoteAgain: M.TWO_VOTES.includes(week) && s.status === 'open' && s.round !== 2 && !shown(s), key, note: s.status === 'closed' && !shown(s) ? 'Closed. Faculty can release the answers.' : '', canRun: mayRun(req.user, s), minCell, taken: people(entries.length), missing: [], votes: [], flaws: [], contest: null };
    for (const it of list) {
      const d = it.data;
      if (it.kind === 'vote') {
        const missing = M.voteMissing(d); out.missing.push(...missing.map((m) => `${d.title}: ${m}`));
        out.votes.push({ id: it.id, title: d.title, prompt: d.prompt, ready: !missing.length, taken: people(entries.filter((e) => e.votes?.[it.id]?.option).length), ...(s.round === 2 ? { again: people(entries.filter((e) => e.votes?.[it.id]?.again).length) } : {}), options: d.options.map((o) => ({ id: o.id, text: o.text, ...(key ? { reveal: String(o.reveal || '') } : {}) })), ...(key ? { debrief: String(d.debrief || '') } : {}), result: shown(s) ? s.results?.votes?.[it.id] || null : null });
      }
      if (it.kind === 'flaws') out.flaws.push({ id: it.id, title: d.title, taken: people(entries.filter((e) => e.flaws?.[it.id]).length), segments: d.segments.map((x) => ({ id: x.id, text: x.text, ...(key ? { flaw: x.flaw } : {}) })), result: shown(s) ? s.results?.flaws?.[it.id] || null : null });
      if (it.kind === 'contest') out.contest = { id: it.id, ...M.publicContest(d), taken: people(entries.filter((e) => e.contest?.[it.id]).length), ...(key ? { ...M.contestAnswer(d), baselineError: M.scoreContest(d, d.baseline).baseline } : {}), result: shown(s) ? s.results?.contest?.[it.id] || null : null };
    }
    // No private file, or an unfinished one: students are told the activity isn't ready.
    const gap = (await ctx.bankGaps(cls)).find((g) => g.week === week);
    if (gap?.activity) { out.notReady = true; if (!out.missing.length) out.missing.push(`This week's private file is missing${faculty ? '. Add it under Class activities, Private files' : '. Ask your instructor to add it'}.`); }
    if (week === 10 || week === 11) {
      const ten = await entriesOf(classId, 10), tenShown = faculty || shown(week === 10 ? s : await stateOf(classId, 10));
      out.tournament = { opponents: M.OPPONENTS, groups: [], summary: tenShown ? await summary(classId, ten, minCell) : { ready: false, need: minCell } };
      for (const g of await tournamentGroups(req)) {
        const job = await store.get('momentjobs', jobKey(classId, g.key));
        if (job && job.status !== 'done') drive(job.id);
        out.tournament.groups.push({ key: g.key, name: g.name, size: g.size, entered: g.entries.length, status: job?.status || 'none', played: job ? (job.status === 'done' ? job.matches : job.job?.next || 0) : 0, matches: job ? job.matches || job.job?.total || 0 : 0, doneAt: job?.doneAt || null });
      }
    }
    if (faculty) out.tas = (await store.find('users', { classId })).filter((u) => u.role === 'ta' && !u.disabled).map((u) => ({ id: u.id, name: u.name, on: (s.tas || []).includes(u.id) }));
    if (faculty && (week === 8 || week === 10)) out.joined = await joinedBy(classId, week, entries, minCell);
    res.json(out);
  });
  /** Changes the week's saved state under its lock, only when fn gives a new one. */
  const settleState = (classId, week, fn) => withLock('moment:' + stateKey(classId, week), async () => {
    const s = await store.get('momentstate', stateKey(classId, week)) || blank(classId, week), next = fn(s);
    if (next !== s) await save(next);
    return next;
  });
  /** Class-wide tournament figures, only for groups of at least minCell agents. An average that moved with each result would
   *  give that result away to anyone who looked before and after, so the figures are saved, in steps of 10, and only change
   *  once 10 or more people have a new result. Each tone waits for 10 of its own. */
  async function summary(classId, entries, minCell) {
    const done = entries.map((e) => e.agent?.result).filter(Boolean), step = Math.max(10, minCell), tens = (x) => Math.round(x / 10) * 10, sum = (l, k) => l.reduce((a, r) => a + (r[k] || 0), 0);
    const next = (was, list, make) => ((was ? list.filter((r) => (r.at || '') > was.at) : list).length < step ? was : { at: list.map((r) => r.at || '').sort().at(-1), least: Math.floor(list.length / 10) * 10, perMatch: tens(sum(list, 'perMatch') / list.length), ...make?.(list) });
    const whole = (list) => {
      const fails = {}; for (const r of list) for (const f of r.fails) if (f.k !== 'no-room') fails[f.k] = (fails[f.k] || 0) + f.n;
      const total = Object.values(fails).reduce((a, n) => a + n, 0);
      // 0% and 100% would say something about every single person.
      return { dealRate: Math.min(90, Math.max(10, tens((sum(list, 'deals') / Math.max(1, sum(list, 'matches') - sum(list, 'refused'))) * 100))), fails: Object.entries(fails).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => ({ k, pct: tens((n / total) * 100) })).filter((f) => f.pct) };
    };
    const s = await settleState(classId, 10, (cur) => {
      const was = cur.tournament || {}, all = next(was.all, done, whole), tone = {}; let same = all === was.all;
      for (const t of M.TONES) { tone[t] = next(was.tone?.[t], done.filter((r) => r.s.tone === t)); same &&= tone[t] === was.tone?.[t]; }
      return same ? cur : { ...cur, tournament: { all, tone } };
    });
    const { all, tone } = s.tournament || {}, ok = (x) => !!x && x.least >= minCell;
    if (!ok(all)) return { ready: false, need: minCell };
    return { ready: true, perMatch: all.perMatch, dealRate: all.dealRate, tone: M.TONES.map((t) => ({ tone: t, perMatch: ok(tone[t]) ? tone[t].perMatch : null })), fails: all.fails.map((f) => ({ text: M.FAIL_WORDS[f.k][0], pct: f.pct })) };
  }
  /** For faculty: are the people who join mostly the ones already doing well? Half and half by weeks credited so far.
   *  Saved, and worked out again only when 10 or more people have joined or left since, so nobody's half shows by comparing. */
  async function joinedBy(classId, week, entries, minCell) {
    const prog = await store.find('progress', { classId });
    if (prog.length < minCell * 2) return null;
    const joined = new Set(entries.filter((e) => (week === 10 ? e.agent : Object.keys(e.contest || {}).length)).map((e) => e.userId));
    const rows = prog.map((p) => ({ id: p.userId || p.id, n: Object.entries(p.weeks || {}).filter(([w, x]) => Number(w) < week && x?.credited).length })).sort((a, b) => b.n - a.n || (a.id < b.id ? -1 : 1));
    const half = Math.floor(rows.length / 2), share = (l) => M.safeShare(l.filter((r) => joined.has(r.id)).length, l.length).label;
    const s = await settleState(classId, week, (cur) => (cur.joined && Math.abs(joined.size - cur.joined.n) < Math.max(10, minCell) ? cur : { ...cur, joined: { n: joined.size, more: share(rows.slice(0, half)), fewer: share(rows.slice(half)) } }));
    return { more: s.joined.more, fewer: s.joined.fewer };
  }

  // Deleting an account: out of any unfinished tournament (the seat stays, with no name, so the other results don't
  // change), and all entries gone. Jobs come first, so none can write a result back.
  ctx.onErase?.push(async function moments(user) {
    const n = { momentjobs: 0, momententries: 0 };
    for (const j of await store.find('momentjobs', { classId: user.classId })) {
      await withLock('job:' + j.id, async () => {
        const doc = await store.get('momentjobs', j.id);
        if (!doc?.job?.agents.some((a) => a.userId === user.id)) return;
        await store.put('momentjobs', j.id, { ...doc, job: { ...doc.job, agents: doc.job.agents.map((a) => (a.userId === user.id ? { ...a, userId: null } : a)) } });
        n.momentjobs += 1;
      });
    }
    for (const e of await store.find('momententries', { userId: user.id })) { await withLock('moment:' + e.id, () => store.del('momententries', e.id)); n.momententries += 1; }
    forget(user.classId);
    return n;
  });

  // ---------- for other modules ----------
  /** What a student wrote in class activities: [{ week, kind, text, at }]. For their own portfolio only. */
  ctx.momentPieces = async (userId) => {
    const out = [];
    for (const e of await store.find('momententries', { userId })) {
      for (const [part, t] of Object.entries(e.texts || {})) out.push({ week: e.week, kind: part, text: t.text, at: t.at });
      for (const f of Object.values(e.flaws || {})) out.push({ week: e.week, kind: 'flaws', text: f.tags.map((t) => `${t.why} ${t.fix}`).join('\n') || f.why, at: f.at });
      for (const c of Object.values(e.contest || {})) if (c.why) out.push({ week: e.week, kind: 'contest', text: c.why, at: e.at });
      if (e.agent) out.push({ week: e.week, kind: 'agent', text: e.agent.plan, at: e.agent.at });
    }
    return out.sort((a, b) => a.week - b.week);
  };
  api.get('/me/moment-pieces', student, async (req, res) => { res.json({ pieces: await ctx.momentPieces(req.user.id) }); });
  bootParts.push(async (user, cls) => ({ moments: cls ? await statesOf(cls.id) : {} }));
}
