// A classroom server in its own process, for answers-http.test.js, which stops it in the middle of a save.
// Env: DB (file), NOW (the server's clock), STOP (where to die, for the answer to STOP_ITEM):
//   inside   in the store's transaction, after the writes and before COMMIT
//   after    once everything is saved, before the reply
//   between  on a store that saves one thing at a time: after the answer, before the summary
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createSqliteDocStore } from '../classroom/store.js';
import { createClassroomApp } from '../classroom/app.js';
import { NEW_CLASS } from '../classroom/settings.js';

const { DB, NOW, STOP, STOP_ITEM } = process.env, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-stop-'));
fs.writeFileSync(path.join(dir, 'studio.html'), '<html><head></head></html>');
const die = () => process.kill(process.pid, 'SIGKILL');
let armed = false;
const exec = DatabaseSync.prototype.exec;
DatabaseSync.prototype.exec = function run(sql) { if (armed && STOP === 'inside' && sql === 'COMMIT') die(); return exec.call(this, sql); };
const store = await createSqliteDocStore(DB);
const { writeAll, put, create } = store;
if (STOP === 'between') delete store.writeAll;
else store.writeAll = async (list) => { armed = list.some((x) => x.create && x.doc.itemId === STOP_ITEM); const out = await writeAll(list); if (armed && STOP === 'after') die(); armed = false; return out; };
store.create = async (coll, id, doc) => { const out = await create(coll, id, doc); if (coll === 'answers' && doc.itemId === STOP_ITEM) armed = true; return out; };
store.put = async (coll, id, doc) => { if (armed && STOP === 'between' && coll === 'progress') die(); return put(coll, id, doc); };
const app = createClassroomApp({ store, env: { NODE_ENV: 'test', COOKIE_SECURE: 'off' }, siteDir: dir, setupToken: 's', newClass: NEW_CLASS, clock: () => Number(NOW) });
const server = app.listen(0, '127.0.0.1', () => console.log('PORT ' + server.address().port));
