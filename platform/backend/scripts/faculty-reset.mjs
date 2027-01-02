// A new password link for the professor, when nobody is signed in who could make one.
//   CLASS_STORE=... (the same database settings as the server) node scripts/faculty-reset.mjs professor@usf.edu
// Run it on your own computer with the class database's settings. The link works once, for one hour. Give it only to the professor.
import { createDocStore } from '../classroom/store.js';
import { newToken, sha256 } from '../classroom/security.js';

const email = String(process.argv[2] || '').trim().toLowerCase();
const store = await createDocStore();
const who = email && (await store.find('users', { email })).find((u) => u.role === 'faculty' && !u.disabled);
if (who) {
  const token = newToken(24);
  await store.put('tokens', sha256(token), { kind: 'reset', classId: who.classId, userId: who.id, by: who.id, at: new Date().toISOString(), exp: Date.now() + 3600_000 });
  console.log(`${(process.env.PUBLIC_URL || 'http://localhost:8080').replace(/\/+$/, '')}/reset#${token}`);
} else {
  console.error('No working faculty account has that email. Use: node scripts/faculty-reset.mjs professor@usf.edu');
  process.exitCode = 1;
}
await store.close();
