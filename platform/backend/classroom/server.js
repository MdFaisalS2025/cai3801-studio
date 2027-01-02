// Starts the classroom server: node classroom/server.js (or npm run classroom).
//
// Env (see classroom/README.md): PORT, CLASS_STORE, CLASS_DB, SITE_DIR, LLM_PROVIDER and its
// settings, SETUP_TOKEN, COOKIE_SECURE, PUBLIC_URL.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDocStore } from './store.js';
import { createClassroomApp } from './app.js';
import { NEW_CLASS } from './settings.js';
import { createProvider } from '../llm/index.js';
import { newToken } from './security.js';
import { claimLease } from './lease.js';
import { createShutdown, keepOpen } from './shutdown.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = process.env;
const store = await createDocStore(env);
// Default: no server AI. Everyone brings their own free Gemini key, used from their own browser.
// Set LLM_PROVIDER (e.g. vertex-gemini) only if the course pays for a shared model.
let llm = null;
if (env.LLM_PROVIDER && env.LLM_PROVIDER !== 'none') {
  try { llm = await createProvider(env.LLM_PROVIDER, env); } catch (e) { console.warn('AI is off:', e.message); }
}
const siteDir = path.resolve(env.SITE_DIR || path.join(here, '..', '..', '..', 'site'));

// One server per database (see lease.js). LEASE=off turns the check off.
const lease = env.LEASE === 'off' ? null : await claimLease({ store, logger: console });
if (lease) console.log(`single-instance lease claimed (${lease.id})${lease.conflict ? ', but another server holds it: see the warning above' : ''}`);
const users = await store.find('users', {}, { newest: 1 }); // is there anyone yet?
const setupToken = env.SETUP_TOKEN || (users.length ? null : newToken(9));
const app = createClassroomApp({ store, llm, env, siteDir, setupToken, newClass: NEW_CLASS });
const port = Number(env.PORT || 8080);
const server = app.listen(port, env.HOST || '0.0.0.0', (err) => {
  if (err) { console.error(err.code === 'EADDRINUSE' ? `Port ${port} is already in use. Stop the other copy, or set PORT.` : err.message); process.exit(1); }
  console.log(`classroom server on :${port} (store=${store.kind}, ai=${llm ? llm.id : 'off'}, proxies trusted=${app.get('trust proxy') || 'none'}, site=${siteDir})`);
  app.locals.warmPage().catch((e) => console.error('page files', e?.message || e));
  if (!users.length) {
    console.log(env.SETUP_TOKEN
      ? 'First run. Open /setup and use SETUP_TOKEN from your server configuration.'
      : `First run. Open /setup and use this setup code: ${setupToken}`);
  }
});
keepOpen(server);
const stop = createShutdown({ server, lease, store, background: () => app.locals.background });
for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, stop);
