// Weeks and due dates, with a week that has no classes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { weekOf, dueDay } from '../classroom/calendar.js';

const spring = { termStart: '2027-01-11', breakStart: '2027-03-15' };
const day = (cls, w) => new Date(Date.parse(cls.termStart + 'T00:00:00Z') + dueDay(cls, w) * 86400000).toISOString().slice(0, 10);

test('Spring 2027: weeks after spring break move back by one', () => {
  assert.equal(day(spring, 1), '2027-01-17');
  assert.equal(day(spring, 9), '2027-03-14');
  assert.equal(day(spring, 10), '2027-03-28');
  assert.equal(day(spring, 14), '2027-04-25');
  assert.equal(weekOf(spring, new Date('2027-01-11T12:00:00')), 1);
  assert.equal(weekOf(spring, new Date('2027-03-14T12:00:00')), 9);
  assert.equal(weekOf(spring, new Date('2027-03-17T12:00:00')), 9, 'spring break stays on week 9');
  assert.equal(weekOf(spring, new Date('2027-03-21T12:00:00')), 9);
  assert.equal(weekOf(spring, new Date('2027-03-22T12:00:00')), 10);
  assert.equal(weekOf(spring, new Date('2027-04-20T12:00:00')), 14);
});

test('no break, a break outside the term, and classes made before the setting', () => {
  assert.equal(day({ termStart: '2027-01-11', breakStart: '' }, 14), '2027-04-18');
  assert.equal(day({ termStart: '2027-01-11', breakStart: '2026-12-01' }, 14), '2027-04-18');
  const fall = { termStart: '2026-08-24' };
  assert.equal(day(fall, 13), '2026-11-22');
  assert.equal(day(fall, 14), '2026-12-06');
  assert.equal(weekOf(fall, new Date('2026-11-24T12:00:00')), 14);
});
