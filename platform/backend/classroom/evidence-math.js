// The arithmetic behind Term evidence. Pure functions: no database, no names, no ids in what they return.
//
// How small groups stay hidden, the same way as in test-results.js:
//   Counts are rounded to the nearest 10. Shares go in steps of 5 points, with "under 10%" and "90% or more" at the ends.
//   A figure needs at least `min` people. A figure split into parts is shown only when every part has at least `min`
//   people; otherwise the whole split is left out, because one missing part could be found by subtracting the others.
import { WEEK_TOPIC } from './rubrics.js';
const DECAY = 0.85;
export const EARLY_TO = 7;      // weeks 1 to 7 are early, 8 to 14 are late
export const FEW_PIECES = 20;   // below this, agreement figures move a lot by luck
export const MIN_ANSWERS = 10;  // one student's share needs this many first tries

const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length;
/** A count of people or pieces that can be shown, or null when it describes fewer than min. */
export const tens = (n, min) => (n >= min ? Math.max(10, Math.round(n / 10) * 10) : null);
/** A share as it may be shown: { v: 0 to 1 for drawing, text }. */
export function step(x) {
  const p = Math.round(x * 20) * 5;
  return p < 10 ? { v: 0.05, text: 'under 10%' } : p >= 90 ? { v: 0.95, text: '90% or more' } : { v: p / 100, text: `about ${p}%` };
}
/** Shares of a whole split into parts, or null if any part has fewer than min people. */
export const split = (counts, min) => { const all = counts.reduce((a, b) => a + b, 0); return counts.every((n) => n >= min) ? counts.map((n) => step(n / all)) : null; };

/* A topic is assessed only in the weeks that teach it, but Canvas repeats its latest result in every later copy. So a
   topic's result belongs to the last week that taught it. The four skills are assessed every week. */
const ALWAYS = ['critical', 'design', 'communication', 'creativity'];
function taughtIn(comp, week) {
  if (ALWAYS.includes(comp)) return week;
  const all = Object.keys(WEEK_TOPIC).map(Number).filter((w) => WEEK_TOPIC[w][0] === comp);
  return all.length ? Math.max(0, ...all.filter((w) => w <= week)) : week;
}
/** Weekly outcome copies from Canvas as one list: [{ who, userId, week, comp, met, fresh }].
 *  fresh: new, or different from the copy before it. Canvas keeps only the latest result, so an unchanged one may be old. */
export function fromSnapshots(snaps) {
  const out = [], last = new Map();
  for (const s of [...snaps].sort((a, b) => a.week - b.week)) for (const r of s.rows) {
    const who = r.userId || r.sisLoginId || r.canvasId || r.sisUserId;
    if (!who) continue;
    for (const [comp, x] of Object.entries(r.results || {})) {
      if (typeof x?.met !== 'boolean') continue;
      const k = who + '|' + comp, week = taughtIn(comp, s.week);
      if (!week) continue;
      out.push({ who, userId: r.userId || null, week, comp, met: x.met, fresh: last.get(k) !== x.met });
      last.set(k, x.met);
    }
  }
  return out;
}
/** The same list from work graded here with the met or not met rubric. Only released grades count. */
export const fromSubs = (subs, rubricOf) => subs.filter((s) => s.status === 'released' && s.ta && s.rubricVer === 4 && /-build$/.test(s.key))
  .flatMap((s) => rubricOf(s).filter((c) => s.ta[c.id] === 0 || s.ta[c.id] === 1).map((c) => ({ who: s.userId, userId: s.userId, week: s.week, comp: c.comp, met: s.ta[c.id] === 1, fresh: true })));

/** How often two markers agree. pairs: [[first, second], ...] of true or false.
 *  kappa: 1 is full agreement, 0 is what luck alone would give. Null when every mark was the same, because then luck explains it all. */
