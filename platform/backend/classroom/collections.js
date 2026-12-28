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
  { name: 'roster', owner: 'login', student: false, klass: true, erase: 'delete' },
  { name: 'tamembers', owner: 'login', student: false, klass: true, erase: 'delete' },
  { name: 'tagroups', owner: 'none', student: false, klass: true, erase: 'keep' },
  { name: 'groupevents', owner: 'list', student: false, klass: true, erase: 'unlink' },
  { name: 'accesslog', owner: 'list', student: false, klass: false, erase: 'keep' },
  { name: 'answers', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'progress', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'marks', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'pulse', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'momententries', owner: 'user', student: true, klass: true, erase: 'delete' },
  { name: 'contactlists', owner: 'list', student: false, klass: true, erase: 'unlink' },
  { name: 'contacts', owner: 'user', student: false, klass: true, erase: 'delete' },
  { name: 'canvasdata', owner: 'list', student: false, klass: false, erase: 'unlink' },
  { name: 'bank', owner: 'none', student: false, klass: false, erase: 'keep' },
  { name: 'packs', owner: 'none', student: false, klass: true, erase: 'keep' },
  { name: 'changes', owner: 'none', student: false, klass: true, erase: 'keep' },
  { name: 'doublemarks', owner: 'list', student: false, klass: true, erase: 'unlink' },
]);
export const collectionsWhere = (test) => COLLECTIONS.filter(test).map((c) => c.name);
