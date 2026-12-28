// The CSV reader and writer used for every Canvas file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, toCsv, safeCell } from '../classroom/csv.js';

test('reads quotes, doubled quotes, line breaks in cells, a byte order mark and any line ending', () => {
  assert.deepEqual(parseCsv('\uFEFFName,Note\r\n"Reyes, Dana","said ""hi""\nthen left"\r\n'), [['Name', 'Note'], ['Reyes, Dana', 'said "hi"\nthen left']]);
  assert.deepEqual(parseCsv('a,b\rc,d'), [['a', 'b'], ['c', 'd']]);
  assert.deepEqual(parseCsv('a,b\n\n , \nc,'), [['a', 'b'], ['c', '']]);
  assert.deepEqual(parseCsv(''), []);
  assert.deepEqual(parseCsv(null), []);
  assert.deepEqual(parseCsv('="Reyes",5" nail'), [['="Reyes"', '5" nail']], 'a quote inside an unquoted cell is just a character');
});
test('finds semicolon and tab files from the first line', () => {
  assert.deepEqual(parseCsv('Student;ID\n"Reyes, Dana";1,5'), [['Student', 'ID'], ['Reyes, Dana', '1,5']]);
  assert.deepEqual(parseCsv('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(parseCsv('"a;b;c",d\n1,2'), [['a;b;c', 'd'], ['1', '2']]);
});
test('writes what it was given, and reads it back the same', () => {
  const rows = [['Núñez, José', 'O\'Neil "OJ"', 'a;b', '  x '], ['1', '0', '', 'line\nbreak']];
  assert.deepEqual(parseCsv(toCsv(rows)), rows);
  assert.equal(toCsv([['a', null, 0]]), 'a,,0\r\n');
});
test('only text that starts like a formula is changed', () => {
  assert.equal(safeCell('=1+1'), "'=1+1");
  assert.equal(safeCell(' @SUM(A1)'), "' @SUM(A1)");
  assert.equal(safeCell("O'Neil-Smith"), "O'Neil-Smith");
});
