// The weekly goal, the extra review case, "Caught it" marks and the two-question pulse.
// Registered by modules.js. ctx is described in docs/FEATURE-CONTRACT.md.
//
// What a student is told about other people: one figure for their own TA group, one for the course, in steps of 10, worked
// out once a day. A figure is never exact, and "met" is decided from the step, so nothing here says more than the step does.
// A figure about fewer than minCell people is not sent. A group's figure is also left out when everyone outside the group
// is fewer than minCell people, because the course figure and the group figure together would describe them.
// A figure also stays where it is until at least MOVED people's work has changed since it was last set. Otherwise one person
// at the edge of a step would move it, and anyone who knew that one person was still working would know they had finished.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { asNumber } from './security.js';
import { BY_ID } from './core-files.js';
import { answersBand, leastOf, share, weekTotals } from './week-totals.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const casesFile = [path.join(here, '..'), path.join(here, '..', '..', '..')].map((p) => path.join(p, 'content', 'review-cases.js')).find((p) => fs.existsSync(p));
const CASES = createRequire(import.meta.url)(casesFile);
const MOVES = ['judge', 'design', 'say', 'stretch'];

/* ---------- plain rules ---------- */
/** How many of all, in steps of 10: 0 is "under 10%" and 90 is "90% or more". */
export const bandOf = (done, all) => (all > 0 ? Math.min(90, Math.floor((done * 10) / all) * 10) : 0);
/** The target in the same steps. Steps stop at 90, so a target above 90 is met at "90% or more". */
export const targetStep = (percent) => Math.min(90, Math.ceil(percent / 10) * 10);
export const bandLabel = (b) => (b === 0 ? 'under 10%' : b === 90 ? '90% or more' : `${b}%`);
/** Which of the two figures may be shown. all: how many people each one describes. */
export function visible(group, course, minCell) {
  const outside = course && group ? course.n - group.n : 0;
  return { course: !!course && course.n >= minCell, group: !!group && group.n >= minCell && (outside === 0 || outside >= minCell) };
}
/** Did this student finish the week? The same answer as their weekly credit. Without deadlines, all four moves. */
export function finished(progress, week) {
  const w = progress?.weeks?.[week];
  if (!w) return false;
  return w.credited == null ? MOVES.every((m) => w[m]) : w.credited === true;
}
/** Everyone who is enrolled, whether or not they have an account or have started: [{ userId, groupId }]. */
export function enrolled({ roster, members, users }) {
  if (!roster.length) return users.filter((u) => u.role === 'student' && !u.disabled).map((u) => ({ userId: u.id, groupId: null }));
  const groupOf = new Map(members.filter((m) => m.active).map((m) => [m.sisLoginId, m.groupId]));
  return roster.filter((r) => r.status === 'active').map((r) => ({ userId: r.userId || null, groupId: groupOf.get(r.sisLoginId) || null }));
}
/** One week's counts: { course: { n, done }, groups: { [id]: { n, done } } }. They stay on the server. */
export function figures(people, progress, week) {
  const count = new Map();
  const add = (k, ok) => { const c = count.get(k) || { n: 0, done: 0 }; c.n += 1; if (ok) c.done += 1; count.set(k, c); };
  for (const p of people) { const ok = !!p.userId && finished(progress.get(p.userId), week); add('', ok); if (p.groupId) add(p.groupId, ok); }
  const { '': course, ...groups } = Object.fromEntries(count);
  return { course: course || { n: 0, done: 0 }, groups };
}
export const MOVED = 3;
/** The figure to show now. was: the last one, or null. n is always the real size, for hiding small groups; band and base only move together. */
export function settle(was, now) {
  if (was && Math.abs(now.done - was.base.done) + Math.abs(now.n - was.base.n) < MOVED) return { ...was, n: now.n };
  return { n: now.n, band: bandOf(now.done, now.n), base: { n: now.n, done: now.done } };
}
/**
 * "Caught it" marks from a progress record. One per item: the final answer on a "call" item was right, by overruling a wrong
 * AI or keeping a right one, or the first try found the wrong line in a "spot" item. Later tries at a spot item don't count.
 */
export function marksFrom(progress, fromWeek) {
  const out = [];
  for (const [itemId, x] of Object.entries(progress?.items || {})) {
    const item = BY_ID[itemId];
    if (!item || item.week < fromWeek || !x.done) continue;
    const how = item.type === 'call' ? { caught: 'overruled', trusted: 'kept' }[x.ai] : item.type === 'spot' && x.first === 1 ? 'found' : null;
    if (how) out.push({ itemId, week: item.week, how, q: item.item.q || item.item.case });
  }
  return out.sort((a, b) => a.week - b.week || (a.itemId < b.itemId ? -1 : 1));
}
export const PULSE = { clear: ['clear', 'mostly', 'unclear'], explain: ['yes', 'partly', 'no'] };
/** The week's totals for staff, in bands and steps, or null for fewer than minCell answers. */
export function pulseTotals(list, minCell) {
  if (list.length < minCell) return null;
  const shares = (k) => Object.fromEntries(PULSE[k].map((v) => [v, share(list.filter((p) => p[k] === v).length, list.length)]));
  return { least: leastOf(list.length), answers: answersBand(list.length), clear: shares('clear'), explain: shares('explain') };
}

