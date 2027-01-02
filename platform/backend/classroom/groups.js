// TA groups: who looks after which student. Faculty choose how many students from each section go to each TA; the
// Studio mixes the comfort levels evenly and at random, from a seed that is kept, so a draw can be repeated.
//
// A draw is a draft until faculty fix it, and a draft can be drawn again. Groups decide what a TA sees only once
// faculty turn them on (features.groups, see scope.js). Every change is one row in groupevents, which is add only.
//   tagroups    {id}                    name, ownerTaId, cover {taId, from, until, by} or null, rev
//   tamembers   {classId}:{sisLoginId}  sisLoginId, groupId, comfort 1 to 3 or null, active, userId or null, assignedAt
// The key allows one group per student. rev goes up with every change of members, owner or cover, and the access
// log keeps it, so a log row says which version of a group was seen.

import { sha256, newToken } from './security.js';
import { settingsOf } from './settings.js';
import { coverActive, trained, isDay } from './scope.js';

// ---------- pure functions ----------
const LEVELS = [1, 2, 3, null];
const levelOf = (c) => (c === 1 || c === 2 || c === 3 ? c : null);
const sum = (a) => a.reduce((x, y) => x + y, 0);

/** A repeatable random number source: the same seed gives the same numbers on every machine. */
export function rng(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffle(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * A starting table of how many students from each section go to each TA: totals differ by at most one, and a small
 * section (the online one, for example) stays whole with one TA when it fits.
 * sizes {section: n}, tas [id] -> {section: {ta: n}}
 */
export function suggestQuotas(sizes, tas) {
  const out = {};
  if (!tas.length) return out;
  const total = sum(Object.values(sizes)), room = tas.map((_, i) => Math.floor(total / tas.length) + (i < total % tas.length ? 1 : 0));
  for (const [section, n] of Object.entries(sizes).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1))) {
    const most = room.indexOf(Math.max(...room));
    let give;
    if (n <= room[most]) give = tas.map((_, i) => (i === most ? n : 0));
    else {
      const left = sum(room), exact = room.map((r) => (n * r) / left);
      give = exact.map(Math.floor);
      const order = exact.map((x, i) => [x - give[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
      for (let k = 0, short = n - sum(give); k < short; k++) give[order[k][1]] += 1;
    }
    give.forEach((g, i) => { room[i] -= g; });
    out[section] = Object.fromEntries(tas.map((t, i) => [t, give[i]]));
  }
  return out;
}

/** What is wrong with a quota table, as a list of { section, have, want }. Empty when every student has a place. */
export function quotaProblems(sizes, quotas, tas) {
  const out = [];
  for (const section of new Set([...Object.keys(sizes), ...Object.keys(quotas || {})])) {
    const row = quotas?.[section] || {}, vals = Object.values(row);
    const ok = Object.keys(row).every((t) => tas.includes(t)) && vals.every((v) => Number.isInteger(v) && v >= 0);
    const have = ok ? sum(vals) : null, want = sizes[section] || 0;
    if (have !== want) out.push({ section, have, want });
  }
  return out;
}

/**
 * Whole numbers for a table whose row and column totals are fixed, each within one of its exact share
 * (row x column / total). Rows are comfort levels, columns are TAs. The leftover places are matched one at a time.
 */
function shareOut(rows, cols, rand) {
  const n = sum(rows);
  const cell = rows.map((r) => cols.map((c) => (n ? Math.floor((r * c) / n) : 0)));
  const open = rows.map((r) => cols.map((c) => (n ? (r * c) % n > 0 : false)));
  const rowLeft = rows.map((r, i) => r - sum(cell[i])), colLeft = cols.map((c, j) => c - sum(cell.map((x) => x[j])));
  const used = rows.map(() => cols.map(() => false));
  const colOrder = shuffle(cols.map((_, j) => j), rand);
  for (let i = 0; i < rows.length; i++) {
    for (; rowLeft[i] > 0; rowLeft[i]--) {
      const seen = new Set();
      const place = (r) => {
        for (const j of colOrder) {
          if (!open[r][j] || used[r][j] || seen.has(j)) continue;
          seen.add(j);
          if (colLeft[j] > 0) { colLeft[j]--; used[r][j] = true; return true; }
          for (let q = 0; q < rows.length; q++) if (q !== r && used[q][j] && place(q)) { used[q][j] = false; used[r][j] = true; return true; }
        }
        return false;
      };
      if (!place(i)) throw new Error('No even split for this table.');
    }
  }
  return cell.map((row, i) => row.map((v, j) => v + (used[i][j] ? 1 : 0)));
}

/** students [{ login, section, comfort }] -> { login: ta }. The order of the list does not matter, only the seed does. */
export function assignGroups(students, quotas, seed) {
  const out = {};
  for (const section of [...new Set(students.map((s) => s.section))].sort()) {
    const rand = rng(`${seed}|${section}`);
    const here = students.filter((s) => s.section === section).sort((a, b) => (a.login < b.login ? -1 : 1));
    const tas = Object.keys(quotas[section] || {}).sort(), cols = tas.map((t) => quotas[section][t]);
    if (sum(cols) !== here.length) throw new Error(`Section ${section} has ${here.length} students, and the table places ${sum(cols)}.`);
    const strata = LEVELS.map((l) => shuffle(here.filter((s) => levelOf(s.comfort) === l), rand));
    const table = shareOut(strata.map((s) => s.length), cols, rand);
    strata.forEach((list, i) => { let at = 0; tas.forEach((t, j) => { for (let k = 0; k < table[i][j]; k++) out[list[at++].login] = t; }); });
  }
  return out;
}

/** Where a late student goes: the group with the fewest from the same section and comfort level, among the groups
 *  that have that section (any group when none does). Ties go to the smallest group. members are the active ones. */
export function placeLate(student, groupIds, members) {
  const n = (g, test) => members.filter((m) => m.groupId === g && test(m)).length;
  const have = groupIds.filter((g) => n(g, (m) => m.section === student.section));
  const rank = (g) => [n(g, (m) => m.section === student.section && levelOf(m.comfort) === levelOf(student.comfort)), n(g, () => true)];
  return (have.length ? have : [...groupIds]).map((g) => [g, rank(g)]).sort((a, b) => a[1][0] - b[1][0] || a[1][1] - b[1][1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] || null;
}

/** Runs many database writes a few at a time. */
export async function inChunks(list, fn, size = 25) { for (let i = 0; i < list.length; i += size) await Promise.all(list.slice(i, i + size).map(fn)); }

// ---------- routes ----------
export function register(api, ctx) {
  const { store, clock, HttpError, bad, str, newId, withLock, staffRoute, dropSnap, editUser, editClass, courseTz } = ctx;
  const faculty = { roles: ['faculty'] };
  const nowIso = () => new Date(clock()).toISOString();
  const today = () => new Date(clock()).toLocaleDateString('en-CA', { timeZone: courseTz });
  const locked = (cid, fn) => withLock('groups:' + cid, fn);
  const event = (req, type, data = {}) => store.create('groupevents', newId('gev'), { classId: req.user.classId, type, by: req.user.id, at: nowIso(), sisLoginId: null, ...data });
  const groupsOf = async (cid) => (await store.find('tagroups', { classId: cid })).sort((a, b) => String(a.name).localeCompare(String(b.name), 'en', { numeric: true }));
  const bump = async (g) => { g.rev = (g.rev || 0) + 1; await store.put('tagroups', g.id, g); };

  /** Everyone on the roster with their membership, joined on the login. */
  async function people(cid) {
    const [roster, members] = await Promise.all([store.find('roster', { classId: cid }), store.find('tamembers', { classId: cid })]);
    const by = new Map(members.map((m) => [m.id.slice(cid.length + 1), m]));
    return roster.map((r) => { const m = by.get(r.sisLoginId) || null; return { login: r.sisLoginId, name: r.name, section: r.section, on: r.status === 'active', userId: r.userId || null, member: m, comfort: levelOf(m?.comfort) }; });
  }
  const tasOf = async (cid) => (await store.find('users', { classId: cid })).filter((u) => u.role === 'ta').sort((a, b) => a.name.localeCompare(b.name));
  const sizesOf = (list) => { const o = {}; for (const s of list) o[s.section] = (o[s.section] || 0) + 1; return o; };
  const tally = (list) => {
    const byComfort = { 1: 0, 2: 0, 3: 0, none: 0 };
    for (const s of list) byComfort[s.comfort ?? 'none'] += 1;
    return { n: list.length, bySection: sizesOf(list), byComfort };
  };
  const saveMember = (cid, s, over) => store.put('tamembers', `${cid}:${s.login}`, { classId: cid, groupId: null, comfort: null, assignedAt: null, ...(s.member || {}), sisLoginId: s.login, active: s.on, userId: s.userId, ...over });

  staffRoute('get', '/class/groups', { action: 'groups', ...faculty }, async (req, res) => {
    const cid = req.user.classId, now = clock();
    const [groups, list, tas] = await Promise.all([groupsOf(cid), people(cid), tasOf(cid)]);
    const on = list.filter((s) => s.on), taIds = new Set(tas.map((t) => t.id));
    const last = req.cls.groupsState || null;
    res.json({
      on: settingsOf(req.cls).groups, state: last?.status || 'none', seed: last?.seed || null, today: today(),
      sizes: sizesOf(on), comfort: tally(on).byComfort, unplaced: groups.length ? on.filter((s) => !s.member?.groupId).length : 0,
      tas: tas.map((t) => ({ id: t.id, name: t.name, disabled: !!t.disabled, trainedAt: t.ferpaTrainedAt || null, trained: trained(t, now, courseTz) })),
      groups: groups.map((g) => { const mine = on.filter((s) => s.member?.groupId === g.id && s.member.active); return { id: g.id, name: g.name, ownerTaId: taIds.has(g.ownerTaId) ? g.ownerTaId : null, cover: g.cover || null, coverNow: coverActive(g.cover, now, courseTz), rev: g.rev || 0, joined: mine.filter((s) => s.userId).length, ...tally(mine) }; }),
    });
  });

  async function draw(cid, body) {
    const tas = (await tasOf(cid)).filter((t) => !t.disabled), ids = tas.map((t) => t.id);
    if (!ids.length) throw bad('Invite your TAs first.');
    const list = (await people(cid)).filter((s) => s.on);
    if (!list.length) throw bad('Import the class roster first.');
    const pick = Array.isArray(body?.tas) ? ids.filter((id) => body.tas.includes(id)) : ids;
    if (!pick.length) throw bad('Choose at least one TA.');
    const sizes = sizesOf(list);
    const given = body?.quotas && typeof body.quotas === 'object' && !Array.isArray(body.quotas) ? body.quotas : null;
    const quotas = given || suggestQuotas(sizes, pick);
    const problems = quotaProblems(sizes, quotas, ids);
    const seed = str(body?.seed, 40) || newToken(6);
    // The stamp ties a save to the preview it came from: the same people, sections, comfort levels, table and seed.
    const stamp = sha256(JSON.stringify([seed, quotas, list.map((s) => [s.login, s.section, s.comfort]).sort()]));
    return { tas, list, sizes, quotas, problems, seed, stamp, to: problems.length ? {} : assignGroups(list, quotas, seed) };
  }
  staffRoute('post', '/class/groups/preview', { action: 'preview groups', ...faculty }, async (req, res) => {
    const d = await draw(req.user.classId, req.body);
    res.json({ seed: d.seed, stamp: d.stamp, sizes: d.sizes, quotas: d.quotas, problems: d.problems, groups: d.problems.length ? [] : d.tas.map((t) => ({ taId: t.id, name: t.name, ...tally(d.list.filter((s) => d.to[s.login] === t.id)) })).filter((g) => g.n) });
  });
  staffRoute('post', '/class/groups/save', { action: 'save groups', ...faculty }, async (req, res) => {
    const cid = req.user.classId;
    const out = await locked(cid, async () => {
      if ((await store.get('classes', cid)).groupsState?.status === 'fixed') throw new HttpError(409, 'fixed', 'These groups are fixed. Move one student at a time, or unlock the groups first.');
      const d = await draw(cid, req.body);
      if (d.problems.length) throw bad('The table must place every student in each section.');
      if (d.stamp !== req.body?.stamp) throw new HttpError(409, 'changed', 'The roster, the TAs or the table changed since this preview. Preview again.');
      const old = await groupsOf(cid), groups = new Map(), at = nowIso();
      const used = d.tas.filter((t) => d.list.some((s) => d.to[s.login] === t.id));
      for (const [i, t] of used.entries()) {
        const was = old.find((g) => g.ownerTaId === t.id);
        const g = { classId: cid, name: `Group ${i + 1}`, ownerTaId: t.id, cover: was?.cover || null, rev: (was?.rev || 0) + 1, id: was?.id || newId('grp') };
        groups.set(t.id, g); await store.put('tagroups', g.id, g);
      }
      const goes = (s) => groups.get(d.to[s.login]).id;
      const moved = d.list.filter((s) => s.member?.groupId !== goes(s) || !s.member.active || (s.member.userId || null) !== s.userId);
      await inChunks(moved, async (s) => {
        const groupId = goes(s), from = s.member?.groupId || null;
        await saveMember(cid, s, { groupId, assignedAt: from === groupId ? s.member.assignedAt : at });
        if (from !== groupId) await event(req, 'assigned', { sisLoginId: s.login, groupId, from });
      });
      // Only after every member has moved, so nobody is left pointing at a group that is gone.
      const live = new Set([...groups.values()].map((g) => g.id)), gone = new Set(old.filter((g) => !live.has(g.id)).map((g) => g.id));
      if (gone.size) {
        await inChunks((await store.find('tamembers', { classId: cid })).filter((m) => gone.has(m.groupId)), (m) => store.put('tamembers', m.id, { ...m, groupId: null }));
        for (const id of gone) await store.del('tagroups', id);
      }
      await editClass(cid, (c) => { c.groupsState = { status: 'draft', seed: d.seed, at }; });
      await event(req, 'drawn', { seed: d.seed, quotas: d.quotas, n: d.list.length });
      return { groups: groups.size, students: d.list.length, moved: moved.length };
    });
    dropSnap(cid);
    res.json({ ok: true, ...out });
  });
  staffRoute('post', '/class/groups/fix', { action: 'fix groups', kind: 'class', ...faculty }, async (req, res) => {
    const cid = req.user.classId, fixed = req.body?.fixed !== false;
    await locked(cid, async () => {
      await editClass(cid, (c) => { if (!c.groupsState) throw bad('Save the groups first.'); c.groupsState = { ...c.groupsState, status: fixed ? 'fixed' : 'draft' }; });
      await event(req, fixed ? 'fixed' : 'unlocked');
    });
    res.json({ ok: true, state: fixed ? 'fixed' : 'draft' });
  });
  /** Turns group access on or off, with any other settings sent along (called by POST /class/features). On: a TA sees
   *  their group and nobody else, so the groups must be fixed, each with a TA, and hold every enrolled student. */
  ctx.switchGroups = async (req, next) => {
    const cid = req.user.classId, on = next.groups === true, tas = await tasOf(cid);
    const no = (msg) => new HttpError(409, 'groups_not_ready', msg);
    const c = await locked(cid, async () => {
      if (on) {
        const [groups, list, cls] = await Promise.all([groupsOf(cid), people(cid), store.get('classes', cid)]);
        if (!groups.length || cls.groupsState?.status !== 'fixed') throw no('TA groups are not ready. Draw them and fix them on the Canvas roster and TA groups page first.');
        const none = groups.find((g) => !tas.some((t) => t.id === g.ownerTaId && !t.disabled));
        if (none) throw no(`${none.name} has no TA. Choose one on the Canvas roster and TA groups page first.`);
        const ids = new Set(groups.map((g) => g.id)), out = list.filter((s) => s.on && !(s.member?.active && ids.has(s.member.groupId))).length;
        if (out) throw no(`${out} ${out === 1 ? 'student is' : 'students are'} not in a TA group yet. Place everyone on the Canvas roster and TA groups page first.`);
        // Someone who dropped is still matched: their account belongs to a roster row, and no TA is meant to see it.
        const accounts = new Set(list.map((s) => s.userId)), loose = (await store.find('users', { classId: cid })).filter((u) => u.role === 'student' && !u.disabled && !accounts.has(u.id)).length;
        if (loose) throw no(`${loose} student ${loose === 1 ? 'account is' : 'accounts are'} not matched to the roster, so no TA would see ${loose === 1 ? 'it' : 'them'}. Match ${loose === 1 ? 'it' : 'them'}, or free the email if it belongs to someone else.`);
      }
      const x = await editClass(cid, (k) => { k.features = { ...k.features, ...next }; });
      await event(req, on ? 'access on' : 'access off');
      return x;
    });
    if (on) {
      // Reset links TAs made before would still let them sign in as a student.
      const ids = new Set(tas.map((t) => t.id));
      for (const t of await store.find('tokens', { classId: cid })) if (t.kind === 'reset' && ids.has(t.by) && !t.used) await store.del('tokens', t.id);
    }
    return c;
  };

  // ---------- one group ----------
  const groupIn = async (req, id) => { const g = await store.get('tagroups', str(id, 40)); if (!g || g.classId !== req.user.classId) throw new HttpError(404, 'not_found', 'No such group.'); return g; };
  const taIn = async (req, id) => { const t = await store.get('users', str(id, 40)); if (!t || t.classId !== req.user.classId || t.role !== 'ta' || t.disabled) throw bad('Choose a TA from your class.'); return t; };
  staffRoute('get', '/class/groups/:id', { action: 'group members', ...faculty }, async (req, res) => {
    const g = await groupIn(req, req.params.id);
    const mine = (await people(g.classId)).filter((s) => s.member?.groupId === g.id).sort((a, b) => a.name.localeCompare(b.name));
    res.json({ id: g.id, name: g.name, members: mine.map((s) => ({ login: s.login, name: s.name, section: s.section, comfort: s.comfort, active: !!s.member.active && s.on, joined: !!s.userId })) });
  });
  staffRoute('post', '/class/groups/move', { action: 'move student', ...faculty }, async (req, res) => {
    const cid = req.user.classId, login = str(req.body?.login, 100).toLowerCase();
    await locked(cid, async () => {
      const g = await groupIn(req, req.body?.groupId), s = (await people(cid)).find((x) => x.login === login);
      if (!s) throw new HttpError(404, 'not_found', 'No such student on the roster.');
      const from = s.member?.groupId || null;
      if (from === g.id) return;
      await saveMember(cid, s, { groupId: g.id, assignedAt: nowIso() });
      await event(req, 'moved', { sisLoginId: login, groupId: g.id, from });
      const was = from && await store.get('tagroups', from); if (was) await bump(was);
      await bump(g);
      await ctx.moveContactRow?.(req.cls, login, from, g.id);
    });
    dropSnap(cid);
    res.json({ ok: true });
  });
  // Another TA gets a group for some days. It ends by itself: scope.js checks the dates on every request.
  staffRoute('post', '/class/groups/:id/cover', { action: 'cover', kind: 'class', ...faculty }, async (req, res) => {
    const g = await locked(req.user.classId, async () => {
      const x = await groupIn(req, req.params.id);
      if (req.body?.end === true) { x.cover = null; await bump(x); await event(req, 'cover ended', { groupId: x.id }); return x; }
      const t = await taIn(req, req.body?.taId), { from, until } = req.body || {};
      if (t.id === x.ownerTaId) throw bad(`${t.name} already has this group.`);
      if (!isDay(from) || !isDay(until)) throw bad('Choose a first and a last day.');
      if (until < from) throw bad('The last day is before the first day.');
      if (until < today()) throw bad('The last day is in the past.');
      x.cover = { taId: t.id, from, until, by: req.user.id }; await bump(x);
      await event(req, 'cover', { groupId: x.id, taId: t.id, from, until });
      return x;
    });
    dropSnap(g.classId);
    res.json({ ok: true, cover: g.cover });
  });
  staffRoute('post', '/class/groups/:id/owner', { action: 'reassign group', kind: 'class', ...faculty }, async (req, res) => {
    const g = await locked(req.user.classId, async () => {
      const x = await groupIn(req, req.params.id), t = await taIn(req, req.body?.taId), from = x.ownerTaId;
      if (from === t.id) return x;
      x.ownerTaId = t.id; if (x.cover?.taId === t.id) x.cover = null;
      await bump(x); await event(req, 'reassigned', { groupId: x.id, taId: t.id, fromTaId: from || null });
      return x;
    });
    dropSnap(g.classId);
    res.json({ ok: true });
  });
  staffRoute('post', '/class/staff/:id/training', { action: 'training date', kind: 'class', ...faculty }, async (req, res) => {
    const t = await taIn(req, req.params.id), date = req.body?.date || null;
    if (date && !isDay(date)) throw bad('Enter the date of the training.');
    if (date && date > today()) throw bad('That date is in the future.');
    await editUser(t.id, (u) => { u.ferpaTrainedAt = date; });
    await event(req, 'training date', { taId: t.id, date });
    res.json({ ok: true });
  });

  // ---------- used by roster.js ----------
  /** Makes the groups follow the roster: late students get a place, dropped ones become inactive, returning ones come
   *  back to the group they had, and new accounts are tied to their place. Safe to run again. */
  ctx.syncGroups = (req) => locked(req.user.classId, async () => {
    const cid = req.user.classId, [list, groups] = await Promise.all([people(cid), groupsOf(cid)]);
    const ids = groups.map((g) => g.id), touched = new Set(), done = { placed: 0, inactive: 0, back: 0 };
    const live = list.filter((s) => s.on && s.member?.active && ids.includes(s.member.groupId)).map((s) => ({ groupId: s.member.groupId, section: s.section, comfort: s.comfort }));
    for (const s of list) {
      const m = s.member, has = !!m && ids.includes(m.groupId), sameUser = !m || (m.userId || null) === s.userId;
      if (!s.on) {
        if (!m?.active) continue;
        await saveMember(cid, s, {});
        if (has) { await event(req, 'inactive', { sisLoginId: s.login, groupId: m.groupId }); touched.add(m.groupId); done.inactive += 1; }
      } else if (has && m.active) {
        if (!sameUser) await saveMember(cid, s, {});
      } else if (!ids.length) {
        if (m && (!m.active || !sameUser)) await saveMember(cid, s, {});
      } else {
        const groupId = has ? m.groupId : placeLate(s, ids, live);
        await saveMember(cid, s, { groupId, ...(has ? {} : { assignedAt: nowIso() }) });
        live.push({ groupId, section: s.section, comfort: s.comfort }); touched.add(groupId);
        done[has ? 'back' : 'placed'] += 1;
        await event(req, has ? 'active' : 'late', { sisLoginId: s.login, groupId });
      }
    }
    for (const g of groups) if (touched.has(g.id)) await bump(g);
    dropSnap(cid);
    return done;
  });
  /** Ties an account to its place in a group. */
  ctx.linkMember = (cid, login, userId) => locked(cid, async () => { const id = `${cid}:${login}`, m = await store.get('tamembers', id); if (m) await store.put('tamembers', id, { ...m, userId }); });
  /** Removes a student's place, or only the account and comfort level when they stay enrolled. */
  ctx.dropMember = (cid, login, stays = false) => locked(cid, async () => { const id = `${cid}:${login}`, m = await store.get('tamembers', id); if (!m) return; if (stays) await store.put('tamembers', id, { ...m, userId: null, comfort: null }); else await store.del('tamembers', id); });
  /** Comfort levels from the week 1 quiz: a Map of login -> 1, 2 or 3. */
  ctx.setComfort = (cid, levels) => locked(cid, async () => { await inChunks((await people(cid)).filter((s) => levels.has(s.login) && levels.get(s.login) !== s.comfort), (s) => saveMember(cid, s, { comfort: levels.get(s.login) })); });
}
