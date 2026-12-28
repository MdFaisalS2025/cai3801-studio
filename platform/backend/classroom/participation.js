// Weekly participation points and per-activity settings.
//
// Participation is shown to students exactly as it is computed here (the Studio's "How points
// work" page mirrors these rules), so the rules stay simple:
//   reading   up to `read` points for `readMin` active minutes on the week's readings, pro rata
//   check     `check` points for answering the week's quick check (right or wrong)
//   reflect   `reflect` points for saving the week's reflection
// "Active" means the reading tab was visible and the student scrolled, moved or typed in the last
// 90 seconds; the companion's timer only counts those seconds.

export const PART_DEFAULT = Object.freeze({ readMin: 5, read: 4, check: 3, reflect: 3 });

const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : d);

export function cleanParticipation(v, prev = PART_DEFAULT) {
  const o = v && typeof v === 'object' ? v : {};
  return {
    readMin: num(o.readMin, 1, 60, prev.readMin), read: num(o.read, 0, 50, prev.read),
    check: num(o.check, 0, 50, prev.check), reflect: num(o.reflect, 0, 50, prev.reflect),
  };
}

export const partMax = (P) => P.read + P.check + P.reflect;

/** Points for one week, from a student's running summary (stats). */
export function weekParticipation(stats, w, P = PART_DEFAULT) {
  const done = (stats?.weeks?.[w]) || [];
  const secs = Object.values(stats?.read?.[w] || {}).reduce((a, b) => a + (+b || 0), 0);
  const readPts = P.read * Math.min(1, secs / (P.readMin * 60));
  const pts = readPts + (done.includes(`w${w}-practice`) ? P.check : 0) + (done.includes(`w${w}-reflect`) ? P.reflect : 0);
  return { w, pts: Math.round(pts * 10) / 10, readMin: Math.round(secs / 6) / 10, checked: done.includes(`w${w}-practice`), reflected: done.includes(`w${w}-reflect`) };
}

export function participation(stats, now, P = PART_DEFAULT) {
  const weeks = Array.from({ length: now }, (_, i) => weekParticipation(stats, i + 1, P));
  const total = Math.round(weeks.reduce((a, x) => a + x.pts, 0) * 10) / 10;
  return { weeks, total, max: partMax(P) * now };
}

/** Where a total sits in the class. Needs at least 5 students so nobody can be singled out. */
export function standing(mine, others) {
  const n = others.length + 1;
  if (n < 5) return { n, band: null, pct: null };
  const below = others.filter((t) => t < mine).length;
  const pct = below / (n - 1);
  const band = pct >= 0.9 ? 'Top 10%' : pct >= 0.75 ? 'Top 25%' : pct >= 0.5 ? 'Top half' : pct >= 0.2 ? 'Lower half' : 'Bottom 20%';
  return { n, band, pct: Math.round(pct * 100) };
}

// ---- per-activity settings the instructor controls ----
export const AI_RULES = ['ok', 'tutor', 'disclose', 'no'];
const ACT_ID = /^w\d{1,2}-(read|practice|build|lab|reflect)$/;
const s = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** A link to an assignment in Canvas: https, on a Canvas or USF address, with no sign-in details or port in it. */
export function canvasUrlOk(v) {
  if (typeof v !== 'string' || !v.trim() || v.length > 500) return false;
  let u; try { u = new URL(v.trim()); } catch { return false; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
  return /^([a-z0-9-]+\.)+instructure\.com$|^canvas\.([a-z0-9-]+\.)+edu$|^([a-z0-9-]+\.)*usf\.edu$/.test(u.hostname);
}

export function cleanActivity(v) {
  const o = v && typeof v === 'object' ? v : {};
  const out = {};
  if (AI_RULES.includes(o.ai)) out.ai = o.ai;
  if (o.attempts !== undefined && o.attempts !== '') out.attempts = num(o.attempts, 1, 5, 2);
  if (o.points !== undefined && o.points !== '') out.points = num(o.points, 0, 500, 0);
  if (o.maxPrompts !== undefined && o.maxPrompts !== '') out.maxPrompts = num(o.maxPrompts, 0, 50, 0);
  const note = s(o.note, 400); if (note) out.note = note;
  // Wording the instructor can change without touching code: the activity title, the task text,
  // and for a quick check its own question (2 to 5 options, the right one, and why).
  const title = s(o.title, 120); if (title) out.title = title;
  const task = s(o.task, 1500); if (task) out.task = task;
  if (o.quiz && typeof o.quiz === 'object') {
    const q = s(o.quiz.q, 300), opts = (Array.isArray(o.quiz.o) ? o.quiz.o : String(o.quiz.o || '').split('\n')).map((x) => s(String(x), 200)).filter(Boolean).slice(0, 5);
    const a = Number(o.quiz.a);
    if (q && opts.length >= 2 && Number.isInteger(a) && a >= 0 && a < opts.length) out.quiz = { q, o: opts, a, w: s(o.quiz.w, 400) };
  }
  // An answer check: a question students answer after finishing work in an outside tool (Tableau, Make).
  if (o.check && typeof o.check === 'object') {
    const q = s(o.check.q, 300), a = s(o.check.a, 120);
    if (q && a) out.check = { q, a, tol: Math.max(0, Math.min(1e9, Number(o.check.tol) || 0)) };
  }
  if (o.steps !== undefined) {
    const steps = (Array.isArray(o.steps) ? o.steps : String(o.steps).split('\n')).map((x) => s(String(x), 300)).filter(Boolean).slice(0, 15);
    if (steps.length) out.steps = steps;
  }
  if (typeof o.evidence === 'boolean') out.evidence = o.evidence;
  if (canvasUrlOk(o.canvasUrl)) out.canvasUrl = new URL(o.canvasUrl.trim()).href;
  return out;
}

export function cleanActivities(v) {
  const out = {};
  for (const [k, x] of Object.entries(v && typeof v === 'object' ? v : {})) {
    if (!ACT_ID.test(k)) continue;
    const c = cleanActivity(x);
    if (Object.keys(c).length) out[k] = c;
  }
  return out;
}

/** Answer checks: numbers within a tolerance ($, commas and % ignored); words ignoring case and punctuation. */
export function answerOK(given, want, tol = 0) {
  const n = (x) => { const t = String(x).replace(/[$,%\s]/g, ''); return /^-?\d+(\.\d+)?$/.test(t) ? parseFloat(t) : null; };
  const g = n(given), w = n(want);
  if (g !== null && w !== null) return Math.abs(g - w) <= (+tol || 0);
  const norm = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return !!norm(given) && norm(given) === norm(want);
}

/** What students see of the settings: everything except the expected answers. */
export function studentActs(acts) {
  const out = {};
  for (const [k, v] of Object.entries(acts || {})) out[k] = v.check ? { ...v, check: { q: v.check.q } } : v;
  return out;
}