/* ---------- routes ---------- */
export function register(api, ctx) {
  const { store, clock, auth, bad, HttpError, classOf, settingsOf, withLock, whileActive, staffRoute } = ctx;
  const weekNow = (cls) => ctx.weekOf(cls, new Date(clock()));
  const weekParam = (v) => { const w = asNumber(v); if (!Number.isInteger(w) || w < 1 || w > 14) throw bad('Choose a week from 1 to 14.'); return w; };
  const idOf = (cid, w) => `${cid}:w${w}`;

  // The day's figures for a class, kept in memory and in "goals". The first student of the day works them out for everyone.
  const days = new Map();
  async function today(cls) {
    const day = ctx.today(), hit = days.get(cls.id);
    if (hit?.day === day) return hit.promise;
    const entry = { day, promise: withLock('goals:' + cls.id, () => refresh(cls, day)) };
    days.set(cls.id, entry);
    entry.promise.catch(() => { if (days.get(cls.id) === entry) days.delete(cls.id); });
    return entry.promise;
  }
  async function refresh(cls, day) {
    const S = settingsOf(cls), now = weekNow(cls);
    const kept = new Map((await store.find('goals', { classId: cls.id })).map((d) => [d.week, d]));
    // Last week is worked out again too: its deadline is at the end of Sunday, after Sunday's figure was made.
    const todo = [now - 1, now].filter((w) => w >= Math.max(1, S.firstWeek) && kept.get(w)?.day !== day);
    if (todo.length) {
      const by = { classId: cls.id };
      const [roster, members, users, progress] = await Promise.all([store.find('roster', by), store.find('tamembers', by), store.find('users', by), store.find('progress', by)]);
      const people = enrolled({ roster, members, users }), saved = new Map(progress.map((p) => [p.userId, p])), step = targetStep(S.goalTarget);
      for (const week of todo) {
        const count = figures(people, saved, week), old = kept.get(week), was = old?.opened || {};
        const f = { course: settle(old?.course, count.course), groups: Object.fromEntries(Object.entries(count.groups).map(([g, c]) => [g, settle(old?.groups?.[g], c)])) };
        // A case that has opened stays open, even if someone joins later and the figure drops.
        const opened = { ...was }; for (const [k, g] of [['course', f.course], ...Object.entries(f.groups)]) if (g.n >= S.minCell && g.band >= step) opened[k] = true;
        const doc = { classId: cls.id, week, day, ...f, opened };
        await store.put('goals', idOf(cls.id, week), doc); kept.set(week, doc);
      }
    }
    return kept;
  }
  api.get('/me/goal', auth('student'), async (req, res) => {
    const cls = await classOf(req.user), S = settingsOf(cls), week = weekNow(cls);
    const nothing = { week, figures: [], cases: [] };
    if (!S.serverMarking || !(S.groupGoal || S.courseGoal) || week < S.firstWeek) return res.json(nothing);
    const weeks = await today(cls), step = targetStep(S.goalTarget);
    const member = S.groups && S.groupGoal && req.user.sisLoginId ? await store.get('tamembers', `${cls.id}:${req.user.sisLoginId}`) : null;
    const gid = member?.active ? member.groupId : null;
    const pick = (d) => { const g = gid ? d.groups[gid] : null, see = visible(g, d.course, S.minCell); return [...(g && see.group ? [['group', g, gid]] : []), ...(S.courseGoal && see.course ? [['course', d.course, 'course']] : [])]; };
    const doc = weeks.get(week), list = doc ? pick(doc) : [];
    // A week's case is open to a student when either figure they may see has met the goal.
    const isOpen = (d) => !!CASES[d.week] && pick(d).some(([, f, key]) => d.opened[key] || f.band >= step);
    const cases = [...weeks.values()].filter(isOpen).sort((x, y) => y.week - x.week).map((d) => ({ week: d.week, ...CASES[d.week] }));
    res.json({ week, target: step, figures: list.map(([who, f]) => ({ who, band: f.band, label: bandLabel(f.band), met: f.band >= step })), cases });
  });

  // ---------- "Caught it" ----------
  // Worked out from the student's own saved answers each time, so there is nothing to count twice.
  ctx.marksOf = async (userId, cls) => marksFrom(await ctx.progressOf(userId), settingsOf(cls).caughtItWeek);
  api.get('/me/marks', auth('student'), async (req, res) => {
    const cls = await classOf(req.user), S = settingsOf(cls);
    if (!S.serverMarking || !ctx.progressOf || weekNow(cls) < S.caughtItWeek) return res.json({ shown: false, marks: [] });
    res.json({ shown: true, marks: await ctx.marksOf(req.user.id, cls) });
  });

  // ---------- the pulse ----------
  // Two different promises, so two records. "{userId}:w{n}" holds the two answers: staff only ever see the closed week's
  // totals. "{userId}:w{n}:contact" is the student asking their TA to get in touch, with their name. The contact list
  // (caseload.js) uses only that one.
  const totals = weekTotals(ctx), pulseLimit = ctx.rateLimiter({ max: 60, windowMs: 60 * 60_000 });
  const answerId = (u, w) => `${u}:w${w}`, contactId = (u, w) => `${u}:w${w}:contact`;
  // A week takes answers until it closes. Once its totals are out it stays closed, even if the deadline moves.
  const takesAnswers = async (cls, w) => !totals.closed(cls, w) && !(await totals.saved(cls, w, 'pulse'));
  async function mine(cls, userId, w) {
    const [p, c, open] = await Promise.all([store.get('pulse', answerId(userId, w)), store.get('pulse', contactId(userId, w)), takesAnswers(cls, w)]);
    return { answer: p ? { clear: p.clear, explain: p.explain } : null, open, help: !!c?.help };
  }
  const slow = (id) => { if (!pulseLimit.hit(id)) throw new HttpError(429, 'slow_down', 'Too many changes. Wait a few minutes.'); };
  api.get('/me/pulse/:week', auth('student'), async (req, res) => { res.json(await mine(await classOf(req.user), req.user.id, weekParam(req.params.week))); });
  api.post('/me/pulse', auth('student'), async (req, res) => {
    const week = weekParam(req.body?.week), { clear, explain } = req.body, cls = await classOf(req.user), me = req.user.id;
    if (!settingsOf(cls).serverMarking) throw new HttpError(404, 'not_found', 'No such page.');
    if (!PULSE.clear.includes(clear) || !PULSE.explain.includes(explain)) throw bad('Answer both questions, or skip them.');
    slow(me);
    if (!await takesAnswers(cls, week)) throw new HttpError(409, 'closed', "This week's questions have closed.");
    const moves = (await ctx.creditFor(me, week))?.moves;
    if (!moves || !MOVES.every((m) => moves[m]?.done)) throw new HttpError(409, 'not_yet', 'These two questions open after the four moves.');
    await whileActive(me, () => store.put('pulse', answerId(me, week), { userId: me, classId: cls.id, week, clear, explain, at: new Date(clock()).toISOString() }));
    res.json(await mine(cls, me, week));
  });
  api.post('/me/contact-me', auth('student'), async (req, res) => {
    const week = weekParam(req.body?.week), { help } = req.body, cls = await classOf(req.user), me = req.user.id;
    if (!settingsOf(cls).groups) throw new HttpError(404, 'not_found', 'No such page.');
    if (typeof help !== 'boolean') throw bad('Say whether you want your TA to contact you.');
    if (week !== weekNow(cls)) throw bad('You can ask your TA to contact you in the current week.');
    slow(me);
    await whileActive(me, () => store.put('pulse', contactId(me, week), { classId: cls.id, userId: me, week, help, at: new Date(clock()).toISOString() }));
    res.json(await mine(cls, me, week));
  });
  // The whole class only: a group's total beside the class total could be subtracted.
  const publish = (cls, week) => {
    const { minCell } = settingsOf(cls);
    return totals.total(cls, week, 'pulse', minCell, async ({ until }) => pulseTotals((await store.find('pulse', { classId: cls.id })).filter((p) => p.week === week && p.clear && p.at <= until), minCell));
  };
  ctx.sweeps.push(async function pulseTotalsJob(cls) {
    if (!settingsOf(cls).serverMarking) return;
    for (const w of [weekNow(cls) - 1, weekNow(cls)]) if (w > 0) await publish(cls, w);
  });
  staffRoute('get', '/class/pulse', { action: 'weekly pulse totals', kind: 'class' }, async (req, res) => {
    const { minCell } = settingsOf(req.cls), weeks = [];
    if (ctx.dueAt(req.cls, 1) != null) for (let week = 1; week <= weekNow(req.cls); week += 1) {
      const doc = await publish(req.cls, week);
      if (!doc) weeks.push({ week, open: true });
      else if (!doc.data || !totals.showable(doc, doc.data.least, minCell)) weeks.push({ week, few: true });
      else weeks.push({ week, answers: doc.data.answers, clear: doc.data.clear, explain: doc.data.explain });
    }
    res.json({ smallest: minCell, weeks });
  });
}
