// Private questions, keys and staff examples uploaded by faculty.
// Registered by modules.js. ctx is described in docs/FEATURE-CONTRACT.md.
//
// Entries live in the "bank" collection as {classId}:{itemId}. For local use, CLASS_BANK_DIR names a folder whose
// week-*.json files are read once at startup and kept in memory; an uploaded entry with the same id wins.
// The list route gives counts and names only. Keys leave this module through ctx.bankItem and ctx.bankList, which only
// server code can call.
import fs from 'node:fs';
import path from 'node:path';
import { M } from './moments-core.js';

const MAX_PER_CLASS = 1500, MAX_FILES = 20, MAX_DIR_FILE = 2_000_000;

/** Reads week-*.json from a folder. A broken file is skipped with a warning and never stops the server. */
export function readBankDir(dir, logger = console) {
  const out = new Map();
  let names = [];
  try { names = fs.readdirSync(dir).filter((f) => /^week-\d{1,2}\.json$/.test(f)).sort(); } catch { logger.error(`bank: can't read the folder in CLASS_BANK_DIR`); return out; }
  for (const f of names) {
    try {
      const p = path.join(dir, f);
      if (fs.statSync(p).size > MAX_DIR_FILE) throw new Error('too large');
      const { entries, problems } = M.checkBankFile(JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')));
      // A message names the entry and the rule, never its text.
      if (problems.length) logger.error(`bank: ${f}: ${problems.join(' ')}`);
      for (const e of entries) out.set(e.id, e);
    } catch (e) { logger.error(`bank: ${f} was skipped: ${e instanceof SyntaxError ? 'not valid JSON' : e.message}`); }
  }
  return out;
}

export function register(api, ctx) {
  const { store, env, logger, clock, auth, bad, HttpError, withLock } = ctx;
  const local = env.CLASS_BANK_DIR ? readBankDir(env.CLASS_BANK_DIR, logger) : new Map();
  const cache = new Map(); // classId -> Promise of a Map of its entries; uploads and removals clear it
  const uploaded = (classId) => {
    if (!cache.has(classId)) cache.set(classId, store.find('bank', { classId }).then((l) => new Map(l.map((e) => [e.itemId, e]))).catch((e) => { cache.delete(classId); throw e; }));
    return cache.get(classId);
  };
  const shape = (e, id) => ({ id, v: e.v, kind: e.kind, week: e.week, data: structuredClone(e.data) });

  /** One private entry { id, v, kind, week, data }, or null. */
  ctx.bankItem = async (classId, id) => { const e = (await uploaded(classId)).get(id) || local.get(id); return e ? shape(e, id) : null; };
  /** Every private entry of a class, by id. Filter with week and kind. */
  ctx.bankList = async (classId, { week, kind } = {}) => {
    const all = new Map([...local, ...await uploaded(classId)]);
    return [...all].filter(([, e]) => (week === undefined || e.week === week) && (kind === undefined || e.kind === kind)).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([id, e]) => shape(e, id));
  };

  const add = (method, p, action, h) => (ctx.staffRoute ? ctx.staffRoute(method, p, { action, roles: ['faculty'], kind: 'class' }, h) : api[method](p, auth('faculty'), h));
  async function listing(classId) {
    const mine = await uploaded(classId), items = await ctx.bankList(classId);
    return {
      items: items.map((e) => ({ id: e.id, v: e.v, kind: e.kind, week: e.week, title: String(e.data.title || '').slice(0, 120), source: mine.has(e.id) ? 'uploaded' : 'folder', missing: e.kind === 'vote' ? M.voteMissing(e.data) : [], size: e.kind === 'flaws' ? e.data.segments.length : e.kind === 'vote' ? e.data.options.length : 1 })),
      total: items.length,
    };
  }
  add('get', '/bank', 'list private files', async (req, res) => { res.json(await listing(req.user.classId)); });

  // { files: [{ week, entries }] } or one { week, entries }. All files are checked first; one problem stores nothing.
  add('post', '/bank', 'upload private files', async (req, res) => {
    const files = Array.isArray(req.body?.files) ? req.body.files : [req.body];
    if (!files.length || files.length > MAX_FILES) throw bad(`Send 1 to ${MAX_FILES} files at a time.`);
    const entries = [], problems = [], seen = new Set();
    files.forEach((f) => {
      const r = M.checkBankFile(f); problems.push(...r.problems.map((p) => (Number.isInteger(f?.week) ? `Week ${f.week}: ${p}` : p)));
      for (const e of r.entries) { if (seen.has(e.id)) problems.push(`${e.id} is in two files.`); seen.add(e.id); entries.push(e); }
    });
    if (problems.length) throw new HttpError(400, 'bad_file', `Nothing was saved. ${problems.slice(0, 5).join(' ')}${problems.length > 5 ? ` And ${problems.length - 5} more.` : ''}`);
    const classId = req.user.classId, at = new Date(clock()).toISOString();
    await withLock('bank:' + classId, async () => {
      const had = await uploaded(classId);
      if (new Set([...had.keys(), ...seen]).size > MAX_PER_CLASS) throw new HttpError(413, 'too_big', `A class can hold ${MAX_PER_CLASS} private entries.`);
      try { for (const e of entries) await store.put('bank', `${classId}:${e.id}`, { classId, itemId: e.id, v: e.v, kind: e.kind, week: e.week, data: e.data, at }); } finally { cache.delete(classId); }
    });
    const saved = {}; for (const e of entries) saved[e.kind] = (saved[e.kind] || 0) + 1;
    res.status(201).json({ saved, count: entries.length, ...await listing(classId) });
  });
  add('post', '/bank/remove', 'remove a private file', async (req, res) => {
    const id = String(req.body?.id || ''), classId = req.user.classId;
    await withLock('bank:' + classId, async () => {
      if (!(await uploaded(classId)).has(id)) throw new HttpError(404, 'not_found', local.has(id) ? 'That entry comes from the folder on this server. Remove it there.' : 'No such entry.');
      await store.del('bank', `${classId}:${id}`); cache.delete(classId);
    });
    res.json(await listing(classId));
  });
}
