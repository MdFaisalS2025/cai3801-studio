// Every collection that holds class data, in one place. Three things read this list: "Download my data", deleting an
// account, and the class export. A new collection must be added here; a test fails if a module writes one that isn't.
//
//   owner    how a record belongs to a person: 'user' (userId), 'login' (sisLoginId), 'list' (inside a shared record),
//            'account' (the account itself and its address; app.js removes these last), 'none'
//   also     other fields that tie a record to a person (a link they made, a note that names them)
//   unlink   a list inside the record whose rows carry userId; the person's rows are taken out
//   student  true if the student's own download includes it
//   klass    true if the faculty class export includes it
//   erase    what deleting the account does: 'delete', 'unlink' (keep the record, drop the person), or 'keep'
export const COLLECTIONS = Object.freeze([
  { name: 'users', owner: 'account', student: false, klass: true, erase: 'delete' },
  { name: 'state', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'stats', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'evlog', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'prompts', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'subs', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'subver', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'checks', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'posts', owner: 'user', student: true, klass: true, erase: 'delete', unlink: 'tags' },
  { name: 'notes', owner: 'user', student: true, klass: false, erase: 'delete', also: ['about'] },
  { name: 'reports', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'resetreq', owner: 'user', student: false, klass: false, erase: 'delete' },
  { name: 'podevents', owner: 'user', student: true, klass: false, erase: 'delete' },
  { name: 'emails', owner: 'account', student: false, klass: false, erase: 'delete' }, // keyed by address
  { name: 'sessions', owner: 'user', student: false, klass: false, erase: 'delete' },
  { name: 'tokens', owner: 'user', student: false, klass: false, erase: 'delete', also: ['by'] },
  { name: 'pushsubs', owner: 'user', student: false, klass: false, erase: 'delete' },
  { name: 'nudgelog', owner: 'user', student: false, klass: false, erase: 'delete' },
  { name: 'audit', owner: 'none', student: false, klass: true, erase: 'keep' }, // says a deletion happened, not whose
  // Spring 2027 features
  // by: ctx.eraseRoster(user) in roster.js erases these three and the student's account links (tokens with kind 'claim'
  // are keyed by login, not userId). A general loop must skip rows with `by`: someone still enrolled keeps their roster
  // row and group place, with userId, claimedAt and comfort cleared, and the login leaves groupevents.
  { name: 'roster', owner: 'login', student: true, klass: true, erase: 'delete', by: 'eraseRoster' },
  { name: 'tamembers', owner: 'login', student: true, klass: true, erase: 'delete', by: 'eraseRoster' },
  { name: 'tagroups', owner: 'none', student: false, klass: true, erase: 'keep' },
  // One row per event. A row about one student has sisLoginId; unlink sets it to null and keeps the row.
  { name: 'groupevents', owner: 'login', student: false, klass: true, erase: 'unlink', by: 'eraseRoster' },
  // Random ids only (staffId, studentId), so a deleted account leaves no name behind. accessrepeats counts repeats of a view.
  { name: 'accesslog', owner: 'none', student: false, klass: false, erase: 'keep' },
  { name: 'accessrepeats', owner: 'none', student: false, klass: false, erase: 'keep' },
  { name: 'answers', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'progress', owner: 'user', student: true, klass: true, erase: 'delete' },
  // Credit given or taken away by hand, with the reason. Add only.
  { name: 'creditfixes', owner: 'user', student: true, klass: true, erase: 'delete' },
  // Not in the class export: students are told that staff see totals only. The contact requests in it reach staff through the contact list.
  { name: 'pulse', owner: 'user', student: true, klass: false, erase: 'delete' },
  { name: 'goals', owner: 'none', student: false, klass: false, erase: 'keep' }, // the day's figures and the counts behind them, no names
  { name: 'weektotals', owner: 'none', student: false, klass: true, erase: 'keep' }, // a closed week's totals in bands, never worked out again
  // Whose "Stretch it" idea was a common one in a closed week. Only while the class setting commonIdea is on.
  { name: 'commonideas', owner: 'list', student: false, klass: false, erase: 'unlink' },
  { name: 'markdone', owner: 'none', student: false, klass: true, erase: 'keep' }, // when a TA finished a group's marking in Canvas
  { name: 'momententries', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'momentstate', owner: 'none', student: false, klass: true, erase: 'keep' }, // open or closed, and class totals
  // A tournament job names its players only while it runs; then each result is in the player's own entry.
  { name: 'momentjobs', owner: 'list', student: false, klass: false, erase: 'unlink' },
  // Staff records: in the class export, never in the student's own download. Rows carry userId and sisLoginId, because a
  // student with no account yet can be on a list. caseload.js adds an erase hook that covers both.
  { name: 'contactlists', owner: 'list', student: false, klass: true, erase: 'unlink' },
  { name: 'contacts', owner: 'login', student: false, klass: true, erase: 'delete' },
  { name: 'canvasdata', owner: 'list', student: false, klass: false, erase: 'unlink' },
  { name: 'bank', owner: 'none', student: false, klass: false, erase: 'keep' },
  // The course AI: how many requests a person made today (for their limit), and counts per class and day. No text.
  { name: 'aiuse', owner: 'user', student: true, klass: false, erase: 'delete' },
  { name: 'aibudget', owner: 'none', student: false, klass: false, erase: 'keep' },
  // Repairs, notes and the value ledger: for the student only, so not in the class export.
  { name: 'improve', owner: 'user', student: true, klass: false, erase: 'delete' },
  { name: 'ledger', owner: 'user', student: true, klass: false, erase: 'delete' },
  { name: 'packs', owner: 'none', student: false, klass: true, erase: 'keep' },
  { name: 'changes', owner: 'none', student: false, klass: true, erase: 'keep' },
  // One code per student, week and topic, deleted with its key when the week closes. packs.js adds an erase hook for them.
  { name: 'topiccodes', owner: 'none', student: false, klass: false, erase: 'keep' },
  { name: 'topickeys', owner: 'none', student: false, klass: false, erase: 'keep' },
  { name: 'doublemarks', owner: 'list', student: false, klass: true, erase: 'unlink' },
  // Private, ungraded Week 1 and Week 14 assessment records. Attempts and results belong to the student;
  // the frozen form version belongs to the class and contains no student data.
  { name: 'assessmentAttempts', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'assessmentFinals', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'assessmentCohorts', owner: 'none', student: false, klass: true, erase: 'keep' },
]);
export const collectionsWhere = (test) => COLLECTIONS.filter(test).map((c) => c.name);
