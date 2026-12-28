// The page may only report activity the course has. Every logEvent call in the page's sources must be accepted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanEvent, knownObject } from '../classroom/events.js';
import { createRequire } from 'node:module';
import { boot } from './helpers.mjs';

const require = createRequire(import.meta.url);

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const sources = ['studio.src.html', ...fs.readdirSync(root).filter((f) => /^studio-.*\.js$/.test(f))].map((f) => [f, fs.readFileSync(path.join(root, f), 'utf8')]);

test('every activity the page reports is one the server knows', () => {
  // Calls whose object is a variable: what the variable holds, checked by hand.
  const VARIABLE = { id: 'w3-read', k: 'w3-practice', object: 'tutor' };
  const TOOL_LISTS = { 'prompt-': ['studio-practice.js', 'PROMPT_TASKS'], 'trainer-': ['studio-practice.js', 'TRAINERS'], 'verify-': ['studio-practice.js', 'VERIFY'], 'builder-': ['studio-build.js', 'PROJECTS'] };
  let calls = 0, lessons = false;
  for (const [file, text] of sources) {
    for (const m of text.matchAll(/(?<!function )(?<!_)logEvent\(([^,]+),([^,]+),/g)) {
      calls += 1;
      const where = `${file}: ${m[0]}`, obj = m[2].trim();
      const verbs = [...m[1].matchAll(/"([a-z]+)"/g)].map((v) => v[1]).filter((v) => v !== 'build');
      for (const v of verbs) assert.ok(cleanEvent({ verb: v, object: v === 'read' ? 'r-1a' : 'tutor', week: 1 }), `unknown verb in ${where}`);
      const lit = /^"([^"]*)"(\+.*)?$/.exec(obj);
      if (lit && !lit[2]) assert.ok(knownObject(lit[1], 12), `unknown object in ${where}`);
      else if (lit && lit[1] === 'w') assert.match(obj, /"-(build|practice)"$/, where);
      else if (lit && lit[1] === 'lesson-') lessons = true;
      else if (lit) {
        assert.ok(TOOL_LISTS[lit[1]], `add ${lit[1]} to classroom/events.js (${where})`);
        const [f, name] = TOOL_LISTS[lit[1]], src = sources.find(([n]) => n === f)[1];
        const list = src.slice(src.indexOf(`const ${name}=[`)); const body = list.slice(0, list.search(/\];\s*\n/));
        const ids = [...body.matchAll(/\{id:"([a-z-]+)"/g)].map((x) => x[1]);
        assert.ok(ids.length, `no ids found in ${name}`);
        for (const id of ids) assert.ok(knownObject(lit[1] + id, 1), `add ${lit[1]}${id} to classroom/events.js`);
      } else if (obj.startsWith('`Lab ')) assert.ok(knownObject('Lab 3.2 Improve the prompt', 3));
      else assert.ok(knownObject(VARIABLE[obj] || '', 3), `unknown object ${obj} in ${where}`);
    }
  }
  assert.ok(calls >= 15, `found ${calls} calls`);
  // every practice item, by its permanent id, in practice and in review
  assert.ok(lessons);
  for (let w = 1; w <= 14; w += 1) {
    const items = require(path.join(root, 'content', 'weeks', String(w).padStart(2, '0'), 'items.js'));
    for (const it of items) for (const k of [it.id, 'r:' + it.id]) assert.ok(knownObject('lesson-' + k, w), k);
  }
  // the readings, which the companion reports as r-<id>
  const ids = [];
  for (let w = 1; w <= 14; w += 1) { const { read } = require(path.join(root, 'content', 'weeks', String(w).padStart(2, '0'), 'week.js')).lesson; ids.push(read.id, ...(read.more || [])); }
  assert.ok(ids.length > 14);
  for (const id of ids) assert.ok(cleanEvent({ verb: 'read', object: 'r-' + id, week: 1, score: 30 }), id);
});

test('made-up weeks, objects and scores are refused', () => {
  const ok = (e) => cleanEvent({ verb: 'completed', object: 'w3-practice', week: 3, ...e });
  assert.ok(ok({}));
  for (const e of [{ week: 0 }, { week: 15 }, { week: '3' }, { week: 4 }, { object: 'x'.repeat(70) }, { object: '__proto__' }, { object: 'constructor-name' }, { verb: 'hacked' }, { verb: 'read' }, { object: 'r-1a' }]) assert.equal(ok(e), null, JSON.stringify(e));
  for (const e of [null, 3, 'x', {}]) assert.equal(cleanEvent(e), null);
  assert.equal(ok({ score: 5 }).score, null); assert.equal(ok({ score: -1 }).score, null); assert.equal(ok({ score: 0.5 }).score, 0.5);
  assert.equal(cleanEvent({ verb: 'read', object: 'r-1a', week: 1, score: 300 }).score, 300);
  assert.equal(cleanEvent({ verb: 'read', object: 'r-1a', week: 1, score: 1e9 }).score, 7200);
});

test('a student cannot grow their summary without limit', async () => {
  const x = await boot(); const s = await x.join();
  for (let i = 0; i < 20; i += 1) await s('POST', '/api/c/me/events', { events: Array.from({ length: 50 }, (_, k) => ({ verb: 'completed', object: 'pad' + i * k, week: 1000 + i * 50 + k, score: 1 })) });
  assert.equal(await x.db.get('stats', s.id), null);
  assert.equal((await s('POST', '/api/c/me/events', { events: [null, 7, { verb: 'completed', object: 'w1-read', week: 1 }] })).d.n, 1);
  await x.close();
});
