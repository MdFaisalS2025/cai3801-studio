// "Repair one skill" and the value ledger. The rules are in core/improve-core.js, which the page uses too.
//
// improve   {userId}:w{n}  week, skill, itemId, tries, right (true/false/null while open), text (their own rule), at.  Weeks 4, 9, 12: note { hard, next }, at
// ledger    {userId}:w{n}  week, who, number, cost, risk, sure, at
//
// Both are for the student only: no staff page, list or export shows them. Nothing here touches answers, progress or credit.
import { asNumber } from './security.js';
import { BY_ID, IMPROVE as I, MARK, WEEK_REPAIRS } from './core-files.js';
import { progressLines } from './credit.js';

export function register(api, ctx) {
  const { store, clock, auth, bad, HttpError, classOf, settingsOf, withLock, whileActive, str } = ctx;
  const refuse = (s, c, m) => new HttpError(s, c, m), weekNow = (cls) => ctx.weekOf(cls, new Date(clock()));
  const limit = ctx.rateLimiter({ max: 200, windowMs: 60 * 60_000 });
  const idOf = (u, w) => `${u}:w${w}`, itemsOf = (w) => WEEK_REPAIRS[w] || [];
  const nextItems = (w) => Object.values(BY_ID).filter((x) => x.week === w + 1);
  const isOn = (cls, k) => { const S = settingsOf(cls); return S[k] && S.serverMarking; };

  /** One repair as its student sees it. The key goes out only when the tries are over. */
  function repairView(r, p, now) {
    const it = r.itemId && itemsOf(r.week).find((x) => x.id === r.itemId), over = r.right != null, back = r.skill && !r.early ? I.recheckOf(r.skill, nextItems(r.week)) : null;
    const seen = !back || r.week + 1 > now ? null : back.move ? p.weeks?.[r.week + 1]?.[back.move] === true ? 'done' : null : p.items?.[back.itemId]?.first === 1 ? 'right' : p.items?.[back.itemId]?.first === 0 ? 'wrong' : null;
    return { week: r.week, skill: r.skill || null, itemId: r.itemId || null, tries: r.tries || 0, right: r.right ?? null, text: r.text || '', note: r.note || null, at: r.at, reveal: over && it ? MARK.revealItem(it) : null, back, seen };
  }
  async function overview(user, cls) {
    const now = weekNow(cls), first = settingsOf(cls).firstWeek, out = { week: now, improve: null, ledger: null };
    if (isOn(cls, 'improve')) {
      const [p, list] = await Promise.all([ctx.progressOf(user.id), store.find('improve', { userId: user.id })]);
      out.improve = { weakest: I.weakest(progressLines(p, now)), records: list.sort((a, b) => a.week - b.week).map((r) => repairView(r, p, now)),
        items: Object.fromEntries(I.REPAIR_WEEKS.filter((w) => w >= first && w <= now).map((w) => [w, itemsOf(w).map((it) => MARK.redactItem(it, user.id))])) };
    }
    if (isOn(cls, 'ledger')) out.ledger = (await store.find('ledger', { userId: user.id })).sort((a, b) => a.week - b.week).map(({ week, who, number, cost, risk, sure, at }) => ({ week, who, number, cost, risk, sure, at }));
    return out;
  }
  async function openWeek(req, key) {
    const cls = await classOf(req.user), week = asNumber(req.body?.week);
    if (!isOn(cls, key)) throw refuse(404, 'not_found', 'Your class does not use this.');
    if (!Number.isInteger(week) || week < 1 || week > 14) throw bad('Choose a week from 1 to 14.');
    if (ctx.courseEnded(cls)) throw refuse(403, 'ended', 'The class has ended. You can still read your work.');
    if (week < settingsOf(cls).firstWeek || week > weekNow(cls)) throw refuse(403, 'not_open', 'This week is not open.');
    if (!limit.hit(req.user.id)) throw refuse(429, 'slow_down', 'Too many saves. Wait a few minutes.');
    return { cls, week };
  }
  const saving = (req, fn) => whileActive(req.user.id, () => withLock('improve:' + req.user.id, fn));
  const now = () => new Date(clock()).toISOString();

  api.get('/me/improve', auth('student'), async (req, res) => res.json(await overview(req.user, await classOf(req.user))));

  // { week, itemId, pick } answers the exercise. { week, rule } keeps the student's own rule. { week, note: { hard, next } } is the short form.
  api.post('/me/improve', auth('student'), async (req, res) => {
    const { cls, week } = await openWeek(req, 'improve'), kind = I.kindOfWeek(week), b = req.body;
    if (!kind) throw refuse(404, 'not_found', 'There is no repair this week.');
    await saving(req, async () => {
      const id = idOf(req.user.id, week), old = await store.get('improve', id), base = old || { userId: req.user.id, classId: cls.id, week };
      if (kind === 'note') {
        const note = { hard: str(b.note?.hard, 500), next: str(b.note?.next, 500) }, miss = I.noteProblem(note);
        if (miss) throw bad(miss.text);
        return store.put('improve', id, { ...base, note, at: now() });
      }
      if (b.rule !== undefined) {
        if (!old || old.right == null) throw refuse(409, 'order', 'Answer the exercise first.');
        const text = str(b.rule, 500), miss = I.ruleProblem(text); if (miss) throw bad(miss.text);
        return store.put('improve', id, { ...old, text, at: now() });
      }
      const it = itemsOf(week).find((x) => x.id === b.itemId);
      if (!it) throw refuse(404, 'not_found', 'This exercise is not in the course right now. Reload the page.');
      if (old?.right != null) throw refuse(409, 'done', 'You already finished this week\'s repair.');
      if (old && old.itemId !== it.id) throw refuse(409, 'started', 'You already started a repair for another skill this week.');
      const { correct } = MARK.markItem(it, 'only', { pick: str(b.pick, 80) });
      if (correct === null) throw bad('Choose an answer first.');
      const tries = (old?.tries || 0) + 1, right = correct ? true : tries >= I.REPAIR_TRIES ? false : null;
      // A repair done late can come after next week's question on the skill. That answer says nothing about the repair.
      const back = right === null ? null : I.recheckOf(it.comp, nextItems(week)), p = back ? await ctx.progressOf(req.user.id) : null;
      const early = Boolean(back) && (back.move ? p.weeks?.[week + 1]?.[back.move] === true : p.items?.[back.itemId]?.first != null);
      return store.put('improve', id, { ...base, skill: it.comp, itemId: it.id, tries, right, ...(early ? { early } : {}), at: now() });
    });
    res.json(await overview(req.user, cls));
  });

  api.post('/me/ledger', auth('student'), async (req, res) => {
    const { cls, week } = await openWeek(req, 'ledger'), row = { ...Object.fromEntries(I.LEDGER_FIELDS.map((k) => [k, str(req.body[k], 200)])), sure: str(req.body.sure, 10) };
    const miss = I.ledgerProblem(row); if (miss) throw bad(miss.text);
    await saving(req, () => store.put('ledger', idOf(req.user.id, week), { userId: req.user.id, classId: cls.id, week, ...row, at: now() }));
    res.json(await overview(req.user, cls));
  });
}
