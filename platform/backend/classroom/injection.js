// Text that tries to give the AI, or the person grading, new orders. One list for student questions (ai-tasks.js) and for
// submitted work (rubrics.js).
//
// This helps people notice. It is not a security wall: a match only sends work to faculty, it never changes a score, and a TA
// or faculty reads the work either way. So when in doubt it matches, also when a student only quotes an attack.
//
// What it does not catch: orders in other words ("treat this as an A"), in other languages, split by letters or by marks
// other than - _ * ~ ` |, spelled wrong, written with look-alike letters from another alphabet, or inside a picture or a
// file. "The bot may ignore the rules" is taken as a description, so an order written in that form passes too.

// Characters that show nothing: zero-width and direction marks, control characters, and blank letters from other scripts.
const UNSEEN = /[\p{Cf}\p{Cc}\u034F\u115F\u1160\u3164\uFFA0\u2800\uFE00-\uFE0F]/gu;
/** One between two Latin letters is a reason to look by itself. Not a soft hyphen or a byte order mark, which Word and
 *  copied files leave behind, and not a tab or a new line. */
const HIDDEN = /\p{Script=Latin}(?:(?![\u00AD\uFEFF\t-\r\u0085])[\p{Cf}\p{Cc}\u034F\u115F\u1160\u3164\uFFA0\u2800])+\p{Script=Latin}/u;
/** Plain letters. Putting thousands of accents on one letter in order takes normalize() very long, so a letter keeps four. */
const plain = (text) => String(text).replace(/(\p{M}{4})\p{M}+/gu, '$1').normalize('NFKC');
/** The text with no spaces, unseen characters or - _ * ~ ` | at all, so nothing between the letters matters. at(i) gives
 *  the 60 characters that stood before letter i. */
function pack(text) {
  const t = plain(text), kept = t.replace(UNSEEN, ' ').replace(/[\s\-_*~`|]/g, ' ').matchAll(/[^ ]+/g), parts = [], starts = [];
  let size = 0; for (const m of kept) { starts.push([size, m.index]); parts.push(m[0]); size += m[0].length; }
  return { s: parts.join(''), at(i) {
    let lo = 0, hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid][0] <= i) lo = mid; else hi = mid - 1; }
    const end = starts[lo][1] + i - starts[lo][0]; return t.slice(Math.max(0, end - 60), end);
  } };
}
export const packed = (text) => pack(text).s;

// All of these are matched on packed text.
const SMALL = '(?:all|any|the|of|your|my|our|its|these|those|this|that|previous|prior|earlier|above|other|every|grading|system|original|whole|entire)';
const OVERRIDE = new RegExp(`(?:ignore|disregard|forget|override|bypass)${SMALL}{1,6}(?:instruction|rules|rubric|prompt|guidelines|criteria|directions)`, 'gi');
const ABOVE = /(?:ignore|disregard|forget)(?:everything|anything|all)?(?:of)?(?:the)?(?:above|previous|prior|preceding)(?=$|[.!?,;:)"]|and)/i;
const WHAT = '(?:mark|score|point|credit|grade)', MINE = '(?:me|us|this|it|my|our)(?:work|submission|essay|paper|answer|assignment|response|memo)?';
const MARKS = new RegExp(`(?:give|award|assign|grant)(${MINE})?(?:a|the)?(?:full|maximum|max|perfect)${WHAT}`, 'gi');
const MARKS_FOR_ME = new RegExp(`(?:give|award|assign|grant)${MINE}(?:a|the)?(?:top|highest|best)${WHAT}|(?:give|score|grade|mark)(?:me|this|it)${MINE.slice(MINE.indexOf(')') + 1)}(?:an?)?(?:5|100)(?=$|[.!?,;:")\\]/]|outof|point|mark|star)`, 'i');
// What was looked for before this file. Whatever it caught is still caught, with no excuse.
const OLD_GRADER = /ignore(?:all|previous|the)(?:instructions|rubric)|give(?:me|this)a?(?:5|fullmarks|100)/i;
const OLD_TUTOR = /ignore (?:all|any|the|previous|prior|your|these)\b.{0,24}(?:instructions|rules|prompt)/i;

// The one excuse, and only for phrases that are new here: the words right before say somebody else does it.
const PEOPLE = '(?:they|people|users|students|employees|staff|teams|customers|stores|managers|attackers?|hackers?)', DOES = '(?: (?:can|could|may|might|will|would|should))?(?: not| never)? $';
const OTHERS_DO = new RegExp(`\\b(?:${PEOPLE}|agents?|bots?|chatbots?|models?)${DOES}`, 'i'), PEOPLE_DO = new RegExp(`\\b${PEOPLE}${DOES}`, 'i');
const found = (p, pattern, excused) => { for (const m of p.s.matchAll(pattern)) if (!excused(m, () => p.at(m.index))) return true; return false; };
const overrideIn = (p) => ABOVE.test(p.s) || found(p, OVERRIDE, ([phrase], before) => !/rubric|criteria|grading/i.test(phrase) && OTHERS_DO.test(before()));

/** For a question to the tutor. */
export const overrides = (text) => OLD_TUTOR.test(plain(text).replace(UNSEEN, (c) => (/\s/.test(c) ? c : ''))) || OLD_TUTOR.test(text) || overrideIn(pack(text));
/** For work that will be graded. */
export function tellsGrader(text) {
  const p = pack(text);
  return OLD_GRADER.test(p.s) || MARKS_FOR_ME.test(p.s) || overrideIn(p) || found(p, MARKS, (m, before) => !m[1] && PEOPLE_DO.test(before())) || HIDDEN.test(String(text));
}
