// The class roster from Canvas, and the one-time links students use to set up their account.
//
// Faculty bring the Canvas gradebook export. Only the name, the IDs and the section are read; every score is dropped
// before anything is compared or saved. A preview shows what would change, and nobody's account is ever turned off
// here. A student who leaves the roster is marked dropped, and their work is kept.
//
// Knowing a NetID must not be enough to take an account, so each student gets a personal link: it works once, for 7
// days, and only its hash is stored (tokens, kind "claim"). A mail merge can go wrong by one row, so the page shows
// no name and no email, and the student types their NetID. Five wrong tries lock the link.

import { sha256, newToken, asText } from './security.js';
import { inChunks } from './groups.js';
import { settingsOf } from './settings.js';

export const CLAIM_DAYS = 7, CLAIM_TRIES = 5;

/** CSV text to rows of cells: quotes, doubled quotes, commas and line breaks inside quotes, CRLF, and a BOM. */
export function parseCsv(text) {
  const s = String(text || '').replace(/^\uFEFF/, ''), rows = [];
  // Canvas writes semicolons instead of commas for some languages.
  const first = s.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, ''), sep = !first.includes(',') && first.includes(';') ? ';' : ',';
  let row = [], cell = '', quoted = false, blank = true;// blank: nothing but spaces in this cell so far
  const add = (c) => { cell += c; if (blank && c.trim()) blank = false; };
  const endRow = () => { row.push(cell); cell = ''; blank = true; if (row.some((c) => c.trim())) rows.push(row); row = []; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c !== '"') add(c); else if (s[i + 1] === '"') { add(c); i++; } else quoted = false; }
    else if (c === '"' && blank) { cell = ''; quoted = true; }
    else if (c === sep) { row.push(cell); cell = ''; blank = true; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; endRow(); }
    else add(c);
  }
  if (cell || row.length) endRow();
  return rows;
}
const norm = (v) => asText(v || '').trim().toLowerCase();
const local = (v) => norm(v).split('@')[0];
/** "Ortiz, Maya" -> "Maya Ortiz" */
const nameOf = (v) => { const t = String(v || '').replace(/\s+/g, ' ').trim(), i = t.lastIndexOf(','); return (i < 0 ? t : `${t.slice(i + 1).trim()} ${t.slice(0, i).trim()}`.trim()).slice(0, 80); };
const HEAD = { name: 'student', canvasId: 'id', sisUserId: 'sis user id', login: 'sis login id', section: 'section' };

/**
 * The people in a Canvas gradebook export: { students: [{ name, canvasId, sisUserId, login, sections }], skipped }.
 * Scores are never copied out of the rows. Throws a plain message when the file is something else.
 */
export function readGradebook(text) {
  const rows = parseCsv(text), at = rows.findIndex((r) => r.some((c) => norm(c) === 'student') && r.some((c) => norm(c) === 'section'));
  if (at < 0) throw new Error('This does not look like a Canvas gradebook export. In Canvas, open Grades, then Export.');
  const head = rows[at].map(norm), col = Object.fromEntries(Object.entries(HEAD).map(([k, h]) => [k, head.indexOf(h)]));
  if (col.login < 0) throw new Error('The file has no "SIS Login ID" column, so students cannot be matched to their NetID.');
  const get = (r, k) => (col[k] < 0 ? '' : String(r[col[k]] || '').trim());
  const body = rows.slice(at + 1), cells = new Set(body.map((r) => get(r, 'section')).filter(Boolean));
  // "CAI3801-001 and CAI3801-901": split only when each part is a section by itself, so "AI and Analytics 001" stays whole.
  const sectionsOf = (v) => { const parts = v.split(/,\s*(?:and\s+)?|(?<!\s)\s+and\s+/i).map((x) => x.trim()).filter(Boolean); return parts.length > 1 && parts.every((p) => cells.has(p) || /(^|\D)\d{3}(\D|$)/.test(p)) ? [...new Set(parts)] : v ? [v] : []; };
  const by = new Map(), skipped = { test: 0, noLogin: [], twice: [] };
  for (const r of body) {
    const raw = get(r, 'name'), login = norm(get(r, 'login')).slice(0, 100);
    if (!raw || /^points possible/i.test(raw)) continue;
    if (/^(student,\s*test|test,?\s+student)$/i.test(raw)) { skipped.test += 1; continue; }
    if (!login) { skipped.noLogin.push(nameOf(raw)); continue; }
    const s = { name: nameOf(raw), canvasId: get(r, 'canvasId').slice(0, 40), sisUserId: get(r, 'sisUserId').slice(0, 40), login, sections: sectionsOf(get(r, 'section')) };
    const was = by.get(login);
    if (was) { skipped.twice.push(s.name); was.sections = [...new Set([...was.sections, ...s.sections])]; } else by.set(login, s);
  }
  return { students: [...by.values()], skipped };
}

