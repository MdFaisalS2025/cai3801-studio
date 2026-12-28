// Loads core/moments-core.js, the rules file the Studio page also uses, so the page and the server can't disagree.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
function load() {
  for (const p of [path.join(here, '..', 'core', 'moments-core.js'), path.join(here, '..', '..', '..', 'core', 'moments-core.js')]) {
    // Run as a plain script with its own module object: inside the Docker image package.json says "type": "module".
    if (fs.existsSync(p)) { const m = { exports: {} }; new Function('module', 'exports', fs.readFileSync(p, 'utf8'))(m, m.exports); return m.exports; }
  }
  throw new Error('core/moments-core.js is missing.');
}
export const M = load();
