// One person's records: what "Download my data" gives a student, and what deleting an account removes.
// Both follow the list in collections.js, so a new collection only has to be described there.
import { COLLECTIONS } from './collections.js';
import { cleanEntry } from './moments.js';

const LINK_KEYS = new Set(['by', 'byName', 'taId', 'ownerTaId']); // who on the staff did something: kept when that person leaves

/** The logins the roster ties to this account. An email name is not used: it may belong to someone else. */
async function loginsOf(store, user) {
  const out = new Set();
  if (user.sisLoginId) out.add(String(user.sisLoginId));
  for (const coll of ['roster', 'tamembers']) for (const d of await store.find(coll, { userId: user.id })) if (d.sisLoginId) out.add(String(d.sisLoginId));
  return out;
}

/** Takes one person out of a record other people are in too. Returns { doc, changed }. A row about them in a list
 *  goes; a field that names them becomes null, with the name beside it. The input is not changed. */
export function unlinkPerson(doc, userId, logins = new Set()) {
  let changed = false;
  const isThem = (v) => v === userId || (typeof v === 'string' && (v.startsWith(userId + ':') || logins.has(v)));
  const names = (o) => Object.entries(o).some(([k, v]) => !LINK_KEYS.has(k) && isThem(v));
  const walk = (v, depth) => {
    if (Array.isArray(v)) {
      const kept = v.filter((x) => !(isThem(x) || (x && typeof x === 'object' && !Array.isArray(x) && names(x))));
      if (kept.length !== v.length) changed = true;
      return kept.map((x) => walk(x, depth + 1));
    }
    if (!v || typeof v !== 'object') return v;
    const about = names(v), out = {};
    for (const [k, x] of Object.entries(v)) {
      if (depth === 0 && (k === 'id' || k === 'classId')) { out[k] = x; continue; }
      if (isThem(k)) { changed = true; continue; } // a map keyed by person
      if (LINK_KEYS.has(k)) { out[k] = x; continue; }
      if (isThem(x) || (about && /^(name|email|studentName)$/.test(k) && x != null)) { out[k] = null; changed = true; continue; }
      out[k] = walk(x, depth + 1);
    }
    return out;
  };
  const out = walk(doc, 0);
  return { doc: out, changed };
}

/** Removes a person from every collection the list covers, except the account itself (app.js deletes that last).
 *  Returns how many records were deleted or changed, per collection. */
export async function eraseRecords(store, user) {
  const removed = {};
  const count = (coll) => { removed[coll] = (removed[coll] || 0) + 1; };
  const logins = await loginsOf(store, user);
  for (const c of COLLECTIONS) {
    if (c.erase === 'keep' || c.owner === 'account' || c.by) continue; // by: another function does it (ctx.eraseRoster)
    if (c.erase === 'delete') {
      const gone = new Set();
      const drop = async (d) => { if (gone.has(d.id)) return; gone.add(d.id); await store.del(c.name, d.id); count(c.name); };
      for (const d of await store.find(c.name, { userId: user.id })) await drop(d);
      if (c.owner === 'login' || c.also) {
        for (const d of await store.find(c.name, { classId: user.classId })) if ((c.also || []).some((k) => d[k] === user.id) || (c.owner === 'login' && logins.has(String(d.sisLoginId)))) await drop(d);
      }
    }
    if (c.erase === 'unlink' || c.unlink) {
      for (const d of await store.find(c.name, { classId: user.classId })) {
        let cur = d;
        for (let tries = 0; cur && tries < 5; tries += 1) {
          const { doc, changed } = c.unlink ? { doc: { ...cur, [c.unlink]: (cur[c.unlink] || []).filter((x) => x.userId !== user.id) }, changed: (cur[c.unlink] || []).some((x) => x.userId === user.id) } : unlinkPerson(cur, user.id, logins);
          if (!changed) break;
          // Someone may be saving the same record. Only write over the copy that was read.
          if (await store.putIf(c.name, d.id, doc, cur.rev || 0)) { count(c.name); break; }
          cur = await store.get(c.name, d.id);
        }
      }
    }
  }
  return removed;
}

