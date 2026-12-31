// Files to and from Canvas: practice credit, setup files, missing work and outcome results. Faculty only.
//
// How Canvas matches a row in a gradebook file: Canvas ID, then SIS User ID, then login, and last by name. A match by
// name can give one student another student's score. So a row leaves the Studio only for a student who is in the
// gradebook file faculty uploaded, with an ID from that file. Files are made for one Canvas course at a time.
//
// Uploaded gradebooks keep IDs, names, sections and column titles. Scores in them are never stored.
// Registered by modules.js. ctx is described in docs/FEATURE-CONTRACT.md.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseCsv, toCsv, safeCell } from './csv.js';
import { RUBRICS, topicRow } from './rubrics.js';
import { settingsOf } from './settings.js';
import { asNumber } from './security.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const WEEKS = 14;
/** Answers sent just before the deadline can arrive a little after it (a slow connection, a retry). */
const GRACE_MS = 15 * 60_000;
/** The name of the weekly practice column in Canvas. */
export const COLUMN = (w) => `Studio practice week ${w}`;

/** What each competency asks for, in the Outcomes file. The names come from core/competencies.js. */
const DESCRIBE = {
  critical: 'Checks the evidence, weighs alternatives and says what is uncertain.',
  design: 'Designs for a user and a decision, tests where it fails, and says who approves.',
  communication: 'Gives a named reader a clear recommendation, the evidence and the next step.',
  creativity: 'Finds more than one useful way to solve the problem.',
  ailit: 'Says what AI can and cannot do, and uses it safely and openly.',
  genai: 'Uses generative AI for a business task and checks what it makes.',
  llm: 'Explains why a language model can be fluent and wrong.',
  prompt: 'Writes, tests and improves a prompt one change at a time.',
  context: 'Gives a model the right facts, limits and format, and no more.',
  descriptive: 'Reports what happened with totals that reconcile.',
  diagnostic: 'Finds the likely cause of a change and tests other explanations.',
  predictive: 'Makes a forecast and measures how wrong it could be.',
  prescriptive: 'Recommends an action within limits and shows the trade-off.',
  story: 'Turns a result into a message a manager can act on.',
  agentic: 'Builds a workflow with tools, checks and a person who approves.',
};
// core/competencies.js is the file the pages use too. It is run as a plain script, for the reason given in loadCaseCore (app.js).
const compFile = [path.join(here, '..', 'core', 'competencies.js'), path.join(here, '..', '..', '..', 'core', 'competencies.js')].find((p) => fs.existsSync(p));
if (!compFile) throw new Error('core/competencies.js is missing: the Outcomes file cannot be made without it.');
const core = { exports: {} };
new Function('module', 'exports', fs.readFileSync(compFile, 'utf8'))(core, core.exports);
/** The course's 15 competencies: { id, name, d }. */
const COMPS = core.exports.COMPETENCIES.map((c) => ({ id: c.id, name: c.name, d: DESCRIBE[c.id] || '' }));
export const competencies = () => COMPS;

// ---------- reading files ----------
const low = (v) => String(v ?? '').trim().toLowerCase();
const canvasIdOf = (v) => { const s = String(v ?? '').trim(); return /^\d{1,20}$/.test(s) ? s : ''; };
const sisIdOf = (v) => { const s = String(v ?? '').trim(); return /^[A-Za-z0-9][\w.@:-]{0,99}$/.test(s) && !/^n\/a$/i.test(s) ? s : ''; };
const okWeek = (n) => Number.isInteger(n) && n >= 1 && n <= WEEKS;
const weekIn = (text) => { const m = /\bw(?:eek|k)?\s*0?(\d{1,2})\b/i.exec(String(text || '')), n = m ? Number(m[1]) : 0; return okWeek(n) ? n : null; };
/** "Week 4 lab (12345)" -> the title and Canvas's assignment ID. */
const titleAndId = (h) => { const m = /^(.*)\s\((\d+)\)$/s.exec(String(h).trim()); return m ? { title: m[1].trim(), id: m[2] } : { title: String(h).trim(), id: '' }; };
/** One text key for a student, the same in every file made for a course. */
const keyOf = (s) => (s.canvasId ? 'c' + s.canvasId : s.sisUserId ? 'u' + low(s.sisUserId) : 'l' + low(s.sisLoginId));
const FORMULA = /^\s*[=+\-@\t\r]/;

