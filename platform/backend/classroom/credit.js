// The rules for weekly credit and the student's private progress record. Pure functions: no store, no clock, no requests.
//
// Everything is worked out from the saved answers, oldest first. fold() turns answers into the running summary kept in
// the "progress" collection, so that record can always be rebuilt. The other rules read either a list of answers or
// that summary.
//
// An answer carries what the summary needs, decided once when it is saved:
//   first      1 or 0: the student's own first try on a marked item was right or wrong. Only on the record that settles it
//   wk         the course week it was answered in
//   counts     true when it is an attempt that counts for credit (never on a "before" answer)
//   done       true when it finishes the item
//   ai         caught | missed | trusted | doubted, on a finished "call" item
//   completes  true when it was the last thing needed for that week's credit, in time. Credit earned this way is kept,
//              even if a private question is opened later and would have been needed too. It is also set later, by
//              ctx.keepCredit in answers.js, on work that a moved due date brought in time (earnedAt below).
import { dueDay } from './calendar.js';
import { realDate } from './courseTime.js';
import { COMPETENCIES, SKILL_LINES, lineOf } from './core-files.js';

export const MOVES = ['judge', 'design', 'say', 'stretch'];
export const GRACE_MS = 15 * 60_000;
export const DECAY = 0.85;
export const MIN_ANSWERS = 10;
export const MAX_TRIES = 3;
export const MAX_SAVES = 30;
/** Work can still be handed in late for two weeks after the last deadline. Then the class is read only. */
export const AFTER_END_MS = 14 * 86400000;
const NN = (w) => String(w).padStart(2, '0');

