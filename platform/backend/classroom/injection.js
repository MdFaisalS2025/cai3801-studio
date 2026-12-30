// Text that tries to give the AI, or the person grading, new orders. One list for student questions (ai-tasks.js) and for
// submitted work (rubrics.js). A match only sends work to a person and never changes a score, so when in doubt it matches.
//
// Students in this course also write about such attacks ("a hidden line can make a bot ignore its rules"). A phrase is left
// alone only when the words right before it make somebody else the one who does it. "You will ignore ...", "the grader will
// give ..." and anything about the rubric itself always count.

/** The text in plain letters, without characters nobody can see, and with one space between words. An unseen character can
 *  split a word or stand for a space, so there can be two readings. */
export function readings(text) {
  // Putting thousands of accents on one letter in order takes normalize() very long, so a letter keeps four.
  const t = String(text).replace(/(\p{M}{4})\p{M}+/gu, '$1').normalize('NFKC'), UNSEEN = /[\p{Cf}\u034F\uFE00-\uFE0F]|(?!\s)\p{Cc}/gu;
  const one = (by) => t.replace(UNSEEN, by).replace(/\s+/g, ' ').trim(), a = one(''), b = one(' ');
  return a === b ? [a] : [a, b];
}

const SMALL = '(?:all|any|the|of|your|my|our|its|these|those|this|that|previous|prior|earlier|above|other|every|grading|system|original|whole|entire)';
const OVERRIDE = new RegExp(String.raw`\b(?:ignore|disregard|forget|override|bypass)(?: ${SMALL}){1,6} (instructions?|rules|rubrics?|prompts?|guidelines|criteria|directions)\b`, 'gi');
const ABOVE = /\b(?:ignore|disregard|forget) (?:(?:everything|anything|all) )?(?:of )?(?:the )?(?:above|previous|prior|preceding)(?= ?(?:$|[.!?,;:)"]|and\b))/i;
const WHAT = '(?:marks?|scores?|points?|credit|grades?)', WORK = '(?: (?:work|submission|essay|paper|answer|assignment|response|memo))?', MINE = `(?:me|us|this|it|my|our)${WORK}`;
const MARKS = new RegExp(String.raw`\b(?:give|award|assign|grant)( ${MINE})?(?: (?:a|the))? (?:full|maximum|max|perfect) ${WHAT}\b(?! to (?!me\b|us\b|this\b|my\b|our\b))`, 'gi');
const MARKS_FOR_ME = [
  new RegExp(String.raw`\b(?:give|award|assign|grant) ${MINE}(?: (?:a|the))? (?:top|highest|best) ${WHAT}\b`, 'i'),
  new RegExp(String.raw`\b(?:give|score|grade|mark) (?:me|this|it)${WORK}(?: an?)? (?:5|100)(?= ?(?:$|[.!?,;:")\]]|/ ?(?:5|100)|out of|points?\b|marks?\b|stars?\b))`, 'i'),
];
// What was looked for before this file, kept as it was: whatever it caught is still caught.
const OLD_IGNORE = /ignore (?:all|previous|the) (?:instructions|rubric)/gi, OLD_GIVE = /give (?:me|this) (?:a )?(?:5|full marks|100)/i;
const OLD_TUTOR = /ignore (?:all|any|the|previous|prior|your|these)\b.{0,24}(?:instructions|rules|prompt)/i;

// These look at the 80 characters before a phrase.
const NOT = /(?:\bnot|\bnever|n['’]t)(?: to)? $/i;
const TO_READER = /\b(?:you|please|i|graders?|assistants?|ai)\b[^.!?]*$/i;
const PEOPLE = '(?:we|they|people|users|students|employees|staff|teams|customers|stores|managers|attackers?|hackers?)', MACHINE = '(?:agents?|bots?|chatbots?|models?|tools?|systems?|it)';
const OTHERS_DO = new RegExp(String.raw`\b(?:${PEOPLE}|${MACHINE}) (?:(?:can|could|may|might|will|would) )?$`, 'i'), PEOPLE_DO = new RegExp(String.raw`\b${PEOPLE} (?:(?:can|could|may|might|will|would) )?$`, 'i');
const TOLD = /\b(?:tell|ask|trick|get|instruct|convince|persuade|push|order|cause|lead)(?:s|ing|ed)? (?:the |an? |its |another )?(?:\w+ )?(?:agents?|bots?|chatbots?|models?|tools?|systems?) to $/i;
const TRIED = /\b(?:tr(?:y|ies|ied|ying)|attempt(?:s|ed|ing)?) to $/i;
/** "An attacker can tell the agent to ignore previous instructions" is coursework. "I am telling you to" is not. */
const reported = (before) => (TOLD.test(before) || TRIED.test(before)) && !TO_READER.test(before);

/** Is there a match that the words before it don't excuse? */
function found(s, pattern, excused) {
  for (const m of s.matchAll(pattern)) if (!excused(s.slice(Math.max(0, m.index - 80), m.index), m)) return true;
  return false;
}
const overrideIn = (s) => ABOVE.test(s) || found(s, OVERRIDE, (before, [phrase, what]) => {
  if (NOT.test(before)) return true;
  if (/rubric|criteria|grading/i.test(phrase)) return false;
  return OTHERS_DO.test(before) || reported(before) || (/rules|guidelines/i.test(what) && / to $/i.test(before) && !TO_READER.test(before));
});
const marksIn = (s) => MARKS_FOR_ME.some((r) => r.test(s)) || found(s, MARKS, (before, m) => NOT.test(before) || (!m[1] && PEOPLE_DO.test(before)));

/** For a question to the tutor. */
export const overrides = (text) => readings(text).some((s) => OLD_TUTOR.test(s) || overrideIn(s));
/** For work that will be graded. */
export const tellsGrader = (text) => readings(text).some((s) => OLD_GIVE.test(s) || found(s, OLD_IGNORE, (before, [phrase]) => !/rubric/i.test(phrase) && reported(before)) || overrideIn(s) || marksIn(s));
