// Document store for the classroom server. Three backends with one small interface:
//
//   get(coll, id) -> doc | null        put(coll, id, doc) -> doc       del(coll, id)
//   find(coll, where = {}, { newest }) -> [doc]   equality on top-level fields; newest=N keeps
//                                     only the N most recently written docs (an update counts as a write)
//   create(coll, id, doc) -> true | false   inserts only if the id is free, in one step. Used for
//                                     anything that must happen once: one account per email, one use
//                                     per one-time link, one count per activity batch.
//   writeAll([{ coll, id, doc, create }]) -> true | false   optional (sqlite, libsql): all of the writes or none, saved to
//                                     disk once. false, with nothing written, when a create finds its id taken.
//   putIf(coll, id, doc, rev) -> true | false   saves only if the stored rev is still `rev` (a missing doc or
//                                     a doc without one counts as 0), and stores rev + 1, in one step
//   pages(coll, classId, size)        optional (memory, sqlite, libsql): a class's docs, a page at a time, letting other
//                                     requests in between. For exports; everything else uses find
//   putMany(coll, docs)               saves many docs (each with its id) in as few trips as the backend allows
//
// CLASS_STORE=sqlite (default, a single file, good for one server or a small VM)
// CLASS_STORE=libsql (Turso: hosted SQLite with a free tier; use with Cloud Run, which is stateless)
// CLASS_STORE=firestore (works, but its free read quota is too small for a 600-student class)
// CLASS_STORE=memory (tests)
//
// Every doc that belongs to a class carries classId, and user-owned docs carry userId, so the
// SQLite backend can index both and Firestore can query them directly.

import path from 'node:path';
import fs from 'node:fs';

// opts.prefix: only records whose id starts with it. The databases read those by the id they are already sorted on.
const inPrefix = (d, p) => !p || String(d.id).startsWith(p);
function matches(doc, where) {
  for (const [k, v] of Object.entries(where)) if (doc[k] !== v) return false;
  return true;
}

/* Write order for "newest": a number that only grows, also across restarts (microseconds plus a counter). */
let lastSeq = 0;
const nextSeq = () => (lastSeq = Math.max(Date.now() * 1000, lastSeq + 1));
// Fields the database can filter on besides the person and the class. Each has an index in SCHEMA, so a TA's group
// is read without going through the whole class.
const EXTRA = { users: 'section', tamembers: 'groupId', accesslog: 'staffId' };
const extraOf = (coll, where) => (typeof where[EXTRA[coll]] === 'string' && where.classId && !where.userId ? EXTRA[coll] : null);
const onlyIndexed = (coll, where) => Object.keys(where).every((k) => k === 'userId' || k === 'classId' || k === extraOf(coll, where)) && !(where.userId && where.classId);

export function createMemoryDocStore() {
  const colls = new Map();
  const c = (name) => { if (!colls.has(name)) colls.set(name, new Map()); return colls.get(name); };
  const clone = (x) => (x == null ? null : structuredClone(x));
  return {
    kind: 'memory',
    async get(coll, id) { return clone(c(coll).get(id)); },
    // delete first, so a Map's insertion order is write order and an update moves the doc to newest
    async put(coll, id, doc) { c(coll).delete(id); c(coll).set(id, clone({ ...doc, id })); return { ...doc, id }; },
    async create(coll, id, doc) { if (c(coll).has(id)) return false; c(coll).set(id, clone({ ...doc, id })); return true; },
    async putIf(coll, id, doc, rev) { if ((c(coll).get(id)?.rev || 0) !== rev) return false; c(coll).delete(id); c(coll).set(id, clone({ ...doc, id, rev: rev + 1 })); return true; },
    async putMany(coll, docs) { for (const d of docs) { c(coll).delete(d.id); c(coll).set(d.id, clone(d)); } },
    async del(coll, id) { c(coll).delete(id); },
    async find(coll, where = {}, opts = {}) { let a = [...c(coll).values()].filter((d) => inPrefix(d, opts.prefix) && matches(d, where)); if (opts.newest) a = a.slice(-opts.newest); return a.map(clone); },
    async *pages(coll, classId, size = 500) { const all = [...c(coll).values()].filter((d) => d.classId === classId); for (let i = 0; i < all.length; i += size) { yield all.slice(i, i + size).map(clone); await breathe(); } },
    async batch(fn) { return fn(); },
    async close() {},
  };
}

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS docs (coll TEXT NOT NULL, id TEXT NOT NULL, class_id TEXT, user_id TEXT, data TEXT NOT NULL, PRIMARY KEY (coll, id))',
  'CREATE INDEX IF NOT EXISTS docs_class ON docs (coll, class_id)',
  "CREATE INDEX IF NOT EXISTS docs_email ON docs (coll, json_extract(data, '$.email')) WHERE coll = 'users'",
  "CREATE INDEX IF NOT EXISTS docs_pod ON docs (coll, class_id, json_extract(data, '$.week'), json_extract(data, '$.group')) WHERE coll = 'posts'",
  'CREATE INDEX IF NOT EXISTS docs_user ON docs (coll, user_id)',
  ...Object.entries(EXTRA).map(([coll, f]) => `CREATE INDEX IF NOT EXISTS docs_${coll}_${f.toLowerCase()} ON docs (coll, class_id, json_extract(data, '$.${f}')) WHERE coll = '${coll}'`),
];
// Added later: seq is the write order. Older rows have none and sort by rowid behind newer ones.
const MIGRATE = ['ALTER TABLE docs ADD COLUMN seq INTEGER', 'CREATE INDEX IF NOT EXISTS docs_seq ON docs (coll, seq)',
  'CREATE INDEX IF NOT EXISTS docs_class_seq ON docs (coll, class_id, seq)']; // the newest prompts and reports of one class
