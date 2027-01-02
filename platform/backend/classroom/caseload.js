// The weekly contact list: up to contactSize students in each TA group who may need a hand, with the reasons in
// plain words. Fixed rules decide, in the order of RULES below. No AI, no score, no prediction and no label: a row
// says only what did or did not happen. The Studio sends nothing; TAs write to students themselves and record it.
//
// One list per group and week, saved the first time anyone needs it, so it doesn't change under a TA during the week.
// Only a missing work file that comes in later adds to it (addMissing).
// A list also remembers who qualified but didn't fit ("waiting"): after three weeks of that they go first.
//
// contactlists  {groupId}:w{n}  { groupId, week, at, list: [{ sisLoginId, userId, reasons, order, added, removed, snoozeUntil }], waiting: [{ sisLoginId, userId }] }
// markdone      {groupId}:w{n}  { groupId, week, by, at }: a TA said this group's work for the week is marked in Canvas
// contacts      id              { sisLoginId, userId, groupId, taId, week, contactedAt, how, repliedAt, outcome, note, originalNote, withdrawn: { by, at } }
// Both keep updatedBy, updatedAt and changes: [{ field, from, by, at }], written by change() below.

import { settingsOf } from './settings.js';
import { sha256 } from './security.js';
import { dayStart, isDay, trained, coverActive } from './scope.js';
import { breakDay } from './calendar.js';

const S = settingsOf, DAY = 86400_000, MOVES = ['judge', 'design', 'say', 'stretch'];
export const HOW = ['Canvas message', 'Email', 'In person', 'Office hours'];
export const OUTCOMES = ['No reply yet', 'Back on track', 'Has a plan', 'Coming to office hours', 'Passed to the instructor', 'No help needed'];
export const REMOVE_REASONS = ['Already in touch', 'Not needed', 'Wrong information', 'Instructor is handling it'];
export const MIN_TIMES = 3, QUIET_DAYS = 10, WAIT_WEEKS = 3, RECENT_DAYS = 14, FRESH_MS = DAY;
/** The order that ranks the list. Someone who asked for their TA was promised a place, so they come first. */
export const RULES = ['asked', 'noaccount', 'twoweeks', 'quiet', 'drop', 'canvas', 'firsttry', 'lasthours'];
/** First tries: over the last two weeks, at least this many, and fewer than this share right. */
export const TRIES_MIN = 8, TRIES_SHARE = 0.4;
/** Work first opened this close to the deadline. */
export const LAST_HOURS = 6;
/** For a row that was made from an older file, when the newest one no longer names the student. */
const NOT_NOW = 'Had missing work in Canvas before. The newest file shows none';


const isDone = (v) => v === true || (typeof v === 'number' && v > 0) || (typeof v === 'string' && !!v) || v?.done === true;
/** One week of a progress record: { n: moves done, finished, credited }. Work finished late earns no credit but is
 *  finished, and a week the instructor credited by hand counts as finished too. */
export const weekFrom = (p) => { const n = MOVES.filter((m) => isDone(p?.[m])).length, credited = p?.credited === true; return { n, finished: credited || n === MOVES.length, credited }; };
const lastOf = (weeks) => Object.values(weeks || {}).flatMap((w) => [w.startedAt, w.at, ...MOVES.map((m) => w[m]?.at)]).filter((t) => typeof t === 'string').sort().pop() || null;
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

/**
 * Why a student is on the list, in rule order: [{ code, text }]. Pure.
 * s: { userId, since (the week the account was made), weeks: { [w]: { n, finished } } or null when there is no practice
 *      record, lastActive (ms), missing (titles from Canvas), asked (a week or null) }. With marking on the server a week
 *      also has answered and right (first tries) and startedAt (ms).
 * due: last week's deadline in ms, or null.
 */
