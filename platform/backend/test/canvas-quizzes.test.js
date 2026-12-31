// The Canvas quiz packages: a valid .zip, well-formed XML, safe text and the right keys. Fictional questions only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inflateRawSync, crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { build, checkQuizFile, dueAt, packageFiles, questionHtml, zip } from '../scripts/make-canvas-quizzes.mjs';

const FIXTURE = fileURLToPath(new URL('./fixtures/canvas/quiz.json', import.meta.url));
const fixture = () => JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));

/** Reads a .zip from its central directory and checks it against each local header and checksum. */
function unzip(buf) {
  const end = buf.length - 22;
  assert.equal(buf.readUInt32LE(end), 0x06054b50, 'ends with the zip end record');
  const count = buf.readUInt16LE(end + 10), dir = buf.readUInt32LE(end + 16);
  assert.equal(dir + buf.readUInt32LE(end + 12), end, 'the directory sits right before the end record');
  const files = {};
  let at = dir, expected = 0;
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(at), 0x02014b50);
    const crc = buf.readUInt32LE(at + 16), packed = buf.readUInt32LE(at + 20), size = buf.readUInt32LE(at + 24), len = buf.readUInt16LE(at + 28), start = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + len);
    assert.equal(start, expected, 'files follow each other');
    assert.equal(buf.readUInt32LE(start), 0x04034b50);
    assert.deepEqual(buf.subarray(start + 4, start + 30), buf.subarray(at + 6, at + 32), 'both headers agree');
    assert.equal(buf.toString('utf8', start + 30, start + 30 + len), name);
    const raw = inflateRawSync(buf.subarray(start + 30 + len, start + 30 + len + packed));
    assert.equal(raw.length, size);
    assert.equal(crc32(raw), crc);
    files[name] = raw.toString('utf8');
    expected = start + 30 + len + packed;
    at += 46 + len;
  }
  assert.equal(at, end);
  return files;
}

const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