/** Reads a gradebook file exported from Canvas. Never returns scores. */
export function readGradebook(text) {
  const out = { ok: false, problems: [], columns: [], assignments: [], students: [] };
  const fail = (m) => { out.problems.push(m); return out; };
  const rows = parseCsv(text);
  if (!rows.length) return fail('The file is empty.');
  const head = rows[0].map((h) => String(h).trim()), col = (name) => head.findIndex((h) => low(h) === name);
  const iName = col('student'), iId = col('id'), iSec = col('section'), iSis = col('sis user id'), iLogin = col('sis login id');
  if (iName !== 0 || iId < 0 || iSec < 0) return fail('This is not a Canvas gradebook export. In Canvas, open Grades and choose Export, then Export Entire Gradebook.');
  const pointsRow = rows.slice(1, 6).find((r) => /points possible/i.test(r[0])) || [];
  const byWeek = new Map();
  for (let i = iSec + 1; i < head.length; i++) {
    const { title, id } = titleAndId(head[i]);
    if (!id) continue; // totals and custom columns have no assignment ID
    const m = /studio practice\b.*\bweek\s*0?(\d{1,2})\b/i.exec(title);
    if (out.assignments.length < 400) out.assignments.push({ id, title: title.slice(0, 200), week: m ? Number(m[1]) : weekIn(title) });
    if (!m) continue;
    const week = Number(m[1]);
    if (!okWeek(week)) { out.problems.push(`"${title}" is not a course week, so it was left out.`); continue; }
    if (FORMULA.test(head[i])) { out.problems.push(`"${title}" starts with a character a spreadsheet reads as a formula. Rename it in Canvas.`); continue; }
    const p = parseFloat(String(pointsRow[i] ?? '').trim().replace(',', '.'));
    if (!(p > 0)) out.problems.push(`"${title}" has no points in Canvas. Set its points, then export again.`);
    if (byWeek.has(week)) { out.problems.push(`There are two practice columns for week ${week}. Keep one in Canvas, then export again.`); byWeek.set(week, null); continue; }
    byWeek.set(week, { week, header: head[i], id, points: p > 0 ? p : null });
  }
  out.columns = [...byWeek.values()].filter(Boolean).sort((a, b) => a.week - b.week);
  const seen = new Set();
  for (const r of rows.slice(1)) {
    const name = String(r[0] ?? '').replace(/^="(.*)"$/, '$1');
    if (/points possible/i.test(name) || (!name.trim() && !canvasIdOf(r[iId]))) continue;
    if (/^\s*(student, test|test student)\s*$/i.test(name)) continue;
    const s = { name, canvasId: canvasIdOf(r[iId]), sisUserId: iSis < 0 ? '' : sisIdOf(r[iSis]), sisLoginId: iLogin < 0 ? '' : sisIdOf(r[iLogin]), section: String(r[iSec] ?? '').trim() };
    if (!s.canvasId && !s.sisUserId && !s.sisLoginId) { if (r.slice(1).some((x) => String(x).trim())) out.problems.push(`${name.trim() || 'A row'} has no Canvas ID, SIS ID or login, so it was left out.`); continue; }
    if (seen.has(keyOf(s))) { out.problems.push(`${name.trim()} is in the file twice. The first row was used.`); continue; }
    seen.add(keyOf(s)); out.students.push(s);
  }
  if (!out.students.length) return fail('No students were found in the file.');
  out.ok = true;
  return out;
}

/** Finds people by ID and never by name. IDs that point to two people, or disagree, match nobody. */
export function idIndex(list) {
  const KINDS = ['canvasId', 'sisLoginId', 'sisUserId'], maps = Object.fromEntries(KINDS.map((k) => [k, new Map()]));
  for (const p of list) for (const k of KINDS) { const v = low(p[k]); if (v) maps[k].set(v, maps[k].has(v) && maps[k].get(v) !== p ? null : p); }
  return (ids) => {
    const hits = new Set();
    for (const k of KINDS) {
      const v = low(ids[k]);
      if (!v || !maps[k].has(v)) continue;
      const p = maps[k].get(v);
      if (!p) return { person: null, conflict: true };
      hits.add(p);
    }
    if (!hits.size) return { person: null, conflict: false };
    const [p] = hits;
    const clash = hits.size > 1 || (low(ids.canvasId) && low(p.canvasId) && low(ids.canvasId) !== low(p.canvasId));
    return clash ? { person: null, conflict: true } : { person: p, conflict: false };
  };
}

const MISSING_WORD = /^(missing|mi|yes|y|true|x|not submitted|no submission)$/i;
/** Reads a list of missing work: one row per student and assignment, or one column per assignment. */
export function readMissing(text, { assignments = [], week = null } = {}) {
  const out = { ok: false, problems: [], rows: [] };
  const rows = parseCsv(text);
  const ID = /^(canvas( user)? id|id|student id|user id)$/, LOGIN = /^(sis login id|login( id)?|net ?id|email( address)?)$/, SIS = /^(sis user id|student sis id|sis id)$/;
  const h = rows.slice(0, 8).findIndex((r) => r.some((c) => ID.test(low(c)) || LOGIN.test(low(c)) || SIS.test(low(c))));
  if (h < 0) { out.problems.push('No ID column was found. The file needs a login or a Canvas ID column.'); return out; }
  const head = rows[h].map(low), at = (re) => head.findIndex((c) => re.test(c));
  const iId = at(ID), iLogin = at(LOGIN), iSis = at(SIS), iWeek = at(/^week$/), iFlag = at(/^(missing|(submission )?status|flag)$/);
  const iWork = at(/^(assignment( name| title)?|missing assignment|work|activity|title)$/);
  const known = new Map(assignments.map((a) => [a.id, a])), seen = new Set(), unclear = new Set();
  let noId = 0;
  const idsOf = (r) => ({ canvasId: iId < 0 ? '' : canvasIdOf(r[iId]), sisUserId: iSis < 0 ? '' : sisIdOf(r[iSis]), sisLoginId: iLogin < 0 ? '' : sisIdOf(String(r[iLogin] ?? '').trim().split('@')[0]) });
  const add = (ids, raw, given) => {
    const { title, id } = titleAndId(raw);
    const w = okWeek(given) ? given : known.get(id)?.week ?? weekIn(title) ?? (okWeek(week) ? week : null);
    if (!w) { unclear.add(title || 'Missing work'); return; }
    const k = [keyOf(ids), w, low(title)].join('|');
    if (seen.has(k)) return;
    seen.add(k); out.rows.push({ ...ids, week: w, title: title.slice(0, 200) || `Week ${w}`, ...(id ? { work: id } : {}) });
  };
  const wide = iWork < 0 ? rows[h].map((c, i) => ({ c: String(c).trim(), i })).filter(({ c, i }) => c && ![iId, iLogin, iSis, iWeek, iFlag].includes(i) && (titleAndId(c).id || weekIn(c))) : [];
  if (iWork < 0 && iFlag < 0 && !wide.length) { out.problems.push('No assignment column was found. Add a column named Assignment, or one column for each assignment.'); return out; }
  for (const r of rows.slice(h + 1)) {
    if (/points possible/i.test(r[0])) continue;
    const ids = idsOf(r), blank = !ids.canvasId && !ids.sisUserId && !ids.sisLoginId;
    if (blank) { noId += 1; continue; }
    if (wide.length) { for (const { c, i } of wide) if (MISSING_WORD.test(String(r[i] ?? '').trim())) add(ids, c, null); continue; }
    if (iFlag >= 0) { const f = String(r[iFlag] ?? '').trim(); if (f !== '1' && !MISSING_WORD.test(f)) continue; }
    const work = iWork < 0 ? '' : String(r[iWork] ?? '').trim();
    if (iWork >= 0 && !work) continue;
    add(ids, work, iWeek < 0 ? null : Number(r[iWeek]) || weekIn(r[iWeek]));
  }
  if (noId) out.problems.push(`${noId} ${noId === 1 ? 'row has' : 'rows have'} no login or Canvas ID and ${noId === 1 ? 'was' : 'were'} left out.`);
  for (const t of [...unclear].slice(0, 20)) out.problems.push(`"${t}" has no clear week. Add a Week column, or choose the week for the file.`);
  if (!out.rows.length) out.problems.push('No missing work was found in the file.');
  out.ok = out.rows.length > 0;
  return out;
}

