// Counts the AI chat text left in saved progress from before the Studio stopped storing it, and clears it when told to.
//   node scripts/clear-ai-text.mjs            counts only (the same as --dry-run)
//   node scripts/clear-ai-text.mjs --apply    clears it. This can't be undone.
// Before --apply: back up the database and stop the server (see BACKEND.md). Uses the same settings as the
// server: CLASS_STORE, CLASS_DB. Prints numbers only, never names or text.
import { createDocStore } from '../classroom/store.js';
import { clearAIText } from '../classroom/ai-text.js';

const args = process.argv.slice(2), unknown = args.filter((a) => !['--dry-run', '--apply'].includes(a));
if (unknown.length || (args.includes('--apply') && args.includes('--dry-run'))) {
  console.error(unknown.length ? `Unknown option: ${unknown.join(' ')}. Use --dry-run or --apply.` : 'Choose --dry-run or --apply, not both.');
  process.exit(2);
}
const apply = args.includes('--apply');
const store = await createDocStore(process.env);
try {
  // The lease heartbeat says whether a server is using this database right now.
  const lease = apply ? await store.get('meta', 'lease') : null;
  if (lease && !lease.released && Date.now() - lease.beat < 90_000) { console.error('A classroom server is using this database. Stop it first, then run this again.'); process.exitCode = 1; }
  else {
    const r = await clearAIText(store, { apply });
    console.log(`${r.withText} of ${r.records} saved-progress records hold AI chat text, from ${r.people} people.`);
    for (const [k, n] of Object.entries(r.kinds).sort()) console.log(`  ${k}: ${n}`);
    console.log(`Prompts students agreed to save for the teaching team: ${r.savedPrompts} (not touched by this script).`);
    console.log(apply ? `Cleared ${r.cleared} records.` : 'Count only. Nothing was changed. Use --apply to clear.');
  }
} finally { await store.close?.(); }
