// Turns quiz files (JSON) into packages that Canvas can import: QTI 1.2 .zip files, one per quiz,
// plus an instructor sheet (Markdown).
//
//   node scripts/make-canvas-quizzes.mjs --out <folder> <quiz.json> [more.json ...]
//
// Real questions and keys are private. Keep them in platform/backend/data/bank/tests/ (git ignores
// data/) and write the packages there too. Each package holds the key, so treat it like an answer key.
//
// Input file:
// {
//   "schema": 1,
//   "items": [{
//     "id": "S1",             letters, digits and hyphens, unique in the file
//     "kind": "mc",           mc = one answer, multi = select all that apply, rating = no right answer, 0 points
//     "q": "Question text",
//     "facts": ["line"],      optional list shown under the question
//     "o": ["a", "b"],        the options, in the order students see them
//     "a": 1,                 mc: index of the right option. multi: indexes of all the right ones. rating: leave out
//     "points": 1,            optional, 1 by default
//     "set": "shared"         optional, used by analyze-tests.mjs: "shared", "A" or "B"
//     "role": "task"          optional, used by analyze-tests.mjs: a task is reported alone, not in the change score
//   }],
//   "quizzes": [{
//     "id": "week-01-form-a", also the file name
//     "title": "Week 1 Check (A)",
//     "intro": ["paragraph"],
//     "items": ["S1"],        item ids in order
//     "due": "2027-01-17",    due 11:59 pm Eastern on this day
//     "type": "graded_survey" default. Canvas gives full points for finishing. Or "assignment"
//     "responses": "hidden"   default. Students can't see the questions or their answers afterward. Or "shown"
//     "form": "A", "week": 1  optional, used in the instructor sheet
//   }]
// }
//
// The layout follows what Canvas itself writes and reads (canvas-lms: lib/cc/qti and
// gems/plugins/qti_exporter): <id>/<id>.xml holds the questions and <id>/assessment_meta.xml the settings.
// No answer feedback is written.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { deflateRawSync, crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const TIME_ZONE = 'America/New_York';
const KINDS = { mc: 'multiple_choice_question', multi: 'multiple_answers_question', rating: 'multiple_choice_question' };
const TYPES = ['graded_survey', 'assignment'];

/** Text safe for XML, inside an element or an attribute. Drops characters XML 1.0 does not allow. */
export function esc(value) {
  return String(value).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
const key = (...parts) => 'g' + crypto.createHash('md5').update(parts.join('|')).digest('hex');

/** The moment 11:59:59 pm falls on that day in the course time zone. */
export function dueAt(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || '');
  const wall = m ? Date.UTC(+m[1], m[2] - 1, +m[3], 23, 59, 59) : NaN;
  if (!m || new Date(wall).toISOString().slice(0, 10) !== day) throw new Error(`"${day}" is not a date like 2027-01-17`);
  const zoneOffset = (at) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
      .formatToParts(at).map((x) => [x.type, +x.value]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - at;
  };
  return new Date(wall - zoneOffset(wall - zoneOffset(wall)));
}