/* ---------- time ---------- */
const clocks = new Map(); // making one takes far longer than using it
const clockOf = (zone) => clocks.get(zone) || clocks.set(zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })).get(zone);
const wall = (ms, zone) => {
  const p = Object.fromEntries(clockOf(zone).formatToParts(new Date(ms)).map((x) => [x.type, +x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
};
/** Midnight at the start of a date (YYYY-MM-DD) in a time zone. Works on the days the clocks change. */
export function dayStart(date, zone) {
  const key = `${date} ${zone}`;
  if (!midnights.has(key)) { if (midnights.size > 2000) midnights.clear(); midnights.set(key, midnight(date, zone)); }
  return midnights.get(key);
}
const midnights = new Map();
function midnight(date, zone) {
  const utc = Date.parse(date + 'T00:00:00Z'), guess = utc - (wall(utc, zone) - utc);
  return utc - (wall(guess, zone) - guess);
}
const addDays = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
/** When a week opens: midnight on its first day. Null when the class has no real start date. */
export const opensAt = (cls, week, zone) => (!realDate(cls.termStart) ? null : dayStart(addDays(cls.termStart, dueDay(cls, week) - 6), zone));

/* ---------- written answers ---------- */
/** How many different words with a letter in them. "ok ok ok ok" is one, "12 34" is none. */
export function differentWords(text) {
  const w = String(text ?? '').toLowerCase().match(/[\p{L}\p{N}'’]+/gu) || [];
  return new Set(w.filter((x) => /\p{L}/u.test(x))).size;
}
export const MIN_WORDS = { design: 15, say: 20, idea: 3, better: 8, ground: 3, why: 5, prompt: 12, teach: 8 };
export const RULES = {
  design: `Fill in all four boxes and use at least ${MIN_WORDS.design} different words in total.`,
  say: `Use at least ${MIN_WORDS.say} different words.`,
  stretch: 'Write three ideas of your own, push one further, tie it to Dana\'s business, and say which you would send.',
  idea: `Write three different ideas, with at least ${MIN_WORDS.idea} different words in each.`,
  better: `Use at least ${MIN_WORDS.better} different words for the idea you pushed further.`,
  ground: `Name one number, person or limit from Dana's business, in at least ${MIN_WORDS.ground} different words.`,
  why: `Use at least ${MIN_WORDS.why} different words to say why.`,
  prompt: `Use at least ${MIN_WORDS.prompt} different words in your prompt.`,
  teach: `Use at least ${MIN_WORDS.teach} different words in your explanation.`,
};
/** What is wrong with a written answer, or null. The same simple rule for everyone: enough different words. */
export function textProblem(kind, value) {
  if (kind === 'design') {
    const v = Object.values(value);
    return v.every((x) => x.trim()) && differentWords(v.join(' ')) >= MIN_WORDS.design ? null : RULES.design;
  }
  if (kind === 'idea') return value.length === 3 && value.every((x) => differentWords(x) >= MIN_WORDS.idea) && new Set(value.map((x) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim())).size === 3 ? null : RULES.idea;
  return differentWords(value) >= MIN_WORDS[kind] ? null : RULES[kind];
}

/* ---------- the summary ---------- */
export const emptyProgress = () => ({ seq: 0, n: 0, items: {}, weeks: {} });
const min = (a, b) => (a && a < b ? a : b);
/** Adds one answer to a summary, in place. */
export function foldAnswer(p, a) {
  const it = (p.items[a.itemId] ??= { week: a.week, move: a.move, ...(a.comp ? { comp: a.comp } : {}), before: 0, tries: 0 });
  if (a.stage === 'before') { it.before = Math.max(it.before, a.attempt); if (a.move === 'stretch') it.own = min(it.own, a.at); }
  else it.tries = Math.max(it.tries, a.attempt);
  if (a.counts) it.at = min(it.at, a.at);
  if (a.done) it.done = true;
  if (a.first === 0 || a.first === 1) { it.first = a.first; it.wk = a.wk; }
  if (a.ai) it.ai = a.ai;
  const w = (p.weeks[a.week] ??= {});
  w.startedAt = min(w.startedAt, a.at);
  if (a.completes) w.earned = min(w.earned, a.at);
  p.seq = Math.max(p.seq, a.seq || 0); p.n = (p.n || 0) + 1;
  return p;
}
export const fold = (answers) => [...answers].sort((a, b) => (a.seq || 0) - (b.seq || 0)).reduce(foldAnswer, emptyProgress());
const summary = (x) => (Array.isArray(x) ? fold(x) : x || emptyProgress());

/**
 * What the four moves need and have. weekDef: { week, required: [moves], judge: [item ids], idea: true when the AI's
 * "Stretch it" idea is there to compare with }.
 */
export function weekMoves(answers, weekDef) {
  const { items } = summary(answers), written = (m) => items[`w${NN(weekDef.week)}-${m}`];
  const times = weekDef.judge.map((id) => items[id]?.at).filter(Boolean), latest = (l) => l.reduce((a, b) => (a > b ? a : b), null);
  const move = (need, have, at, done = have >= need) => ({ done, need, have: done ? need : Math.min(have, need), at: done ? at : null });
  const st = written('stretch'), one = (m) => move(1, written(m)?.at ? 1 : 0, written(m)?.at);
  return {
    judge: move(weekDef.judge.length, times.length, latest(times)),
    design: one('design'), say: one('say'),
    stretch: move(weekDef.idea ? 2 : 1, (st?.own ? 1 : 0) + (st?.at ? 1 : 0), st?.at || st?.own || null, !!st?.at || (!weekDef.idea && !!st?.own)),
  };
}
/**
 * One week's credit. Right or wrong is never looked at. dueAt is in milliseconds; 15 minutes of grace are added here.
 * With no due date (null) there is no decision: credited is null unless faculty set it.
 * late: everything is done, but not in time. corrected: faculty set or removed the credit by hand.
 */
export function weekCredit(answers, weekDef, dueAt) {
  const p = summary(answers), m = weekMoves(p, weekDef), w = p.weeks[weekDef.week] || {}, need = weekDef.required;
  const all = need.length > 0 && need.every((k) => m[k].done);
  const at = all ? need.map((k) => m[k].at).reduce((a, b) => (a > b ? a : b)) : null;
  const inTime = all && dueAt != null && Date.parse(at) <= dueAt + GRACE_MS;
  const earned = need.length > 0 && (inTime || !!w.earned), open = need.length > 0 && !earned && dueAt == null, fixed = typeof w.fix === 'boolean';
  return {
    judge: m.judge.done, design: m.design.done, say: m.say.done, stretch: m.stretch.done,
    credited: fixed ? w.fix : open ? null : earned, at: w.earned || at, late: all && !earned && !open, corrected: fixed, moves: m,
  };
}
/** When a week's credit was earned by the rule but is not marked as kept yet, or null. Corrections by hand are not looked at. */
export function earnedAt(p, weekDef, dueAt) {
  const w = p.weeks[weekDef.week]; if (!w || w.earned) return null;
  const c = weekCredit({ ...p, weeks: { [weekDef.week]: { ...w, fix: undefined } } }, weekDef, dueAt);
  return c.credited ? c.at : null;
}
/** Refreshes one week of a summary: the four moves, the credit, and first tries for the staff pages. */
export function updateWeek(p, weekDef, dueAt) {
  const w = (p.weeks[weekDef.week] ??= {}), c = weekCredit(p, weekDef, dueAt);
  const tried = Object.values(p.items).filter((x) => x.week === weekDef.week && x.first !== undefined);
  Object.assign(w, { judge: c.judge, design: c.design, say: c.say, stretch: c.stretch, credited: c.credited, at: c.at, late: c.late, answered: tried.length, right: tried.filter((x) => x.first).length });
  return p;
}

/* ---------- the private progress record ---------- */
const round = (x) => Math.round(x * 1000) / 1000;
/** Recent practice: the newest answers count most. sum(0.85^weeks ago x right) / sum(0.85^weeks ago x answered). */
function share(list, now) {
  let right = 0, all = 0;
  for (const x of list) { const k = DECAY ** Math.max(0, now - x.wk); all += k; right += k * x.first; }
  return list.length >= MIN_ANSWERS ? round(right / all) : null;
}
/** The eight lines a student sees. First tries on marked items only. Nothing here describes anyone else. */
export function progressLines(answers, now) {
  const tried = Object.values(summary(answers).items).filter((x) => x.first !== undefined && x.comp);
  return SKILL_LINES.map(({ id, name }) => {
    const mine = tried.filter((x) => lineOf(x.comp) === id), right = share(mine, now);
    return { id, name, answered: mine.length, right, lastWeek: share(mine.filter((x) => x.wk < now), now - 1), shown: right !== null };
  });
}
/** The same for staff, by competency. Ten answers or "not enough evidence". */
export function competencyLines(answers, now) {
  const tried = Object.values(summary(answers).items).filter((x) => x.first !== undefined && x.comp);
  return COMPETENCIES.map(({ id, name }) => { const mine = tried.filter((x) => x.comp === id), right = share(mine, now); return { id, name, answered: mine.length, right, shown: right !== null }; });
}
/** The outcome of one "call" item: was the AI right, and did the student's final call hold up? Null when the AI was wrong
 *  and the student was wrong in another way: they didn't go along with it. */
export const aiOutcome = (aiRight, correct, sameAsAi = true) => (aiRight ? (correct ? 'trusted' : 'doubted') : correct ? 'caught' : sameAsAi ? 'missed' : null);
export function aiRecord(answers) {
  const out = { caught: 0, missed: 0, trusted: 0, doubted: 0 };
  for (const x of Object.values(summary(answers).items)) if (x.ai) out[x.ai] += 1;
  return out;
}

/* ---------- what the browser may claim in a class with server marking ---------- */
const CLAIM = /^w(\d{1,2})-(read|reflect|build|lab)$/;
/** Practice results come from saved answers, so "completed" for practice, any made-up activity and every score but reading time are dropped. */
export function browserEvents(list) {
  return list.filter((e) => !['completed', 'submitted'].includes(e.verb) || (CLAIM.exec(e.object) || [])[1] === String(e.week))
    .map((e) => (e.verb === 'read' || e.score == null ? e : { ...e, score: null }));
}
/** A student's running stats with practice taken from their progress record instead of from the browser.
 *  from: the week the class started marking on the server (markedFrom). Participation points for practice up to then stay:
 *  students can't earn them again. Weekly credit never uses them. */
export function withPractice(stats, progress, from = 0) {
  const weeks = {}, quiz = {};
  for (const [w, list] of Object.entries(stats?.weeks || {})) weeks[w] = list.filter((x) => +w <= from || !/-practice$/.test(x));
  for (const [k, score] of Object.entries(stats?.quiz || {})) if (+(/^w(\d+)-practice$/.exec(k)?.[1] || 99) <= from) quiz[k] = score;
  for (const [w, x] of Object.entries(progress?.weeks || {})) {
    if (x.judge && !weeks[w]?.includes(`w${w}-practice`)) (weeks[w] ??= []).push(`w${w}-practice`);
    if (x.answered) quiz[`w${w}-practice`] = round(x.right / x.answered);
  }
  return { tutorQ: 0, lastTs: null, ...(stats || {}), weeks, quiz };
}
