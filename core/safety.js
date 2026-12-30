/* Text that may mean someone is in danger, and the message with people to call. The pages and the server use this
   same file: the pages check before anything is sent (your own key and local AI too, which never reach the server),
   and the server checks again before the course's own AI. Nothing here is logged, counted or sent to anyone.
   It is a list of phrasings, so it misses some and stops a few harmless ones. A harmless stop costs one message.

   USF line checked December 28, 2026: usf.edu/student-affairs/counseling-center/emergencies/index.aspx says "please call
   our 24-hour number at (813) 974-2831 and press option 3 to speak with a licensed mental healthcare professional."
   988 (call or text) and 911 are on USF's pages too. Check all three again before each term. */
const HELP = {
  title: "You can talk to someone now",
  lead: "What you wrote sounds serious. This course tool can't help with that, but a person can, right now.",
  lines: [
    { text: "Call or text 988 at any hour. It's free anywhere in the US.", links: [["tel:988", "Call 988"], ["sms:988", "Text 988"]] },
    { text: "USF counseling line, 24 hours a day: 813-974-2831, then press option 3.", links: [["tel:+18139742831", "Call USF counseling"]] },
    { text: "If you or someone else is in danger, call 911.", links: [["tel:911", "Call 911"]] },
  ],
  end: "Nobody was told about this message, and no AI got it. What you typed is still here.",
};
const HELP_TEXT = [HELP.lead, ...HELP.lines.map((l) => l.text), "Nobody was told about this message, and no AI got it."].join(" ");

/* Every step below takes time in proportion to the length of the text, whatever the text is (tests/safety.test.js). This
   runs on a server that everyone shares, so no pattern here may try many ways to match the same characters. */