/** Throws with every problem found. Messages name ids, never question text or keys. */
export function checkQuizFile(file) {
  const bad = [];
  const text = (v) => typeof v === 'string' && v.trim() !== '';
  const items = new Map();
  if (file?.schema !== 1) bad.push('schema must be 1');
  for (const it of Array.isArray(file?.items) ? file.items : []) {
    const at = `item ${it.id}`;
    if (!/^[A-Za-z0-9-]+$/.test(it.id || '')) { bad.push(`${at}: the id needs letters, digits or hyphens`); continue; }
    if (items.has(it.id)) bad.push(`${at}: used twice`);
    items.set(it.id, it);
    if (!KINDS[it.kind]) bad.push(`${at}: kind must be mc, multi or rating`);
    if (!text(it.q)) bad.push(`${at}: no question`);
    if (it.facts !== undefined && !(Array.isArray(it.facts) && it.facts.every(text))) bad.push(`${at}: facts must be a list of text`);
    const options = Array.isArray(it.o) ? it.o : [];
    if (options.length < 2 || !options.every(text)) bad.push(`${at}: needs two or more options`);
    if (new Set(options).size !== options.length) bad.push(`${at}: two options are the same`);
    if (it.points !== undefined && !(Number.isFinite(it.points) && it.points > 0)) bad.push(`${at}: points must be above 0`);
    const inRange = (n) => Number.isInteger(n) && n >= 0 && n < options.length;
    if (it.kind === 'mc' && !inRange(it.a)) bad.push(`${at}: the key is not one of the options`);
    if (it.kind === 'multi' && !(Array.isArray(it.a) && it.a.length && it.a.every(inRange) && new Set(it.a).size === it.a.length)) bad.push(`${at}: the key must list options, each once`);
    if (it.kind === 'rating' && it.a !== undefined) bad.push(`${at}: a rating has no key`);
  }
  if (!items.size) bad.push('no items');
  const seen = new Set();
  if (!file?.quizzes?.length) bad.push('no quizzes');
  for (const z of file?.quizzes || []) {
    const at = `quiz ${z.id}`;
    if (!/^[A-Za-z0-9-]+$/.test(z.id || '')) bad.push(`${at}: the id needs letters, digits or hyphens`);
    if (seen.has(z.id)) bad.push(`${at}: used twice`);
    seen.add(z.id);
    if (!text(z.title)) bad.push(`${at}: no title`);
    if (z.intro !== undefined && !(Array.isArray(z.intro) && z.intro.every(text))) bad.push(`${at}: intro must be a list of paragraphs`);
    if (!z.items?.length) bad.push(`${at}: no items`);
    if (new Set(z.items).size !== (z.items || []).length) bad.push(`${at}: an item is listed twice`);
    for (const id of z.items || []) if (!items.has(id)) bad.push(`${at}: there is no item ${id}`);
    if (z.type !== undefined && !TYPES.includes(z.type)) bad.push(`${at}: type must be ${TYPES.join(' or ')}`);
    if (z.responses !== undefined && !['hidden', 'shown'].includes(z.responses)) bad.push(`${at}: responses must be hidden or shown`);
    if (z.due !== undefined) try { dueAt(z.due); } catch (e) { bad.push(`${at}: ${e.message}`); }
  }
  if (bad.length) throw new Error('Fix these first:\n  ' + bad.join('\n  '));
  return items;
}