export function agreement(pairs) {
  const n = pairs.length;
  if (!n) return { n: 0, percent: null, kappa: null, few: true };
  const same = pairs.filter(([a, b]) => a === b).length / n, a = mean(pairs.map((p) => +p[0])), b = mean(pairs.map((p) => +p[1]));
  const luck = a * b + (1 - a) * (1 - b);
  return { n, percent: same, kappa: luck > 1 - 1e-9 ? null : Math.round(((same - luck) / (1 - luck)) * 100) / 100, few: n < FEW_PIECES };
}
/** Pairs of marks by competency, from pieces two people marked. */
export function pairsBy(pieces) {
  const out = {};
  for (const p of pieces) if (p.first?.marks && p.second?.marks) for (const c of p.rubric) {
    const a = p.first.marks[c.id], b = p.second.marks[c.id];
    if ([a, b].every((x) => x === 0 || x === 1)) (out[c.comp] ??= []).push({ who: p.userId || p.id, pair: [a === 1, b === 1] });
  }
  return out;
}
/** Agreement that may be shown: hidden until it covers min different students. */
export function safeAgreement(list = [], min) {
  if (new Set(list.map((x) => x.who)).size < min) return null;
  const a = agreement(list.map((x) => x.pair));
  return { n: a.n, percent: Math.round(a.percent * 100), kappa: a.kappa, few: a.few };
}

/**
 * The term report, one entry for each competency.
 * results: fromSnapshots or fromSubs. sectionOf(who): a section or null. pieces: double-marked work. notes: { [comp]: text }.
 * Early and late describe the same people: those with a result in both halves of the term.
 */
export function termReport({ comps, results, sectionOf = () => null, pieces = [], notes = {}, min = 10 }) {
  const byComp = new Map(comps.map((c) => [c.id, []]));
  for (const r of results) byComp.get(r.comp)?.push(r);
  const pairs = pairsBy(pieces);
  return comps.map((c) => {
    const list = byComp.get(c.id), people = new Map();
    for (const r of [...list].sort((a, b) => a.week - b.week)) {
      const p = people.get(r.who) || people.set(r.who, {}).get(r.who);
      if (r.week <= EARLY_TO) p.early ??= r.met; else p.late = r.met;
    }
    const both = [...people].filter(([, p]) => p.early !== undefined && p.late !== undefined);
    const base = { id: c.id, name: c.name, results: tens(people.size, min) === null ? null : tens(list.filter((r) => r.fresh).length, min), agreement: safeAgreement(pairs[c.id], min), change: notes[c.id] || null };
    if (both.length < min) return { ...base, shown: false };
    const n = (f) => both.filter(([, p]) => f(p)).length;
    const secs = new Map();
    for (const [who, p] of both) { const s = sectionOf(who) || 'none'; if (!secs.has(s)) secs.set(s, []); secs.get(s).push(p.late); }
    const each = [...secs.values()], shares = each.map((x) => mean(x.map(Number))).sort((a, b) => a - b);
    return {
      ...base, shown: true, people: tens(both.length, min), early: step(n((p) => p.early) / both.length), late: step(n((p) => p.late) / both.length),
      // where people moved: up, no change, down
      moved: (([up, same, down]) => (up ? { up, same, down } : null))(split([n((p) => !p.early && p.late), n((p) => p.early === p.late), n((p) => p.early && !p.late)], min) || []),
      sections: each.length > 1 && each.every((x) => x.length >= min) ? { low: step(shares[0]), high: step(shares[shares.length - 1]) } : null,
    };
  });
}