export function reasonsFor(s, { week, firstWeek = 1, now, due = null }) {
  const out = [], add = (code, text) => out.push({ code, text });
  if (s.asked) add('asked', `Asked their TA to contact them in week ${s.asked}`);
  if (!s.userId) add('noaccount', 'Has not set up a Studio account yet');
  const w1 = week - 1, w2 = week - 2, at = (w) => s.weeks?.[w] || { n: 0, finished: false }, ran = (w) => !!s.userId && !!s.weeks && w >= firstWeek && w >= (s.since || 1);
  const two = ran(w2) && !at(w1).finished && !at(w2).finished;
  if (two) add('twoweeks', `Did not finish the weekly steps in weeks ${w2} and ${w1}`);
  if (s.userId && Number.isFinite(s.lastActive)) { const days = Math.floor((now - s.lastActive) / DAY); if (days >= QUIET_DAYS) add('quiet', `No activity in the Studio for ${days} days`); }
  // A drop is against their own earlier weeks: at least two steps fewer than the average of the two weeks before.
  if (!two && ran(week - 3)) { const before = (at(w2).n + at(week - 3).n) / 2; if (before - at(w1).n >= 2) add('drop', `Finished ${plural(at(w1).n, 'step')} in week ${w1}, after ${at(week - 3).n} and ${at(w2).n} in the two weeks before`); }
  if (s.missing?.length) add('canvas', `${plural(s.missing.length, 'assignment')} missing in Canvas: ${s.missing.slice(0, 3).join(', ')}${s.missing.length > 3 ? ' and more' : ''}`);
  const tried = [w2, w1].filter((w) => ran(w) && at(w).answered), sum = (k) => tried.reduce((n, w) => n + at(w)[k], 0), answered = sum('answered'), right = sum('right');
  if (answered >= TRIES_MIN && right < answered * TRIES_SHARE) add('firsttry', `Got ${right} of ${answered} questions right on the first try in week${tried.length > 1 ? 's' : ''} ${tried.join(' and ')}`);
  const before = ran(w1) && due !== null ? due - at(w1).startedAt : NaN;
  if (before >= 0 && before <= LAST_HOURS * 3600_000) add('lasthours', `Started week ${w1} in the last ${LAST_HOURS} hours before it was due`);
  return out;
}

/** Who goes on the list. Pure. students: [{ sisLoginId, userId, reasons, done, waited, recent, snoozed }]. */
export function pickList(students, size, seed = '') {
  const rank = (s) => RULES.indexOf(s.reasons[0].code), mix = (s) => sha256(seed + s.sisLoginId);
  const able = students.filter((s) => s.reasons.length && !s.snoozed).sort((a, b) =>
    (a.recent - b.recent) // contacted in the last two weeks: after everyone else
    || ((b.waited >= WAIT_WEEKS) - (a.waited >= WAIT_WEEKS)) || (a.waited >= WAIT_WEEKS ? b.waited - a.waited : 0)
    || rank(a) - rank(b) || b.reasons.length - a.reasons.length || a.done - b.done || mix(a).localeCompare(mix(b)));
  return { list: able.slice(0, size), waiting: able.slice(size).filter((s) => !s.recent) };
}

/** How many lists in a row a student qualified for without fitting. A week with no list at all doesn't count or reset. */
export function waitedOf(login, week, lists) {
  let n = 0;
  for (let w = week - 1; w >= 1; w--) {
    const docs = lists.filter((d) => d.week === w); if (!docs.length) continue;
    if (!docs.some((d) => (d.waiting || []).some((x) => x.sisLoginId === login))) break;
    n += 1;
  }
  return n;
}