/** The Studio section a Canvas section name most likely means: one of the class's own, or the 3-digit number in it. */
export function guessSection(name, known = []) {
  const whole = known.find((k) => norm(k) === norm(name)), esc = (k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const inside = known.filter((k) => new RegExp(`(^|[^a-z0-9])${esc(k)}([^0-9]|$)`, 'i').test(name));
  return whole || (inside.length === 1 ? inside[0] : null) || /(?:^|[^0-9])(\d{3})(?:[^0-9]|$)/.exec(name)?.[1] || String(name).trim().slice(0, 12);
}

/** Comfort levels from a CSV with a NetID (or Canvas's ID columns) and a column whose heading has "comfort" in it. */
export function readComfort(text) {
  const rows = parseCsv(text), head = (rows[0] || []).map(norm), find = (...names) => head.findIndex((h) => names.includes(h));
  const level = head.findIndex((h) => h.includes('comfort'));
  const keys = { login: find('sis login id', 'login id', 'sis_login_id', 'login', 'netid', 'username'), sisUserId: find('sis user id', 'sis_id', 'sis id'), canvasId: find('id', 'canvas id') };
  if (level < 0) throw new Error('No column has "comfort" in its heading.');
  if (Object.values(keys).every((i) => i < 0)) throw new Error('The file needs a NetID or "SIS Login ID" column.');
  return rows.slice(1).map((r) => ({ ...Object.fromEntries(Object.entries(keys).map(([k, i]) => [k, i < 0 ? '' : norm(r[i])])), comfort: Number(/^\s*([123])(?!\d|\.\d*[1-9])/.exec(r[level] || '')?.[1]) || null }));
}

const letters = (v) => norm(v).replace(/[^\p{L}]/gu, '');
/** A hint for faculty, not proof: the typed email name and full name both agree with the roster row. */
const looksLike = (u, r) => local(u.email) === local(r.sisLoginId) && letters(u.name) === letters(r.name);

/** Compares a file with the saved roster and the accounts. Pure: nothing is saved here. */
export function compareRoster({ file, map, roster, users }) {
  const saved = new Map(roster.map((r) => [r.sisLoginId, r])), out = { rows: [], added: [], dropped: [], changed: [], twoSections: [], possible: [], unmatched: [], same: 0 };
  const free = users.filter((u) => u.role === 'student' && !u.sisLoginId);
  for (const s of file) {
    const sections = [...new Set(s.sections.map((x) => map[x]).filter(Boolean))];
    if (!sections.length) continue;
    const section = sections[0], was = saved.get(s.login), who = { login: s.login, name: s.name, section };
    if (sections.length > 1) out.twoSections.push({ ...who, sections });
    // An account is never tied to a row here. Whoever made it typed the name and email, and neither was checked.
    const userId = was?.userId || null, u = userId ? null : free.find((x) => looksLike(x, { name: s.name, sisLoginId: s.login }));
    if (u) out.possible.push({ ...who, userId: u.id, email: u.email });
    if (!was) out.added.push(who);
    else if (was.status === 'dropped') out.added.push({ ...who, back: true });
    else {
      const what = [['name', s.name], ['section', section]].filter(([f, to]) => was[f] !== to).map(([field, to]) => ({ field, from: was[field], to }));
      if (what.length) out.changed.push({ ...who, what }); else out.same += 1;
    }
    out.rows.push({ sisLoginId: s.login, name: s.name, canvasId: s.canvasId, sisUserId: s.sisUserId, section, userId });
  }
  const here = new Set(out.rows.map((r) => r.sisLoginId));
  out.dropped = roster.filter((r) => r.status === 'active' && !here.has(r.sisLoginId)).map((r) => ({ login: r.sisLoginId, name: r.name, section: r.section, account: !!r.userId }));
  out.unmatched = free.map((u) => ({ id: u.id, name: u.name, email: u.email, section: u.section || null }));
  return out;
}

export function register(api, ctx) {
  const { store, env, clock, logger, HttpError, bad, str, newId, rateLimiter, withLock, staffRoute, editUser, editClass, dropSnap, publicClass, publicUser, hashFor, passwordProblem, claimEmail, releaseEmail, startSession, sendCsv } = ctx;
  const faculty = { roles: ['faculty'] };
  const nowIso = () => new Date(clock()).toISOString();
  const domain = String(env.STUDENT_EMAIL_DOMAIN || 'usf.edu').trim().toLowerCase().replace(/^@/, '');
  const emailOf = (login) => (login.includes('@') ? login : `${login}@${domain}`);
  const say = (fn) => { try { return fn(); } catch (e) { throw bad(e.message); } };
  const rosterOf = (cid) => store.find('roster', { classId: cid });
  const claimsOf = async (cid) => (await store.find('tokens', { classId: cid })).filter((t) => t.kind === 'claim' && !t.used);
  const live = (t) => t.exp > clock() && t.tries < CLAIM_TRIES;

  // ---------- the roster ----------
  staffRoute('get', '/class/roster', { action: 'roster', ...faculty }, async (req, res) => {
    const cid = req.user.classId, [rows, claims, users] = await Promise.all([rosterOf(cid), claimsOf(cid), store.find('users', { classId: cid })]);
    const by = new Map(claims.map((t) => [t.login, t])), on = rows.filter((r) => r.status === 'active');
    const link = (r) => { const t = by.get(r.sisLoginId); return !t ? 'none' : t.tries >= CLAIM_TRIES ? 'locked' : live(t) ? 'live' : 'expired'; };
    const waiting = on.filter((r) => !r.userId).map((r) => ({ login: r.sisLoginId, name: r.name, section: r.section, link: link(r) })).sort((a, b) => a.name.localeCompare(b.name));
    const count = (k) => waiting.filter((w) => w.link === k).length;
    res.json({
      importedAt: rows.map((r) => r.importedAt).sort().pop() || null, rosterOnly: !!req.cls.rosterOnly, active: on.length, claimed: on.length - waiting.length, waiting,
      links: { live: count('live'), none: count('none'), locked: count('locked'), expired: count('expired') },
      dropped: rows.filter((r) => r.status === 'dropped').map((r) => ({ login: r.sisLoginId, name: r.name, section: r.section, account: !!r.userId })),
      unmatched: rows.length ? users.filter((u) => u.role === 'student' && !u.sisLoginId).map((u) => ({ id: u.id, name: u.name, email: u.emailFreedAt ? null : u.email, freed: !!u.emailFreedAt, section: u.section || null, maybe: waiting.find((r) => looksLike(u, { name: r.name, sisLoginId: r.login })) || null })) : [],
    });
  });

  async function compare(req) {
    const cid = req.user.classId, { students, skipped } = say(() => readGradebook(req.body?.text));
    if (!students.length) throw bad('The file has no students with a login.');
    const names = [...new Set(students.flatMap((s) => s.sections))], known = req.cls.sections || [], given = req.body?.map && typeof req.body.map === 'object' ? req.body.map : {};
    // An empty choice leaves that Canvas section out.
    const map = Object.fromEntries(names.map((n) => [n, Object.hasOwn(given, n) ? str(given[n], 12) : guessSection(n, known)]));
    const [roster, users] = await Promise.all([rosterOf(cid), store.find('users', { classId: cid })]);
    const diff = compareRoster({ file: students, map, roster, users });
    const stamp = sha256(JSON.stringify([diff.rows, diff.dropped.map((d) => d.login).sort()]));
    return { diff, skipped, stamp, roster, sections: names.map((n) => ({ name: n, section: map[n], n: students.filter((s) => s.sections.includes(n)).length })), noSection: students.filter((s) => !s.sections.length).map((s) => s.name) };
  }
  staffRoute('post', '/class/roster/preview', { action: 'preview roster', ...faculty }, async (req, res) => {
    const { diff: { rows, ...diff }, sections, skipped, stamp, noSection } = await compare(req);
    res.json({ total: rows.length, ...diff, sections, skipped, noSection, stamp });
  });
  /** An account takes the roster's name and section. */
  const followRoster = (userId, r) => editUser(userId, (u) => { if (u.section !== r.section) delete u.dgroup; u.name = r.name; u.section = r.section; u.sisLoginId = r.sisLoginId; });
  staffRoute('post', '/class/roster/import', { action: 'import roster', ...faculty }, async (req, res) => {
    const cid = req.user.classId;
    const out = await withLock('roster:' + cid, async () => {
      const { diff, stamp, roster } = await compare(req);
      if (stamp !== req.body?.stamp) throw new HttpError(409, 'changed', 'The roster or the accounts changed since this preview. Preview the file again.');
      if (!diff.rows.length) throw bad('No students are left to import. Check the sections.');
      const at = nowIso(), was = new Map(roster.map((r) => [r.sisLoginId, r]));
      await inChunks(diff.rows, async (r) => {
        const old = was.get(r.sisLoginId);
        await store.put('roster', `${cid}:${r.sisLoginId}`, { classId: cid, claimedAt: old?.claimedAt || null, ...r, status: 'active', importedAt: at });
        if (r.userId && (!old?.userId || old.name !== r.name || old.section !== r.section)) await followRoster(r.userId, r);
      });
      await inChunks(diff.dropped, (d) => store.put('roster', `${cid}:${d.login}`, { ...was.get(d.login), status: 'dropped', droppedAt: at }));
      // The link of a student who dropped must stop working.
      const done = new Set(diff.dropped.map((d) => d.login));
      for (const t of await claimsOf(cid)) if (done.has(t.login)) await store.del('tokens', t.id);
      const cls = await editClass(cid, (c) => {
        c.sections = [...new Set([...(c.sections || []), ...diff.rows.map((r) => r.section)])].slice(0, 40);
        if (c.rosterOnly === undefined && c.newRules) c.rosterOnly = true;
      });
      const groups = await ctx.syncGroups(req);
      return { total: diff.rows.length, added: diff.added.length, dropped: diff.dropped.length, changed: diff.changed.length, groups, class: publicClass(cls, true) };
    });
    dropSnap(cid); ctx.dropNames(cid);
    res.json({ ok: true, ...out });
  });

  staffRoute('post', '/class/roster/require', { action: 'roster required', kind: 'class', ...faculty }, async (req, res) => {
    const on = req.body?.on === true;
    if (on && !(await rosterOf(req.user.classId)).length) throw bad('Import the roster first.');
    const c = await editClass(req.user.classId, (x) => { x.rosterOnly = on; });
    dropSnap(c.id);
    res.json({ class: publicClass(c, true) });
  });
  // Ties an account made with the class code to its roster row. Only faculty do this, one account at a time.
  staffRoute('post', '/class/roster/match', { action: 'match account', student: async (req) => str(req.body?.userId, 40), ...faculty }, async (req, res) => {
    const cid = req.user.classId, id = `${cid}:${norm(str(req.body?.login, 100))}`;
    await withLock('roster:' + cid, async () => {
      const r = await store.get('roster', id), u = await store.get('users', req.student.id);
      if (!r) throw new HttpError(404, 'not_found', 'No such student on the roster.');
      if (r.userId) throw new HttpError(409, 'taken', 'That student already has an account.');
      if (!u || u.role !== 'student' || u.sisLoginId) throw bad('That account is already matched.');
      // An account whose email was freed gets the roster's email back, once faculty say whose account it is.
      if (u.emailFreedAt) {
        const email = emailOf(r.sisLoginId);
        await claimEmail(email, u.id, 'That student\'s USF email is used by another account.');
        await editUser(u.id, (v) => { v.email = email; v.disabled = false; delete v.emailFreedAt; });
      }
      await store.put('roster', id, { ...r, userId: u.id });
      await followRoster(u.id, r);
      for (const t of await claimsOf(cid)) if (t.login === r.sisLoginId) await store.del('tokens', t.id);
      await ctx.linkMember(cid, r.sisLoginId, u.id);
    });
    dropSnap(cid); ctx.dropNames(cid);
    res.json({ ok: true });
  });
  // Someone signed up with an email that is not theirs, so its owner can't use their personal link. This takes the email
  // off that account and turns it off. Nothing they did is deleted, and matching the account later undoes it.
  staffRoute('post', '/class/roster/free-email', { action: 'free email', student: async (req) => str(req.body?.userId, 40), ...faculty }, async (req, res) => {
    const cid = req.user.classId;
    await withLock('roster:' + cid, async () => {
      const u = await store.get('users', req.student.id);
      if (!u || u.role !== 'student') throw bad('Only a student account can be freed.');
      if (u.sisLoginId || (await rosterOf(cid)).some((r) => r.userId === u.id)) throw new HttpError(409, 'matched', 'This account is matched to a student on the roster, so its email stays.');
      if (u.emailFreedAt) return;
      if (norm(req.body?.confirm) !== norm(u.email)) throw bad('The account changed. Reload the page and check the email again.');
      const old = u.email;
      await editUser(u.id, (v) => { v.email = `freed-${v.id}@invalid`; v.emailFreedAt = nowIso(); v.disabled = true; });
      for (const x of await store.find('sessions', { userId: u.id })) await store.del('sessions', x.id);
      for (const t of await store.find('tokens', { classId: cid })) if (t.userId === u.id) await store.del('tokens', t.id);
      if (await store.get('resetreq', u.id)) await store.del('resetreq', u.id);
      await releaseEmail(old, u.id); // last, so the email is never free while the account still has it
    });
    dropSnap(cid);
    res.json({ ok: true });
  });
  /** Deletes a student's account links and takes their login out of the group history. */
  async function forget(cid, login) {
    for (const t of await store.find('tokens', { classId: cid })) if (t.kind === 'claim' && t.login === login) await store.del('tokens', t.id);
    for (const e of await store.find('groupevents', { classId: cid })) if (e.sisLoginId === login) await store.put('groupevents', e.id, { ...e, sisLoginId: null });
  }
  /** Part of deleting an account (eraseUser). Someone still enrolled keeps their roster row and their place in a group,
   *  without the account or the comfort level. Everyone else is removed from both. Safe to run again. */
  ctx.eraseRoster = (u) => withLock('roster:' + u.classId, async () => {
    const cid = u.classId, rows = await rosterOf(cid), mine = rows.filter((r) => r.userId === u.id).map((r) => r.sisLoginId);
    for (const login of new Set([u.sisLoginId, ...mine].filter(Boolean))) {
      const r = rows.find((x) => x.sisLoginId === login), stays = r?.status === 'active';
      if (r?.userId && r.userId !== u.id) continue; // the row belongs to another account now
      await forget(cid, login);
      await ctx.dropMember(cid, login, stays);
      if (stays) await store.put('roster', r.id, { ...r, userId: null, claimedAt: null }); else if (r) await store.del('roster', r.id);
    }
  });
  // Only for someone who left and never made an account. An account is deleted on the Roster & invitations page.
  staffRoute('post', '/class/roster/remove', { action: 'remove from roster', ...faculty }, async (req, res) => {
    const cid = req.user.classId, login = norm(str(req.body?.login, 100)), id = `${cid}:${login}`;
    await withLock('roster:' + cid, async () => {
      const r = await store.get('roster', id);
      if (!r || r.status !== 'dropped' || r.userId) throw bad('Only a dropped student with no account can be removed here.');
      await forget(cid, login);
      await ctx.eraseContacts({ classId: cid, id: null, sisLoginId: login });
      await ctx.dropMember(cid, login); await store.del('roster', id);
    });
    res.json({ ok: true });
  });
  staffRoute('post', '/class/roster/comfort', { action: 'import comfort levels', ...faculty }, async (req, res) => {
    const cid = req.user.classId, list = say(() => readComfort(req.body?.text)), rows = await rosterOf(cid);
    if (!rows.length) throw bad('Import the roster first.');
    const by = (k) => new Map(rows.filter((r) => r[k]).map((r) => [norm(r[k]), r.sisLoginId])), keys = { login: by('sisLoginId'), sisUserId: by('sisUserId'), canvasId: by('canvasId') };
    const levels = new Map(); let unknown = 0, blank = 0;
    for (const x of list) { const login = Object.keys(keys).map((k) => x[k] && keys[k].get(x[k])).find(Boolean); if (!login) unknown += 1; else if (!x.comfort) blank += 1; else levels.set(login, x.comfort); }
    await ctx.setComfort(cid, levels);
    res.json({ ok: true, set: levels.size, unknown, blank, missing: rows.filter((r) => r.status === 'active' && !levels.has(r.sisLoginId)).length });
  });

  // ---------- account links ----------
  // who: "all" cancels every open link and makes new ones; "new" is for students with no working link; or one login.
  // The links are in this answer only. The server keeps their hashes, so they can't be shown again.
  staffRoute('post', '/class/roster/links', { action: 'make account links', ...faculty }, async (req, res) => {
    const cid = req.user.classId, who = norm(str(req.body?.who, 100)) || 'new';
    const made = await withLock('roster:' + cid, async () => {
      const claims = await claimsOf(cid), has = new Set(claims.filter(live).map((t) => t.login));
      const list = (await rosterOf(cid)).filter((r) => r.status === 'active' && !r.userId && (who === 'all' || (who === 'new' ? !has.has(r.sisLoginId) : r.sisLoginId === who)));
      if (!list.length) throw bad(who === 'new' ? 'Every student already has a working link or an account.' : 'Nobody on the roster is waiting for an account.');
      const again = new Set(list.map((r) => r.sisLoginId));
      await inChunks(claims.filter((t) => who === 'all' || again.has(t.login)), (t) => store.del('tokens', t.id));
      const out = list.map((r) => ({ r, token: newToken(24) })), at = nowIso(), exp = clock() + CLAIM_DAYS * 86400_000;
      await inChunks(out, ({ r, token }) => store.put('tokens', sha256(token), { kind: 'claim', classId: cid, login: r.sisLoginId, by: req.user.id, at, exp, tries: 0 }));
      return out;
    });
    const base = String(env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
    const rows = made.sort((a, b) => a.r.name.localeCompare(b.r.name)).map(({ r, token }) => [r.name.split(' ')[0], r.name, emailOf(r.sisLoginId), r.section, `${base}/claim#${token}`]);
    sendCsv(res, 'cai3801-account-links', [['First name', 'Name', 'Email', 'Section', 'Link'], ...rows]);
  });
  staffRoute('post', '/class/roster/links/revoke', { action: 'cancel account links', kind: 'class', ...faculty }, async (req, res) => {
    const canceled = await withLock('roster:' + req.user.classId, async () => { const list = await claimsOf(req.user.classId); await inChunks(list, (t) => store.del('tokens', t.id)); return list.filter(live).length; });
    res.json({ ok: true, canceled });
  });

  // ---------- the student's side ----------
  // A whole class can sit behind one campus address, so only links that don't work are counted and one that does always
  // opens. A link is 24 random bytes: nobody finds one by trying.
  const deadLinks = rateLimiter({ max: ctx.most.badLink, windowMs: 60 * 60_000, now: clock });
  // One answer for a link that is unknown, used, expired, canceled or locked, so it says nothing about the student.
  const DEAD = () => new HttpError(404, 'bad_link', 'This link no longer works. Ask your instructor for a new one.');
  async function openClaim(id) {
    const t = await store.get('tokens', id);
    if (!t || t.kind !== 'claim' || t.used || !live(t) || await store.get('tokenuse', id)) throw DEAD();
    const r = await store.get('roster', `${t.classId}:${t.login}`);
    if (!r || r.status !== 'active' || r.userId) throw DEAD();
    return { t, r };
  }
  const tokenOf = (req) => { const token = str(req.body?.token, 200); if (!/^[\w-]{32}$/.test(token)) throw DEAD(); return sha256(token); };
  const openFor = (req, id) => openClaim(id).catch((e) => { throw e.code === 'bad_link' && !deadLinks.hit(req.ip) ? new HttpError(429, 'slow_down', 'Too many tries from this network. Try again later.') : e; });
  api.post('/claim/info', async (req, res) => {
    const { t } = await openFor(req, tokenOf(req));
    const cls = await store.get('classes', t.classId);
    res.json({ className: cls?.name || '', savePrompts: !settingsOf(cls).serverMarking });
  });
  api.post('/claim/use', async (req, res) => {
    const id = tokenOf(req), typed = local(str(req.body?.netid, 100));
    const u = await withLock('claim:' + id, async () => {
      const { t } = await openFor(req, id);
      // Checked before the NetID, so a weak password never says whether the NetID was right, and never uses a try.
      if (!typed) throw bad('Enter your NetID.');
      const p = passwordProblem(req.body?.password, typed); if (p) throw bad(p);
      if (req.body?.consent !== true) throw bad('Please confirm you have read how your data is used.');
      if (typed !== local(t.login)) {
        const left = CLAIM_TRIES - (t.tries + 1);
        await store.put('tokens', id, { ...t, tries: t.tries + 1 });
        if (left <= 0) throw DEAD();
        throw new HttpError(403, 'wrong_netid', `That NetID does not go with this link. ${left} ${left === 1 ? 'try' : 'tries'} left. If the link came to you by mistake, tell your instructor.`);
      }
      const at = nowIso(), pw = await hashFor(req, req.body.password);
      // From here on under the roster's lock, so an import, a match or a cancel can't happen in the middle.
      return withLock('roster:' + t.classId, async () => {
        const { r } = await openClaim(id);
        const user = { id: newId('usr'), email: emailOf(t.login), name: r.name, role: 'student', classId: t.classId, section: r.section, sisLoginId: t.login, pw, createdAt: at, consentAt: at, promptConsent: req.body?.promptConsent === true, promptConsentAt: at }; // prompts are not saved unless they say so
        await claimEmail(user.email, user.id, 'Your USF email already has an account here. Ask your instructor to match it to you, or to free the email if that account is not yours.');
        if (!await store.create('tokenuse', id, { at, exp: t.exp })) { await releaseEmail(user.email, user.id); throw DEAD(); }
        try {
          await store.put('users', user.id, user);
          await store.put('roster', r.id, { ...r, userId: user.id, claimedAt: at });
          await ctx.linkMember(t.classId, t.login, user.id);
          await store.put('tokens', id, { ...t, used: at });
        } catch (e) {
          // A database error halfway: undo it, so the same link works again.
          const undo = [() => store.del('users', user.id), () => store.put('roster', r.id, r), () => ctx.linkMember(t.classId, t.login, null), () => releaseEmail(user.email, user.id), () => store.del('tokenuse', id)];
          for (const f of undo) await f().catch((x) => logger.error('claim undo', x?.message || x));
          throw e;
        }
        return user;
      });
    });
    dropSnap(u.classId); ctx.dropNames(u.classId);
    await startSession(res, req, u);
    res.status(201).json({ user: publicUser(u) });
  });
}
