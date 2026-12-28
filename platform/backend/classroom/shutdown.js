// A clean stop. Hosts send SIGTERM and then end the process about ten seconds later. In that time: stop taking
// connections, let requests that are running finish, free the lease, and only then close the database.
const within = (p, ms) => { let t; return Promise.race([Promise.resolve(p).then(() => true, () => true), new Promise((r) => { t = setTimeout(() => r(false), ms); })]).finally(() => clearTimeout(t)); };

export function createShutdown({ server, lease = null, store, background = () => [], limitMs = 8000, logger = console, exit = (code) => process.exit(code) }) {
  let running = null;
  async function run() {
    const closed = new Promise((r) => server.close(r));
    server.closeIdleConnections?.();
    // Work that goes on after its answer was sent (push messages) counts too.
    const done = await within(closed.then(() => Promise.allSettled([...background()])), limitMs);
    if (!done) { logger.warn(`Some requests were still running after ${limitMs / 1000} seconds. Closing them.`); server.closeAllConnections?.(); }
    if (lease && !await within(lease.release().catch((e) => logger.error('lease', e?.message || e)), 1000)) logger.warn('The lease was not released in time.');
    await within(Promise.resolve().then(() => store.close?.()).catch((e) => logger.error('store close', e?.message || e)), 500);
    exit(0);
  }
  return () => (running ??= run());
}