/* ---------- the 15 competencies, for staff ---------- */
const tried = (p) => Object.values(p?.items || {}).filter((x) => (x.first === 0 || x.first === 1) && x.comp);
/** One student: first tries by competency, newer weeks count more. Labs from Canvas stay in fields of their own. */
export function studentLines(comps, progress, now, labs = []) {
  const all = tried(progress);
  return comps.map((c) => {
    const mine = all.filter((x) => x.comp === c.id), w = mine.map((x) => DECAY ** Math.max(0, now - (x.wk ?? x.week)));
    const lab = labs.filter((r) => r.comp === c.id).sort((a, b) => b.week - a.week)[0];
    return {
      id: c.id, name: c.name, answered: mine.length, enough: mine.length >= MIN_ANSWERS,
      right: mine.length >= MIN_ANSWERS ? Math.round((mine.reduce((s, x, i) => s + w[i] * x.first, 0) / w.reduce((a, b) => a + b, 0)) * 100) : null,
      lab: lab ? { met: lab.met, week: lab.week } : null,
    };
  });
}
/** Many students: how often first tries were right, and how wide the middle half of students is. */
export function classLines(comps, list, labs, min) {
  const people = list.map(tried);
  const latest = new Map();
  for (const r of [...labs].sort((a, b) => a.week - b.week)) latest.set(r.who + '|' + r.comp, r);
  return comps.map((c) => {
    const each = people.map((t) => t.filter((x) => x.comp === c.id)).filter((t) => t.length), lab = [...latest.values()].filter((r) => r.comp === c.id);
    const labPart = lab.length >= min ? { people: tens(lab.length, min), met: step(lab.filter((r) => r.met).length / lab.length), week: Math.max(...lab.map((r) => r.week)) } : null;
    if (each.length < min) return { id: c.id, name: c.name, enough: false, lab: labPart };
    const share = (t) => mean(t.map((x) => x.first)), own = each.filter((t) => t.length >= 3).map(share).sort((a, b) => a - b), at = (q) => own[Math.round(q * (own.length - 1))];
    return {
      id: c.id, name: c.name, enough: true, people: tens(each.length, min), answers: tens(each.flat().length, min), right: step(share(each.flat())),
      middle: own.length >= min ? { low: step(at(0.25)), high: step(at(0.75)) } : null, lab: labPart,
    };
  });
}

/** Finishing all four moves on time: weeks 4 and 5 against weeks 6 to 8, for the same people. list: one progress record per
 *  person, or null for someone who has none. Null under min people. */
export const MOVE_WEEKS = [[4, 5], [6, 7, 8]];
export function moveShares(list, min) {
  if (list.length < min) return null;
  const done = (p, w) => { const x = p?.weeks?.[w]; return !!(x && x.judge && x.design && x.say && x.stretch && !x.late); };
  const [before, after] = MOVE_WEEKS.map((ws) => step(mean(list.flatMap((p) => ws.map((w) => +done(p, w))))));
  return { people: tens(list.length, min), before, after };
}

/** The class total on the week 14 screen: decisions about an AI's answer. Rounded, and null under min people. */
export function callTotal(list, min) {
  const each = list.map((p) => Object.values(p?.items || {}).filter((x) => x.ai).length).filter(Boolean);
  if (each.length < min) return null;
  const n = each.reduce((a, b) => a + b, 0), unit = n >= 1000 ? 100 : 10;
  return Math.round(n / unit) * unit;
}
export function ownCalls(p) { const ai = Object.values(p?.items || {}).map((x) => x.ai).filter(Boolean); return { calls: ai.length, caught: ai.filter((x) => x === 'caught').length, trusted: ai.filter((x) => x === 'trusted').length }; }

/** Work without the student's name, email or login, for a marker from another group. */
export function withoutName(text, { name = '', email = '', logins = [] } = {}) {
  const parts = String(name).split(/[\s,]+/).filter((p) => [...p].length > 1), login = String(email).split('@')[0];
  const hide = [email, name, ...logins, login, ...parts].filter((x) => x && [...String(x)].length > 1).sort((a, b) => b.length - a.length).map((x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return hide.length ? String(text).replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:${hide.join('|')})(?![\\p{L}\\p{N}])`, 'giu'), '[name]') : String(text);
}
