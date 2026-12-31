// The met or not met rubric (version 4): a class setting, with the row text frozen into each submission.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { boot, WORK } from './helpers.mjs';
import { LEGACY, NEW_CLASS } from '../classroom/settings.js';
import { rubricFor, rubricRef, rubricStamp, RUBRICS } from '../classroom/rubrics.js';
import { queueRow } from '../classroom/staff-views.js';

const send = async (c, key, text = WORK) => { const r = await c('POST', '/api/c/me/submissions', { key, text, aiuse: 'None' }); assert.equal(r.s, 201, r.text); };
const turn = async (x, metRubric) => { const r = await x.fac('POST', '/api/c/class/features', { metRubric }); assert.equal(r.s, 200, r.text); };
const open = async (x, id) => (await x.fac('GET', '/api/c/subs/' + encodeURIComponent(id))).d.sub;
const grade = (x, s, scores) => x.fac('POST', `/api/c/subs/${encodeURIComponent(s.id)}/review`, { scores, comment: 'Clear work, well sourced.', rev: s.rev });

test('new classes use met or not met, as the plan recommends, and older classes keep three rows of 5', () => {
  assert.equal(NEW_CLASS.metRubric, true); assert.equal(LEGACY.metRubric, false);
});

test('the fifth row is this week\'s main topic, only with the setting on, and old work keeps four', () => {
  assert.equal(NEW_CLASS.topicRow, true); assert.equal(LEGACY.topicRow, false);
  assert.equal(rubricStamp('w8-build', true).rubric.length, 4); assert.deepEqual(rubricStamp('w8-build', false, true), rubricStamp('w8-build', false));
  for (let w = 1; w <= 14; w += 1) { const r = rubricStamp(`w${w}-build`, true, true).rubric; assert.equal(r.length, 5); assert.equal(r[4].id, 's5'); assert.ok(r[4].d.length > 30 && !['critical', 'design', 'communication', 'creativity'].includes(r[4].comp)); }
  assert.equal(rubricStamp('w8-build', true, true).rubric[4].comp, 'predictive');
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
  assert.match((await grade(x, now, { s1: 2, s2: 0, s3: 1, s4: 1 })).d.message, /Choose met or not met/);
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

test('frozen words are only for weekly version 4 work, and a stamp is a copy', () => {
  const stray = [{ id: 'x', name: 'Not this one', max: 1, d: '' }];
  assert.deepEqual(rubricFor({ key: 'w12-lab', rubricVer: 4, rubric: stray }), RUBRICS.lab);
  assert.deepEqual(rubricFor({ key: 'w5-build', rubricVer: 4, rubric: [] }), RUBRICS['skills-v4-5'], 'an empty list is not a rubric');
  const s = rubricStamp('w5-build', true), words = RUBRICS['skills-v4-5'][0].d; s.rubric[0].d = 'Changed on one submission.'; assert.equal(RUBRICS['skills-v4-5'][0].d, words);
});

test('when a TA\'s marks go to faculty: 2 rows differ on met or not met, 2 points on one row of 1 to 5', async (t) => {
  const x = await boot(); t.after(x.close); const s = await x.join();
  const link = (await x.fac('POST', '/api/c/class/ta-invite', { sections: ['001'] })).d.link, ta = x.client();
  assert.equal((await ta('POST', '/api/c/link/use', { token: link.split('#')[1], name: 'Tia One', email: 'tia@example.test', password: 'fictional pass phrase 1' })).s, 200);
  const by = async (key, ai, scores) => {
    await send(s, key); const id = `${s.id}:${key}`, d = await x.db.get('subs', id);
    await x.db.put('subs', id, { ...d, status: 'ai_suggested', ai: { crit: Object.entries(ai).map(([c, v]) => ({ id: c, ai: v, conf: 0.9, evidence: '' })), flags: [], by: 'server' } });
    const r = await ta('POST', `/api/c/subs/${encodeURIComponent(id)}/review`, { scores, comment: 'Clear work, well sourced.', rev: d.rev }); assert.equal(r.s, 200, r.text); return [r.d.sub.status, r.d.sub.why];
  };
  assert.deepEqual(await by('w3-build', { c1: 3, c2: 3, c3: 3 }, { c1: 4, c2: 4, c3: 4 }), ['released', null], 'one point on every row is fine');
  assert.deepEqual(await by('w4-build', { c1: 3, c2: 3, c3: 3 }, { c1: 5, c2: 3, c3: 3 }), ['faculty', 'TA and AI differ by 2+']);
  await turn(x, true); const all = { s1: 1, s2: 1, s3: 1, s4: 1 };
  assert.deepEqual(await by('w5-build', all, { ...all, s4: 0 }), ['released', null]);
  assert.deepEqual(await by('w6-build', all, { ...all, s1: 0, s4: 0 }), ['faculty', 'TA and AI differ on 2 or more rows']);
});
