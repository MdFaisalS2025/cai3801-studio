// How alike the week's "Stretch it" ideas are. Two uses, both by wording only:
//   staff      faculty see one figure a week for each TA group, to notice when a class's ideas start to run together
//   student    an optional note (class setting commonIdea) that many classmates had a similar idea. A yes or no, no names,
//              no count, never a mark
// Both are worked out once, after the week closes (week-totals.js says why), and only from ideas handed in on time.
//
// weektotals   {classId}:w{n}:ideas   { least, alike, ai, groups: [{ id, least, alike, ai }] }
// commonideas  {classId}:w{n}         { list: [{ userId }] }: whose idea was a common one. Made only while the setting is on
import { inChunks } from './groups.js';
import { leastOf, weekTotals } from './week-totals.js';

const NN = (w) => String(w).padStart(2, '0');
const COMMON = new Set('about after also because been before being could dana each every from have idea into just like make more most need only other over send should some than that their them then there they this those very want week were what when which will with would your'.split(' '));
/** Two ideas are similar from this cosine up: roughly four of every ten longer words are shared. */
export const SIMILAR = 0.4;
/** Common means at least minCell classmates, and at least this share of everyone. */
export const COMMON_SHARE = 0.05;

/** The longer words of a text, without a plural s. skip: words everyone was given in the task. */
export function wordsOf(text, skip = new Set()) {
  const w = String(text ?? '').toLowerCase().replace(/['’]/g, '').match(/[\p{L}\p{N}]+/gu) || [];
  return new Set(w.filter((x) => x.length > 3 && !COMMON.has(x)).map((x) => x.replace(/s$/, '')).filter((x) => !skip.has(x)));
}
const cosine = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n += 1; return n ? n / Math.sqrt(a.size * b.size) : 0; };
/** The average likeness of every pair, 0 to 100. Every idea is a vector of length 1, so one sum gives all the pairs. */
export function alikeness(sets) {
  const list = sets.filter((s) => s.size), n = list.length, sum = new Map();
  if (n < 2) return null;
  for (const s of list) for (const x of s) sum.set(x, (sum.get(x) || 0) + 1 / Math.sqrt(s.size));
  let all = 0; for (const v of sum.values()) all += v * v;
  return Math.round((100 * Math.max(0, all - n)) / (n * (n - 1)));
}
/** The average likeness to one text, such as the AI's idea. Null without one. */
export function alikeTo(sets, one) {
  const list = sets.filter((s) => s.size);
  return list.length && one.size ? Math.round((100 * list.reduce((t, s) => t + cosine(s, one), 0)) / list.length) : null;
}
/** Which ideas are common: the places in the list with enough similar ones. */
export function commonOnes(sets, minCell) {
  const where = new Map(), need = Math.max(minCell, Math.ceil(sets.length * COMMON_SHARE)), out = [];
  sets.forEach((s, i) => { for (const x of s) (where.get(x) || where.set(x, []).get(x)).push(i); });
  sets.forEach((s, i) => {
    const both = new Map(); for (const x of s) for (const j of where.get(x)) if (j !== i) both.set(j, (both.get(j) || 0) + 1);
    let n = 0; for (const [j, k] of both) if (k / Math.sqrt(s.size * sets[j].size) >= SIMILAR) n += 1;
    if (n >= need) out.push(i);
  });
  return out;
}

export function register(api, ctx) {
  const { store, clock, settingsOf, staffRoute, withLock } = ctx, totals = weekTotals(ctx);
  const weekNow = (cls) => ctx.weekOf(cls, new Date(clock()));

  /** Everyone's own idea for a week, handed in by its due date: { list: [{ userId, words }], ai: words }. */
  async function read(cls, week, until) {
    const { problem, limit, idea } = await ctx.stretchOf(cls, week), item = `w${NN(week)}-stretch`, skip = wordsOf(`${problem || ''} ${limit || ''}`), list = [];
    const who = (await store.find('progress', { classId: cls.id })).filter((p) => p.items?.[item]?.before).map((p) => p.userId);
    await inChunks(who, async (userId) => {
      const a = await store.get('answers', `${userId}:${item}:before:1`);
      if (a && a.at <= until) list.push({ userId, words: wordsOf(a.response?.own, skip) });
    }, 50);
    return { list: list.filter((x) => x.words.size), ai: wordsOf(idea, skip) };
  }
  const publish = (cls, week) => {
    const { minCell } = settingsOf(cls);
    return totals.total(cls, week, 'ideas', minCell, async ({ until }) => {
      const { list, ai } = await read(cls, week, until);
      if (list.length < minCell) return null;
      const of = (l) => ({ least: leastOf(l.length), alike: alikeness(l.map((x) => x.words)), ai: alikeTo(l.map((x) => x.words), ai) });
      const group = new Map((await store.find('tamembers', { classId: cls.id })).filter((m) => m.active && m.userId && m.groupId).map((m) => [m.userId, m.groupId])), by = new Map();
      for (const x of list) { const g = group.get(x.userId); if (g) (by.get(g) || by.set(g, []).get(g)).push(x); }
      return { ...of(list), groups: [...by].filter(([, l]) => l.length >= minCell).map(([id, l]) => ({ id, ...of(l) })) };
    });
  };
  /** Was this student's idea a common one? true, false, or null when there is nothing to say (setting off, week open, late or no idea). */
  ctx.commonIdea = async (cls, userId, week) => {
    const S = settingsOf(cls);
    if (!S.commonIdea || !S.serverMarking || !totals.closed(cls, week)) return null;
    const id = `${cls.id}:w${week}`, mine = await store.get('answers', `${userId}:w${NN(week)}-stretch:before:1`);
    if (!mine) return null;
    let doc = await store.get('commonideas', id);
    if (!doc) doc = await withLock('ideas:' + cls.id, async () => {
      const again = await store.get('commonideas', id); if (again) return again;
      const until = new Date(ctx.dueAt(cls, week)).toISOString(), { list } = await read(cls, week, until);
      const made = { classId: cls.id, week, until, few: list.length < S.minCell, list: commonOnes(list.map((x) => x.words), S.minCell).map((i) => ({ userId: list[i].userId })) };
      return (await store.create('commonideas', id, made)) ? made : store.get('commonideas', id);
    });
    return doc.few || mine.at > doc.until ? null : doc.list.some((x) => x.userId === userId);
  };
  ctx.sweeps.push(async function weeklyIdeas(cls) {
    if (settingsOf(cls).serverMarking) for (const w of [weekNow(cls) - 1, weekNow(cls)]) if (w > 0) await publish(cls, w);
  });
  staffRoute('get', '/class/ideas', { action: 'similar ideas', roles: ['faculty'], kind: 'class' }, async (req, res) => {
    const { minCell, serverMarking } = settingsOf(req.cls), names = new Map((await store.find('tagroups', { classId: req.cls.id })).map((g) => [g.id, g.name])), weeks = [];
    if (serverMarking) for (let week = 1; week <= Math.min(14, weekNow(req.cls)); week += 1) {
      const doc = await publish(req.cls, week), d = doc?.data, row = ({ alike, ai }) => ({ alike, ai });
      if (!doc) weeks.push({ week, open: true });
      else if (!d || !totals.showable(doc, d.least, minCell)) weeks.push({ week, few: true });
      else weeks.push({ week, ...row(d), groups: d.groups.filter((g) => names.has(g.id) && totals.showable(doc, g.least, minCell)).map((g) => ({ name: names.get(g.id), ...row(g) })).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })) });
    }
    res.json({ smallest: minCell, weeks });
  });
}
