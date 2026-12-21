// The classroom server is built to run as ONE process per database. Locks (withLock in app.js), rate
// limits, the AI daily counters and the staff page cache live in that process's memory. A second
// process on the same database would not see them (see BACKEND.md, "Data handling and recovery").
//
// This lease does not stop a second server. It makes one visible: each server writes meta/lease with
// its id and a heartbeat every 30 seconds. A server that finds a fresh heartbeat from another id logs a
// loud warning at startup and on every heartbeat while both are running. A short overlap during a
// redeploy (the old revision still finishing requests) is expected and stops on its own.

import os from 'node:os';
import { newId } from './security.js';

const MSG = (other) => `WARNING: another classroom server (${other.instance}, pid ${other.pid} on ${other.host}, started ${other.startedAt}) `
  + 'is using this database. The server is built for one process: saves, grading and rate limits are only coordinated inside one '
  + 'process. If this is not a short redeploy overlap, stop the extra server (Cloud Run: max instances = 1).';

export async function claimLease({ store, logger = console, id = newId('inst'), now = () => Date.now(), ttlMs = 90_000, everyMs = 30_000 }) {
  const startedAt = new Date(now()).toISOString();
  const fresh = (l) => l && l.instance !== id && !l.released && now() - l.beat < ttlMs;
  const write = () => store.put('meta', 'lease', { instance: id, pid: process.pid, host: os.hostname(), startedAt, beat: now() });
  const prev = await store.get('meta', 'lease');
  const conflict = !!fresh(prev);
  if (conflict) logger.warn(MSG(prev));
  await write();
  async function beat() {
    const cur = await store.get('meta', 'lease');
    if (fresh(cur)) logger.warn(MSG(cur));
    await write();
  }
  let timer = null;
  if (everyMs) { timer = setInterval(() => beat().catch((e) => logger.error('lease', e?.message || e)), everyMs); timer.unref?.(); }
  const stop = () => { if (timer) clearInterval(timer); timer = null; };
  /** On a clean shutdown: mark the lease free, so the next server starts without a warning. */
  async function release() {
    stop();
    const cur = await store.get('meta', 'lease');
    if (cur && cur.instance === id) await store.put('meta', 'lease', { ...cur, released: true });
  }
  return { id, conflict, beat, stop, release };
}