const pointsOf = (it) => (it.kind === 'rating' ? 0 : it.points ?? 1);
const field = (label, entry) => `<qtimetadatafield><fieldlabel>${label}</fieldlabel><fieldentry>${esc(entry)}</fieldentry></qtimetadatafield>`;
/** Question text as HTML. The item text is plain text, so it is escaped here and again for the XML. */
export function questionHtml(it) {
  return `<p>${esc(it.q)}</p>` + (it.facts ? `<ul>${it.facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : '');
}

function itemXml(quiz, it) {
  // Canvas keeps these ids for the options, and they must be numbers. They say nothing about the key.
  const answer = (n) => String(parseInt(key(quiz.id, it.id, 'option', n).slice(1, 8), 16) + 1000);
  const ids = it.o.map((_, n) => answer(n));
  if (new Set(ids).size !== ids.length) throw new Error(`item ${it.id}: two option ids came out the same`);
  const right = (n) => it.kind === 'rating' || [].concat(it.a).includes(n);
  const pick = (id) => `<varequal respident="response1">${id}</varequal>`;
  const score = (cond) => `<respcondition continue="No"><conditionvar>${cond}</conditionvar><setvar action="Set" varname="SCORE">100</setvar></respcondition>`;
  // Canvas logs an import error when a question has no right answer, so every choice of a rating counts. It is worth 0 points.
  const conditions = it.kind === 'multi'
    ? score(`<and>${ids.map((id, n) => (right(n) ? pick(id) : `<not>${pick(id)}</not>`)).join('')}</and>`)
    : ids.filter((_, n) => right(n)).map((id) => score(pick(id))).join('\n');
  return `<item ident="${key(quiz.id, it.id)}" title="${esc(it.id)}">
<itemmetadata><qtimetadata>${field('question_type', KINDS[it.kind])}${field('points_possible', pointsOf(it))}${field('original_answer_ids', ids.join(','))}</qtimetadata></itemmetadata>
<presentation><material><mattext texttype="text/html">${esc(questionHtml(it))}</mattext></material>
<response_lid ident="response1" rcardinality="${it.kind === 'multi' ? 'Multiple' : 'Single'}"><render_choice>
${it.o.map((o, n) => `<response_label ident="${ids[n]}"><material><mattext texttype="text/plain">${esc(o)}</mattext></material></response_label>`).join('\n')}
</render_choice></response_lid></presentation>
<resprocessing><outcomes><decvar maxvalue="100" minvalue="0" varname="SCORE" vartype="Decimal"/></outcomes>
${conditions}
</resprocessing></item>`;
}

/** The files of one package: [{ name, text }]. */
export function packageFiles(quiz, items) {
  const id = key('quiz', quiz.id), meta = key('meta', quiz.id);
  const list = quiz.items.map((x) => items.get(x));
  const xsi = 'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"';
  const questions = `<?xml version="1.0" encoding="UTF-8"?>
<questestinterop xmlns="http://www.imsglobal.org/xsd/ims_qtiasiv1p2" ${xsi} xsi:schemaLocation="http://www.imsglobal.org/xsd/ims_qtiasiv1p2 http://www.imsglobal.org/xsd/ims_qtiasiv1p2p1.xsd">
<assessment ident="${id}" title="${esc(quiz.title)}">
<qtimetadata>${field('cc_maxattempts', 1)}</qtimetadata>
<section ident="root_section">
${list.map((it) => itemXml(quiz, it)).join('\n')}
</section>
</assessment>
</questestinterop>
`;
  const due = quiz.due ? `<due_at>${dueAt(quiz.due).toISOString().slice(0, 19)}</due_at>\n` : '';
  // Answers are not shuffled: a rating must keep its order. "available" false means the quiz arrives unpublished.
  const settings = `<?xml version="1.0" encoding="UTF-8"?>
<quiz identifier="${id}" xmlns="http://canvas.instructure.com/xsd/cccv1p0" ${xsi} xsi:schemaLocation="http://canvas.instructure.com/xsd/cccv1p0 https://canvas.instructure.com/xsd/cccv1p0.xsd">
<title>${esc(quiz.title)}</title>
<description>${esc((quiz.intro || []).map((p) => `<p>${esc(p)}</p>`).join(''))}</description>
${due}<shuffle_answers>false</shuffle_answers>
<scoring_policy>keep_highest</scoring_policy>
<hide_results>${quiz.responses === 'shown' ? '' : 'always'}</hide_results>
<quiz_type>${quiz.type || TYPES[0]}</quiz_type>
<points_possible>${list.reduce((sum, it) => sum + pointsOf(it), 0).toFixed(1)}</points_possible>
<show_correct_answers>false</show_correct_answers>
<anonymous_submissions>false</anonymous_submissions>
<allowed_attempts>1</allowed_attempts>
<one_question_at_a_time>false</one_question_at_a_time>
<cant_go_back>false</cant_go_back>
<available>false</available>
</quiz>
`;
  const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${key('manifest', quiz.id)}" xmlns="http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1" ${xsi} xsi:schemaLocation="http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1 http://www.imsglobal.org/xsd/imscp_v1p1.xsd">
<metadata><schema>IMS Content</schema><schemaversion>1.1.3</schemaversion></metadata>
<organizations/>
<resources>
<resource identifier="${id}" type="imsqti_xmlv1p2"><file href="${id}/${id}.xml"/><dependency identifierref="${meta}"/></resource>
<resource identifier="${meta}" type="associatedcontent/imscc_xmlv1p1/learning-application-resource" href="${id}/assessment_meta.xml"><file href="${id}/assessment_meta.xml"/></resource>
</resources>
</manifest>
`;
  return [{ name: 'imsmanifest.xml', text: manifest }, { name: `${id}/${id}.xml`, text: questions }, { name: `${id}/assessment_meta.xml`, text: settings }];
}

/** A small .zip writer. The timestamp is fixed, so the same input always gives the same file. */
export function zip(files) {
  const DATE = ((2027 - 1980) << 9) | (1 << 5) | 1;
  const parts = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8'), raw = Buffer.from(f.text, 'utf8'), packed = deflateRawSync(raw);
    const common = Buffer.alloc(26); // the 26 bytes both headers share
    common.writeUInt16LE(20, 0); // version needed
    common.writeUInt16LE(0x0800, 2); // names are UTF-8
    common.writeUInt16LE(8, 4); // deflate
    common.writeUInt16LE(0, 6);
    common.writeUInt16LE(DATE, 8);
    common.writeUInt32LE(crc32(raw), 10);
    common.writeUInt32LE(packed.length, 14);
    common.writeUInt32LE(raw.length, 18);
    common.writeUInt16LE(name.length, 22);
    const tail = Buffer.alloc(14); // comment length, disk, attributes, then where the file starts
    tail.writeUInt32LE(offset, 10);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), common, name, packed);
    central.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), common, tail, name);
    offset += 30 + name.length + packed.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.write('PK\x05\x06', 0, 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, dir, end]);
}

