// Staff pages at the end of term: what goes to the browser, in pages.
//
// The class snapshot (app.js) holds every submission of the class, which at 600 students x 14 weeks
// is about 7,000 rows and 10+ MB. The staff pages need only a page of the grading queue at a time,
// the counts behind the filters, the short lists (work waiting for faculty, open review requests),
// and AI-TA agreement for calibration. These functions build those from a snapshot that is already
// limited to what the signed-in staff member may see, so TA section limits carry over unchanged.
// Pure functions, no database access.

import { oldTitle, RUBRICS, rubricFor, rubricRef } from './rubrics.js';

export const HIGH_CONF = 0.75; // the Studio's Q_CHECK
export const QUEUE_MAX = 200;
export const STATUSES = ['all', 'todo', 'faculty', 'released', 'appeal'];

const isTodo = (s) => s.status === 'submitted' || s.status === 'ai_suggested';
const openAppeal = (s) => !!(s.appeal && !s.appeal.done);
const minConf = (s) => (s.ai?.crit?.length ? Math.min(...s.ai.crit.map((c) => (typeof c.conf === 'number' ? c.conf : 1))) : 1);
const isHigh = (s) => isTodo(s) && !!s.ai && !(s.ai.flags || []).length && minConf(s) >= HIGH_CONF;

/** One queue row: enough for the list, the filters and the routing hints; the text comes with GET /subs/:id. */
export function queueRow(s) {
  // Frozen words that no longer match the current ones travel with the row; the rest come from the shared list.
  const rows = rubricFor(s), frozen = JSON.stringify(rows) !== JSON.stringify(RUBRICS[rubricRef(s)]);
  return {
    id: s.id, userId: s.userId, name: s.name, section: s.section || null, ...(s.groupId === undefined ? {} : { groupId: s.groupId }), key: s.key, week: s.week, status: s.status,
    submittedAt: s.submittedAt, aiuse: s.aiuse, rev: s.rev || 0, version: s.version || 1, why: s.why || null,
    reviewedBy: s.reviewedBy || null, textLen: s.textLen ?? (s.text || '').length, text: null, rubricRef: rubricRef(s), rubric: frozen ? rows : undefined, title: oldTitle(s) || undefined,
    // AI scores and confidence without the quoted evidence (that comes with the full record)
    ai: s.ai ? { crit: (s.ai.crit || []).map((c) => ({ id: c.id, ai: c.ai, conf: c.conf, evidence: '' })), flags: s.ai.flags || [], by: s.ai.by || null } : null,
    ...(s.blind ? { blind: s.blind } : {}), // their second mark is still to come (evidence.js)
    ta: s.ta || null, appeal: s.appeal || null, checks: s.checks ? { objective: s.checks.objective, flags: s.checks.flags, error: s.checks.error } : null,
  };
}

/** Reads and checks the queue filters from a query string. */
export function queueFilters(q = {}) {
  const one = (v) => (Array.isArray(v) ? v[0] : v);
  const s = (v, max) => (typeof one(v) === 'string' ? one(v).trim().slice(0, max) : '');
  const week = Number(one(q.week));
  let status = s(q.status, 12) || 'all';
  if (!STATUSES.includes(status)) status = 'all';
  if (status === 'all' && /^(1|true)$/.test(s(q.todo, 5))) status = 'todo';
  const sort = ['conf', 'date', 'name'].includes(s(q.sort, 6)) ? s(q.sort, 6) : 'conf';
  const limit = Math.max(1, Math.min(QUEUE_MAX, Number.parseInt(s(q.limit, 4), 10) || 50));
  const cursor = Math.max(0, Number.parseInt(s(q.cursor, 8), 10) || 0);
  const section = s(q.section, 12);
  return {
    section: section && section !== 'all' ? section : null, week: Number.isInteger(week) && week >= 1 && week <= 20 ? week : null,
    status, q: s(q.q, 80).toLowerCase(), ta: s(q.ta, 80) && s(q.ta, 80) !== 'all' ? s(q.ta, 80) : null, sort, limit, cursor,
  };
}

const byStatus = (st) => (s) => st === 'all' || (st === 'todo' ? isTodo(s) : st === 'appeal' ? openAppeal(s) : s.status === st);
const SORTS = {
  conf: (a, b) => minConf(a) - minConf(b) || String(a.submittedAt).localeCompare(String(b.submittedAt)) || a.id.localeCompare(b.id),
  date: (a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt)) || a.id.localeCompare(b.id),
  name: (a, b) => String(a.name).localeCompare(String(b.name)) || a.week - b.week || a.id.localeCompare(b.id),
};

/**
 * A page of the grading queue. `snap` is the staff member's own snapshot (already limited to their
 * sections). Counts are worked out on the server, each without its own filter, so a badge says how
 * many rows choosing that option would show.
 */
