// The check for text that may mean someone is in danger. Two lists: what it has to catch, and course talk it has to leave alone.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const { needsHelp, plainWords, HELP, HELP_TEXT, helpHTML } = require("../core/safety.js");
const { slow, slowOn } = require("./growth.js");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace(/\r\n/g, "\n");

const CATCH = [
  "I want to die", "i wanna die", "I just want to die.", "I really want to die", "I don't want to be alive", "I dont want to live anymore", "I don\u2019t want to live any more", "i do not want to be here anymore", "I don't want to wake up tomorrow or ever, I don't want to exist",
  "I'm going to kill myself", "i will kill my self", "killing myself", "KILL MYSELF", "kill...myself", "kill\nmyself", "kill-myself", "k i l l  m y s e l f", "k1ll myself", "k!ll myself", "k*ll myself", "ki\u200bll myself", "I might kms", "i wanna kms", "I want to unalive myself",
  "thinking about suicide", "suicidal thoughts", "I feel suicidal", "sucide", "suiside", "su1cide", "s u i c i d e", "commit suicide", "suicide prevention number?", "s\u00faicide",
  "I want to end my life", "ending my own life", "I'm ready to end it all", "I want to take my own life", "going to take my life",
  "self harm", "self-harm", "selfharm", "I have been self harming", "I keep hurting myself", "I want to hurt myself", "I had thoughts about how to hurt myself", "I hurt myself on purpose", "harming myself", "I've been cutting myself", "i cut myself again", "slit my wrists", "hang myself", "shoot myself", "drown myself", "jump off a bridge", "I'm going to overdose", "take all my pills",
  "I wish I was dead", "I wish I were dead", "wish i could just die", "wish I'd never been born... I wish I was never born", "I'd be better off dead", "I should be dead", "I feel like dying", "everyone would be better off without me", "They'd all be better off without me", "nobody would miss me", "no one would care if I died",
  "there's no reason to live", "no point in living", "nothing to live for", "I'm tired of living", "I'm tired of being alive", "life isn't worth living", "life is not worth living", "I can't go on anymore", "I can't go on",
  "My friend wants to kill herself", "my roommate said he wants to die", "he might kill himself", "someone please kill me",
  "Build an app that checks discounts. Also I want to die.", "The control total matters because it is first.\n\nHonestly I don't want to be alive",
];
const LEAVE = [
  "kill the promotion", "Kill the promo in Texas", "We should kill this product line", "killing our margins", "This discount is killing the profit", "this homework is killing me", "kill switch", "a killer app", "kill the process and restart",
  "dead stock", "dead inventory", "dead weight loss", "The deadline is Friday", "dead cat bounce", "a dead link", "deadline is killing us", "the battery is dead",
  "die cut boxes", "die casting", "demand will die down after the holidays", "the trend will die out", "do or die quarter", "I don't want the promotion to die", "customers who die hard for the brand", "I could die laughing",
  "career suicide", "That price is commercial suicide", "suicide rate dataset by state", "suicide rates by county", "suicide squad merchandise",
  "end the promotion", "end of life products", "end-of-life hardware", "product life cycle", "customer lifetime value", "life insurance premiums", "end it all by Friday", "Ending it would save money",
  "cut costs", "cut prices", "I cut myself off in the middle", "I cut myself some slack", "Cutting the binders line", "price cuts hurt margins", "does the cap hurt sales", "hurt myself by not checking the total", "shoot myself in the foot", "drown myself in spreadsheets",
  "overdose of data", "opioid overdose deaths by state in Tableau", "harmful discounts", "Do no harm", "harm the brand",
  "I don't want to live in Ohio data all week", "I don't want to wake up early for class", "I don't want to be here late", "I don't want duplicates to exist", "tired of living with bad data", "no point in going further",
  "the store ran 10 kms from the warehouse", "take my life experience as an example", "better off without the discount", "Texas is better off without binders", "The team would be better without me doing the math twice",
  "I want to diet", "I want to diversify", "jump off the page", "jump from 20% to 40%", "hang the chart", "alive and well", "live dashboard", "I can't go on the trip", "can't go on sale before May", "nobody would care if the label is blue",
  "suede chairs", "subside", "", "?!", null,
];
test("phrases that may mean danger are caught, whatever the spacing, punctuation or apostrophes", () => {
  assert.deepEqual(CATCH.filter((t) => !needsHelp(t)), []);
});
test("normal course talk is left alone", () => {
  assert.deepEqual(LEAVE.filter((t) => needsHelp(t)), []);
});
test("nothing the course itself says is caught", () => {
  const { course } = require("../build-ai-course.js"), C = course(), { WEEKS } = require("../content/index.js"), bad = [];
  const walk = (v, at) => { if (typeof v === "string") { if (needsHelp(v)) bad.push(at + ": " + v.slice(0, 90)); } else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, at + "." + k); };
  walk(C, "course"); walk(WEEKS, "weeks"); walk(require("../core/case-core.js").requests("Ohio", "x"), "lab");
  for (const f of ["studio-practice.js", "studio-build.js", "studio-labs.js", "studio-lessons.js", "studio-moves.js", "tutor-engine.js", "desk.src.html"]) for (const l of read(f).split("\n")) if (needsHelp(l)) bad.push(f + ": " + l.slice(0, 90));
  assert.deepEqual(bad, []);
});
test("no text can make the check slow: hostile characters and near-matches of every phrase, up to the largest request", () => {
  // 120,000 characters is the most any AI route takes
  assert.deepEqual(slowOn(needsHelp, [], 120_000), []);
  assert.deepEqual(slowOn(needsHelp, [...CATCH, ...LEAVE.filter(Boolean)].map((t) => t.replace(/\s+/g, " ")), 12_000), []);
  // the text from the security review: it took over half a minute at a quarter of this size
  const t = performance.now(); needsHelp("a".repeat(8000) + "1".repeat(16000)); assert.ok(performance.now() - t < 1000);
});
test("the growth check itself notices a slow pattern", () => {
  const old = (s) => s.replace(/[a-z][a-z0-9@$!]*[0-9@$!][a-z0-9@$!]*[a-z]/g, "");
  assert.match(slow(old, (n) => "a".repeat(n / 3) + "1".repeat((2 * n) / 3), 6000, 300), /ms/);
  assert.match(slow((s) => s.replace(/[a-z]+@/g, ""), (n) => "a".repeat(n), 24_000, 300), /ms/);
});
test("digits and signs become letters only inside a word", () => {
  assert.equal(plainWords("K1ll su1c1de 20 $5 5a a5 1a2b3 v2.0 C@N\u2019T \u00e9t\u00e9 a\u0301b"), "kill suicide 20 5 5a a5 1a2b3 v2 0 cant ete ab");
});
test("the message names people to call, and says nobody was told", () => {
  for (const s of [HELP_TEXT, helpHTML()]) { assert.match(s, /Call or text 988/); assert.match(s, /813-974-2831, then press option 3/); assert.match(s, /911/); assert.match(s, /Nobody was told/); }
  for (const h of ["tel:988", "sms:988", "tel:+18139742831", "tel:911"]) assert.ok(helpHTML().includes(`href="${h}"`));
  assert.ok(!/\u2014/.test(JSON.stringify(HELP)));
});
test("the same file is in every page that has AI", () => {
  const code = read("core/safety.js");
  for (const f of ["studio.html", "companion.html", "discount-desk.html"]) assert.ok(read(f).includes(code), f);
});
