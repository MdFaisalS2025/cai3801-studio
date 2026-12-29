// The same document-store contract on every backend we ship: memory, SQLite (node:sqlite), libSQL/Turso (local file).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMemoryDocStore, createSqliteDocStore, createLibsqlDocStore } from '../classroom/store.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cls-store-'));
const makers = {
  memory: async () => createMemoryDocStore(),
  sqlite: async () => createSqliteDocStore(path.join(dir, 'a.db')),
  libsql: async () => createLibsqlDocStore({ CLASS_DB: path.join(dir, 'b.db') }),
};

for (const [name, make] of Object.entries(makers)) {
  test(`${name}: get, put, find, newest, del`, async () => {
    const s = await make();
    assert.equal(await s.get('users', 'u1'), null);
    await s.put('users', 'u1', { classId: 'c1', email: 'a@x.edu', role: 'student' });
    await s.put('users', 'u2', { classId: 'c1', email: 'b@x.edu', role: 'ta' });
    await s.put('users', 'u3', { classId: 'c2', email: 'c@x.edu', role: 'student' });
    assert.equal((await s.get('users', 'u1')).email, 'a@x.edu');
    assert.equal((await s.find('users', { classId: 'c1' })).length, 2);
    assert.deepEqual((await s.find('users', { classId: 'c1', role: 'ta' })).map((u) => u.id), ['u2']);
    assert.equal((await s.find('users', { email: 'c@x.edu' }))[0].id, 'u3');
    await s.put('users', 'u1', { classId: 'c1', email: 'a2@x.edu', role: 'student' });
    assert.equal((await s.get('users', 'u1')).email, 'a2@x.edu', 'put replaces');
    for (let i = 0; i < 5; i++) await s.put('prompts', 'p' + i, { classId: 'c1', userId: 'u1', n: i, ts: `2026-11-0${i + 1}` });
    assert.deepEqual((await s.find('prompts', { classId: 'c1' }, { newest: 2 })).map((p) => p.n), [3, 4]);
    assert.equal((await s.find('prompts', { userId: 'u1' })).length, 5);
    await s.del('users', 'u3');
    assert.equal(await s.get('users', 'u3'), null);
    await s.close();
  });

  test(`${name}: newest counts updates, filters before limiting, create is insert-once`, async () => {
    const s = await make();
    await s.put('reports', 'r1', { classId: 'k', done: false, n: 1 });
    for (let i = 2; i <= 6; i++) await s.put('reports', 'r' + i, { classId: 'k', done: true, n: i });
    // the only open report is the oldest; a limited query must still find it
    assert.deepEqual((await s.find('reports', { classId: 'k', done: false }, { newest: 2 })).map((r) => r.n), [1]);
    // updating r1 makes it the newest write
    await s.put('reports', 'r1', { classId: 'k', done: false, n: 1 });
    assert.deepEqual((await s.find('reports', { classId: 'k' }, { newest: 1 })).map((r) => r.n), [1]);
    assert.equal(await s.create('emails', 'a@x.edu', { userId: 'u1' }), true);
    assert.equal(await s.create('emails', 'a@x.edu', { userId: 'u2' }), false, 'second create loses');
    assert.equal((await s.get('emails', 'a@x.edu')).userId, 'u1');
    if (s.writeAll) {
      const list = (id) => [{ coll: 'progress', id: 'u9', doc: { userId: 'u9', by: id } }, { coll: 'answers', id, doc: { userId: 'u9' }, create: true }];
      assert.equal(await s.writeAll(list('a1')), true);
      await s.put('progress', 'u9', { userId: 'u9', by: 'later' });
      assert.equal(await s.writeAll(list('a1')), false, 'the id is taken');
      assert.equal((await s.get('progress', 'u9')).by, 'later', 'and nothing else in the list was written');
      assert.equal(await s.writeAll(list('a2')), true, 'the store still works after that');
    } else assert.equal(name, 'memory');
    await s.close();
  });

  test(`${name}: putIf saves only over the revision that was read; putMany saves all`, async () => {
    const s = await make();
    assert.equal(await s.putIf('lists', 'l1', { classId: 'k', n: 1 }, 2), false, 'nothing there, so not revision 2');
    assert.equal(await s.putIf('lists', 'l1', { classId: 'k', n: 1 }, 0), true, 'a new record starts from 0');
    assert.deepEqual(await s.get('lists', 'l1'), { classId: 'k', n: 1, id: 'l1', rev: 1 });
    const both = await Promise.all([s.putIf('lists', 'l1', { classId: 'k', n: 2 }, 1), s.putIf('lists', 'l1', { classId: 'k', n: 3 }, 1)]);
    assert.deepEqual([...both].sort(), [false, true], 'one of two writers wins');
    assert.equal((await s.get('lists', 'l1')).rev, 2);
    await s.put('lists', 'l2', { classId: 'k' }); // no rev yet
    assert.equal(await s.putIf('lists', 'l2', { classId: 'k', n: 9 }, 0), true);
    assert.equal(await s.putIf('lists', 'l2', { classId: 'k', n: 9 }, 0), false);
    await s.putMany('many', Array.from({ length: 250 }, (_, i) => ({ id: 'm' + i, classId: 'k', userId: 'u' + (i % 5), i })));
    assert.equal((await s.find('many', { classId: 'k' })).length, 250);
    assert.equal((await s.find('many', { userId: 'u3' })).length, 50);
    assert.deepEqual((await s.find('many', { classId: 'k' }, { newest: 2 })).map((d) => d.i), [248, 249]);
    await s.putMany('many', []);
    await s.close();
  });
}

test('sqlite: the newest prompts of a class come from the index, not a sort', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const file = path.join(dir, 'plan.db');
  const s = await createSqliteDocStore(file); await s.put('prompts', 'p', { classId: 'c' }); await s.close();
  const db = new DatabaseSync(file);
  const plan = db.prepare("EXPLAIN QUERY PLAN SELECT data FROM docs WHERE coll = 'prompts' AND class_id = 'c' ORDER BY seq DESC, rowid DESC LIMIT 2000").all().map((r) => r.detail).join('; ');
  db.close();
  assert.match(plan, /docs_class_seq/); assert.doesNotMatch(plan, /TEMP B-TREE/);
});

for (const [name, make] of Object.entries(makers)) test(`${name}: pages gives every doc of one class once, also when docs change on the way`, async () => {
  const s = await make(), coll = 'evlog';
  for (let i = 0; i < 25; i++) await s.put(coll, 'e' + String(i).padStart(2, '0'), { classId: i % 5 ? 'p1' : 'p2', n: i });
  const got = [], sizes = [];
  for await (const page of s.pages(coll, 'p1', 6)) { sizes.push(page.length); got.push(...page.map((d) => d.n)); if (sizes.length === 1) { await s.put(coll, 'e01', { classId: 'p1', n: 1, again: true }); await s.del(coll, 'e02'); } }
  assert.deepEqual(got.sort((a, b) => a - b), Array.from({ length: 25 }, (_, i) => i).filter((i) => i % 5)); assert.deepEqual(sizes.slice(0, 3), [6, 6, 6]);
  for await (const page of s.pages(coll, 'nobody')) assert.fail('no page expected: ' + page.length);
  await s.close();
});
