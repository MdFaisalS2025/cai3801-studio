// Class settings that turn whole features on or off. Every feature module asks settingsOf(cls); nothing reads cls.features directly.
// LEGACY is what a class made before these settings existed keeps. NEW_CLASS is what server.js gives a class made now.
export const LEGACY = Object.freeze({
  metRubric: false,         // new weekly work gets four rows, met or not met (rubric version 4). Work already handed in keeps its rubric
  gradebook: 'studio',      // 'studio': submit and grade here. 'canvas': Canvas is the only place for submissions and grades
  serverMarking: false,     // answers are marked on the server; credit and progress come from them
  pods: true,               // Study Pods
  aiGrading: true,          // the AI first pass on submissions
  aiSource: 'student',      // the tutor and AI tools: 'student' (each person's own key, from their own browser), 'usf' (one model on this server), 'off'
  groups: false,            // TA groups decide who a TA can see (otherwise: sections)
  groupGoal: false,         // students see their own group's completion figure
  courseGoal: false,        // students see one course-wide completion figure
  commonIdea: false,        // "Stretch it" may say an idea was among the most common that week
  goalTarget: 80,           // percent of active members who finish the four moves
  minCell: 10,              // no total is shown for fewer people than this
  contactSize: 12,          // students on a TA's weekly contact list
  firstWeek: 1,             // the first week run in the Studio (earlier weeks ran in Canvas)
  caughtItWeek: 6,          // "Caught it" marks appear from this week
  improve: false,           // "Repair one skill" after the week's checks. Ungraded, shown to the student only
  ledger: false,            // the value ledger: who gains, one number, the cost and the risk of each week's idea
  topicRow: false,          // new weekly work gets a fifth row for the week's main topic (needs metRubric)
  fileCheck: false,         // "Check my file" in the week 5 lab. Off until staff have checked 30 real files by hand
});
export const NEW_CLASS = Object.freeze({ ...LEGACY, gradebook: 'canvas', serverMarking: true, metRubric: true, pods: false, aiGrading: false, groupGoal: true, courseGoal: true, improve: true, ledger: true, topicRow: true, caughtItWeek: 5 });

export const CHOICES = { gradebook: ['studio', 'canvas'], aiSource: ['student', 'usf', 'off'] };
export const RANGES = { goalTarget: [50, 100], minCell: [10, 50], contactSize: [5, 20], firstWeek: [1, 14], caughtItWeek: [1, 14] };

export function settingsOf(cls) { return { ...LEGACY, ...(cls?.features || {}) }; }

/** Keeps only known settings with allowed values. Anything else is dropped, so a bad request can't store junk. */
export function cleanSettings(v) {
  const out = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [k, def] of Object.entries(LEGACY)) {
    const x = v[k];
    if (typeof def === 'boolean') { if (typeof x === 'boolean') out[k] = x; }
    else if (CHOICES[k]) { if (CHOICES[k].includes(x)) out[k] = x; }
    else if (Number.isInteger(x) && x >= RANGES[k][0] && x <= RANGES[k][1]) out[k] = x;
  }
  return out;
}
