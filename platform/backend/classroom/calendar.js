// The course calendar: which week it is, and the day each week's work is due.
// Fourteen weeks run from the class's start date. A class can also have one week with no classes (spring break or
// Thanksgiving): the weeks after it move back by seven days.
const DAY = 86400000;
const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');

/** The day the no-class week starts, or null. Classes made before this setting existed had a gap before week 14. */
export function breakDay(cls) {
  const start = Date.parse(cls.termStart + 'T00:00:00Z');
  if (cls.breakStart === undefined) return start + 13 * 7 * DAY;
  if (!isDay(cls.breakStart)) return null;
  const b = Date.parse(cls.breakStart + 'T00:00:00Z');
  return b > start ? b : null;
}
/** Days from the term start to the due date of week w (its last day). */
export function dueDay(cls, w) {
  const start = Date.parse(cls.termStart + 'T00:00:00Z'), b = breakDay(cls);
  return w * 7 - 1 + (b !== null && start + (w - 1) * 7 * DAY >= b ? 7 : 0);
}
/** The course week, 1 to 14. During the no-class week it stays on the week before. */
export function weekOf(cls, now = new Date()) {
  const c = typeof cls === 'string' ? { termStart: cls, breakStart: '' } : cls;
  const t = new Date(c.termStart + 'T00:00:00');
  if (Number.isNaN(+t)) return 1;
  let day = Math.floor((+now - +t) / DAY);
  const b = breakDay(c);
  // Classes from before the setting keep the week numbers they had; only week 14's due date had the gap.
  if (b !== null && c.breakStart !== undefined) {
    const at = Math.round((b - Date.parse(c.termStart + 'T00:00:00Z')) / DAY);
    if (day >= at) day = Math.max(at - 1, day - 7);
  }
  return Math.max(1, Math.min(14, Math.floor(day / 7) + 1));
}
