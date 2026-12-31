// One access rule for staff: who may see which student, and a log of every look and change.
//
// scopeFor(user) says which students a person can see, from who is in their group (or section) now, never
// from the section saved on an old record. staffRoute() is the only way to add a staff route: it checks the
// role, the FERPA training date and the scope, writes the access log, and only then runs the handler. If the
// log can't be written, nothing is shown.
//
// The log (accesslog) is add only. A page that refreshes itself would add a row every 90 seconds, so list
// views share one row per 10 minutes: the row's id is made from who looked, at what, which groups, which
// version of the membership and how many students. The first look writes the row and nothing ever changes it.
// Looks after that add to a separate count (accessrepeats) with the time of the last one. If any part
// differs, it is a new row. Opening one student, changing anything and refused tries always get a row each,
// except that the same refused list view is also counted once per 10 minutes.
// The log holds random ids only, never a name, an email or a search word.

import { settingsOf } from './settings.js';
import { sha256, newId } from './security.js';
import { courseZone } from './courseTime.js';

export const LOG_WINDOW = 10 * 60_000;
const DAY = 86400000;

/** Midnight at the start of a calendar day ("2027-02-01") in a time zone, in milliseconds. */
export function dayStart(date, tz = 'America/New_York') {
  const utc = Date.parse(date + 'T00:00:00Z');
  const offset = (t) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t;
  };
  // Twice, because the offset at UTC midnight can differ from the one at local midnight on a clock-change day.
  return utc - offset(utc - offset(utc));
}
/** A real calendar day, written 2027-02-01. */
export const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
const nextDay = (d) => new Date(Date.parse(d + 'T12:00:00Z') + DAY).toISOString().slice(0, 10);

/** Is this cover running now? Dates cover whole days in the course time zone, the last day included. */
export function coverActive(cover, now, tz) {
  if (!cover?.taId) return false;
  const at = (v, end) => (typeof v === 'number' ? v : isDay(v) ? dayStart(end ? nextDay(v) : v, tz) : Date.parse(v));
  const from = at(cover.from, false), until = at(cover.until, true);
  return now >= from && now < until; // a missing or broken date is NaN, which is never in range
}

/** A TA's class-wide reach: chosen, or left over from before the choice existed. New classes never assume it. */
export const taAll = (u, cls) => u.role === 'ta' && (u.allSections === true || (!cls?.newRules && u.allSections === undefined && !(u.sections || []).length));
export const trained = (u, now, tz) => isDay(u.ferpaTrainedAt) && dayStart(u.ferpaTrainedAt, tz) <= now;

