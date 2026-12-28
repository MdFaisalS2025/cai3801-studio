// The activity events the page may send (POST /me/events). The page is the student's browser, so only the
// objects the course has, in the week they belong to, are counted. A new tool or trainer that calls logEvent
// must be added here; test/hardening-events.test.js reads the page's sources and fails if one is missing.
const TOOLS = {
  prompt: ['caption', 'forecast', 'reply'],
  trainer: ['reconcile', 'forecast', 'whatif', 'make'],
  verify: ['margin', 'forecast', 'policy'],
  builder: ['discount', 'forecast', 'caption', 'reconcile'],
};
const ONE_OFF = new Set(['tutor', 'agent-builder', 'roleplay-vp']);
const VERBS = new Set(['completed', 'submitted', 'practiced', 'answered', 'compared', 'reviewed', 'started', 'checked', 'appealed', 'asked', 'read']);
export const READING = /^r-[1-9][a-h]$/;
export const MAX_READ_SEC = 7200;

/* A practice item is reported by its permanent id (lesson-w03-keep-out). Pages open since before those ids send
   its old position (lesson-3:10); both are accepted. */
/** Is this something the course has, and does it belong to this week? */
export function knownObject(object, week) {
  let m = /^w(\d{1,2})-(read|practice|build|lab|reflect)$/.exec(object) || /^lesson-(?:r:)?(\d{1,2}):\d{1,2}$/.exec(object) || /^lesson-(?:r:)?w(\d\d)-[a-z0-9-]{1,50}$/.exec(object) || /^Lab (\d{1,2})\.[1-9]\b/.exec(object);
  if (m) return Number(m[1]) === week;
  if (READING.test(object) || ONE_OFF.has(object)) return true;
  m = /^([a-z]+)-([a-z]+)$/.exec(object);
  return !!m && Object.hasOwn(TOOLS, m[1]) && TOOLS[m[1]].includes(m[2]);
}
/** One event as the server keeps it, or null if the course has no such thing. */
export function cleanEvent(e, ts) {
  if (!e || typeof e !== 'object') return null;
  const verb = typeof e.verb === 'string' ? e.verb.trim() : '';
  const object = typeof e.object === 'string' ? e.object.trim().slice(0, 80) : '';
  const week = e.week;
  if (!VERBS.has(verb) || !Number.isInteger(week) || week < 1 || week > 14 || !knownObject(object, week)) return null;
  if ((verb === 'read') !== READING.test(object)) return null;
  let score = null;
  if (Number.isFinite(e.score) && e.score >= 0) {
    if (verb === 'read') score = Math.min(MAX_READ_SEC, e.score); // seconds
    else if (e.score <= 1) score = e.score;
  }
  return { verb, object, week, score, ts };
}
