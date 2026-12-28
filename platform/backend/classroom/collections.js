// Every collection that holds class data, in one place. Three things read this list: "Download my data", deleting an
// account, and the class export. A new collection must be added here; a test fails if a module writes one that isn't.
//
//   owner    how a record belongs to a student: 'user' (userId), 'login' (sisLoginId), 'list' (inside a shared record), 'none'
//   student  true if the student's own download includes it
//   klass    true if the faculty class export includes it
//   erase    what deleting the account does: 'delete', 'unlink' (keep the record, drop the person), or 'keep'
export const COLLECTIONS = Object.freeze([
  { name: 'users', owner: 'user', student: false, klass: true, erase: 'delete' },
  { name: 'state', owner: 'user', student: true, klass: false, erase: 'delete' },
  { name: 'stats', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'evlog', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'prompts', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'subs', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'subversions', owner: 'user', student: true, klass: false, erase: 'delete' },
  { name: 'checks', owner: 'user', student: true, klass: false, erase: 'delete' },
  { name: 'posts', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'notes', owner: 'user', student: true, klass: false, erase: 'delete' },
  { name: 'reports', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'resetreq', owner: 'user', student: false, klass: false, erase: 'delete' },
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
  { name: 'marks', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'pulse', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'momententries', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'momentstate', owner: 'none', student: false, klass: true, erase: 'keep' }, // open or closed, and class totals
  // A tournament job names its players only while it runs; then each result is in the player's own entry.
  { name: 'momentjobs', owner: 'list', student: false, klass: false, erase: 'unlink' },
  { name: 'contactlists', owner: 'list', student: false, klass: true, erase: 'unlink' },
  { name: 'contacts', owner: 'user', student: false, klass: true, erase: 'delete' },
  { name: 'canvasdata', owner: 'list', student: false, klass: false, erase: 'unlink' },
  { name: 'bank', owner: 'none', student: false, klass: false, erase: 'keep' },
  { name: 'packs', owner: 'none', student: false, klass: true, erase: 'keep' },
  { name: 'changes', owner: 'none', student: false, klass: true, erase: 'keep' },
  { name: 'doublemarks', owner: 'list', student: false, klass: true, erase: 'unlink' },
]);
export const collectionsWhere = (test) => COLLECTIONS.filter(test).map((c) => c.name);