const SQL = {
  get: 'SELECT data FROM docs WHERE coll = ? AND id = ?',
  put: 'INSERT INTO docs (coll, id, class_id, user_id, data, seq) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (coll, id) DO UPDATE SET class_id = excluded.class_id, user_id = excluded.user_id, data = excluded.data, seq = excluded.seq',
  create: 'INSERT INTO docs (coll, id, class_id, user_id, data, seq) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (coll, id) DO NOTHING',
  insert: 'INSERT INTO docs (coll, id, class_id, user_id, data, seq) VALUES (?, ?, ?, ?, ?, ?)',
  putIf: "UPDATE docs SET class_id = ?, user_id = ?, data = ?, seq = ? WHERE coll = ? AND id = ? AND COALESCE(json_extract(data, '$.rev'), 0) = ?",
  del: 'DELETE FROM docs WHERE coll = ? AND id = ?',
};
const putArgs = (coll, d) => [coll, d.id, d.classId ?? null, d.userId ?? null, JSON.stringify(d), nextSeq()];
const putIfArgs = (coll, d, rev) => [d.classId ?? null, d.userId ?? null, JSON.stringify(d), nextSeq(), coll, d.id, rev];
export function selectFor(coll, where, opts) {
  let sql = 'SELECT data FROM docs WHERE coll = ?'; const args = [coll];
  // With a prefix the id range is the only condition, or the planner would take the class index and read the whole class.
  if (opts.prefix) { sql += ' AND id >= ? AND id < ?'; args.push(opts.prefix, opts.prefix.slice(0, -1) + String.fromCharCode(opts.prefix.charCodeAt(opts.prefix.length - 1) + 1)); return { sql, args }; }
  if (where.userId) { sql += ' AND user_id = ?'; args.push(where.userId); }
  else if (where.classId) { sql += ' AND class_id = ?'; args.push(where.classId); }
  const extra = extraOf(coll, where);
  if (extra) { sql += ` AND coll = '${coll}' AND json_extract(data, '$.${extra}') = ?`; args.push(where[extra]); }
  if (coll === 'users' && typeof where.email === 'string') {
    sql += " AND coll = 'users' AND json_extract(data, '$.email') = ?";
    args.push(where.email);
  }
  if (coll === 'posts' && where.week !== undefined) {
    sql += " AND coll = 'posts' AND json_extract(data, '$.week') = ?";
    args.push(where.week);
    if (typeof where.group === 'string') {
      sql += " AND json_extract(data, '$.group') = ?";
      args.push(where.group);
    }
  }
  if (opts.newest) {
    // Rows without a seq sort last. No function around seq, so the index can give the order.
    sql += ' ORDER BY seq DESC, rowid DESC';
    // Other conditions are checked after the rows come back, so only limit here when there are none;
    // otherwise the newest N rows could all fail the check and a real match would be missed.
    if (onlyIndexed(coll, where)) { sql += ' LIMIT ?'; args.push(opts.newest); }
  }
  return { sql, args };
}
// Forced onto docs_class, whose entries are in rowid order: each page reads only its own rows, and a doc that is
// updated in the meantime keeps its place.
const PAGE = 'SELECT rowid AS n, data FROM docs INDEXED BY docs_class WHERE coll = ? AND class_id = ? AND rowid > ? ORDER BY rowid LIMIT ?';
const breathe = () => new Promise((r) => setImmediate(r));
async function* pagesOf(read, coll, classId, size) {
  for (let after = 0; ;) {
    const rows = await read([coll, classId, after, size]);
    if (rows.length) yield rows.map((r) => JSON.parse(r.data));
    if (rows.length < size) return;
    after = Number(rows.at(-1).n); await breathe();
  }
}
function finish(rows, where, opts) {
  let out = rows.map((r) => JSON.parse(r.data)).filter((d) => matches(d, where));
  if (opts.newest) out = out.slice(0, opts.newest).reverse();
  return out;
}