/** Reads a Learning Mastery export: one row per student, two columns per outcome. */
export function readMastery(text, comps = competencies()) {
  const out = { ok: false, problems: [], rows: [], outcomes: [] };
  const [head = [], ...rows] = parseCsv(text);
  const names = head.map(low), iId = names.indexOf('student id'), iSis = names.indexOf('student sis id');
  if (iId < 0) { out.problems.push('This is not a Learning Mastery export. In Canvas, open Grades, choose Learning Mastery, then Export report.'); return out; }
  const byName = new Map(comps.flatMap((c) => [[low(c.name), c.id], [low(c.id), c.id]]));
  const cols = [];
  head.forEach((h, i) => {
    const m = /^(.*) result$/i.exec(String(h).trim());
    if (!m) return;
    const title = m[1].split(' > ').pop().trim(), id = byName.get(low(title)) || title.slice(0, 120);
    if (cols.some((c) => c.id === id)) { out.problems.push(`"${title}" is in the file twice. The first column was used.`); return; }
    if (!byName.has(low(title))) out.problems.push(`"${title}" is not one of the course competencies. It was kept under its own name.`);
    cols.push({ i, id, mastery: names.indexOf(low(m[1]) + ' mastery points') });
  });
  if (!cols.length) { out.problems.push('No outcome columns were found in the file.'); return out; }
  const num = (v) => { const s = String(v ?? '').trim().replace(',', '.'); return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null; };
  let noId = 0;
  for (const r of rows) {
    const ids = { canvasId: canvasIdOf(r[iId]), sisUserId: iSis < 0 ? '' : sisIdOf(r[iSis]), sisLoginId: '' };
    if (!ids.canvasId && !ids.sisUserId) { noId += 1; continue; }
    const results = {};
    for (const c of cols) { const score = num(r[c.i]); if (score === null) continue; const mastery = c.mastery < 0 ? null : num(r[c.mastery]); results[c.id] = { score, mastery, met: mastery === null ? null : score >= mastery }; }
    out.rows.push({ ...ids, results });
  }
  if (noId) out.problems.push(`${noId} ${noId === 1 ? 'row has' : 'rows have'} no Canvas ID and ${noId === 1 ? 'was' : 'were'} left out.`);
  out.outcomes = cols.map((c) => c.id);
  if (!out.rows.length) out.problems.push('No students were found in the file.');
  out.ok = out.rows.length > 0;
  return out;
}

// ---------- setup files ----------
/** Canvas's Outcomes import: ratings is the last named column, and its values run on to the right. */
export function outcomesCsv(comps = competencies()) {
  const group = 'cai3801-skills';
  return toCsv([
    ['vendor_guid', 'object_type', 'title', 'description', 'calculation_method', 'mastery_points', 'parent_guids', 'workflow_state', 'ratings', '', '', ''],
    [group, 'group', 'CAI 3801 competencies', 'The skills each weekly lab gives evidence for.', '', '', '', 'active', '', '', '', ''],
    ...comps.map((c) => ['cai3801-' + c.id, 'outcome', c.name, c.d, 'latest', 1, group, 'active', 1, 'Met', 0, 'Not met']),
  ]);
}
/** Canvas's rubric import: the rows of rubric version 4 for each week, with or without the week's topic, each met (1) or not met (0). */
export function rubricsCsv(weeks, topic = false) {
  const rate = ['Rating Name', 'Rating Description', 'Rating Points'];
  return toCsv([
    ['Rubric Name', 'Criteria Name', 'Criteria Description', 'Criteria Enable Range', ...rate, ...rate],
    ...weeks.flatMap((w) => [...(RUBRICS['skills-v4-' + w] || []), ...(topic ? [topicRow(w)] : [])].map((c) => [`Week ${w} lab`, c.name, c.d, 'false', 'Met', c.test, 1, 'Not met', 'The work does not show this yet.', 0])),
  ]);
}
/**
 * One Canvas announcement for each week, to schedule once for the whole term, so a reminder reaches every student and not only
 * those who turned Studio notifications on. The same words for everyone: what one student has left is on their own Home page.
 */