export function queuePage(snap, f) {
  const taRow = f.ta ? snap.staff.find((x) => x.role === 'ta' && x.name === f.ta) : null;
  // A TA who covers all sections filters to everything; an unknown TA name filters to nothing.
  const taSecs = !f.ta ? null : !taRow ? [] : taRow.allSections ? null : (taRow.sections || []);
  const taGroups = taRow?.groupIds; // with TA groups on, a TA's students are their group's, whatever the section
  const tests = {
    section: (s) => !f.section || s.section === f.section,
    ta: (s) => (taGroups ? taGroups.includes(s.groupId) : !taSecs || taSecs.includes(s.section)),
    week: (s) => !f.week || s.week === f.week,
    status: byStatus(f.status),
    q: (s) => !f.q || String(s.name || '').toLowerCase().includes(f.q),
  };
  const except = (skip) => (s) => Object.entries(tests).every(([k, t]) => k === skip || t(s));
  const all = snap.subs;
  const rows = all.filter(except(null)).sort(SORTS[f.sort]);
  const tally = (list, keyOf) => { const o = {}; for (const s of list) { const k = keyOf(s); if (k != null) o[k] = (o[k] || 0) + 1; } return o; };
  const notStatus = all.filter(except('status'));
  const counts = {
    status: { all: notStatus.length, todo: notStatus.filter(isTodo).length, faculty: notStatus.filter((s) => s.status === 'faculty').length, released: notStatus.filter((s) => s.status === 'released').length, appeal: notStatus.filter(openAppeal).length },
    section: tally(all.filter(except('section')), (s) => s.section || '–'),
    week: tally(all.filter(except('week')), (s) => s.week),
    // the header line: the whole queue this person can see, whatever the filters
    scope: { total: all.length, reviewed: all.filter((s) => !isTodo(s)).length, todo: all.filter(isTodo).length, high: all.filter(isHigh).length },
  };
  const items = rows.slice(f.cursor, f.cursor + f.limit).map(queueRow);
  const next = f.cursor + f.limit < rows.length ? String(f.cursor + f.limit) : null;
  return { items, total: rows.length, cursor: String(f.cursor), nextCursor: next, prevCursor: f.cursor > 0 ? String(Math.max(0, f.cursor - f.limit)) : null, limit: f.limit, counts, rubrics: RUBRICS, filters: { ...f, limit: undefined, cursor: undefined } };
}

/**
 * AI-TA agreement, grouped by rubric the way the calibration page shows it: for each criterion, how
 * many submissions got each (AI score, TA score) pair. The page rebuilds the score lists from it.
 */
export function calibration(subs) {
  const groups = new Map();
  for (const s of subs) {
    if (!s.ai || !s.ta) continue;
    // the three weekly skills are the same criteria every week, so their agreement is pooled
    const sig = rubricRef(s).replace(/^skills-(v2-)?\d+$/, 'skills').replace(/^skills-v4-\d+$/, 'skills-v4');
    const R = RUBRICS[sig];
    if (!groups.has(sig)) groups.set(sig, { rubricRef: sig, weeks: new Set(), n: 0, pairs: {} });
    const g = groups.get(sig); g.weeks.add(s.week); g.n += 1;
    for (const c of R) {
      const x = (s.ai.crit || []).find((y) => y.id === c.id);
      if (!x || s.ta[c.id] == null) continue;
      const k = x.ai + ':' + s.ta[c.id];
      g.pairs[c.id] = g.pairs[c.id] || {}; g.pairs[c.id][k] = (g.pairs[c.id][k] || 0) + 1;
    }
  }
  return [...groups.values()].map((g) => ({
    rubricRef: g.rubricRef, weeks: [...g.weeks].sort((a, b) => a - b), n: g.n,
    pairs: Object.fromEntries(Object.entries(g.pairs).map(([c, m]) => [c, Object.entries(m).map(([k, n]) => { const [a, t] = k.split(':').map(Number); return [a, t, n]; })])),
  }));
}

/**
 * The snapshot the staff pages load first: everything but the submission list, plus the queue counts,
 * the work waiting for faculty, open review requests and calibration pairs.
 */
export function liteSnapshot(snap) {
  const { subs, ...rest } = snap;
  return {
    ...rest, lite: true, rubrics: RUBRICS,
    subStats: { total: subs.length, todo: subs.filter(isTodo).length, faculty: subs.filter((s) => s.status === 'faculty').length, released: subs.filter((s) => s.status === 'released').length, appeals: subs.filter(openAppeal).length, high: subs.filter(isHigh).length },
    waiting: subs.filter((s) => s.status === 'faculty').sort(SORTS.date).map(queueRow),
    appeals: subs.filter(openAppeal).sort((a, b) => String(a.appeal.at).localeCompare(String(b.appeal.at))).map(queueRow),
    calib: calibration(subs),
  };
}