export function createScope({ api, store, clock, auth, HttpError, env = {}, logger = console, withLock }) {
  const tz = courseZone(env);
  const make = (o) => {
    const s = { all: false, userIds: new Set(), logins: new Set(), groupIds: [], groups: [], sections: o.all ? null : [], basis: 'none', ...o };
    /** True when this person may see that student. */
    s.has = (id) => s.all || s.userIds.has(id);
    return s;
  };

  /**
   * { all, userIds, logins, groupIds, basis } plus groups, sections and has(userId).
   * basis: class (everyone), sections, groups, self (a student), training (a TA with no training date), none.
   * When all is true the sets are empty: use has().
   */
  async function scopeFor(user, cls) {
    const out = await build(user, cls || (user.classId ? await store.get('classes', user.classId) : null));
    // The older helpers (inMySections, taSections) read this, so they can't be wider than the scope.
    Object.defineProperty(user, 'scope', { value: out, configurable: true, writable: true, enumerable: false });
    return out;
  }
  /** A TA in a class with groups needs a training date before anything opens. */
  const untrained = (user, cls) => user.role === 'ta' && settingsOf(cls).groups && !trained(user, clock(), tz);
  async function build(user, cls) {
    if (!cls) return make({});
    if (user.role === 'faculty') return make({ all: true, basis: 'class' });
    if (user.role !== 'ta') return make({ userIds: new Set([user.id]), basis: 'self' });
    if (settingsOf(cls).groups) {
      const now = clock();
      if (untrained(user, cls)) return make({ basis: 'training' });
      const groups = (await store.find('tagroups', { classId: cls.id }))
        .map((g) => ({ g, via: g.ownerTaId === user.id ? 'owner' : coverActive(g.cover, now, tz) && g.cover.taId === user.id ? 'cover' : null }))
        .filter((x) => x.via).sort((a, b) => (a.g.id < b.g.id ? -1 : 1));
      const userIds = new Set(), logins = new Set(), list = [];
      for (const { g, via } of groups) {
        const mine = (await store.find('tamembers', { classId: cls.id, groupId: g.id })).filter((m) => m.active);
        for (const m of mine) { logins.add(m.id.slice(cls.id.length + 1)); if (m.userId) userIds.add(m.userId); }
        list.push({ id: g.id, name: g.name, rev: g.rev || 0, via, n: mine.length, joined: mine.filter((m) => m.userId).length, until: via === 'cover' ? g.cover.until : null });
      }
      return make({ userIds, logins, groupIds: list.map((g) => g.id), groups: list, basis: 'groups' });
    }
    if (taAll(user, cls)) return make({ all: true, basis: 'class' });
    const sections = user.sections || [], userIds = new Set(), logins = new Set();
    for (const section of sections) {
      for (const u of await store.find('users', { classId: cls.id, section })) if (u.role === 'student') { userIds.add(u.id); if (u.sisLoginId) logins.add(u.sisLoginId); }
    }
    return make({ userIds, logins, sections, basis: 'sections' });
  }

  // How many students "everyone" is, for the log. Cleared with the staff snapshot.
  const sizes = new Map();
  async function sizeOf(scope, classId) {
    if (!scope.all) return scope.basis === 'groups' ? scope.logins.size : scope.userIds.size;
    const hit = sizes.get(classId);
    if (hit && Date.now() - hit.at < 60_000) return hit.n;
    const n = (await store.find('users', { classId })).filter((u) => u.role === 'student').length;
    sizes.set(classId, { at: Date.now(), n });
    return n;
  }

  /** Writes one log row, or adds to the count of an identical list view. Throws if it can't be written. */
  async function log(user, scope, entry) {
    const now = clock(), at = new Date(now).toISOString();
    const row = {
      classId: user.classId, at, staffId: user.id, role: user.role, basis: scope?.basis || null,
      groups: (scope?.groups || []).map((g) => ({ id: g.id, rev: g.rev, n: g.n, via: g.via })), sections: scope?.basis === 'sections' ? scope.sections : null, ...entry,
    };
    if (entry.kind === 'student' || (entry.method !== 'GET' && entry.allowed)) {
      if (!await store.create('accesslog', newId('acl'), row)) throw new Error('log id taken');
      return;
    }
    const { at: _at, ...same } = row;
    const id = 'aclv_' + sha256(JSON.stringify([Math.floor(now / LOG_WINDOW), same]));
    if (await store.create('accesslog', id, row)) return;
    await withLock('seen:' + id, async () => {
      const seen = await store.get('accessrepeats', id);
      await store.put('accessrepeats', id, { classId: row.classId, staffId: row.staffId, n: (seen?.n || 0) + 1, lastAt: at });
    });
  }
  const NO_LOG = () => new HttpError(503, 'no_log', 'The access log could not be saved, so nothing was opened. Try again in a minute.');
  async function mustLog(user, scope, entry) {
    try { await log(user, scope, entry); } catch (e) { logger.error('access log', e?.message || e); throw NO_LOG(); }
  }

  const DENY = {
    role: () => new HttpError(403, 'forbidden', 'You do not have access to that.'),
    training: () => new HttpError(403, 'training', 'Your instructor has not recorded your FERPA training date yet. Ask them to add it.'),
  };

  /**
   * Adds a staff route: staffRoute('get', '/class/queue', { action: 'queue', roles: ['faculty', 'ta'] }, handler).
   *   action   the word in the access log (required)
   *   roles    who may use it (default: faculty and TAs)
   *   student  whose record it is: a path parameter's name, or async (req) => a user id or null, or { userId, login } when the
   *            student may have no account yet.
   *            A path with :uid or :userId is about that student without saying so.
   *   missing  the message when that record is not there or not theirs (both answer 404, so one can't be told
   *            from the other)
   *   deny     (req) => an error or null: a further rule, checked once req.scope is known, logged when it refuses
   *   check    async (req) => an error or null: a further rule about the record itself, asked once the student is known
   *            to be in scope (req.student is set). When it refuses, the log says refused and no opening is logged.
   *   own      true lets a person act on their own record
   *   kind     'class' for a route about the class itself, with no student data (default: 'list')
   * The handler gets req.user, req.cls, req.scope and req.needStudent(userId), which checks and logs one student.
   */
  function staffRoute(method, path, { action, roles = ['faculty', 'ta'], student = null, missing = 'No such student in your class.', own = false, deny = null, check = null, kind = 'list' } = {}, handler) {
    if (!action || typeof handler !== 'function') throw new Error(`staffRoute ${path} needs an action and a handler`);
    const param = typeof student === 'string' ? student : !student && (/:(uid|userId)\b/.exec(path) || [])[1];
    const who = param ? (req) => req.params[param] : student;
    const run = async (req, res) => {
      const base = { action, method: method.toUpperCase(), route: path };
      const refuse = async (why, err, extra = { kind }) => { await mustLog(req.user, req.scope, { ...base, allowed: false, why, ...extra }); throw err; };
      if (!roles.includes(req.user.role)) await refuse('role', DENY.role());
      req.cls = await store.get('classes', req.user.classId);
      req.scope = await scopeFor(req.user, req.cls);
      if (req.scope.basis === 'training') await refuse('training', DENY.training());
      const one = async (id, msg = missing, rule = null) => {
        const s = id ? await store.get('users', String(id)) : null;
        const here = !!s && s.classId === req.user.classId;
        const ok = here && (s.id === req.user.id ? own || req.user.role === 'faculty' : s.role === 'student' ? req.scope.has(s.id) : req.user.role === 'faculty');
        const extra = { kind: 'student', studentId: here ? s.id : null };
        if (!ok) await refuse(here ? 'scope' : 'missing', new HttpError(404, 'not_found', msg), extra);
        if (rule) { req.student = s; const no = await rule(req); if (no) await refuse('rule', no, extra); }
        await mustLog(req.user, req.scope, { ...base, allowed: true, ...extra });
        return s;
      };
      const no = deny && deny(req);
      if (no) await refuse('rule', no);
      req.needStudent = (id, msg) => one(id, msg);
      const about = who ? await who(req) : null;
      // Someone on the roster who has no account yet is known by login only: same rule, same log.
      if (about && typeof about === 'object' && !about.userId) {
        const extra = { kind: 'student', studentId: null, noAccount: true };
        if (!req.scope.all && !req.scope.logins.has(about.login)) await refuse('scope', new HttpError(404, 'not_found', missing), extra);
        const stop = check && await check(req); if (stop) await refuse('rule', stop, extra);
        await mustLog(req.user, req.scope, { ...base, allowed: true, ...extra });
      } else if (who) req.student = await one(about && typeof about === 'object' ? about.userId : about, missing, check);
      else await mustLog(req.user, req.scope, { ...base, allowed: true, kind, count: kind === 'list' ? await sizeOf(req.scope, req.user.classId) : null });
      return handler(req, res);
    };
    run.staffAction = action; run.staffRoles = roles;
    api[method.toLowerCase()](path, auth(), run);
  }

  /** The page itself carries the class list, so it is logged like any list. Returns the scope to build it with. */
  async function staffPage(user, cls) {
    const scope = await scopeFor(user, cls), ok = scope.basis !== 'training';
    await mustLog(user, scope, { action: 'open page', method: 'GET', route: '/', allowed: ok, ...(ok ? {} : { why: 'training' }), kind: 'list', count: await sizeOf(scope, user.classId) });
    return scope;
  }
  /**
   * May this person have the staff page's own files (scripts with the answer keys)? The same rule as the page, asked on every
   * request. Opening one is not logged: it says nothing about any student, and the page it belongs to has its row already.
   * A refusal is logged, because nobody gets there from a page of theirs.
   */
  async function staffFile(user, cls, classId) {
    const why = user.role === 'student' ? 'role' : !cls || user.classId !== classId ? 'missing' : untrained(user, cls) ? 'training' : null;
    if (!why) return;
    await mustLog(user, null, { action: 'open page file', method: 'GET', route: '/app/staff/:cid/:name', allowed: false, why, kind: 'class' });
    throw why === 'missing' ? new HttpError(404, 'not_found', 'No such file.') : DENY[why]();
  }
  // The log, for faculty: ?staff=<id>&refused=1&limit=&cursor=, newest first. Reading it is logged like anything else.
  staffRoute('get', '/class/accesslog', { action: 'read access log', roles: ['faculty'], kind: 'class' }, async (req, res) => {
    const classId = req.user.classId, staffId = typeof req.query.staff === 'string' ? req.query.staff.slice(0, 40) : '';
    const limit = Math.max(1, Math.min(200, Number.parseInt(req.query.limit, 10) || 50)), cursor = Math.max(0, Number.parseInt(req.query.cursor, 10) || 0);
    const where = { classId, ...(staffId ? { staffId } : {}), ...(req.query.refused === '1' ? { allowed: false } : {}) };
    const found = (await store.find('accesslog', where, { newest: cursor + limit + 1 })).reverse();
    const names = new Map((await store.find('users', { classId })).map((u) => [u.id, u.name])), who = (id) => (id ? names.get(id) || 'Deleted account' : null);
    const groups = new Map((await store.find('tagroups', { classId })).map((g) => [g.id, g.name]));
    res.json({
      next: found.length > cursor + limit ? String(cursor + limit) : null,
      rows: await Promise.all(found.slice(cursor, cursor + limit).map(async (r) => {
        const seen = r.id.startsWith('aclv_') ? await store.get('accessrepeats', r.id) : null;
        return { id: r.id, at: r.at, staff: who(r.staffId), role: r.role, action: r.action, allowed: r.allowed, why: r.why || null, kind: r.kind, noAccount: r.noAccount || undefined, student: who(r.studentId), basis: r.basis,
          groups: (r.groups || []).map((g) => ({ name: groups.get(g.id) || 'Old group', rev: g.rev, via: g.via })), sections: r.sections || [], count: r.count ?? null, times: 1 + (seen?.n || 0), lastAt: seen?.lastAt || r.at };
      })),
    });
  });
  return { scopeFor, staffRoute, staffPage, staffFile, courseTz: tz, dropSizes: (classId) => sizes.delete(classId) };
}