export function reminders(due, { firstWeek = 1, zone, canvas = true } = {}) {
  const say = (ms, o) => new Date(ms).toLocaleString('en-US', { timeZone: zone, ...o }), out = [];
  for (let week = firstWeek; week <= WEEKS; week += 1) {
    const at = due(week); if (at === null || at === undefined) continue;
    const day = say(at, { weekday: 'long', month: 'long', day: 'numeric' }), hour = say(at, { hour: 'numeric', minute: '2-digit', timeZoneName: 'shortGeneric' });
    out.push({ week, post: `${say(at - 86400_000, { weekday: 'short', month: 'short', day: 'numeric' })}, 9:00 AM`, title: `Week ${week} is due tomorrow`,
      text: `Week ${week} is due ${day}, at ${hour}.\n\nIn the CAI 3801 Studio, finish your four moves: Judge it, Design it, Say it and Stretch it. You get credit for finishing them, right or wrong. Home shows what you have left.${canvas ? '\n\nHand in your weekly work here in Canvas.' : ''}\n\nStuck? Ask your TA.` });
  }
  return out;
}
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function checklistHtml(cls, comps = competencies()) {
  const list = (items) => `<ul>${items.map((x) => `<li><span class="box" aria-hidden="true"></span>${x}</li>`).join('')}</ul>`;
  const sections = (cls.sections?.length ? cls.sections : ['001']).map(esc);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Canvas setup checklist</title><style>
body{font:16px/1.5 system-ui,sans-serif;color:#10241c;background:#fff;max-width:46rem;margin:2rem auto;padding:0 1rem}h1,h2{color:#006747;line-height:1.2}h2{font-size:1.15rem;margin-top:1.6rem;break-after:avoid}
ul{list-style:none;padding:0}li{display:flex;gap:.6rem;margin:.45rem 0;break-inside:avoid}.box{flex:0 0 1rem;height:1rem;margin-top:.25rem;border:1.5px solid #10241c;border-radius:3px}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #888;padding:.4rem;text-align:left}td{height:1.6rem}.wrap{overflow-x:auto}@media print{body{margin:0;font-size:12pt}}</style></head><body>
<h1>Canvas setup checklist</h1><p>${esc(cls.name)}. Sections: ${sections.join(', ')}. Work through this once before the first week.</p>
<h2>The same in every section</h2><p>Write the values once, then set the same values in each Canvas course.</p>
<div class="wrap"><table><thead><tr><th scope="col">Setting</th><th scope="col">Agreed value</th>${sections.map((s) => `<th scope="col">${s}</th>`).join('')}</tr></thead><tbody>${['Assignment groups and weights', 'Letter grade scale', 'Missing work policy', 'Late work policy', 'Dropped scores', 'Points for weekly practice'].map((r) => `<tr><th scope="row">${r}</th><td></td>${sections.map(() => '<td></td>').join('')}</tr>`).join('')}</tbody></table></div>
<h2>Weekly practice columns</h2>${list(['Export the gradebook from each Canvas course and upload it on the Canvas files page.', 'Download the practice columns file and import it in Canvas under Grades, Import.', 'Check that Canvas shows only new assignments and no changed scores before you save.', 'Put the new columns in the right assignment group, and set the due dates to 11:59 pm Eastern.', 'Export the gradebook again and upload it, so the Studio has the column IDs.'])}
<h2>Outcomes and rubrics</h2>${list([`Import the outcomes file under Outcomes, Import. Check that all ${comps.length} outcomes appear.`, 'Import the rubrics file under Rubrics. Compare one rubric with its weekly lab.', '<strong>Attach outcomes to rubrics by hand.</strong> Canvas cannot do this from a file.', 'Attach each rubric to its lab and choose whether it sets the score.', 'After the first lab, export Learning Mastery every week. Canvas keeps only the latest result.'])}
<h2>Before the first real import</h2>${list(['Schedule the weekly reminders from the Canvas files page as announcements in every Canvas course.', 'Try each file in a Canvas test course first.', 'Check two students with similar names by their ID, not their name.', 'Check one student with credit and one without.', 'Decide who imports the weekly file, and who does it when that person is away.'])}
</body></html>`;
}

/** Work that is still waiting for someone in the Studio: not released, or with an open review request. */
export const isOpen = (s) => !!(s.appeal && !s.appeal.done) || !['released', 'closed'].includes(s.status);

// ---------- routes ----------
export function register(api, ctx) {
  const { store, HttpError, bad, withLock, classOf } = ctx;
  const refuse = (code, message) => new HttpError(409, code, message);
  const faculty = (method, route, action, handler) => (ctx.staffRoute
    ? ctx.staffRoute(method, route, { action, roles: ['faculty'] }, handler)
    : api[method](route, ctx.auth('faculty'), handler));
  const get = (cid, kind) => store.get('canvasdata', `${cid}:${kind}`);
  const put = (cid, kind, doc) => store.put('canvasdata', `${cid}:${kind}`, { classId: cid, kind, ...doc });
  const locked = (cid, fn) => withLock('canvasdata:' + cid, fn);
  const coursesOf = async (cid) => (await get(cid, 'gradebook'))?.courses || [];
  const rosterOf = (cid) => store.find('roster', { classId: cid });
  const now = () => new Date(ctx.clock()).toISOString();
  const label = (c) => [...new Set(c.students.map((s) => s.section).filter(Boolean))].slice(0, 3).join(', ') || 'Canvas course';
  const textIn = (req) => { const t = req.body?.text; if (typeof t !== 'string' || !t.trim()) throw bad('Choose a CSV file first.'); return t; };
  const weekOfBody = (v) => { const w = asNumber(v); if (!okWeek(w)) throw bad('Choose a week from 1 to 14.'); return w; };
  const creditReady = (cls) => typeof ctx.creditFor === 'function' && typeof ctx.dueAt === 'function' && settingsOf(cls).serverMarking;
  const courseOf = (courses, id) => {
    if (!courses.length) throw refuse('no_gradebook', 'Upload a gradebook export from Canvas first.');
    const c = id ? courses.find((x) => x.id === String(id)) : courses.length === 1 ? courses[0] : null;
    if (!c) throw bad('Choose a Canvas course.');
    return c;
  };
  /** Two uploads are the same Canvas course if they share an assignment ID, or more than half their students. */
  const sameCourse = (a, b) => {
    const ids = new Set(a.assignments.map((x) => x.id));
    if (b.assignments.some((x) => ids.has(x.id))) return true;
    if (a.assignments.length && b.assignments.length) return false;
    const keys = new Set(a.students.map(keyOf)), both = b.students.filter((s) => keys.has(keyOf(s))).length;
    return both > Math.min(a.students.length, b.students.length) / 2;
  };

  faculty('get', '/canvas-files', 'canvas files', async (req, res) => {
    const cls = await classOf(req.user), cid = cls.id, S = settingsOf(cls);
    const [all, subs] = await Promise.all([store.find('canvasdata', { classId: cid }), store.find('subs', { classId: cid })]);
    const courses = all.find((d) => d.kind === 'gradebook')?.courses || [], miss = missingLists(all);
    const due = (w) => (typeof ctx.dueAt === 'function' ? ctx.dueAt(cls, w) : null);
    res.json({
      gradebook: S.gradebook, creditReady: creditReady(cls), firstWeek: S.firstWeek, open: subs.filter(isOpen).length, released: subs.filter((s) => s.status === 'released').length,
      courses: courses.map((c) => ({ id: c.id, label: label(c), students: c.students.length, weeks: c.columns.map((x) => x.week), importedAt: c.importedAt })),
      weeks: Array.from({ length: WEEKS }, (_, i) => { const d = due(i + 1); return { week: i + 1, due: d, ready: i + 1 >= S.firstWeek && d !== null && ctx.clock() >= d + GRACE_MS }; }),
      reminders: reminders(due, { firstWeek: S.firstWeek, zone: ctx.zone, canvas: S.gradebook === 'canvas' }),
      sent: all.filter((d) => d.credit).map((d) => ({ course: d.course, week: d.week, at: d.at, count: Object.keys(d.scores).length })),
      missing: miss.length ? { count: miss.reduce((a, d) => a + d.rows.length, 0), at: miss[0].at, lists: miss.map(listed) } : null,
      missingFor: (courses.length ? courses.map((c) => ({ id: c.id, label: label(c) })) : (await placesOf(cid)).map(({ id, label: l }) => ({ id, label: l }))),
      outcomes: all.filter((d) => d.outcomes).map((d) => ({ week: d.week, students: d.rows.length, at: d.at })).sort((a, b) => a.week - b.week),
    });
  });

  // Students and columns from Canvas
  faculty('post', '/canvas-files/gradebook', 'canvas gradebook upload', async (req, res) => {
    const cid = req.user.classId, g = readGradebook(textIn(req));
    if (!g.ok) return res.json({ ok: false, saved: false, problems: g.problems, students: 0, sections: [], columns: [] });
    const out = await locked(cid, async () => {
      const courses = await coursesOf(cid), old = courses.filter((c) => sameCourse(c, g));
      if (old.length > 1) throw refuse('mixed', 'This file matches two Canvas courses that are already here. Remove one of them first.');
      const apply = req.body.apply === true;
      if (apply) {
        const next = { id: old[0]?.id || ctx.newId('crs'), columns: g.columns, assignments: g.assignments, students: g.students, importedAt: now(), by: req.user.id };
        await put(cid, 'gradebook', { courses: old[0] ? courses.map((c) => (c === old[0] ? next : c)) : [...courses, next] });
      }
      return { saved: apply, replaces: old[0] ? label(old[0]) : null };
    });
    res.json({ ok: true, ...out, students: g.students.length, sections: [...new Set(g.students.map((s) => s.section).filter(Boolean))], columns: g.columns.map(({ week, header, points }) => ({ week, header, points })), problems: g.problems });
  });
  faculty('post', '/canvas-files/gradebook/remove', 'canvas gradebook removed', async (req, res) => {
    const cid = req.user.classId;
    await locked(cid, async () => {
      const courses = await coursesOf(cid), c = courseOf(courses, req.body?.course);
      await put(cid, 'gradebook', { courses: courses.filter((x) => x !== c) });
      for (const d of await store.find('canvasdata', { classId: cid })) if ((d.credit || d.missing) && d.course === c.id) await store.del('canvasdata', d.id);
    });
    res.json({ ok: true });
  });

  // Weekly practice credit to Canvas
  async function creditRows(cls, body) {
    const cid = cls.id, week = weekOfBody(body?.week), S = settingsOf(cls);
    if (!creditReady(cls)) throw refuse('not_ready', 'Practice credit needs answers that are marked on the server. Turn that on in class settings first.');
    if (week < S.firstWeek) throw refuse('too_early', `The Studio starts in week ${S.firstWeek}. Earlier weeks have no practice credit here.`);
    const due = ctx.dueAt(cls, week);
    if (due === null) throw refuse('no_date', 'This class has no start date, so its deadlines are not known. Set the date week 1 starts first.');
    if (ctx.clock() < due + GRACE_MS) throw refuse('too_early', `Week ${week} is still open. You can make its file 15 minutes after the deadline.`);
    const courses = await coursesOf(cid), course = courseOf(courses, body?.course), column = course.columns.find((c) => c.week === week);
    if (!column) throw refuse('no_column', `Your Canvas file has no "${COLUMN(week)}" column. Add it in Canvas, export the gradebook and upload it again.`);
    if (!column.points) throw refuse('no_points', `"${column.header}" has no points in Canvas. Set its points, export the gradebook and upload it again.`);
    const roster = await rosterOf(cid);
    if (!roster.length) throw refuse('no_roster', 'Upload the class roster first.');
    const accounts = (await store.find('users', { classId: cid })).filter((u) => u.role === 'student'), byId = new Map(accounts.map((u) => [u.id, u]));
    const linked = new Set(roster.map((r) => r.userId).filter(Boolean)), loose = accounts.filter((u) => !linked.has(u.id));
    const looseLogin = new Set(loose.map((u) => low(String(u.email).split('@')[0])));
    const find = idIndex(roster), found = new Map(), problems = [], rows = [], noAccount = [];
    let dropped = 0;
    for (const s of course.students) {
      const { person, conflict } = find(s);
      if (conflict) { problems.push({ name: s.name, why: 'The IDs in Canvas and in the roster do not agree.' }); continue; }
      if (!person) { problems.push({ name: s.name, why: 'In Canvas but not on the roster.' }); continue; }
      if (found.has(person)) { problems.push({ name: s.name, why: 'Two Canvas rows match the same person on the roster.' }); found.get(person).twice = true; continue; }
      if (person.status === 'dropped') { found.set(person, {}); dropped += 1; continue; }
      const userId = person.userId && byId.has(person.userId) ? person.userId : null;
      if (!userId && looseLogin.has(low(person.sisLoginId))) { found.set(person, {}); problems.push({ name: s.name, why: 'Has a Studio account that is not linked to the roster. Link it first.' }); continue; }
      const row = { s, key: keyOf(s), userId }; found.set(person, row); rows.push(row);
      if (!userId) noAccount.push(s.name);
    }
    const sending = rows.filter((r) => !r.twice);
    // A student who is active on the roster but in none of the uploaded courses would otherwise be missed without a word.
    const elsewhere = courses.filter((c) => c !== course).flatMap((c) => c.students), other = idIndex(elsewhere);
    for (const p of roster) if (p.status !== 'dropped' && !found.has(p) && !other(p).person) problems.push({ name: p.name, why: 'On the roster but not in a Canvas file you uploaded.' });
    // An error here stops the file. It must never turn into a 0.
    for (let i = 0; i < sending.length; i += 25) await Promise.all(sending.slice(i, i + 25).map(async (r) => {
      if (!r.userId) { r.credited = false; return; }
      const c = await ctx.creditFor(r.userId, week);
      if (typeof c?.credited !== 'boolean') throw new Error('creditFor gave no answer for a student');
      r.credited = c.credited;
    }));
    for (const r of sending) r.score = r.credited ? column.points : 0;
    const sent = await get(cid, `credit-${course.id}-w${week}`);
    const changes = sent ? sending.filter((r) => sent.scores[r.key] !== r.score) : [];
    const stamp = crypto.createHash('sha256').update(JSON.stringify([course.id, column, course.importedAt, sending.map((r) => [r.key, r.score]), problems])).digest('hex').slice(0, 24);
    return { week, course, column, sending, problems, noAccount, dropped, loose, sent, changes, stamp };
  }
  faculty('post', '/canvas-files/credit/preview', 'canvas credit preview', async (req, res) => {
    const x = await creditRows(await classOf(req.user), req.body);
    const credited = x.sending.filter((r) => r.credited).length;
    res.json({
      week: x.week, course: x.course.id, column: x.column.header, points: x.column.points, students: x.sending.length, credited, zero: x.sending.length - credited, dropped: x.dropped,
      problems: x.problems, noAccount: x.noAccount, unlinkedAccounts: x.loose.map((u) => u.name), sentAt: x.sent?.at || null,
      changes: x.changes.map((r) => ({ name: r.s.name, section: r.s.section, from: x.sent.scores[r.key] ?? null, to: r.score })), stamp: x.stamp,
      notes: x.sending.some((r) => FORMULA.test(r.s.name)) ? ['A name starts with a character a spreadsheet reads as a formula, so it gets an apostrophe. Canvas still matches the row by its ID.'] : [],
    });
  });
  faculty('post', '/canvas-files/credit/file', 'canvas credit file', async (req, res) => {
    const cls = await classOf(req.user), cid = cls.id;
    res.json(await locked(cid, async () => {
      const x = await creditRows(cls, req.body);
      if (req.body?.stamp !== x.stamp) throw refuse('changed', 'Something changed since the preview. Preview it again.');
      const rows = req.body?.only === 'changes' ? x.changes : x.sending;
      if (!rows.length) throw refuse('empty', 'There are no rows to put in the file.');
      await ctx.keepCredit?.(cls, { weeks: [x.week] }); // what Canvas is told must not change by itself later
      const text = toCsv([
        ['Student', 'ID', 'SIS User ID', 'SIS Login ID', 'Section', x.column.header],
        ['    Points Possible', '', '', '', '', x.column.points],
        ...rows.map((r) => [safeCell(r.s.name), r.s.canvasId, r.s.sisUserId, r.s.sisLoginId, safeCell(r.s.section), r.score]),
      ]);
      await put(cid, `credit-${x.course.id}-w${x.week}`, { credit: true, course: x.course.id, week: x.week, scores: { ...(x.sent?.scores || {}), ...Object.fromEntries(rows.map((r) => [r.key, r.score])) }, at: now(), by: req.user.id });
      return { name: `canvas-practice-week-${String(x.week).padStart(2, '0')}${req.body?.only === 'changes' ? '-changes' : ''}.csv`, text, rows: rows.length };
    }));
  });

  // Setup files
  const csvFile = (res, name, text) => { res.set('Content-Type', 'text/csv; charset=utf-8'); res.set('Content-Disposition', `attachment; filename="${name}"`); res.send(text); };
  const range = (q) => { const a = q.from === undefined ? 1 : weekOfBody(q.from), b = q.to === undefined ? WEEKS : weekOfBody(q.to); if (a > b) throw bad('The first week must come before the last week.'); return Array.from({ length: b - a + 1 }, (_, i) => a + i); };
  faculty('get', '/canvas-files/setup/columns.csv', 'canvas columns file', async (req, res) => {
    const course = courseOf(await coursesOf(req.user.classId), req.query.course), points = req.query.points === undefined ? 1 : Number(req.query.points);
    if (!(points > 0 && points <= 1000)) throw bad('Points must be more than 0 and at most 1000.');
    const have = new Set(course.columns.map((c) => c.week)), weeks = range(req.query).filter((w) => !have.has(w));
    if (!weeks.length) throw refuse('empty', 'Canvas already has a practice column for each of these weeks.');
    csvFile(res, 'canvas-practice-columns.csv', toCsv([
      ['Student', 'ID', 'SIS User ID', 'SIS Login ID', 'Section', ...weeks.map(COLUMN)],
      ['    Points Possible', '', '', '', '', ...weeks.map(() => points)],
      ...course.students.map((s) => [safeCell(s.name), s.canvasId, s.sisUserId, s.sisLoginId, safeCell(s.section), ...weeks.map(() => '')]),
    ]));
  });
  faculty('get', '/canvas-files/setup/outcomes.csv', 'canvas outcomes file', async (req, res) => csvFile(res, 'canvas-outcomes.csv', outcomesCsv()));
  faculty('get', '/canvas-files/setup/rubrics.csv', 'canvas rubrics file', async (req, res) => csvFile(res, 'canvas-rubrics.csv', rubricsCsv(range(req.query), settingsOf(req.cls || await classOf(req.user)).topicRow)));
  faculty('get', '/canvas-files/setup/checklist.html', 'canvas checklist', async (req, res) => {
    res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'");
    res.type('html').send(checklistHtml(await classOf(req.user)));
  });

  // Missing work and outcome results from Canvas
  // Each Canvas course has its own missing work file, so each course has its own list: `missing-{course}`. "missing" is a
  // list with no known course, which is also how lists were kept before. Everyone who reads them gets all of them joined.
  const missingLists = (all) => all.filter((d) => d.missing || d.kind === 'missing').sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const listed = (d) => ({ course: d.course || '', label: d.label || 'Canvas course not known', count: d.rows.length, at: d.at });
  /** The Canvas courses a list can belong to: the gradebooks uploaded here, or else the ones the roster came from. */
  async function placesOf(cid) {
    const courses = await coursesOf(cid);
    if (courses.length) return courses.map((c) => ({ id: c.id, label: label(c), work: new Set(c.assignments.map((a) => a.id)), has: idIndex(c.students) }));
    const by = new Map();
    for (const r of await rosterOf(cid)) for (const f of r.from || []) { const c = by.get(f.course) || by.set(f.course, { id: f.course, names: new Set(), students: new Set() }).get(f.course); c.names.add(f.name); c.students.add(r); }
    return [...by.values()].map((c) => ({ id: c.id, label: [...c.names].sort().slice(0, 3).join(', '), work: new Set(), has: idIndex([...c.students]) }));
  }
  /** Sorts a file's rows by Canvas course: Map of course id ('' when not known) -> rows. Every course in it gets a new list.
   *  The assignment IDs say which course a file is from, or else where most of its students are. want: a course id, or 'all'. */
  function byCourse(rows, places, want) {
    const at = (r) => places.find((c) => c.work.has(r.work)), inIt = (c, r) => !!c.has(r).person;
    if (want && want !== 'all') return new Map([[want, rows]]);
    let on = want === 'all' ? places : [...new Set(rows.map(at).filter(Boolean))];
    if (!on.length) {
      const people = [...new Map(rows.map((r) => [keyOf(r), r])).values()];
      on = places.map((c) => [c, people.filter((r) => inIt(c, r)).length]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 1).map((x) => x[0]);
    }
    const out = new Map(on.map((c) => [c.id, []]));
    for (const r of rows) { const id = (at(r) || on.find((c) => inIt(c, r)) || (want === 'all' ? null : on[0]))?.id || ''; if (!out.has(id)) out.set(id, []); out.get(id).push(r); }
    return out;
  }
  /** What the lists become: { next: docs to save, gone: ids to delete, replaces, keeps }. A list whose course is not known
   *  any more loses the students of the courses in this file, so an old copy of their missing work doesn't stay. */
  function planMissing(cid, docs, sorted, places) {
    const known = new Map(places.map((c) => [c.id, c])), next = [], gone = [], replaces = [], keeps = [];
    for (const [course, rows] of sorted) next.push({ id: `${cid}:missing${course ? '-' + course : ''}`, classId: cid, kind: `missing${course ? '-' + course : ''}`, missing: true, course, label: known.get(course)?.label || '', rows });
    for (const d of docs) {
      if (sorted.has(d.course || '')) { if (d.rows.length) replaces.push(listed(d)); continue; }
      if (known.has(d.course)) { if (d.rows.length) keeps.push(listed(d)); continue; }
      const rows = d.rows.filter((r) => ![...sorted.keys()].some((c) => known.get(c)?.has(r).person));
      if (rows.length < d.rows.length) replaces.push({ ...listed(d), count: d.rows.length - rows.length });
      if (rows.length) { keeps.push({ ...listed(d), count: rows.length }); if (rows.length < d.rows.length) next.push({ ...d, rows }); } else gone.push(d.id);
    }
    return { next, gone, replaces, keeps };
  }
  const courseIn = (v, places) => { const id = typeof v === 'string' ? v : ''; if (id && id !== 'all' && !places.some((c) => c.id === id)) throw bad('Choose a Canvas course.'); return id; };
  /** The contact lists for this week were made on Monday, so they are told about newer missing work (caseload.js). */
  const tellLists = async (req) => (ctx.addMissing ? ctx.addMissing(await classOf(req.user)) : { added: 0, updated: 0 });
  faculty('post', '/canvas-files/missing', 'canvas missing work upload', async (req, res) => {
    const cid = req.user.classId, [courses, places] = await Promise.all([coursesOf(cid), placesOf(cid)]);
    const r = readMissing(textIn(req), { assignments: courses.flatMap((c) => c.assignments), week: req.body.week ? weekOfBody(req.body.week) : null });
    const people = await matcher(cid), matched = r.rows.filter((x) => people(x)).length;
    if (r.ok && matched < r.rows.length) r.problems.push(`${r.rows.length - matched} of ${r.rows.length} items belong to students who are not on the roster.`);
    const apply = req.body.apply === true && r.ok;
    const sorted = byCourse(r.rows, places, courseIn(req.body.course, places));
    const plan = await locked(cid, async () => {
      const p = planMissing(cid, missingLists(await store.find('canvasdata', { classId: cid })), sorted, places);
      if (apply) { for (const d of p.next) await store.put('canvasdata', d.id, sorted.has(d.course || '') ? { ...d, at: now(), by: req.user.id } : d); for (const id of p.gone) await store.del('canvasdata', id); }
      return p;
    });
    const lists = apply ? await tellLists(req) : null, byWeek = {}; for (const x of r.rows) byWeek[x.week] = (byWeek[x.week] || 0) + 1;
    res.json({ ok: r.ok, saved: apply, count: r.rows.length, students: new Set(r.rows.map(keyOf)).size, byWeek, problems: r.problems, courses: [...sorted].map(([id, rows]) => ({ course: id, label: places.find((c) => c.id === id)?.label || '', count: rows.length })), replaces: plan.replaces, keeps: plan.keeps, lists });
  });
  // For a week when nobody has missing work: an empty file is refused above, so faculty say it here.
  faculty('post', '/canvas-files/missing/clear', 'canvas missing work cleared', async (req, res) => {
    const cid = req.user.classId, course = typeof req.body?.course === 'string' ? req.body.course : null; // one list, or every list
    await locked(cid, async () => {
      for (const d of missingLists(await store.find('canvasdata', { classId: cid }))) if (course === null || (d.course || '') === course) await store.put('canvasdata', d.id, { ...d, rows: [], at: now(), by: req.user.id });
    });
    await tellLists(req);
    res.json({ ok: true });
  });
  faculty('post', '/canvas-files/outcomes', 'canvas outcomes upload', async (req, res) => {
    const cid = req.user.classId, r = readMastery(textIn(req)), week = weekOfBody(req.body.week);
    const out = await locked(cid, async () => {
      const old = (await get(cid, `outcomes-w${week}`))?.rows || [], inFile = new Set(r.rows.map(keyOf)), apply = req.body.apply === true && r.ok;
      // Each Canvas course has its own export, so a file replaces only the students it names.
      if (apply) await put(cid, `outcomes-w${week}`, { outcomes: true, week, rows: [...old.filter((x) => !inFile.has(keyOf(x))), ...r.rows], at: now(), by: req.user.id });
      return { saved: apply, replaces: old.filter((x) => inFile.has(keyOf(x))).length };
    });
    res.json({ ok: r.ok, ...out, week, students: r.rows.length, outcomes: r.outcomes, results: r.rows.reduce((a, x) => a + Object.keys(x.results).length, 0), problems: r.problems });
  });

  /** Finds the roster person for the IDs in a Canvas file. The uploaded gradebook links a login to a Canvas ID. */
  async function matcher(cid) {
    const [roster, courses] = await Promise.all([rosterOf(cid), coursesOf(cid)]);
    const inRoster = idIndex(roster), inCanvas = idIndex(courses.flatMap((c) => c.students));
    return (ids) => {
      const a = inRoster(ids);
      if (a.person || a.conflict) return a.person;
      const b = inCanvas(ids).person;
      return b ? inRoster(b).person : null;
    };
  }
  const withPeople = async (cid, rows) => { const find = await matcher(cid); return rows.map((r) => { const p = find(r); return { ...r, sisLoginId: r.sisLoginId || p?.sisLoginId || '', userId: p?.userId || null }; }); };
  /** Missing work in every Canvas course: { at, rows: [{ userId, sisLoginId, canvasId, sisUserId, week, title }] }. at is the newest file's. */
  ctx.missingWork = async (cid) => {
    const docs = missingLists(await store.find('canvasdata', { classId: cid })), seen = new Set(), rows = [];
    for (const r of await withPeople(cid, docs.flatMap((d) => d.rows))) { const k = [r.userId || r.sisLoginId || keyOf(r), r.week, low(r.title)].join('|'); if (!seen.has(k)) { seen.add(k); rows.push(r); } }
    return { at: docs[0]?.at || null, rows };
  };

  /** Weekly outcome results, oldest first: [{ week, at, rows: [{ userId, ..., results: { [competency]: { score, mastery, met } } }] }]. */
  ctx.outcomeSnapshots = async (cid) => {
    const list = (await store.find('canvasdata', { classId: cid })).filter((d) => d.outcomes).sort((a, b) => a.week - b.week);
    return Promise.all(list.map(async (d) => ({ week: d.week, at: d.at, rows: await withPeople(cid, d.rows) })));
  };

  // Deleting an account also takes the person out of every Canvas list. app.js runs this before the account is removed.
  ctx.eraseHooks?.push(async function canvasFiles(user) {
    if (user.role !== 'student') return {};
    const cid = user.classId, roster = await rosterOf(cid);
    // Only the login the roster gave this account. The name in an email proves nothing: whoever signs up as net5@gmail.example
    // is not the student net5, and must not take net5's records along when their account goes.
    const row = roster.find((r) => r.userId === user.id) || (user.sisLoginId && roster.find((r) => low(r.sisLoginId) === low(user.sisLoginId)));
    const own = row ? (row.userId && row.userId !== user.id ? null : row) : user.sisLoginId ? { sisLoginId: user.sisLoginId } : null;
    if (!own) return {};
    const base = [own];
    return locked(cid, async () => {
      const hit = (p) => (r) => ['canvasId', 'sisUserId', 'sisLoginId'].some((k) => low(p[k]) && low(p[k]) === low(r[k]));
      const known = (await coursesOf(cid)).flatMap((c) => c.students), all = [...base, ...known.filter((s) => base.some((p) => hit(p)(s)))];
      const mine = (r) => all.some((p) => hit(p)(r)), keys = new Set(all.flatMap((p) => [p.canvasId && 'c' + p.canvasId, p.sisUserId && 'u' + low(p.sisUserId), p.sisLoginId && 'l' + low(p.sisLoginId)]).filter(Boolean));
      let n = 0;
      for (const d of await store.find('canvasdata', { classId: cid })) {
        const before = JSON.stringify(d);
        if (d.courses) for (const c of d.courses) c.students = c.students.filter((s) => !mine(s));
        if (d.rows) d.rows = d.rows.filter((r) => !mine(r));
        if (d.scores) for (const k of Object.keys(d.scores)) if (keys.has(k)) delete d.scores[k];
        if (JSON.stringify(d) !== before) { await store.put('canvasdata', d.id, d); n += 1; }
      }
      return n ? { canvasdata: n } : {};
    });
  });
}
