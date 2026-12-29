// Checks that a function keeps up with long hostile text: twice the input may take about twice the time. A pattern that
// tries many ways to match the same characters takes four or eight times as long and can hold up the server for everyone.
// The limits are wide on purpose, so a busy machine doesn't fail the test: at the sizes used here a slow pattern takes
// seconds or minutes, and a good one takes milliseconds.
const time = (fn, s) => { const t = performance.now(); fn(s); return performance.now() - t; };
const best = (fn, s, ok) => { let b = time(fn, s); for (let i = 0; i < 3 && !(b < ok); i++) b = Math.min(b, time(fn, s)); return b; };

/** Runs fn on make(n) for a small n first, then half of max, then max. Returns a sentence when it is too slow, or null. */
function slow(fn, make, max, most = 1000) {
  let was = 0;
  for (const n of [1500, 6000, max / 2, max].filter((x, i, a) => x <= max && (!i || x > a[i - 1]))) {
    const s = make(n), t = best(fn, s, 40);
    if (t > most) return `${Math.round(t)} ms at ${n} characters`;
    if (t > 80 && was > 0 && t > was * 3.3 && n === max) return `${Math.round(was)} ms, then ${Math.round(t)} ms at twice the length (${n})`;
    was = t;
  }
  return null;
}
/** Long texts made to upset patterns: single characters, pairs, and every word and phrase given, cut short or run together. */
function hostile(phrases = []) {
  const out = new Map(), add = (name, p, pre = "", post = "") => out.set(name, (n) => pre + p.repeat(Math.max(1, Math.floor((n - pre.length - post.length) / p.length))) + post);
  const marks = ["a", "A", "1", "9", " ", "\n", "\t", ".", ",", "-", "_", "'", "\u2019", "\"", "!", "?", "@", "$", "%", "*", "<", ">", "[", "(", "/", "\\", ":", ";", "|", "=", "+", "#", "&", "`", "\u00e9", "\u0301", "\u0315\u0316", "a\u0315\u0316", "\u200b", "\ufdfa", "\ud83d\ude00", "\uff9e", "\u4e00"];
  for (const m of marks) { add(JSON.stringify(m), m); add(JSON.stringify(m) + " then x", m, "", "\u0001x"); add("a, then " + JSON.stringify(m) + ", then x", m, "a", " x"); }
  for (const p of ["a ", "a1", "1a", "a.", "a@", "@a", "a@a.", "1.", "1,", "1,111", "1 ", "$1", "a-", "a,", " ,", ", ", "\r\n", "a\n", "\" ", "\",", "''", "ab ", "word words here ", "<<", "<< ", "```", "``` ", "a'", "A. ", "i\u0301 "]) add(JSON.stringify(p), p);
  // the reported one: letters, then twice as many digits
  out.set("letters then digits", (n) => "a".repeat(n / 3) + "1".repeat((2 * n) / 3)); out.set("digits then letters", (n) => "1".repeat(n / 2) + "a".repeat(n / 2)); out.set("two runs of marks", (n) => "a" + "\u0315".repeat(n / 2) + "\u0316".repeat(n / 2));
  for (const q of new Set(phrases)) {
    add(`"${q}" again and again`, q + " "); add(`"${q}" cut short, again and again`, q.slice(0, -1) + " "); add(`"${q}" run together`, q);
    const w = q.split(" ");
    for (let i = 1; i <= w.length; i++) { const head = w.slice(0, i).join(" "); for (const p of ["a", " ", "a ", w[i - 1] + " "]) { add(`"${head} " then ${JSON.stringify(p)}`, p, head + " ", "\u0001"); } }
  }
  return out;
}
/** Every hostile text fn is too slow on. Empty when all is well. */
function slowOn(fn, phrases, max, most) { const bad = []; for (const [name, make] of hostile(phrases)) { const s = slow(fn, make, max, most); if (s) { bad.push(name + ": " + s); if (bad.length > 2) break; } } return bad; }
module.exports = { slow, slowOn, hostile };