const longDate = (day) => new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

/** How to import and set up the quizzes. It holds no question text and no key. */
export function instructorSheet(entries) {
  const tests = entries.filter((e) => e.quiz.form), weeks = [...new Set(tests.map((e) => e.quiz.week))].sort((a, b) => a - b);
  const file = (week, form) => tests.find((e) => e.quiz.week === week && e.quiz.form === form)?.quiz.id + '.zip';
  const rows = entries.map(({ quiz, items }) => {
    const n = (kind) => quiz.items.filter((x) => items.get(x).kind === kind).length;
    return `| \`${quiz.id}.zip\` | ${quiz.title} | ${n('mc')} one-answer, ${n('multi')} select-all, ${n('rating')} rating | ${quiz.due ? `${longDate(quiz.due)}, 11:59 pm Eastern` : 'Set in Canvas'} | ${quiz.responses === 'shown' ? 'Shown' : 'Hidden'} |`;
  });
  const swap = weeks.length === 2 && ['A', 'B'].every((f) => weeks.every((w) => tests.some((e) => e.quiz.week === w && e.quiz.form === f)));
  return `# Canvas quizzes: instructor sheet

The .zip files hold the questions and the answer key. Don't email them, post them or put them in a public folder.

**These files have not been imported into a live Canvas course yet.** Try each one in a test course first (step 2).

| File | Quiz | Questions | Due | Student responses |
|---|---|---|---|---|
${rows.join('\n')}

## 1. Import

1. In the course, open **Settings**, then **Import Course Content**.
2. For the content type, choose **QTI .zip file**. Pick one file from the table.
3. Create a new question bank with a clear name, such as the quiz title.
4. Leave the option to import or convert to **New Quizzes** off. These files are for Classic Quizzes. If USF has turned Classic Quizzes off, stop and ask Canvas support first.
5. Leave the date-change option off. Select **Import** and wait until it says Completed.
6. Do this once for each file. Importing a file again can replace the quiz you already set up.

## 2. Check each quiz before you publish it

Each quiz should arrive unpublished with these settings. Fix any that are different.

| Setting | Value |
|---|---|
| Quiz type | **Graded Survey**. Canvas gives full points for finishing, so a score never shows who did well |
| Points | Set the number of points you want for finishing |
| Keep submissions anonymous | Off. You need names for credit and for matching weeks |
| Shuffle answers | Off. The comfort question must stay in order |
| Time limit | Off |
| Allow multiple attempts | Off, so one attempt |
| Let students see their quiz responses | Off for quizzes marked Hidden above |
| Let students see the correct answers | Off |
| Due | The date in the table, 11:59 pm |

Then, in a test course, use Student View or a test student to take the quiz, and check three things:

- The number of questions matches the table, and the text looks right.
- After submitting, the student can't see the questions, the answers or which ones were wrong (for quizzes marked Hidden).
- Under **Quiz Statistics**, the **Student Analysis** file shows points for each question. If those columns are empty or all full points, change the quiz type to **Graded Quiz**, set the grade posting policy to **Manually**, and give credit for finishing in a separate column.

Don't open and save single questions unless you must. Canvas may drop part of the key when a question is saved in a survey.
${weeks.length ? `
## 3. Give each half of the class one version

Half of each section takes version A and the other half takes version B. Every student should see only one.

1. Export the roster. In a spreadsheet, sort by section, then by a random number.
2. Go down the list and mark students A, B, A, B, within each section.
3. If your course has **differentiation tags** (People page), make two tags with neutral names. To upload them, use a CSV with the columns \`login_id\`, \`tag_name\` and \`tag_set_name\`. If the tags are missing, ask Canvas support to turn them on. Without them, you can add students by name in **Assign To**.
4. Open each quiz, choose **Assign To**, remove **Everyone**, and add the right tag.
5. Check with one student from each half that they see one quiz, not two.
6. Keep the list of who took which version in USF-approved storage. You need it again in week ${weeks.at(-1)}.

**Late adds.** Give them the version with fewer students in their section, and a due date 7 days after they join.

**Before the quiz opens,** tell students: work alone, no AI, about 35 minutes, and credit is for finishing.
` : ''}${swap ? `
## 4. Week ${weeks[1]}: swap the versions

| Took this in week ${weeks[0]} | Takes this in week ${weeks[1]} |
|---|---|
| Version A (\`${file(weeks[0], 'A')}\`) | Version B (\`${file(weeks[1], 'B')}\`) |
| Version B (\`${file(weeks[0], 'B')}\`) | Version A (\`${file(weeks[1], 'A')}\`) |

- Import the week ${weeks[1]} files as new quizzes. Don't reuse the week ${weeks[0]} quizzes, because students have already used their one attempt.
- Use the same settings, the same instructions and the same time allowed.
- Use the same two tags, the other way around.
- Students who joined late and missed week ${weeks[0]} can take either version. They count for completion, not for change.
` : ''}
## ${swap ? 5 : weeks.length ? 4 : 3}. After the due date