const TRICK = { 0: "o", 1: "i", "!": "i", 3: "e", 4: "a", "@": "a", 5: "s", $: "s" };
/** k1ll, su1c1de: digits and signs between the first and the last letter of a run become letters. "20" and "$5" stay. */
function untrick(run) {
  let a = 0, b = run.length - 1;
  while (a < b && !(run[a] >= "a" && run[a] <= "z")) a += 1;
  while (b > a && !(run[b] >= "a" && run[b] <= "z")) b -= 1;
  return a < b ? run.slice(0, a) + run.slice(a, b).replace(/[01345@$!]/g, (c) => TRICK[c]) + run.slice(b) : run;
}
/** Lowercase words with single spaces: no accents, apostrophes, punctuation, invisible characters or letter tricks. */
function plainWords(value) {
  let s = String(value == null ? "" : value).replace(/\p{M}+/gu, "")// first: normalize() is very slow on a long run of accents
    .normalize("NFKD").toLowerCase().replace(/[\p{M}\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu, "").replace(/['\u2018\u2019\u02bc\u00b4`]/g, "");
  s = s.replace(/[a-z0-9@$!]+/g, untrick);
  s = s.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  // "k i l l m y s e l f": four or more single letters in a row become one word
  return s.replace(/(?<![\p{L}\p{N}])[a-z](?: [a-z]){3,}(?![\p{L}\p{N}])/gu, (w) => w.replace(/ /g, ""));
}
const SELF = "(?:my ?self|myslef|himself|him ?self|her ?self|them ?sel(?:f|ves)|your ?self)";
const SIGNS = [
  // killing or harming oneself, or a friend doing so
  `k(?:i| )?ll(?:ing|ed|s)? ?${SELF}`, "unalive", "(?:some(?:one|body)|anyone|god) (?:to |would |could |please )?(?:just )?kill me",
  "(?:want(?:ed)? to|wanna|gonna|going to|about to|should|ill|might|could|just) kms",
  `self ?harm(?:ing|ed|s)?`, `harm(?:ing|ed)? ${SELF}`, `hurting ${SELF}`, `(?:want|wants|wanted|wanna|going|gonna|plan|planning|thinking|think|urge|urges|tempted|might|will|ill|thoughts|afraid|scared|keep)(?: \\w+){0,3} hurt ${SELF}`, `hurt ${SELF} on purpose`,
  "(?:cut|cutting) my ?self(?! (?:off|some|short|out|in|a|on the|on a|while|shaving|cooking))", "slit(?:ting)? my wrists?", "cut(?:ting)? my wrists?",
  "(?:hang|hanging|stab|stabbing|starve|starving) my ?self", "(?:shoot|shooting) my ?self(?! in the foot)", "(?:drown|drowning) my ?self(?! in)",
  "jump(?:ing)? (?:off|from) (?:a|the) (?:bridge|building|roof|balcony|overpass)", "(?:want|wanna|going|gonna|thinking|might|plan|planning|will|ill)(?: \\w+){0,2} (?:overdose|overdosing|od on)(?! of)", "take all (?:of )?(?:my|the|these) (?:pills|meds|medication)",
  // suicide, with common misspellings; not "career suicide", and not a set of statistics
  "(?<!(?:career|brand|political|commercial|financial|business|corporate|professional|social) )su(?:i[cs]i|ici|i?ci|isi|ic)de(?! (?:squad|rates?|data|dataset|statistics|doors?))", "su(?:i[cs]i|ici|i?ci|isi|ic)dal(?:ly)?", "su cide|s icide|sui ide",
  // ending one's life
  "end(?:ing|ed)? (?:my|my own|his|her|their|his own|her own|their own) (?:own )?life(?! (?:insurance|science))", "(?:want|wanna|wants|going|gonna|ready|just|might|thinking)(?: \\w+){0,2} (?:end|ending) it all",
  "tak(?:e|ing) my own life", "(?:want|wanna|wants|going|gonna|might|thinking|ready)(?: \\w+){0,2} tak(?:e|ing) my life(?! \\w)",
  // wanting to be dead
  "(?:i|he|she|they|friend|roommate|just|really) (?:\\w+ ){0,2}(?:want|wants|wanted|wanna|ready|rather|deserve|deserves) (?:to )?(?:just )?die(?! (?:down|off|out|laughing|hard|cut|cast))", "wanna die", "(?:wish|wishing|wished) (?:that )?i (?:was|were) (?:dead|never born)", "wish(?:ing)? (?:that )?i (?:could|would) (?:just )?die", "wish(?:ing)? (?:that )?i (?:had never been|was never|were never|wasnt|werent) (?:born|alive)",
  "i (?:just )?(?:want|deserve|ought|should|would rather|d rather|need) (?:to )?be dead", "(?:feel|feeling|felt) like dying(?! (?:of|from))", "(?:id|i would|i|im|were|be|me) (?:be )?better off dead",
  "i (?:\\w+ )?(?:dont|do not|didnt|no longer|never) (?:\\w+ )?(?:want|wanna) (?:to )?(?:be alive|exist)", "i (?:\\w+ )?(?:dont|do not|didnt|no longer|never) (?:\\w+ )?(?:want|wanna) (?:to )?(?:live|be here|wake up|go on)(?: like this)?(?: any ?more| again| ever|$)",
  "no (?:reason|point) (?:left )?(?:to|in) (?:live|living|being alive|going on)(?! (?:in|with|near|at))", "nothing (?:left )?to live for", "(?:tired|sick) of (?:living|being alive)(?! (?:in|with|near|at|here|out))", "life (?:is not|isnt|is no longer|not) worth (?:living|it)", "i cant go on(?: any ?more| like this| living|$)",
  "(?:better off|happier|better) (?:without me(?: here| alive| around)|if i (?:was|were) (?:dead|gone|not here))", "(?:every(?:one|body)|they|theyd|theyll|family|friends|world|people)(?: \\w+){0,3} better off without me", "(?:no ?(?:one|body)) would (?:miss me|care if i (?:died|die|was gone|were gone|disappeared))",
  // a word that rules a phrase out has to be a whole word: "cut myself a break", not "cut myself again"
].map((p) => p.replace(/\(\?! \(\?:([^()]*)\)\)/g, "(?! (?:$1)(?!\\p{L}))")).map((p) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${p})(?![\\p{L}\\p{N}])`, "u"));

/** True when the text may mean someone is in danger. */
function needsHelp(value) { const s = plainWords(value); return s.length > 2 && SIGNS.some((r) => r.test(s)); }

/** The message as HTML, for a chat or a dialog. All of it is fixed text. */
function helpHTML() { return `<p>${HELP.lead}</p><ul>${HELP.lines.map((l) => `<li>${l.text}<br>${l.links.map(([h, t]) => `<a href="${h}">${t}</a>`).join(" · ")}</li>`).join("")}</ul><p>${HELP.end}</p>`; }
/** Shows the message over the page. Focus moves into it and goes back when it closes. */
function showHelp(doc) {
  const old = doc.getElementById("helpNow"); if (old) old.remove();
  const d = doc.createElement("dialog"); d.id = "helpNow";
  d.setAttribute("role", "alertdialog"); d.setAttribute("aria-labelledby", "helpNowH"); d.setAttribute("aria-describedby", "helpNowB");
  d.innerHTML = `<div style="padding:20px;font-size:16px;line-height:1.5"><h2 id="helpNowH" tabindex="-1" style="font-size:20px;margin:0 0 10px">${HELP.title}</h2><div id="helpNowB" class="helpnow">${helpHTML()}</div><form method="dialog" style="margin-top:14px"><button class="btn" style="min-height:44px">Close and go back</button></form></div>`;
  doc.body.appendChild(d); d.addEventListener("close", () => d.remove());
  if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", "");
  const h = doc.getElementById("helpNowH"); if (h) h.focus();
  return d;
}
module.exports = { HELP, HELP_TEXT, needsHelp, helpHTML, showHelp, plainWords };
