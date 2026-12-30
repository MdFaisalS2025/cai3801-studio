// What students type to an AI, and its answers, stay in their own browser. The list of where that text sits in
// saved progress is core/ai-text.js, the same file the page uses, so the two can't drift apart.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
function load() {
  for (const p of [process.env.CASE_CORE && path.join(path.dirname(process.env.CASE_CORE), 'ai-text.js'), path.join(here, '..', 'core', 'ai-text.js'), path.join(here, '..', '..', '..', 'core', 'ai-text.js')]) {
    // run as a plain script with its own module object, like core/case-core.js (see app.js)
    if (p && fs.existsSync(p)) { const m = { exports: {} }; new Function('module', 'exports', fs.readFileSync(p, 'utf8'))(m, m.exports); return m.exports; }
  }
  // Without the list the server would store chats, so it does not start.
  throw new Error('core/ai-text.js is missing. The server needs it to keep AI chats out of saved progress.');
}
const LIST = load();

/** Saved progress without AI text. Used on every save and on everything read back. */
export const stripAIText = (app, data) => LIST.strip(app, data);

/**
 * AI text an older version of the Studio stored with a student's progress, or null. It is theirs, so it is not dropped:
 * a save moves it to oldText on the same record, the student's own page is given it until that page says it has kept it
 * in the browser (POST /me/state/:app/kept), and then it is deleted. Nobody else is ever sent it.
 */
export function oldAIText(s) {
  if (!s) return null;
  const all = LIST.combine(LIST.split(s.app, s.data).ai, s.oldText);
  return Object.keys(all).length ? all : null;
}
/** A saved-progress record without any AI text. */
export const withoutAIText = ({ oldText: _t, ...s }) => ({ ...s, data: LIST.strip(s.app, s.data) });

/**
 * Old AI text in saved progress: counts it, and with { apply: true } clears it. Nothing else in a record changes.
 * Returns numbers only, never the text. Prompts a student agreed to save (the prompts collection) are counted
 * and left alone. Run it with the server stopped: scripts/clear-ai-text.mjs.
 */
export async function clearAIText(store, { apply = false } = {}) {
  const out = { applied: !!apply, records: 0, withText: 0, people: 0, cleared: 0, savedPrompts: (await store.find('prompts')).length, kinds: {} };
  const people = new Set();
  for (const s of await store.find('state')) {
    out.records += 1;
    const n = LIST.count(s.app, { ...(s.data || {}), ...oldAIText(s) }), kinds = Object.keys(n);
    if (!kinds.length) continue;
    out.withText += 1; people.add(s.userId);
    for (const k of kinds) out.kinds[`${s.app}.${k}`] = (out.kinds[`${s.app}.${k}`] || 0) + n[k];
    if (apply) { await store.put('state', s.id, withoutAIText(s)); out.cleared += 1; }
  }
  out.people = people.size;
  return out;
}
