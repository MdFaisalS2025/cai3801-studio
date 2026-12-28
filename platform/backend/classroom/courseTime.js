// Calendar dates and clock times in a named time zone. Servers run in UTC; the course runs in one zone
// (COURSE_TZ, default America/New_York). Intl knows when daylight saving starts, so nothing here uses a fixed offset.
export const DEFAULT_ZONE = 'America/New_York';
const DAY = 86400000;
const formats = new Map();
function format(zone) {
  let f = formats.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    if (formats.size > 600) formats.clear();
    formats.set(zone, f);
  }
  return f;
}
export function validZone(zone) {
  if (typeof zone !== 'string' || !zone || zone.length > 60) return false;
  try { format(zone); return true; } catch { return false; }
}
export const courseZone = (env = process.env) => (validZone(env.COURSE_TZ) ? env.COURSE_TZ : DEFAULT_ZONE);

/** True for a real calendar date written YYYY-MM-DD (2027-02-31 is not one). */
export function realDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(+t) && t.toISOString().slice(0, 10) === v;
}
/** Whole days since 1970 for a YYYY-MM-DD date, so two dates can be compared. */
export const dayNumber = (date) => Math.floor(Date.parse(date + 'T00:00:00Z') / DAY);

function parts(ms, zone) {
  const p = {};
  for (const { type, value } of format(zone).formatToParts(new Date(ms))) p[type] = value;
  return p;
}
/** The calendar date in a zone, YYYY-MM-DD. */
export function localDate(ms, zone = courseZone()) { const p = parts(+ms, zone); return `${p.year}-${p.month}-${p.day}`; }
/** The hour of the day in a zone, 0 to 23. */
export const localHour = (ms, zone = courseZone()) => Number(parts(+ms, zone).hour);
/** Milliseconds a zone is ahead of UTC at one moment (negative in the Americas). */
export function offsetAt(ms, zone) {
  const p = parts(ms, zone);
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
}
/** The last millisecond of a date in a zone: 11:59:59.999 pm on the wall clock. */
export function endOfDay(date, zone = courseZone()) {
  const wall = Date.parse(date + 'T23:59:59.999Z');
  // The offset depends on the answer, so try twice. That settles it when clocks change earlier that day.
  const guess = wall - offsetAt(wall, zone);
  return wall - offsetAt(guess, zone);
}
