// The Studio page as a student in a class with server marking gets it: without the practice keys, hints, AI answers,
// examples and samples. studio.html is built for the open demo too, and the demo marks answers in the page, so it holds
// all of them. In these classes a student's page asks the server instead (answers.js), which sends each part when it is due.
import { BY_ID, WEEK_MOVES } from './core-files.js';
import { M } from './moments-core.js';

const js = (x) => JSON.stringify(x).split('<').join('\\u003c').split(String.fromCharCode(0x2028)).join('\\u2028').split(String.fromCharCode(0x2029)).join('\\u2029');
const each = (fn) => Object.fromEntries(Object.keys(WEEK_MOVES).map((w) => [w, fn(WEEK_MOVES[w] || {}, +w)]));
/* Class activities. Votes, planted errors and the contest have answers staff release later, so the page gets those only
   from moments.js. The other kinds are ungraded and run in the page (a scripted talk, a bot, a bargaining game), so their
   script has to be there. Nothing from them counts for credit or progress. */
const RUNS_IN_PAGE = ['call', 'teach', 'bot', 'tournament', 'portfolio'];
function activity(week, moves) {
  const { type, title, minutes, steps, online, data } = M.resolveMoment(week, moves);
  return { type, title, minutes, steps, online, data: RUNS_IN_PAGE.includes(type) ? data : {} };
}
const openParts = ({ story, boss, ...moves }, week) => ({
  story: story ? { act: story.act, title: story.title, text: story.text } : null,
  boss: boss ? { title: boss.title, prompt: boss.prompt, checks: boss.checks, client: boss.client } : null, // the client meeting runs in the page
  moment: activity(week, moves),
});
// Only what is named here goes out, so a new field in a week file stays on the server until someone adds it.
const PARTS = [
  ['const LSETS=', '\nconst MISSIONS=', () => each(() => [])],
  ['const MOVES=', '\nconst WEEK_MOVES=', () => each(openParts)],
  ['const REPAIRS=', '\n', () => ({})],
  ['const PLANS=', '\n', () => ({})],
  ['const PRACTICE=', '\n', () => ({})],
  ['const CASE_SAMPLE=', '\n', () => null], // the extra case a class opens by meeting its goal
];

/* Some checks inside the readings are the same question as a marked one, with its answer. Students don't get those.
   Two texts are the same question when half their words are shared, in the question, the options or the explanation. */
const words = (x) => new Set(String(x ?? '').toLowerCase().match(/[a-z0-9]{3,}/g) || []);
const alike = (a, b) => { const both = [...a].filter((x) => b.has(x)).length; return both > 0 && both / (a.size + b.size - both) >= 0.5; };
const texts = (x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(texts) : []);
const marked = Object.values(BY_ID).map(({ item: it }) => ({ q: words(it.q), o: words(texts(it.o).join(' ')), why: texts([it.w, it.no, it.ai]).map(words) }));
const repeats = (e) => { const q = words(e.q), o = words(e.o.join(' ')), w = words(e.w); return marked.some((m) => alike(q, m.q) || alike(o, m.o) || m.why.some((x) => alike(w, x))); };

/** The reading companion without the questions that repeat a marked one. */
export function studentCompanion(html) {
  const from = 'const R={', i = html.indexOf(from);
  if (i < 0) return html;
  const j = html.indexOf('\nconst GLOSS_EXTRA', i);
  if (j < 0) throw new Error('companion.html has changed, so its repeated questions can\'t be taken out. Check student-page.js.');
  const R = new Function(`return ${html.slice(i + from.length - 1, j).trim().replace(/;$/, '')}`)(); // our own file, the same way build-studio.js reads it
  for (const r of Object.values(R)) {
    if (r.ex) r.ex = r.ex.filter((e) => !repeats(e));
    // "Your turn" boxes too. The section stays, because later sections are found by their place.
    for (const s of r.sec || []) if (s.call && repeats({ q: s.call.case, o: s.call.o, w: s.call.why })) { delete s.call; s.p = [...(s.p || []), "The question for this section is in the week's practice set."]; }
  }
  return `${html.slice(0, i)}const R=${js(R)};${html.slice(j)}`;
}

function without(html, parts) {
  let out = html;
  for (const [from, to, data] of parts) {
    const i = out.indexOf(from), j = i < 0 ? -1 : out.indexOf(to, i + from.length);
    if (j < 0 || out.indexOf(from, i + 1) >= 0) throw new Error(`studio.html has changed, so its answer keys can't be taken out (${from.trim()}). Run node build-site.js, then check student-page.js.`);
    out = `${out.slice(0, i)}${from}${js(data())};${out.slice(j)}`;
  }
  return out;
}
/** A student's page in a class that marks answers in the page. It keeps the practice keys, because the page needs them.
 *  The class plans are for staff and the repairs need server marking, so neither goes to a student. */
export const withoutStaffParts = (html) => (/\b(LSETS|MOVES|PLANS)\b/.test(html) ? without(html, PARTS.filter(([from]) => /REPAIRS|PLANS/.test(from))) : html);

/** Throws when the page is not laid out as expected: no page is better than one with the keys in it. */
export function studentPage(html) {
  if (!/\b(LSETS|MOVES|PRACTICE)\b/.test(html)) return html; // a stand-in page in a test
  const out = without(html, PARTS);
  const from = 'const COMP_HTML=', i = out.indexOf(from), j = out.indexOf('\n', i);
  if (i < 0) throw new Error('studio.html has changed: the readings are missing. Check student-page.js.');
  const comp = studentCompanion(JSON.parse(out.slice(i + from.length, j).trim().replace(/;$/, '')));
  return `${out.slice(0, i)}${from}${JSON.stringify(comp).replace(/<\//g, '<\\/')};${out.slice(j)}`;
}
