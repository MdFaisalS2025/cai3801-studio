// The weekly goal, the extra review case, "Caught it" marks and the two-question pulse.
// Registered by modules.js. ctx is described in docs/FEATURE-CONTRACT.md.
//
// What a student is told about other people: one figure for their own TA group, one for the course, in steps of 10, worked
// out once a day. A figure is never exact, and "met" is decided from the step, so nothing here says more than the step does.
// A figure about fewer than minCell people is not sent. A group's figure is also left out when everyone outside the group
// is fewer than minCell people, because the course figure and the group figure together would describe them.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { BY_ID } from './core-files.js';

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
/** One week's figures: { course: { n, band }, groups: { [id]: { n, band } } }. n stays on the server. */
export function figures(people, progress, week) {
  const count = new Map();
  const add = (k, ok) => { const c = count.get(k) || { n: 0, done: 0 }; c.n += 1; if (ok) c.done += 1; count.set(k, c); };
  for (const p of people) { const ok = !!p.userId && finished(progress.get(p.userId), week); add('', ok); if (p.groupId) add(p.groupId, ok); }
  const out = (c) => ({ n: c.n, band: bandOf(c.done, c.n) });
  const { '': course, ...groups } = Object.fromEntries([...count].map(([k, c]) => [k, out(c)]));
  return { course: course || { n: 0, band: 0 }, groups };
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
/** Totals for staff, in steps of 10 percent, or null for fewer than minCell answers. */
export function pulseTotals(list, minCell) {
  if (list.length < minCell) return null;
  const share = (k) => Object.fromEntries(PULSE[k].map((v) => [v, Math.round((list.filter((p) => p[k] === v).length * 10) / list.length) * 10]));
  return { answers: list.length, clear: share('clear'), explain: share('explain') };
}

/* ---------- routes ---------- */
export function register(api, ctx) {
  const { store, clock, auth, bad, HttpError, classOf, settingsOf, withLock, whileActive, staffRoute } = ctx;
  const weekNow = (cls) => ctx.weekOf(cls, new Date(clock()));
  const weekParam = (v) => { const w = Number(v); if (!Number.isInteger(w) || w < 1 || w > 14) throw bad('Choose a week from 1 to 14.'); return w; };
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
        const f = figures(people, saved, week), was = kept.get(week)?.opened || {};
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
  const pulseLimit = ctx.rateLimiter({ max: 60, windowMs: 60 * 60_000 });
  // help: the student asks their TA to get in touch. It is the only part with a name on it: it goes on the TA's contact list
  // (caseload.js), and the page says so beside the box. It works before the four moves are done, when help matters most.
  const mine = (p) => ({ answer: p?.clear ? { clear: p.clear, explain: p.explain } : null, help: !!p?.help });
  api.get('/me/pulse/:week', auth('student'), async (req, res) => res.json(mine(await store.get('pulse', `${req.user.id}:w${weekParam(req.params.week)}`))));
  api.post('/me/pulse', auth('student'), async (req, res) => {
    const week = weekParam(req.body?.week), { clear, explain, help } = req.body, cls = await classOf(req.user), S = settingsOf(cls), id = `${req.user.id}:w${week}`;
    const answers = clear !== undefined || explain !== undefined, asks = typeof help === 'boolean';
    if (answers && (!S.serverMarking || !ctx.creditFor) || asks && !S.groups) throw new HttpError(404, 'not_found', 'No such page.');
    if (answers ? !PULSE.clear.includes(clear) || !PULSE.explain.includes(explain) : !asks) throw bad('Answer both questions, or skip them.');
    if (asks && week !== weekNow(cls)) throw bad('You can ask for help in the current week.');
    if (!pulseLimit.hit(req.user.id)) throw new HttpError(429, 'slow_down', 'Too many changes. Wait a few minutes.');
    if (answers) {
      const { moves } = await ctx.creditFor(req.user.id, week);
      if (!moves || !MOVES.every((m) => moves[m]?.done)) throw new HttpError(409, 'not_yet', 'These two questions open after the four moves.');
    }
    const saved = await whileActive(req.user.id, () => withLock('pulse:' + id, async () => {
      const was = await store.get('pulse', id);
      return store.put('pulse', id, { ...was, userId: req.user.id, classId: cls.id, week, ...(answers ? { clear, explain } : {}), ...(asks ? { help } : {}), at: new Date(clock()).toISOString() });
    }));
    res.json(mine(saved));
  });
  // The whole class only. Totals by group beside the class total would let someone work out a small rest.
  staffRoute('get', '/class/pulse', { action: 'weekly pulse totals', kind: 'class' }, async (req, res) => {
    const S = settingsOf(req.cls), all = await store.find('pulse', { classId: req.cls.id });
    const weeks = Array.from({ length: weekNow(req.cls) }, (_, i) => ({ week: i + 1, totals: pulseTotals(all.filter((p) => p.clear && p.week === i + 1), S.minCell) }));
    res.json({ smallest: S.minCell, weeks });
  });
}
