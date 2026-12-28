// Checks the public links in the readings, lessons and guides. Run: node tools/check-links.mjs
// A site that blocks robots (401, 403, 429) or is busy (5xx) is listed but doesn't fail the check.
import fs from 'node:fs';

const FILES = ['companion.html', 'reviewed-reading-content.js', 'studio-lessons.js', 'studio.src.html', ...fs.readdirSync('.').filter((f) => f.endsWith('.md')), ...fs.readdirSync('docs').filter((f) => f.endsWith('.md')).map((f) => 'docs/' + f)];
// pages that need a sign-in, and addresses that are only examples
const SKIP = /usflearn\.instructure\.com|sharepoint\.com|claude\.ai|localhost|127\.0\.0\.1|example\.|YOUR-|\.\.\.|w3\.org\/2000|fonts\.g|[${<*]|^https:\/\/$/;

const found = new Map();
for (const f of FILES) for (const m of fs.readFileSync(f, 'utf8').matchAll(/https:\/\/[^\s"'`<>\\|]+/g)) {
  let url = m[0].replace(/[.,;:]+$/, '');
  while (url.endsWith(')') && !url.includes('(')) url = url.slice(0, -1);
  url = url.replace(/\)[^/]*$/, (t) => (url.includes('(') ? t : ''));
  if (!SKIP.test(url)) found.set(url, f);
}

async function check(url) {
  let last = '';
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'Mozilla/5.0 (link check)' } });
      await r.body?.cancel();
      if (r.ok) return null;
      last = r.status;
      if (r.status === 404 || r.status === 410) return { broken: true, why: r.status };
    } catch (e) { last = e.cause?.code || e.name; }
  }
  return { broken: last === 'ENOTFOUND', why: last };
}

const queue = [...found.keys()].sort(), bad = [], unsure = [];
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let url = queue.shift(); url; url = queue.shift()) {
    const r = await check(url);
    if (r) (r.broken ? bad : unsure).push(`${r.why}  ${url}  (${found.get(url)})`);
  }
}));
console.log(`${found.size} links checked`);
if (unsure.length) console.log('\nCould not confirm (check by hand if it repeats):\n' + unsure.join('\n'));
if (bad.length) { console.log('\nBroken:\n' + bad.join('\n')); process.exitCode = 1; }
