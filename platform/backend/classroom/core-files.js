// The shared CommonJS files of the course, for the server's ES modules: marking, the item index and the competencies
// from core/, and the weekly moves from content/. In the Docker image both folders sit next to classroom/.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = [path.join(here, '..'), path.join(here, '..', '..', '..')].find((p) => fs.existsSync(path.join(p, 'core', 'item-mark.js')));
if (!root) throw new Error('core/item-mark.js is missing. Run node build-site.js and check the deployment.');
/** core/ has no package.json of its own in the image, so a file is run as a plain script with its own module object. */
function core(name) {
  const m = { exports: {} };
  new Function('module', 'exports', fs.readFileSync(path.join(root, 'core', name), 'utf8'))(m, m.exports);
  return m.exports;
}
export const MARK = core('item-mark.js');
export const SAFETY = core('safety.js');
export const { BY_ID, WEEKS } = core('item-index.js');
export const { COMPETENCIES, SKILL_LINES, isCompetency, lineOf } = core('competencies.js');
/** Each week's moves.js by week number. */
export const WEEK_MOVES = Object.fromEntries(createRequire(import.meta.url)(path.join(root, 'content', 'index.js')).WEEKS.map((w) => [w.week, w.moves]));