/** A strict little XML reader: throws on a bad tag, a bare & or < and anything left open. */
function parseXml(xml) {
  const root = { name: '#', kids: [], text: '' }, stack = [root];
  const body = xml.replace(/^<\?xml version="1\.0" encoding="UTF-8"\?>\s*/, () => '');
  assert.notEqual(body, xml, 'starts with an XML declaration');
  for (const [, tag, text] of body.matchAll(/(<[^>]*>)|([^<]+)/g)) {
    const top = stack.at(-1);
    if (text) {
      assert.doesNotMatch(text, /&(?!(amp|lt|gt|quot);)/, 'no bare &');
      if (stack.length === 1) assert.equal(text.trim(), '');
      top.text += unesc(text);
    } else if (tag.startsWith('</')) {
      assert.equal(tag, `</${top.name}>`);
      stack.pop();
    } else {
      const m = /^<([A-Za-z_][\w:]*)((?:\s+[\w:]+="[^"<]*")*)\s*(\/?)>$/.exec(tag);
      assert.ok(m, `bad tag ${tag}`);
      assert.doesNotMatch(m[2], /&(?!(amp|lt|gt|quot);)/);
      const pairs = [...m[2].matchAll(/([\w:]+)="([^"]*)"/g)].map((x) => [x[1], unesc(x[2])]);
      assert.equal(new Set(pairs.map((x) => x[0])).size, pairs.length, 'no attribute twice');
      const node = { name: m[1], attrs: Object.fromEntries(pairs), kids: [], text: '' };
      top.kids.push(node);
      if (!m[3]) stack.push(node);
    }
  }
  assert.equal(stack.length, 1, 'everything is closed');
  assert.equal(root.kids.length, 1);
  return root.kids[0];
}
const all = (node, name) => node.kids.flatMap((k) => [...(k.name === name ? [k] : []), ...all(k, name)]);
const one = (node, name) => { const x = all(node, name); assert.equal(x.length, 1, `one ${name}`); return x[0]; };
const meta = (item, label) => all(item, 'qtimetadatafield').find((f) => f.kids[0].text === label)?.kids[1].text;

function open(quizId) {
  const data = fixture(), items = checkQuizFile(data);
  const files = unzip(zip(packageFiles(data.quizzes.find((q) => q.id === quizId), items)));
  const manifest = parseXml(files['imsmanifest.xml']);
  const [quiz, settings] = all(manifest, 'resource');
  return { files, manifest, quiz, settings, questions: parseXml(files[quiz.kids[0].attrs.href]), meta: parseXml(files[settings.attrs.href]) };
}

test('the package has a manifest that points at the files Canvas looks for', () => {
  const p = open('test-week-01-a');
  const id = p.quiz.attrs.identifier;
  assert.deepEqual(Object.keys(p.files), ['imsmanifest.xml', `${id}/${id}.xml`, `${id}/assessment_meta.xml`]);
  assert.equal(p.quiz.attrs.type, 'imsqti_xmlv1p2');
  assert.equal(one(p.quiz, 'dependency').attrs.identifierref, p.settings.attrs.identifier);
  assert.match(p.settings.attrs.type, /learning-application-resource$/);
  assert.equal(one(p.questions, 'assessment').attrs.ident, id, 'Canvas pairs the settings with the quiz by this id');
  for (const f of all(p.manifest, 'file')) assert.ok(p.files[f.attrs.href]);
});

test('questions, options and titles come back exactly as written', () => {
  const p = open('test-week-01-a'), data = fixture();
  assert.equal(one(p.questions, 'assessment').attrs.title, 'Kites & Boats <A>');
  const got = all(p.questions, 'item');
  assert.deepEqual(got.map((i) => i.attrs.title), ['T1', 'T2', 'T4', 'T5']);
  for (const item of got) {
    const src = data.items.find((x) => x.id === item.attrs.title);
    const [question, ...options] = all(item, 'mattext');
    assert.equal(question.attrs.texttype, 'text/html');
    assert.equal(question.text, questionHtml(src));
    assert.equal(unesc(question.text.replace(/<[^>]+>/g, '')), src.q + (src.facts || []).join(''), 'the HTML shows the same text');
    assert.deepEqual(options.map((o) => o.text), src.o);
  }
});

test('the keys are right for one answer, select all and a rating', () => {
  const p = open('test-week-01-a'), data = fixture();
  for (const item of all(p.questions, 'item')) {
    const src = data.items.find((x) => x.id === item.attrs.title);
    const ids = all(item, 'response_label').map((l) => l.attrs.ident);
    assert.ok(ids.every((i) => /^[1-9]\d*$/.test(i)) && new Set(ids).size === ids.length);
    assert.equal(meta(item, 'original_answer_ids'), ids.join(','));
    assert.equal(one(item, 'response_lid').attrs.rcardinality, src.kind === 'multi' ? 'Multiple' : 'Single');
    assert.equal(meta(item, 'question_type'), src.kind === 'multi' ? 'multiple_answers_question' : 'multiple_choice_question');
    assert.equal(Number(meta(item, 'points_possible')), src.kind === 'rating' ? 0 : src.points || 1);
    const conditions = all(item, 'respcondition');
    if (src.kind === 'multi') {
      assert.equal(conditions.length, 1);
      const and = one(item, 'and');
      assert.deepEqual(and.kids.filter((k) => k.name === 'varequal').map((k) => ids.indexOf(k.text)), src.a);
      assert.deepEqual(and.kids.filter((k) => k.name === 'not').map((k) => ids.indexOf(k.kids[0].text)), [0, 2]);
    } else {
      const right = conditions.map((c) => ids.indexOf(one(c, 'varequal').text));
      assert.deepEqual(right, src.kind === 'rating' ? [0, 1, 2] : [src.a]);
    }
    assert.ok(all(item, 'setvar').every((s) => s.text === '100'));
  }
});

test('settings: one attempt, hidden responses, unpublished, no feedback, due 11:59 pm Eastern', () => {
  const p = open('test-week-01-a'), get = (n) => one(p.meta, n).text;
  assert.equal(get('allowed_attempts'), '1');
  assert.equal(get('hide_results'), 'always');
  assert.equal(get('show_correct_answers'), 'false');
  assert.equal(get('shuffle_answers'), 'false');
  assert.equal(get('available'), 'false');
  assert.equal(get('quiz_type'), 'graded_survey');
  assert.equal(get('points_possible'), '4.0');
  assert.equal(get('due_at'), '2027-01-18T04:59:59');
  assert.equal(get('description'), '<p>Work alone &amp; take your time.</p>');
  for (const text of Object.values(p.files)) assert.doesNotMatch(text, /itemfeedback|displayfeedback/);
  const shown = open('test-week-14-b');
  assert.equal(one(shown.meta, 'hide_results').text, '');
  assert.equal(one(shown.meta, 'quiz_type').text, 'assignment');
  assert.equal(dueAt('2027-04-25').toISOString(), '2027-04-26T03:59:59.000Z', 'daylight saving time');
  assert.equal(dueAt('2027-03-14').toISOString(), '2027-03-15T03:59:59.000Z', 'the day the clocks change');
  assert.throws(() => dueAt('2027-02-30'));
});

test('the same question gets different ids in each quiz, so one import never replaces another', () => {
  const ids = fixture().quizzes.flatMap((q) => all(open(q.id).questions, 'item').map((i) => i.attrs.ident));
  assert.equal(new Set(ids).size, ids.length);
});

test('bad input stops with the item named, and never shows a question or a key', () => {
  const broken = (change) => { const d = fixture(); change(d); return () => checkQuizFile(d); };
  assert.throws(broken((d) => { d.items[0].a = 3; }), (e) => /item T1: the key/.test(e.message) && !/pens/i.test(e.message));
  assert.throws(broken((d) => { d.items[3].a = []; }), /item T4/);
  assert.throws(broken((d) => { d.items[3].a = [1, 1]; }), /item T4/);
  assert.throws(broken((d) => { d.items[4].a = 0; }), /rating has no key/);
  assert.throws(broken((d) => { d.items[1].id = 'T1'; }), /used twice/);
  assert.throws(broken((d) => { d.items[1].o = ['Same', 'Same']; }), /two options are the same/);
  assert.throws(broken((d) => { d.quizzes[0].items.push('T9'); }), /no item T9/);
  assert.throws(broken((d) => { d.quizzes[0].id = '../x'; }), /letters, digits or hyphens/);
  assert.throws(broken((d) => { d.schema = 2; }), /schema/);
});

test('build writes one package per quiz and a sheet without questions or keys', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'canvas-'));
  try {
    const names = build([FIXTURE], out);
    assert.deepEqual(names, ['test-week-01-a.zip', 'test-week-01-b.zip', 'test-week-14-a.zip', 'test-week-14-b.zip', 'INSTRUCTOR-SHEET.md']);
    for (const n of names.slice(0, 4)) assert.equal(Object.keys(unzip(fs.readFileSync(path.join(out, n)))).length, 3);
    const before = fs.readFileSync(path.join(out, names[0]));
    build([FIXTURE], out);
    assert.deepEqual(fs.readFileSync(path.join(out, names[0])), before, 'the same input gives the same file');
    const sheet = fs.readFileSync(path.join(out, 'INSTRUCTOR-SHEET.md'), 'utf8');
    assert.match(sheet, /Sunday, January 17, 2027, 11:59 pm Eastern/);
    assert.match(sheet, /Version A \(`test-week-01-a\.zip`\) \| Version B \(`test-week-14-b\.zip`\)/);
    assert.match(sheet, /Version B \(`test-week-01-b\.zip`\) \| Version A \(`test-week-14-a\.zip`\)/);
    assert.doesNotMatch(sheet, /undefined|\u2014/);
    for (const it of fixture().items) for (const secret of [it.q, ...it.o]) if (secret.length > 8) assert.ok(!sheet.includes(secret));
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});