export function register(api, ctx) {
  const { store, clock, HttpError, bad, str, newId, withLock, staffRoute, weekOf, courseTz, notes, logger, env } = ctx;
  const nowIso = () => new Date(clock()).toISOString();
  const today = () => new Date(clock()).toLocaleDateString('en-CA', { timeZone: courseTz });
  const week = (cls) => weekOf(cls, new Date(clock()));
  const locked = (cid, fn) => withLock('contacts:' + cid, fn);
  const byLogin = (list) => { const m = new Map(); for (const c of list) (m.get(c.sisLoginId) || m.set(c.sisLoginId, []).get(c.sisLoginId)).push(c); return m; };
  const ready = (cls) => {
    const s = S(cls);
    if (!s.groups) return { on: false };
    const w = week(cls);
    // Before the first day every week is "week 1". A list made then would be frozen while students are still signing up.
    const started = !isDay(cls.termStart) || clock() >= dayStart(cls.termStart, courseTz);
    return { on: true, week: w, firstWeek: s.firstWeek, open: started && w >= s.firstWeek };
  };

  /** Everything the lists need, read once for the whole class however many students or groups there are. */
  async function read(cid) {
    const [groups, members, roster, users, contacts, lists] = await Promise.all(['tagroups', 'tamembers', 'roster', 'users', 'contacts', 'contactlists'].map((c) => store.find(c, { classId: cid })));
    const names = new Map(roster.map((r) => [r.sisLoginId, r])), accounts = new Map(users.map((u) => [u.id, u]));
    const people = members.filter((m) => m.active && m.groupId).map((m) => {
      const login = m.id.slice(cid.length + 1), u = accounts.get(m.userId) || null, r = names.get(login);
      return { sisLoginId: login, userId: u?.id || null, groupId: m.groupId, name: u?.name || r?.name || login, section: u?.section || r?.section || null, email: u?.email || null, user: u };
    });
    groups.sort((a, b) => String(a.name).localeCompare(String(b.name), 'en', { numeric: true }));
    return { groups, people, accounts, contacts: contacts.sort((a, b) => String(b.contactedAt).localeCompare(String(a.contactedAt))), lists };
  }
  /** Finished moves per student and week: userId -> { at, weeks: { [w]: { n, finished, credited } } }, or null when the class has none yet. */
  async function practice(cls) {
    if (S(cls).serverMarking) {
      const all = await store.find('progress', { classId: cls.id });
      return all.length ? new Map(all.map((p) => [p.userId || p.id, { at: lastOf(p.weeks), weeks: Object.fromEntries(Object.entries(p.weeks || {}).map(([w, v]) => [w, { ...weekFrom(v), answered: v.answered || 0, right: v.right || 0, startedAt: Date.parse(v.startedAt) }])) }])) : null;
    }
    const all = await store.find('stats', { classId: cls.id });
    return all.length ? new Map(all.map((s) => [s.userId || s.id, { at: s.lastTs || null, weeks: Object.fromEntries(Object.entries(s.weeks || {}).map(([w, v]) => { const n = Math.min(4, (v || []).length); return [w, { n, finished: n >= 4, credited: n >= 4 }]; })) }])) : null;
  }

  /** Everyone in a group with the reasons that fit them this week. canvas: ctx.missingWork's answer, or null. */
  async function whoAndWhy(cls, d, w, canvas) {
    const cid = cls.id, now = clock(), due = w > 1 ? ctx.dueAt(cls, w - 1) : null, { firstWeek } = S(cls), [done, pulse] = await Promise.all([practice(cls), store.find('pulse', { classId: cid })]);
    const asked = new Map(); for (const p of pulse) if (p.help === true && p.week >= w - 1) asked.set(p.userId, Math.max(p.week, asked.get(p.userId) || 0));
    const missing = new Map(); for (const r of canvas?.rows || []) for (const k of [r.userId, r.sisLoginId]) if (k) (missing.get(k) || missing.set(k, []).get(k)).push(String(r.title || `Week ${r.week}`));
    const said = byLogin(d.contacts.filter((c) => !c.withdrawn)), snooze = new Map();
    for (const l of d.lists) for (const r of l.list) if (r.snoozeUntil > (snooze.get(r.sisLoginId) || '')) snooze.set(r.sisLoginId, r.snoozeUntil);
    const day = today(), b = cls.breakStart ? breakDay(cls) : null;
    // The week with no classes is not silence, so those days are left out of the count.
    const away = (t) => (b === null ? 0 : Math.max(0, Math.min(now, b + 7 * DAY) - Math.max(t, b)));
    return d.people.filter((p) => !p.user?.disabled).map((p) => {
      const rec = done?.get(p.userId), last = [rec?.at, p.user?.lastSeen, p.user?.createdAt].filter(Boolean).map((t) => (typeof t === 'number' ? t : Date.parse(t))).filter(Number.isFinite);
      const s = { userId: p.userId, since: p.user ? weekOf(cls, new Date(p.user.createdAt || 0)) : 1, weeks: done ? rec?.weeks || {} : null, lastActive: last.length ? Math.max(...last) + away(Math.max(...last)) : NaN, missing: missing.get(p.userId) || missing.get(p.sisLoginId) || [], asked: asked.get(p.userId) || null };
      const talk = said.get(p.sisLoginId)?.[0];
      return { ...p, reasons: reasonsFor(s, { week: w, firstWeek, now, due }), done: (s.weeks?.[w - 1]?.n || 0) + (s.weeks?.[w - 2]?.n || 0), waited: waitedOf(p.sisLoginId, w, d.lists), recent: !!talk && now - Date.parse(talk.contactedAt) < RECENT_DAYS * DAY, snoozed: snooze.get(p.sisLoginId) > day };
    });
  }
  /**
   * New missing work, after this week's lists were made: each row gets the newest Canvas reason, and students who qualify
   * because of it are added while there is room (contactSize), or wait. No row is taken away or moved, and contacts, snoozes
   * and removals stay. Returns { added, updated }. Does nothing when this week has no lists yet: they will read the file.
   */
  ctx.addMissing = async (cls) => {
    const st = ready(cls), out = { added: 0, updated: 0 };
    if (!st.on || !st.open) return out;
    return locked(cls.id, async () => {
      const d = await read(cls.id), docs = d.lists.filter((l) => l.week === st.week && d.groups.some((g) => g.id === l.groupId));
      if (!docs.length) return out;
      const all = await whoAndWhy(cls, d, st.week, await ctx.missingWork(cls.id)), who = new Map(all.map((p) => [p.sisLoginId, p])), of = (p) => p?.reasons.find((r) => r.code === 'canvas');
      for (const doc of docs) {
        const was = JSON.stringify([doc.list, doc.waiting]), listed = new Set(doc.list.map((r) => r.sisLoginId));
        for (const r of doc.list) {
          const now = of(who.get(r.sisLoginId)) || (who.has(r.sisLoginId) && r.reasons.some((x) => x.code === 'canvas') ? { code: 'canvas', text: NOT_NOW } : null), before = JSON.stringify(r.reasons);
          if (now) r.reasons = [...r.reasons.filter((x) => x.code !== 'canvas'), now].sort((a, b) => RULES.indexOf(a.code) - RULES.indexOf(b.code));
          if (JSON.stringify(r.reasons) !== before) out.updated += 1;
        }
        const wait = new Set((doc.waiting || []).map((x) => x.sisLoginId)), room = Math.max(0, S(cls).contactSize - doc.list.filter((r) => !r.added).length);
        const { list, waiting } = pickList(all.filter((p) => p.groupId === doc.groupId && of(p) && !listed.has(p.sisLoginId) && !wait.has(p.sisLoginId)), room, doc.id);
        for (const s of list) doc.list.push({ sisLoginId: s.sisLoginId, userId: s.userId, reasons: s.reasons, order: doc.list.length + 1 });
        out.added += list.length;
        doc.waiting = [...(doc.waiting || []), ...waiting.map(({ sisLoginId, userId }) => ({ sisLoginId, userId }))];
        if (JSON.stringify([doc.list, doc.waiting]) !== was) await store.put('contactlists', doc.id, doc);
      }
      return out;
    });
  };

  /** Makes this week's lists for every group that has none yet. Returns the class data with the lists in it. */
  async function build(cls) {
    const w = week(cls), cid = cls.id, { contactSize } = S(cls);
    const have = (d) => d.groups.every((g) => d.lists.some((l) => l.id === `${g.id}:w${w}`));
    const first = await read(cid);
    if (have(first)) return first;
    return locked(cid, async () => {
      const d = await read(cid);
      if (have(d)) return d;
      const all = await whoAndWhy(cls, d, w, ctx.missingWork ? await ctx.missingWork(cid) : null);
      for (const g of d.groups) {
        const id = `${g.id}:w${w}`; if (d.lists.some((l) => l.id === id)) continue;
        const { list, waiting } = pickList(all.filter((p) => p.groupId === g.id), contactSize, id);
        const doc = { id, classId: cid, groupId: g.id, week: w, at: nowIso(), list: list.map((s, i) => ({ sisLoginId: s.sisLoginId, userId: s.userId, reasons: s.reasons, order: i + 1 })), waiting: waiting.map(({ sisLoginId, userId }) => ({ sisLoginId, userId })) };
        await store.put('contactlists', id, doc); d.lists.push(doc);
      }
      return d;
    });
  }

  /** A student who changes groups takes this week's place on the list (or their wait) along, so the new TA sees why. */
  ctx.moveContactRow = async (cls, login, from, to) => {
    const st = ready(cls); if (!st.on || !st.open || !from || from === to) return;
    await locked(cls.id, async () => {
      const [a, b] = await Promise.all([from, to].map((g) => store.get('contactlists', `${g}:w${st.week}`)));
      if (!a || !b) return;
      const row = a.list.find((r) => r.sisLoginId === login), wait = (a.waiting || []).find((r) => r.sisLoginId === login);
      const there = b.list.some((r) => r.sisLoginId === login) || (b.waiting || []).some((r) => r.sisLoginId === login);
      if (row && !there) b.list.push({ ...row, order: b.list.length + 1 }); else if (wait && !there) (b.waiting ??= []).push(wait); else return;
      a.list = a.list.filter((r) => r.sisLoginId !== login); a.waiting = (a.waiting || []).filter((r) => r.sisLoginId !== login);
      await store.put('contactlists', b.id, b); await store.put('contactlists', a.id, a); // the new place first, so a failure never loses it
    });
  };

  // ---------- who may change what ----------
  /** The note and how the contact was made are the author's words. Only they or faculty may change or delete them. */
  const theirs = (c, user) => c.taId === user.id || user.role === 'faculty';
  const authorOnly = (c, user, message) => { if (!theirs(c, user)) throw new HttpError(403, 'forbidden', message); };
  /** The one way to change a saved contact or list row: keeps who, when and what was there before. */
  function change(rec, user, values) {
    const at = nowIso();
    for (const [field, to] of Object.entries(values)) {
      const from = rec[field] ?? null;
      if (JSON.stringify(from) === JSON.stringify(to ?? null)) continue;
      rec.changes = [...(rec.changes || []), { field, from, by: user.id, at }].slice(-50);
      rec[field] = to ?? null; rec.updatedBy = user.id; rec.updatedAt = at;
    }
  }
  const editsOf = (rec, d, not) => (rec.changes || []).filter((x) => x.by !== not && x.field !== 'withdrawn').map((x) => ({ field: x.field, from: x.from, at: x.at, by: d.accounts.get(x.by)?.name || 'Former staff' }));

  const pub = (c, d, me) => ({ id: c.id, week: c.week, at: c.contactedAt, how: c.how, by: d.accounts.get(c.taId)?.name || 'Former staff', repliedAt: c.repliedAt || null, outcome: c.outcome || null, note: c.note || '', originalNote: c.originalNote ?? null, edits: editsOf(c, d, c.taId), mine: c.taId === me,
    ...(c.withdrawn ? { withdrawn: { by: d.accounts.get(c.withdrawn.by)?.name || 'Former staff', at: c.withdrawn.at } } : {}) });
  const domain = String(env.STUDENT_EMAIL_DOMAIN || 'usf.edu').trim().toLowerCase().replace(/^@/, '');
  /** This week in one group, in counts. */
  function countsOf(d, g, w) {
    const mine = d.people.filter((p) => p.groupId === g.id), here = new Set(mine.map((p) => p.sisLoginId));
    const rows = (d.lists.find((l) => l.id === `${g.id}:w${w}`)?.list || []).filter((r) => here.has(r.sisLoginId) && !r.removed);
    const talks = d.contacts.filter((c) => c.week === w && !c.withdrawn && here.has(c.sisLoginId));
    return { students: mine.length, listed: rows.length, contacted: new Set(talks.map((c) => c.sisLoginId)).size, replied: new Set(talks.filter((c) => c.repliedAt).map((c) => c.sisLoginId)).size };
  }

  // ---------- how long things take ----------
  /** The middle value in days, one decimal, or null for fewer than three: one slow week is not a pattern. */
  const middle = (ms) => { if (ms.length < MIN_TIMES) return null; const l = [...ms].sort((a, b) => a - b), m = l.length >> 1; return Math.round((l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2) / (DAY / 10)) / 10; };
  /** For each group: how soon a student who asked for contact was contacted, and how soon weekly work was marked. */
  async function times(cls, d) {
    const cid = cls.id, canvas = S(cls).gradebook === 'canvas', now = clock();
    const [pulse, marked, subs] = await Promise.all([store.find('pulse', { classId: cid }), canvas ? store.find('markdone', { classId: cid }) : [], canvas ? [] : store.find('subs', { classId: cid })]);
    const place = new Map(d.people.filter((p) => p.userId).map((p) => [p.userId, p])), said = byLogin(d.contacts.filter((c) => !c.withdrawn));
    const closed = canvas ? Array.from({ length: 14 }, (_, i) => ctx.dueAt(cls, i + 1)).map((due, i) => ({ week: i + 1, due })).filter((x) => x.due !== null && x.due < now) : [];
    return new Map(d.groups.map((g) => {
      const asked = pulse.filter((p) => p.help === true && place.get(p.userId)?.groupId === g.id).map((p) => {
        const at = Date.parse(p.at), first = Math.min(...(said.get(place.get(p.userId).sisLoginId) || []).map((c) => Date.parse(c.contactedAt)).filter((t) => t >= at));
        return Number.isFinite(first) ? first - at : null;
      });
      const answered = asked.filter((x) => x !== null), done = marked.filter((m) => m.groupId === g.id && closed.some((x) => x.week === m.week));
      const took = canvas ? done.map((m) => Math.max(0, Date.parse(m.at) - closed.find((x) => x.week === m.week).due))
        : subs.filter((s) => place.get(s.userId)?.groupId === g.id && s.reviewedAt && s.submittedAt && s.reviewedAt >= s.submittedAt).map((s) => Date.parse(s.reviewedAt) - Date.parse(s.submittedAt));
      return [g.id, { asked: asked.length, waiting: asked.length - answered.length, replyDays: middle(answered), markDays: middle(took), ...(canvas ? { marked: done.length, toMark: closed.length } : { marked: took.length }) }];
    }));
  }
  /** Canvas grading only: the closed weeks, and when this group's marking was ticked off. */
  async function marking(cls, groupId) {
    if (S(cls).gradebook !== 'canvas') return null;
    const done = new Map((await store.find('markdone', { classId: cls.id })).filter((m) => m.groupId === groupId).map((m) => [m.week, m.at])), now = clock();
    return Array.from({ length: 14 }, (_, i) => i + 1).filter((w) => { const due = ctx.dueAt(cls, w); return due !== null && due < now; }).map((w) => ({ week: w, at: done.get(w) || null }));
  }

  // ---------- the list ----------
  const asksFor = (req) => (typeof req.query.group === 'string' ? req.query.group.slice(0, 40) : '');
  staffRoute('get', '/class/contacts', { action: 'contact list', deny: (req) => (asksFor(req) && !req.scope.all && !req.scope.groupIds.includes(asksFor(req)) ? new HttpError(404, 'not_found', 'No such group.') : null) }, async (req, res) => {
    const st = ready(req.cls);
    if (!st.on || !st.open) return res.json(st);
    const d = await build(req.cls), groups = d.groups.filter((g) => req.scope.all || req.scope.groupIds.includes(g.id));
    const pick = { ...st, how: HOW, outcomes: OUTCOMES, removeReasons: REMOVE_REASONS, size: S(req.cls).contactSize, groups: groups.map((g) => ({ id: g.id, name: g.name, ta: d.accounts.get(g.ownerTaId)?.name || null })) };
    const g = asksFor(req) ? groups.find((x) => x.id === asksFor(req)) : groups[0];
    if (!g) { if (asksFor(req)) throw new HttpError(404, 'not_found', 'No such group.'); return res.json({ ...pick, group: null, list: [], others: [] }); }
    const mine = new Map(d.people.filter((p) => p.groupId === g.id).map((p) => [p.sisLoginId, p])), said = byLogin(d.contacts), talks = (r) => said.get(r.sisLoginId) || [], day = today();
    const doc = d.lists.find((l) => l.id === `${g.id}:w${st.week}`), rows = (doc?.list || []).filter((r) => mine.has(r.sisLoginId)); // someone who moved away is their new TA's
    res.json({
      ...pick, group: g.id, marking: await marking(req.cls, g.id), at: doc?.at || null, counts: countsOf(d, g, st.week),
      list: rows.map((r) => {
        const p = mine.get(r.sisLoginId);
        return { login: r.sisLoginId, userId: p.userId, name: p.name, section: p.section, email: p.email || (r.sisLoginId.includes('@') ? r.sisLoginId : `${r.sisLoginId}@${domain}`), code: r.reasons[0]?.code || null, reasons: r.reasons.map((x) => x.text), added: r.added ? d.accounts.get(r.added)?.name || 'Staff' : null,
          removed: r.removed || null, snoozeUntil: r.snoozeUntil > day ? r.snoozeUntil : null, edits: editsOf(r, d), contacts: talks(r).filter((c) => !c.withdrawn).slice(0, 5).map((c) => pub(c, d, req.user.id)),
          withdrawn: talks(r).filter((c) => c.withdrawn && theirs(c, req.user)).slice(0, 5).map((c) => pub(c, d, req.user.id)) };
      }),
      others: [...mine.values()].filter((p) => !rows.some((r) => r.sisLoginId === p.sisLoginId)).map((p) => ({ login: p.sisLoginId, name: p.name })).sort((a, b) => a.name.localeCompare(b.name)),
    });
  });

  // A TA says when their group's weekly work is marked in Canvas. The Studio can't see Canvas, so this is the only record of it.
  const groupIn = (req) => (typeof req.body?.group === 'string' ? req.body.group.slice(0, 40) : '');
  staffRoute('post', '/class/contacts/marked', { action: 'record marking done', deny: (req) => (req.scope.all || req.scope.groupIds.includes(groupIn(req)) ? null : new HttpError(404, 'not_found', 'No such group.')) }, async (req, res) => {
    const id = groupIn(req), g = id && await store.get('tagroups', id), { week: w, on } = req.body;
    if (!g || g.classId !== req.cls.id) throw new HttpError(404, 'not_found', 'No such group.');
    if (typeof on !== 'boolean' || !(await marking(req.cls, id))?.some((x) => x.week === w)) throw bad('Choose a week that has closed.');
    const key = `${id}:w${w}`;
    if (on) await store.create('markdone', key, { classId: req.cls.id, groupId: id, week: w, by: req.user.id, at: nowIso() }); // a second tick keeps the first time
    else await store.del('markdone', key);
    res.json({ ok: true, marking: await marking(req.cls, id) });
  });

  // ---------- what a TA records ----------
  // Whose row it is: the person holding that place in a group now. null (no such place) is refused as not found.
  const personOf = async (cid, login) => { const m = login ? await store.get('tamembers', `${cid}:${login}`) : null; return m?.active && m.groupId ? { login, userId: m.userId || null, groupId: m.groupId } : null; };
  const missing = 'No such student in your group.';
  const byBody = { missing, student: async (req) => (req.person = await personOf(req.user.classId, str(req.body?.login, 100).toLowerCase())) };
  const byContact = { missing, student: async (req) => {
    const c = await store.get('contacts', str(req.params.id, 40));
    req.contact = c;
    return (req.person = c && c.classId === req.user.classId && !(c.withdrawn && !theirs(c, req.user)) ? await personOf(c.classId, c.sisLoginId) : null);
  } };
  const need = (cls) => { const st = ready(cls); if (!st.on || !st.open) throw new HttpError(409, 'lists_off', st.on ? `Contact lists start in week ${st.firstWeek}.` : 'Contact lists need TA groups. Your instructor turns them on in Class settings.'); return st.week; };
  const noteOf = (v) => str(v, 280);

  staffRoute('post', '/class/contacts/log', { action: 'record contact', ...byBody }, async (req, res) => {
    const w = need(req.cls), how = str(req.body?.how, 40), { login, userId, groupId } = req.person;
    if (!HOW.includes(how)) throw bad('Choose how you contacted them.');
    const id = await locked(req.user.classId, async () => {
      // A second click, or a retry after a dropped connection, is the same contact.
      const same = (await store.find('contacts', { classId: req.user.classId })).find((c) => !c.withdrawn && c.sisLoginId === login && c.taId === req.user.id && c.how === how && clock() - Date.parse(c.contactedAt) < 10 * 60_000);
      if (same) return same.id;
      const c = { id: newId('con'), classId: req.user.classId, userId, sisLoginId: login, groupId, taId: req.user.id, week: w, contactedAt: nowIso(), how, repliedAt: null, outcome: null, note: noteOf(req.body?.note) };
      await store.put('contacts', c.id, c); return c.id;
    });
    res.status(201).json({ ok: true, id });
  });
  // The author never changes, so asking before the lock is enough. The handlers ask again inside it.
  const NOT_YOURS = 'Only the person who wrote this can change it. Record your own contact to add a note.', NO_UNDO = 'Only the person who recorded this can undo it.';
  const rule = (message, asks = () => true) => (req) => (!asks(req.body || {}) || theirs(req.contact, req.user) ? null : new HttpError(403, 'forbidden', message));
  staffRoute('post', '/class/contacts/:id/update', { action: 'update contact', ...byContact, check: rule(NOT_YOURS, (b) => b.note !== undefined || b.how !== undefined) }, async (req, res) => {
    const b = req.body || {};
    if (b.outcome !== undefined && b.outcome !== '' && !OUTCOMES.includes(b.outcome)) throw bad('Choose an outcome from the list.');
    if (b.how !== undefined && !HOW.includes(b.how)) throw bad('Choose how you contacted them.');
    await locked(req.user.classId, async () => {
      const c = await store.get('contacts', req.params.id); if (!c) throw new HttpError(404, 'not_found', missing);
      const words = b.note !== undefined || b.how !== undefined, values = {};
      if (words) authorOnly(c, req.user, NOT_YOURS);
      if (c.withdrawn) throw new HttpError(409, 'withdrawn', 'This contact was withdrawn. Record a new one.');
      if (typeof b.replied === 'boolean') values.repliedAt = b.replied ? c.repliedAt || nowIso() : null;
      if (b.outcome !== undefined) values.outcome = b.outcome || null;
      if (b.how !== undefined) values.how = b.how;
      if (b.note !== undefined) {
        values.note = noteOf(b.note);
        if (c.taId !== req.user.id && values.note !== (c.note || '')) c.originalNote ??= c.note || '';
      }
      change(c, req.user, values);
      await store.put('contacts', c.id, c);
    });
    res.json({ ok: true });
  });
  staffRoute('post', '/class/contacts/:id/undo', { action: 'undo contact', ...byContact, check: rule(NO_UNDO) }, async (req, res) => {
    await locked(req.user.classId, async () => {
      const c = await store.get('contacts', req.params.id); if (!c) return;
      authorOnly(c, req.user, NO_UNDO);
      if (c.withdrawn) return;
      // A slip just made, that nobody else has touched, can go. Anything else is a record: it is kept, marked withdrawn.
      const slip = c.taId === req.user.id && clock() - Date.parse(c.contactedAt) < FRESH_MS && !(c.changes || []).some((x) => x.by !== c.taId);
      if (slip) return void await store.del('contacts', c.id);
      change(c, req.user, { withdrawn: { by: req.user.id, at: nowIso() } });
      await store.put('contacts', c.id, c);
    });
    res.json({ ok: true });
  });
  staffRoute('post', '/class/contacts/row', { action: 'change contact list', ...byBody }, async (req, res) => {
    const what = req.body?.do, { login, userId, groupId } = req.person, w = need(req.cls), day = today();
    if (!['add', 'remove', 'snooze', 'restore'].includes(what)) throw bad('Choose what to change.');
    const reason = str(req.body?.reason, 60), weeks = Number(req.body?.weeks);
    if (what === 'remove' && !REMOVE_REASONS.includes(reason)) throw bad('Choose why you are removing them.');
    if (what === 'snooze' && ![1, 2, 3, 4].includes(weeks)) throw bad('Snooze for 1 to 4 weeks.');
    await build(req.cls);
    await locked(req.user.classId, async () => {
      const doc = await store.get('contactlists', `${groupId}:w${w}`);
      if (!doc) throw new HttpError(409, 'no_list', 'This week has no list yet. Reload the page.');
      let r = doc.list.find((x) => x.sisLoginId === login);
      if (!r) {
        if (what !== 'add') throw new HttpError(404, 'not_found', 'This student is not on the list.');
        r = { sisLoginId: login, userId, reasons: [], order: doc.list.length + 1, added: req.user.id };
        doc.list.push(r); doc.waiting = (doc.waiting || []).filter((x) => x.sisLoginId !== login);
      }
      // Shared by whoever looks after the group, so any of them may change it.
      change(r, req.user, { removed: what === 'remove' ? { reason, at: nowIso() } : null, snoozeUntil: what === 'snooze' ? new Date(Date.parse(day + 'T12:00:00Z') + weeks * 7 * DAY).toISOString().slice(0, 10) : null });
      await store.put('contactlists', doc.id, doc);
      // Back on the list ends a snooze from an earlier week too, or they would vanish again next week.
      if (what === 'add' || what === 'restore') for (const l of await store.find('contactlists', { classId: req.user.classId })) {
        const old = l.id !== doc.id && l.list.find((x) => x.sisLoginId === login && x.snoozeUntil > day);
        if (old) { change(old, req.user, { snoozeUntil: null }); await store.put('contactlists', l.id, l); }
      }
    });
    res.json({ ok: true });
  });

  // ---------- the instructor's view: counts, in group order, never a ranking ----------
  staffRoute('get', '/class/contacts/overview', { action: 'contact overview', roles: ['faculty'] }, async (req, res) => {
    const st = ready(req.cls);
    if (!st.on || !st.open) return res.json(st);
    const d = await build(req.cls), [done, took] = await Promise.all([practice(req.cls), times(req.cls, d)]), min = S(req.cls).minCell, last = st.week - 1, shows = !!done && last >= st.firstWeek;
    res.json({
      ...st, gradebook: S(req.cls).gradebook, minCell: min, lastWeek: shows ? last : null,
      groups: d.groups.map((g) => {
        const c = countsOf(d, g, st.week), credited = shows ? d.people.filter((p) => p.groupId === g.id && done.get(p.userId)?.weeks[last]?.credited).length : null;
        const pct = (n, of) => (n === null || c.students < min || !of ? null : Math.round((100 * n) / of));
        return { id: g.id, name: g.name, ta: d.accounts.get(g.ownerTaId)?.name || null, ...c, credited, creditedPct: pct(credited, c.students), ...took.get(g.id) };
      }),
    });
  });

  // ---------- reminders, in the bell, once each per TA and week ----------
  /** Monday: the list is ready. Thursday: a quiet note if nothing is recorded. Runs with the hourly job; a server that
   *  was asleep catches up within the next two days. Returns how many notes it added. */
  ctx.contactReminders = async () => {
    const now = clock(), part = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: courseTz, weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
    const kind = Number(part.hour) < 8 ? null : ['Mon', 'Tue', 'Wed'].includes(part.weekday) ? 'contactlist' : ['Thu', 'Fri'].includes(part.weekday) ? 'contactnudge' : null;
    if (!kind) return 0;
    let sent = 0;
    for (const cls of await store.find('classes')) {
      try {
        const st = ready(cls);
        const end = ctx.dueAt(cls, 14); if (end !== null && now > end) continue; // the class is over
        if (!st.on || !st.open || !isDay(cls.termStart) || now < dayStart(cls.termStart, courseTz)) continue;
        const key = (u) => `${u.id}:${kind}:w${st.week}`, due = [];
        for (const u of (await store.find('users', { classId: cls.id })).filter((x) => x.role === 'ta' && !x.disabled && trained(x, now, courseTz))) if (!await store.get('nudgelog', key(u))) due.push(u);
        if (!due.length) continue;
        const d = await build(cls);
        for (const u of due) {
          const mine = d.groups.filter((g) => g.ownerTaId === u.id || (g.cover?.taId === u.id && coverActive(g.cover, now, courseTz)));
          const c = mine.map((g) => countsOf(d, g, st.week)), n = c.reduce((a, x) => a + x.listed, 0);
          if (!n || (kind === 'contactnudge' && c.some((x) => x.contacted))) continue;
          if (!await store.create('nudgelog', key(u), { userId: u.id, classId: cls.id, at: nowIso(), exp: now + 30 * DAY })) continue;
          if (await notes.event(u, kind === 'contactlist' ? 'staff' : 'reminders', kind, { week: st.week, n }, { view: 'contacts' })) sent += 1;
        }
      } catch (e) { logger.error('contact reminders', e?.message || e); }
    }
    return sent;
  };

  // ---------- deleting an account ----------
  /** Contacts are deleted and the person's rows leave every list. user: { id, classId, sisLoginId }. Safe to run again. */
  ctx.eraseContacts = (user) => locked(user.classId, async () => {
    const out = { contacts: 0, contactlists: 0 }, them = (r) => (!!user.id && r.userId === user.id) || (!!user.sisLoginId && r.sisLoginId === user.sisLoginId);
    for (const c of await store.find('contacts', { classId: user.classId })) if (them(c)) { await store.del('contacts', c.id); out.contacts += 1; }
    for (const d of await store.find('contactlists', { classId: user.classId })) {
      if (![...d.list, ...(d.waiting || [])].some(them)) continue;
      await store.put('contactlists', d.id, { ...d, list: d.list.filter((r) => !them(r)), waiting: (d.waiting || []).filter((r) => !them(r)) }); out.contactlists += 1;
    }
    return out;
  });
  const eraseContactList = (user) => ctx.eraseContacts(user); // the name shows in the log if it fails
  ctx.eraseHooks?.push(eraseContactList);
}
