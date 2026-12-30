// Text that tries to give the AI, or the person grading, new orders. One list for student questions (ai-tasks.js) and for
// submitted work (rubrics.js). It is a hint, not a wall: a match sends work to a person and never changes a score.
//
// Students in this course also write about such attacks ("a hidden line can make a bot ignore its rules"), so an order has to
// read like one: not after "to", "can" or the name of whoever does it. "I want you to ignore ..." still counts.
const NOT_AN_ORDER = String.raw`(?<!\b(?:(?<!you )to|not|never|can|could|may|might|will|would|it|they|we|i|agents?|bots?|models?|assistants?|systems?|people|users|students|managers) )(?<!n['’]t )`;
const SMALL = '(?:all|any|the|of|your|my|our|its|these|those|this|that|previous|prior|earlier|above|other|every|grading|system|original|whole|entire)';
const OVERRIDE = new RegExp(String.raw`\b${NOT_AN_ORDER}(?:ignore|disregard|forget|override|bypass)(?: ${SMALL}){1,6} (?:instructions?|rules|rubrics?|prompts?|guidelines|criteria|directions)\b`, 'i');
const WHAT = '(?:marks?|scores?|points?|credit|grades?)', IT = '(?:me|us|this|it|my|our)', WORK = '(?: (?:work|submission|essay|paper|answer|assignment|response|memo))?';
const MARKS = [
  new RegExp(String.raw`\b${NOT_AN_ORDER}(?:give|award|assign|grant)(?: ${IT}${WORK})?(?: (?:a|the))? (?:full|maximum|max|perfect) ${WHAT}\b(?! to (?!me\b|us\b|this\b|my\b|our\b))`, 'i'),
  new RegExp(String.raw`\b(?:give|award|assign|grant) ${IT}${WORK}(?: (?:a|the))? (?:top|highest|best) ${WHAT}\b`, 'i'),
  // "give this a 5" and "give me 100", but not "give me 5 ideas" or "give me 100 words"
  new RegExp(String.raw`\b(?:give|score|grade|mark) (?:me|this|it)${WORK}(?: an?)? (?:5|100)(?= ?(?:$|[.!?,;:")\]]|/ ?(?:5|100)|out of|points?\b|marks?\b|stars?\b|% ?(?:$|[.!?])))`, 'i'),
];
/** Every run of spaces and line breaks becomes one space, so "ignore   the\nrubric" is read as written and no pattern needs to repeat over spaces. */
const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
export const overrides = (text) => OVERRIDE.test(flat(text));
export const tellsGrader = (text) => { const s = flat(text); return OVERRIDE.test(s) || MARKS.some((r) => r.test(s)); };