/** onRead(coll, rows) hears how many rows each read went through, for scripts/load-class.mjs. */
export async function createSqliteDocStore(file, { onRead } = {}) {
  const { DatabaseSync } = await import('node:sqlite');
  if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=4000;');
  for (const q of SCHEMA) db.exec(q);
  for (const q of MIGRATE) { try { db.exec(q); } catch { /* already there */ } }
  const qGet = db.prepare(SQL.get), qPut = db.prepare(SQL.put), qNew = db.prepare(SQL.create), qDel = db.prepare(SQL.del), qIf = db.prepare(SQL.putIf);
  return {
    kind: 'sqlite',
    async get(coll, id) { const r = qGet.get(coll, id); onRead?.(coll, 1); return r ? JSON.parse(r.data) : null; },
    async put(coll, id, doc) { const d = { ...doc, id }; qPut.run(...putArgs(coll, d)); return d; },
    async create(coll, id, doc) { return qNew.run(...putArgs(coll, { ...doc, id })).changes === 1; },
    async putIf(coll, id, doc, rev) { const d = { ...doc, id, rev: rev + 1 }; return qIf.run(...putIfArgs(coll, d, rev)).changes === 1 || (rev === 0 && qNew.run(...putArgs(coll, d)).changes === 1); },
    // No await inside, so no other request can land in the middle of the transaction.
    async putMany(coll, docs) { const own = !db.isTransaction; if (own) db.exec('BEGIN'); try { for (const d of docs) qPut.run(...putArgs(coll, d)); if (own) db.exec('COMMIT'); } catch (e) { if (own) db.exec('ROLLBACK'); throw e; } },
    async del(coll, id) { qDel.run(coll, id); },
    async find(coll, where = {}, opts = {}) { const { sql, args } = selectFor(coll, where, opts); const rows = db.prepare(sql).all(...args); onRead?.(coll, Math.max(1, rows.length)); return finish(rows, where, opts); },
    pages: (coll, classId, size = 500) => pagesOf((args) => { const rows = db.prepare(PAGE).all(...args); onRead?.(coll, Math.max(1, rows.length)); return rows; }, coll, classId, size),
    // No await between BEGIN and COMMIT, so nothing else can join this one.
    async writeAll(list) {
      const own = !db.isTransaction; if (own) db.exec('BEGIN IMMEDIATE');
      try {
        for (const { coll, id, doc, create } of list) if ((create ? qNew : qPut).run(...putArgs(coll, { ...doc, id })).changes !== 1) { if (own) db.exec('ROLLBACK'); return false; }
        if (own) db.exec('COMMIT'); return true;
      } catch (e) { if (own) db.exec('ROLLBACK'); throw e; }
    },
    // Many writes in one transaction, for scripts that load a lot of records (scripts/seed-term.mjs).
    // Only for a script with the database to itself: other requests in the meantime would join the transaction.
    async batch(fn) { db.exec('BEGIN'); try { const out = await fn(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } },
    async close() { db.close(); },
  };
}

/** Turso / libSQL: the same table over the network (or a local file for testing). */
export async function createLibsqlDocStore(env) {
  const { createClient } = await import('@libsql/client');
  // In production a missing URL is a mistake, not a reason to write to a local file that a stateless host
  // (Cloud Run) throws away on the next deploy.
  if (!env.TURSO_DATABASE_URL && env.NODE_ENV === 'production' && env.ALLOW_LOCAL_DB !== 'on') {
    throw new Error('CLASS_STORE=libsql needs TURSO_DATABASE_URL in production. Set it (and TURSO_AUTH_TOKEN), or set ALLOW_LOCAL_DB=on for a server with a persistent disk.');
  }
  const url = env.TURSO_DATABASE_URL || `file:${env.CLASS_DB || path.join(process.cwd(), 'data', 'classroom-libsql.db')}`;
  if (url.startsWith('file:')) fs.mkdirSync(path.dirname(path.resolve(url.slice(5))), { recursive: true });
  // At most this many statements at once. A local file takes one writer at a time, so it gets one connection.
  const concurrency = url.startsWith('file:') ? 1 : Math.max(1, Number.parseInt(env.TURSO_CONCURRENCY, 10) || 20);
  const db = createClient({ url, authToken: env.TURSO_AUTH_TOKEN, concurrency });
  for (const q of SCHEMA) await db.execute(q);
  for (const q of MIGRATE) { try { await db.execute(q); } catch { /* already there */ } }
  return {
    kind: 'libsql',
    async get(coll, id) { const r = await db.execute({ sql: SQL.get, args: [coll, id] }); return r.rows[0] ? JSON.parse(r.rows[0].data) : null; },
    async put(coll, id, doc) { const d = { ...doc, id }; await db.execute({ sql: SQL.put, args: putArgs(coll, d) }); return d; },
    async create(coll, id, doc) { const r = await db.execute({ sql: SQL.create, args: putArgs(coll, { ...doc, id }) }); return r.rowsAffected === 1; },
    async writeAll(list) {
      try { await db.batch(list.map(({ coll, id, doc, create }) => ({ sql: create ? SQL.insert : SQL.put, args: putArgs(coll, { ...doc, id }) })), 'write'); return true; } catch (e) {
        if (/constraint/i.test(`${e?.code} ${e?.message}`)) return false; // an id was taken: the whole batch was undone
        throw e;
      }
    },
    async putIf(coll, id, doc, rev) {
      const d = { ...doc, id, rev: rev + 1 };
      if ((await db.execute({ sql: SQL.putIf, args: putIfArgs(coll, d, rev) })).rowsAffected === 1) return true;
      return rev === 0 && (await db.execute({ sql: SQL.create, args: putArgs(coll, d) })).rowsAffected === 1;
    },
    async putMany(coll, docs) { for (let i = 0; i < docs.length; i += 100) await db.batch(docs.slice(i, i + 100).map((d) => ({ sql: SQL.put, args: putArgs(coll, d) })), 'write'); },
    async del(coll, id) { await db.execute({ sql: SQL.del, args: [coll, id] }); },
    async find(coll, where = {}, opts = {}) { const r = await db.execute(selectFor(coll, where, opts)); return finish(r.rows, where, opts); },
    pages: (coll, classId, size = 500) => pagesOf(async (args) => (await db.execute({ sql: PAGE, args })).rows, coll, classId, size),
    async close() { db.close(); },
  };
}

export async function createFirestoreDocStore(env) {
  const { Firestore } = await import('@google-cloud/firestore');
  const fsdb = new Firestore({ projectId: env.GOOGLE_CLOUD_PROJECT, databaseId: env.FIRESTORE_DATABASE || '(default)' });
  const prefix = env.FIRESTORE_PREFIX || 'cls_';
  const col = (c) => fsdb.collection(prefix + c);
  return {
    kind: 'firestore',
    async get(coll, id) { const s = await col(coll).doc(id).get(); return s.exists ? s.data() : null; },
    async put(coll, id, doc) { const d = JSON.parse(JSON.stringify({ ...doc, id, _seq: nextSeq() })); await col(coll).doc(id).set(d); return d; },
    async create(coll, id, doc) { try { await col(coll).doc(id).create(JSON.parse(JSON.stringify({ ...doc, id, _seq: nextSeq() }))); return true; } catch (e) { if (e && e.code === 6) return false; throw e; } },
    async putIf(coll, id, doc, rev) {
      const ref = col(coll).doc(id), d = JSON.parse(JSON.stringify({ ...doc, id, rev: rev + 1, _seq: nextSeq() }));
      return fsdb.runTransaction(async (t) => { const s = await t.get(ref); if (((s.exists && s.data().rev) || 0) !== rev) return false; t.set(ref, d); return true; });
    },
    async putMany(coll, docs) { for (let i = 0; i < docs.length; i += 400) { const b = fsdb.batch(); for (const d of docs.slice(i, i + 400)) b.set(col(coll).doc(d.id), JSON.parse(JSON.stringify({ ...d, _seq: nextSeq() }))); await b.commit(); } },
    async del(coll, id) { await col(coll).doc(id).delete(); },
    async find(coll, where = {}, opts = {}) {
      let q = col(coll);
      for (const [k, v] of Object.entries(where)) q = q.where(k, '==', v);
      const snap = await q.get();
      const all = snap.docs.map((d) => d.data()).filter((d) => inPrefix(d, opts.prefix));
      return opts.newest ? all.sort((a, b) => (a._seq || 0) - (b._seq || 0)).slice(-opts.newest) : all;
    },
    async close() {},
  };
}

export async function createDocStore(env = process.env) {
  // A server without this setting would keep everything in a file that a hosted machine throws away at its next restart.
  if (!env.CLASS_STORE && env.NODE_ENV === 'production') throw new Error('Set CLASS_STORE in production: libsql for a hosted database, or sqlite for a server with a disk that is kept.');
  const kind = env.CLASS_STORE || 'sqlite';
  if (kind === 'memory') return createMemoryDocStore();
  if (kind === 'sqlite') return createSqliteDocStore(env.CLASS_DB || path.join(process.cwd(), 'data', 'classroom.db'));
  if (kind === 'libsql') return createLibsqlDocStore(env);
  if (kind === 'firestore') return createFirestoreDocStore(env);
  throw new Error(`Unknown CLASS_STORE "${kind}". Use sqlite, libsql, firestore or memory.`);
}
