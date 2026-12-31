// A page left open from one account can't read or write the account signed in now. Fictional people.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './helpers.mjs';
import { NO_PAGE } from '../classroom/app.js';

const routes = (router) => router.stack.filter((l) => l.route).flatMap((l) => Object.keys(l.route.methods).map((m) => ({ m: m.toUpperCase(), path: l.route.path })));
const fill = (p) => p.replace(/:\w+/g, 'x');
/** The whole database as text, without the sign-in times. */
const everything = async (store) => { const out = {}; for (const c of ['users', 'classes', 'state', 'stats', 'evlog', 'subs', 'subver', 'answers', 'progress', 'notes', 'accesslog', 'contacts', 'sessions', 'reports', 'tokens']) out[c] = (await store.find(c)).map(({ lastSeen: _l, ...x }) => x); return JSON.stringify(out); };

test('every write says whose page it comes from; only signing in, joining, links and setup work without', async (t) => {
  const x = await boot(); t.after(x.close); const me = (await x.fac('GET', '/api/c/whoami')).d.user.id, all = routes(x.app.locals.api), writes = all.filter((r) => r.m !== 'GET');
  assert.ok(me && writes.length > 60, `${writes.length} write routes`);
  assert.deepEqual(writes.filter((r) => NO_PAGE.some((p) => p.test(fill(r.path)))).map((r) => r.path).sort(),
    ['/claim/info', '/claim/use', '/join', '/link/info', '/link/use', '/login', '/logout', '/reset-request', '/setup', '/token/:t'], 'a new route without an account belongs on this list, on purpose');
  const before = await everything(x.db);
  for (const r of writes) {
    const url = '/api/c' + fill(r.path), other = await x.fac(r.m, url, {}, { 'x-cai-user': 'usr_someone_else' });
    assert.deepEqual([other.s, other.d.error, Object.keys(other.d).sort().join()], [409, 'other_account', 'error,message'], `${r.m} ${r.path} from another person's page`);
    if (NO_PAGE.some((p) => p.test(fill(r.path)))) continue;
    const none = await x.fac(r.m, url, {}, { 'x-cai-user': undefined });
    assert.deepEqual([none.s, none.d.error], [409, 'old_page'], `${r.m} ${r.path} without an account`);
  }
  for (const r of all.filter((y) => y.m === 'GET')) {
    const got = await x.fac('GET', '/api/c' + fill(r.path), undefined, { 'x-cai-user': 'usr_someone_else' });
    assert.deepEqual([got.s, got.d.error, Object.keys(got.d).sort().join()], [409, 'other_account', 'error,message'], `GET ${r.path} from another person's page`);
  }
  assert.equal(await everything(x.db), before, 'nothing was written or logged');
  assert.equal((await x.fac('GET', '/api/c/session', undefined, { 'x-cai-user': me })).s, 200);
  assert.equal((await x.client()('POST', '/api/c/me/events', { events: [] }, { 'x-cai-user': me })).s, 401, 'signed out is said first');
});
test('writes outside the class API are only the reminder job and the browser\'s own security reports', async (t) => {
  const x = await boot(); t.after(x.close);
  assert.deepEqual(routes(x.app.router).filter((r) => r.m !== 'GET').map((r) => r.path).sort(), ['/api/c/cron/nudges', '/api/csp-report']);
});
test('a page left open from one student never saves into the next student\'s account', async (t) => {
  const x = await boot(); t.after(x.close); const a = await x.join('Maya Example'), b = await x.join('Riley Example');
  const maya = (await a('GET', '/api/c/whoami')).d.user.id;
  const r = await b('PUT', '/api/c/me/state/studio', { data: { note: 'MAYA' }, baseRev: 0 }, { 'x-cai-user': maya });
  assert.deepEqual([r.s, r.d.error], [409, 'other_account']); assert.equal((await b('GET', '/api/c/me/state/studio')).d.data, null);
  assert.equal((await b('PUT', '/api/c/me/state/studio', { data: { note: 'RILEY' }, baseRev: 0 })).s, 200);
});
test('the reminder job counts a student\'s open moves as /me/progress does', async (t) => {
  // week 1 is due on Sunday January 17; it is Saturday, 3 pm in the course time zone
  const now = Date.parse('2027-01-16T15:00:00-05:00');
  const x = await boot({ clock: () => now, env: { CRON_TOKEN: 'tick' }, setup: { termStart: '2027-01-11', breakStart: '2027-03-15' } }); t.after(x.close);
  const cls = await x.db.get('classes', x.cid); await x.db.put('classes', x.cid, { ...cls, features: { ...cls.features, serverMarking: true } });
  const s = await x.join('Maya Example'), u = await x.db.get('users', s.id), steps = ['w1-read', 'w1-practice', 'w1-build', 'w1-reflect'];
  await x.db.put('users', s.id, { ...u, notify: { push: true, tz: 300 } }); await x.db.put('stats', s.id, { userId: s.id, classId: x.cid, weeks: { 1: steps }, quiz: {}, tutorQ: 0, lastTs: null });
  const tick = async () => { await fetch(x.base + '/api/c/cron/nudges', { method: 'POST', headers: { 'x-cron-token': 'tick' } }); return (await x.db.find('nudgelog')).filter((r) => /:due:w1$/.test(r.id)).length; };
  const w1 = async () => (await s('GET', '/api/c/me/progress')).d.weeks.find((w) => w.week === 1), open = (w) => w.required.filter((m) => !w.moves[m].done).length;
  assert.ok(open(await w1()) > 0); assert.equal(await tick(), 1);
  // every required move done: nothing left to remind about
  const items = {}, at = new Date(now).toISOString();
  const wk = (await s('GET', '/api/c/me/weeks/1')).d; for (const v of wk.items) items[v.id] = { week: 1, at, tries: 1, before: 0 };
  // all four steps and Judge it are done, the other required moves aren't: still a reminder
  await x.db.put('progress', s.id, { userId: s.id, classId: x.cid, seq: 1, n: 1, items, weeks: { 1: { judge: true } } }); await x.db.del('nudgelog', `${s.id}:due:w1`);
  const some = await w1(); assert.ok(some.moves.judge.done && open(some) > 0); assert.equal(await tick(), 1);
  for (const k of ['design', 'say', 'stretch']) items[`w01-${k}`] = { week: 1, at, own: at, tries: 1, before: 0 };
  await x.db.put('progress', s.id, { userId: s.id, classId: x.cid, seq: 1, n: 1, items, weeks: { 1: { judge: true } } }); await x.db.del('nudgelog', `${s.id}:due:w1`);
  assert.equal(open(await w1()), 0); assert.equal(await tick(), 0);
});
test('old AI text is confirmed and handed over only to its owner', async (t) => {
  const x = await boot(); t.after(x.close); const a = await x.join('Maya Example'), b = await x.join('Riley Example'), get = (s, app = 'studio') => x.db.get('state', `${s.id}:${app}`);
  for (const [s, word] of [[a, 'MAYATEXT'], [b, 'RILEYTEXT']]) for (const app of ['studio', 'lab', 'companion']) await x.db.put('state', `${s.id}:${app}`, { userId: s.id, classId: x.cid, app, data: {}, oldText: { wfb: { a: word } }, rev: 1 });
  // Maya's page is still open when Riley signs in: neither copy goes, and nothing comes back
  for (const app of ['studio', 'lab', 'companion']) for (const h of [{ 'x-cai-user': a.id }, { 'x-cai-user': undefined }]) {
    const r = await b('POST', `/api/c/me/state/${app}/kept`, {}, h); assert.deepEqual([r.s, Object.keys(r.d).sort().join()], [409, 'error,message']);
    assert.ok((await get(a, app)).oldText && (await get(b, app)).oldText);
  }
  const page = await b('GET', '/api/c/me/export', undefined, { 'x-cai-user': a.id }); assert.equal(page.s, 409); assert.doesNotMatch(JSON.stringify(page.d), /TEXT/);
  assert.equal((await b('POST', '/api/c/me/state/studio/kept', {})).s, 200); assert.equal((await get(b)).oldText, undefined); assert.ok((await get(a)).oldText);
});