- **Who hasn't finished:** use the quiz's **Message Students Who** option or the gradebook.
- **Comfort answers:** they are in the Student Analysis file. Use them to balance the TA groups.
- **Results for the whole class:** download **Student Analysis** for all four test quizzes, then run \`scripts/analyze-tests.mjs\`. It prints class totals only. The files name students, so keep them in USF-approved storage.
- **Say this in every report:** the check was not supervised, the questions were not tried out on a pilot group first, and there was no comparison group. A gain shows change over the term. It doesn't show what caused it.
`;
}

/** Reads the quiz files and writes the packages and the sheet. Returns the names of the files written. */
export function build(inputs, out) {
  const entries = inputs.flatMap((file) => {
    let data;
    try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`${file}: can't read it as JSON (${e.code || e.name})`); }
    try { const items = checkQuizFile(data); return data.quizzes.map((quiz) => ({ quiz, items })); } catch (e) { throw new Error(`${file}: ${e.message}`); }
  });
  const ids = entries.map((e) => e.quiz.id);
  if (new Set(ids).size !== ids.length) throw new Error('Two input files have a quiz with the same id');
  // Build everything before writing anything, so a problem never leaves half a set behind.
  const files = entries.map(({ quiz, items }) => [`${quiz.id}.zip`, zip(packageFiles(quiz, items))]);
  files.push(['INSTRUCTOR-SHEET.md', instructorSheet(entries)]);
  fs.mkdirSync(out, { recursive: true });
  for (const [name, data] of files) fs.writeFileSync(path.join(out, name), data);
  return files.map(([name]) => name);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), at = args.indexOf('--out');
  const out = at >= 0 ? args.splice(at, 2)[1] : null;
  if (!out || !args.length || args.some((a) => a.startsWith('--'))) {
    console.error('Usage: node scripts/make-canvas-quizzes.mjs --out <folder> <quiz.json> [more.json ...]');
    process.exit(2);
  }
  try {
    const names = build(args, out);
    console.log(`Wrote ${names.length} files to ${path.resolve(out)}:\n  ${names.join('\n  ')}\nThe .zip files hold the answer key. Keep them private.`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
