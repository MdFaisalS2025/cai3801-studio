// The course calendar: which week it is, and the day each week's work is due.
// Fourteen weeks run from the class's start date. A class can also have one week with no classes (spring break or
// Thanksgiving): the weeks after it move back by seven days. Days are calendar days in the course time zone (courseTime.js).
import { courseZone, dayNumber, endOfDay, localDate, realDate } from './courseTime.js';

const DAY = 86400000;

/** The day the no-class week starts, or null. Classes made before this setting existed had a gap before week 14. */
export function breakDay(cls) {
  const start = Date.parse(cls.termStart + 'T00:00:00Z');
  if (cls.breakStart === undefined) return start + 13 * 7 * DAY;
  if (!realDate(cls.breakStart)) return null;
  const b = Date.parse(cls.breakStart + 'T00:00:00Z');
  return b > start ? b : null;
}
/** Days from the term start to the due date of week w (its last day). */
export function dueDay(cls, w) {
  const start = Date.parse(cls.termStart + 'T00:00:00Z'), b = breakDay(cls);
  return w * 7 - 1 + (b !== null && start + (w - 1) * 7 * DAY >= b ? 7 : 0);
}
/** The date week w is due, YYYY-MM-DD: the date the instructor set, or the week's last day. Null if the class has no real start date. */
export function dueDate(cls, w) {
  const own = cls?.dues?.[w];
  if (realDate(own)) return own;
  if (!realDate(cls?.termStart)) return null;
  return new Date(Date.parse(cls.termStart + 'T00:00:00Z') + dueDay(cls, w) * DAY).toISOString().slice(0, 10);
}
/** When week w is due, in milliseconds: the last moment of the due date in the course time zone. */
export function dueAt(cls, w, zone = courseZone()) {
  const d = dueDate(cls, w);
  return d ? endOfDay(d, zone) : null;
}
/** The course week, 1 to 14. During the no-class week it stays on the week before. */
export function weekOf(cls, now = new Date(), zone = courseZone()) {
  const c = typeof cls === 'string' ? { termStart: cls, breakStart: '' } : cls;
  if (!realDate(c.termStart)) return 1;
  const start = dayNumber(c.termStart);
  let day = dayNumber(localDate(now, zone)) - start;
  const b = breakDay(c);
  // Classes from before the setting keep the week numbers they had; only week 14's due date had the gap.
  if (b !== null && c.breakStart !== undefined) {
    const at = Math.round(b / DAY) - start;
    if (day >= at) day = Math.max(at - 1, day - 7);
  }
  return Math.max(1, Math.min(14, Math.floor(day / 7) + 1));
}

const addDays = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
/** Every week's due date as the server uses it, { week: date }: what students are shown. Empty when there is no start date and none is set. */
export const dueDates = (cls) => Object.fromEntries(Array.from({ length: 14 }, (_, i) => [i + 1, dueDate(cls, i + 1)]).filter((x) => x[1]));
/** The days a week's due date can be, { from, to }: from the day it opens until the class ends, two weeks after week 14 is due.
 *  Week 14's own date can move two weeks past its usual one. Null when the class has no real start date. */
export function dueRange(cls, w) {
  if (!realDate(cls?.termStart)) return null;
  const usual = (n) => addDays(cls.termStart, dueDay(cls, n));
  return { from: addDays(usual(w), -6), to: addDays(w === 14 ? usual(14) : dueDate(cls, 14), 14) };
}
/** Why a class can't use the due date it has for a week, or null. */
export function dueProblem(cls, w) {
  const d = cls?.dues?.[w], r = dueRange(cls, w);
  if (!realDate(d) || !r) return null;
  if (d < r.from) return `Week ${w} can't be due on ${d}: it opens on ${r.from}.`;
  return d > r.to ? `Week ${w} can't be due on ${d}: the last day for it is ${r.to}, when the class ends.` : null;
}

/* USF's spring break for the term this course first runs in. */
const KNOWN_BREAKS = { '2027-01-11': '2027-03-15' };
/** The no-class week to use for a new class when the form sent nothing. An empty string means "none" and is kept. */
export const defaultBreak = (termStart) => KNOWN_BREAKS[termStart] || '';
/** Things about the calendar the instructor should look at. */
export function calendarWarnings(cls) {
  const b = KNOWN_BREAKS[cls.termStart], out = [];
  if (realDate(cls.termStart) && new Date(cls.termStart + 'T00:00:00Z').getUTCDay() !== 1) out.push(`Week 1 starts on ${new Date(cls.termStart + 'T00:00:00Z').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })}, ${cls.termStart}, not a Monday. Every week opens and is due by that day, so check it.`);
  if (b && cls.breakStart === '') out.push(`No spring break is set. If there are no classes the week of ${b}, add it, or every date after it is a week early.`);
  for (let w = 1; w <= 14; w += 1) { const p = dueProblem(cls, w); if (p) out.push(`${p} Change it in Course plan.`); }
  return out;
}
