// The met or not met rubric (version 4): a class setting, with the row text frozen into each submission.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { boot, WORK } from './helpers.mjs';
import { LEGACY, NEW_CLASS } from '../classroom/settings.js';
import { rubricFor, rubricRef, RUBRICS } from '../classroom/rubrics.js';
import { queueRow } from '../classroom/staff-views.js';

const send = async (c, key, text = WORK) => { const r = await c('POST', '/api/c/me/submissions', { key, text, aiuse: 'None' }); assert.equal(r.s, 201, r.text); };
const turn = async (x, metRubric) => { const r = await x.fac('POST', '/api/c/class/features', { metRubric }); assert.equal(r.s, 200, r.text); };
const open = async (x, id) => (await x.fac('GET', '/api/c/subs/' + encodeURIComponent(id))).d.sub;
const grade = (x, s, scores) => x.fac('POST', `/api/c/subs/${encodeURIComponent(s.id)}/review`, { scores, comment: 'Clear work, well sourced.', rev: s.rev });

test('new classes use met or not met, as the plan recommends, and older classes keep three rows of 5', () => {
  assert.equal(NEW_CLASS.metRubric, true); assert.equal(LEGACY.metRubric, false);
});

test('only weekly work handed in after the change gets the new rows, with their words frozen', async (t) => {
  const x = await boot(); t.after(x.close);
  const s = await x.join();
  await send(s, 'w3-build'); await send(s, 'w4-build');
  const before = await open(x, `${s.id}:w3-build`);
  assert.equal(before.rubricVer, 3); assert.equal(before.rubric.length, 3);
  await turn(x, true);
  assert.deepEqual((await open(x, `${s.id}:w3-build`)).rubric, before.rubric, 'work already handed in keeps its rubric');
  assert.equal((await grade(x, before, { c1: 4, c2: 5, c3: 3 })).s, 200, 'and is scored 1 to 5');
  await send(s, 'w5-build'); await send(s, 'w5-reflect');
  const id = `${s.id}:w5-build`, now = await open(x, id);
  assert.equal(now.rubricVer, 4); assert.deepEqual(now.rubric, RUBRICS['skills-v4-5']);
  assert.equal((await open(x, `${s.id}:w5-reflect`)).rubricVer, 3, 'a reflection is not a lab');
  const raw = await x.db.get('subs', id), ver = await x.db.get('subver', id + ':v1');
  assert.deepEqual(raw.rubric, RUBRICS['skills-v4-5']); assert.deepEqual(ver.rubric, raw.rubric); assert.equal(ver.rubricVer, 4);
  // The course's words change later. What was handed in does not.
  raw.rubric[0].d = 'The words on the day it was handed in.'; await x.db.put('subs', id, raw);
  assert.equal((await open(x, id)).rubric[0].d, 'The words on the day it was handed in.');
  for (const scores of [{ s1: 1, s2: 0, s3: 1 }, { s1: 2, s2: 0, s3: 1, s4: 1 }, { s1: null, s2: 0, s3: 1, s4: 1 }, { s1: '', s2: 0, s3: 1, s4: 1 }]) assert.equal((await grade(x, now, scores)).s, 400, JSON.stringify(scores));
  assert.equal((await grade(x, now, { s1: 1, s2: 0, s3: 1, s4: 1 })).s, 200);
  const g = (await s('GET', '/api/c/me/grades')).d.subs;
  assert.equal(g.find((r) => r.key === 'w5-build').rubric[0].d, 'The words on the day it was handed in.');
  assert.deepEqual(g.find((r) => r.key === 'w3-build').rubric, before.rubric);
  // Turned off again: work handed in again gets the older rows, with nothing left of the frozen ones.
  await turn(x, false); await send(s, 'w4-build', WORK + ' Again.');
  const back = await x.db.get('subs', `${s.id}:w4-build`); assert.equal(back.rubricVer, 3); assert.ok(!back.rubric);
});

test('work handed in again after a switch back drops the frozen rows', async (t) => {
  const x = await boot(); t.after(x.close);
  const s = await x.join(); await turn(x, true); await send(s, 'w4-build'); await turn(x, false); await send(s, 'w4-build', WORK + ' Second version.');
  const d = await x.db.get('subs', `${s.id}:w4-build`); assert.equal(d.rubricVer, 3); assert.equal(d.rubric ?? null, null); assert.equal((await open(x, d.id)).rubric.length, 3);
});

test('versions 1 to 3 read exactly as before, even with a stray rubric on the record', () => {
  const saved = JSON.parse(fs.readFileSync(new URL('./fixtures/rubrics-v1-v3.json', import.meta.url), 'utf8'));
  for (const [key, ver, ref] of saved.rows) {
    const sub = { key, rubricVer: ver ?? undefined, rubric: [{ id: 'x', name: 'Not this one', max: 1, d: '' }] };
    assert.equal(rubricRef(sub), ref); assert.equal(JSON.stringify(rubricFor(sub)), JSON.stringify(saved.named[ref]), `${key} version ${ver}`);
    assert.equal(queueRow({ ...sub, id: 'a', week: 1 }).rubric, undefined);
  }
});

test('a queue row carries frozen words only when they differ from the current ones', () => {
  const rows = structuredClone(RUBRICS['skills-v4-5']), sub = { id: 'a', key: 'w5-build', week: 5, rubricVer: 4, rubric: rows };
  assert.equal(queueRow(sub).rubric, undefined); rows[0].d = 'Older words.'; assert.deepEqual(queueRow(sub).rubric, rows);
});