// Never in a student's file, whatever collection they turn up in.
const STAFF_ONLY = new Set(['pw', 'ai', 'why', 'acceptedAI', 'staffNote', 'staffNotes', 'staffOnly', 'taNote', 'taNotes', 'answerKey', 'expected', 'doneBy', 'solvedBy', 'about', 'identity', 'flags']);
const scrub = (v) => (Array.isArray(v) ? v.map(scrub) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !STAFF_ONLY.has(k)).map(([k, x]) => [k, scrub(x)])) : v);
/* The student's own content (a lab case, saved progress) is theirs as it is; it is not searched for staff fields. */
const keepOwn = (d, ...keys) => ({ ...scrub(d), ...Object.fromEntries(keys.filter((k) => d[k] !== undefined).map((k) => [k, d[k]])) });
const objective = (checks) => (checks ? { objective: checks.objective } : null);

const SHAPE = {
  // What they sent in class activities, with their reasons. cleanEntry leaves out scores that would give answers away.
  momententries: (d) => keepOwn(cleanEntry(d), 'votes', 'flaws', 'contest', 'texts', 'agent'),
  // Their own words, and how they did with the AI. The words staff-only fields use (why, ai) mean something else here.
  answers: (d) => keepOwn(d, 'response', 'ai'), progress: (d) => keepOwn(d, 'items'),
  state: (d) => keepOwn(d, 'data', 'oldText'),
  // A score or comment is shown once it is released, the same as on the grades page.
  subs: (s) => {
    const open = s.status === 'released';
    const out = keepOwn(s, 'case');
    if (!open) for (const k of ['ta', 'comment', 'reviewedBy', 'reviewedAt', 'signedOffBy', 'rubricId']) delete out[k];
    out.status = open ? 'released' : s.status === 'closed' ? 'closed' : 'pending';
    out.checks = objective(s.checks);
    out.history = (s.history || []).filter((h) => h.role === 'student').map(({ at, action, version }) => ({ at, action, version }));
    return out;
  },
  subver: (d) => ({ ...keepOwn(d, 'case'), checks: objective(d.checks) }),
  // Podmates' tags on your posts keep their name only.
  posts: (p) => ({ ...scrub(p), tags: (p.tags || []).map(({ name, tag, ts }) => ({ name, tag, ts })) }),
};
const FILE_NAMES = { evlog: 'events', subs: 'submissions', subver: 'versions' };

const EVERYTHING = { skip: new Set(), view: (coll, d) => d };
/** Everything the list marks for the student's own download. filter: see visibleIn in app.js. */
export async function studentRecords(store, userId, filter = EVERYTHING) {
  const out = {};
  for (const c of COLLECTIONS.filter((x) => x.student && !filter.skip.has(x.name))) out[FILE_NAMES[c.name] || c.name] = (await store.find(c.name, { userId })).map((d) => filter.view(c.name, d)).filter(Boolean).map(SHAPE[c.name] || scrub);
  return out;
}

/** Writes the class export one collection at a time, so the whole term is never in memory at once. */
export async function streamClassExport(res, store, classId, head, filter = EVERYTHING) {
  const write = async (text) => { if (res.destroyed) throw new Error('the download was closed'); if (!res.write(text)) await new Promise((ok) => { const go = () => { res.off('drain', go); res.off('close', go); ok(); }; res.on('drain', go); res.on('close', go); }); };
  await write(JSON.stringify(head).slice(0, -1));
  for (const c of COLLECTIONS.filter((x) => x.klass && !filter.skip.has(x.name))) {
    await write(`,${JSON.stringify(c.name)}:[`);
    let some = false;
    // A page at a time, so a full term's export doesn't hold up the class.
    for await (const page of store.pages ? store.pages(c.name, classId) : [await store.find(c.name, { classId })]) {
      const list = page.map((d) => filter.view(c.name, d)).filter(Boolean);
      for (let i = 0; i < list.length; i += 100) { await write((some ? ',' : '') + list.slice(i, i + 100).map(({ pw, ...d }) => JSON.stringify(d)).join(',')); some = true; }
    }
    await write(']');
  }
  res.end('}');
}
