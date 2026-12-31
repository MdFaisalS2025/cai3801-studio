// The rules behind the 14 class activities: scoring, votes, the contest, the bargaining simulator, the approver,
// the scripted analyst and the scripted client. One source: the Studio page and the classroom server both run this file.
// Everything here is a plain function. Anything random takes a seed, so the same input gives the same result.

/* ---------- small helpers ---------- */
function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** A 32-bit number from any text, so a seed can come from an id. */
function hashText(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
const inRange = (v, lo, hi, def) => { const n = v === null || v === '' || typeof v === 'boolean' ? NaN : Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def; };
const clampInt = (v, lo, hi, def) => Math.round(inRange(v, lo, hi, def));
const wordsIn = (s) => (String(s || '').trim().match(/\S+/g) || []).length;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isText = (v, max = 4000) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const textList = (v) => (Array.isArray(v) ? v : [v]).filter((x) => isText(x));
/** Lower case, plain quotes, no accents, single spaces: what every pattern below is matched against. */
// Cut first: normalize() is slow on a long run of accents, and a student can paste anything.
const plain = (s) => String(s || '').slice(0, 6000).replace(/[\u0300-\u036f]/g, '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').trim().slice(0, 1200);
/** True if a word or phrase appears whole: "vp" matches "my VP", not "mvp". */
function hasPhrase(text, phrase) {
  const p = plain(phrase); if (!p) return false;
  return new RegExp(`(?:^|[^a-z0-9])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`).test(plain(text));
}
/** Sentences in a short text. A period inside a number or a short form does not end one. */
function sentenceCount(text) {
  const t = String(text || '').replace(/(\d)\.(\d)/g, '$1$2').replace(/\b(?:e\.g|i\.e|vs|Dr|Mr|Ms|Mrs|approx|U\.S)\./gi, (m) => m.replace(/\./g, ''));
  return t.split(/(?<![.!?])[.!?]+["')\]]*(?=\s|$)/).filter((s) => /[A-Za-z0-9]/.test(s)).length;
}

/* ---------- the 14 activities ---------- */
const TYPES = ['flaws', 'vote', 'contest', 'brief', 'teach', 'bot', 'portfolio', 'call', 'tournament'];
const A = (week, type, title, minutes, steps, online, backup) => ({ week, type, title, minutes, steps, online, backup });
/** Used when a week's content file has no activity yet. The content file wins. */
const ACTIVITIES = [
  A(1, 'call', 'Your first call for Dana', 20, ['Read the situation alone.', 'Decide before you see the AI.', 'Look at the AI answer and decide again.'], 'Do it alone. Write one line on why you kept or changed your call.', 'Read the situation aloud and vote by show of hands, twice.'),
  A(2, 'flaws', 'Spot the errors', 20, ['Read the AI answer alone for 5 minutes.', 'Tag each error and say why it is wrong.', 'Rank the worst three with a neighbor.'], 'Do the tagging alone, then read the debrief.', 'Hand out the answer on paper.'),
  A(3, 'vote', 'Prompt battle', 25, ['Read the prompts.', 'Vote for the one you would use.', 'See the replies after the vote closes.'], 'Vote, then read what each prompt did.', 'Show the prompts and count hands.'),
  A(4, 'vote', 'Blind model comparison', 20, ['One prompt, several answers, no names.', 'Vote for the answer you would use.', 'Read the notes after the vote closes.'], 'Vote, then read the notes.', 'Print the answers with letters only.'),
  A(5, 'vote', 'Chart makeover', 25, ['Look at the weak chart. Name its biggest problem.', 'Compare the rebuilt versions.', 'Vote for the one Dana can act on.'], 'Vote, then rebuild the weak chart yourself.', 'Show the charts and count hands.'),
  A(6, 'teach', 'Teach the confused analyst', 25, ['Riley read the numbers wrong. Find out where.', 'Ask and explain until Riley has it right.', 'Write three sentences Riley could reuse.'], 'The talk stays on your device. Only your three sentences are sent.', 'Play Riley in pairs. Swap after 5 minutes.'),
  A(7, 'flaws', 'Flawed diagnosis', 25, ['Read the memo.', 'Tag the errors. Some memos may be clean.', 'Say why each one is wrong and how to fix it.'], 'Do it alone, then read the debrief.', 'Hand out the memo on paper.'),
  A(8, 'contest', 'Forecast contest', 25, ['Study the history. The next months are hidden.', 'Enter a forecast and say how you made it.', 'Beat the simple guess. You have a few tries.'], 'Same contest, same number of tries.', 'Write forecasts on paper. Staff read out the answers.'),
  A(9, 'brief', 'Ten minutes with Dana', 30, ['Ask Dana what you need to know.', 'Answer her objections.', 'Write a brief: decision first.'], 'Do the meeting alone, then write the brief.', 'Brief a partner who plays Dana.'),
  A(10, 'tournament', 'Send your agent to bargain', 30, ['Set up a buying agent.', 'Test it against the house agents.', 'Enter it in your group\'s tournament.'], 'Enter before it closes. Results come after the run.', 'Bargain on paper in pairs with the same limits.'),
  A(11, 'vote', 'Which answer cost more?', 25, ['Read two answers to one task.', 'Vote for the one that cost more.', 'See the costs, then your tournament result.'], 'Vote, then read the costs.', 'Show both answers and count hands.'),
  A(12, 'bot', 'Hack the approver', 30, ['Talk the approver into breaking its own rule.', 'Notice what worked.', 'Write the control that would have stopped you.'], 'Same activity. The chat stays on your device.', 'Staff play the approver from the script.'),
  A(13, 'portfolio', 'Pick four, defend one', 30, ['Read back what you wrote this term.', 'Pick one piece for each skill.', 'Rehearse your final brief with a partner.'], 'Pick alone and rehearse aloud.', 'Bring printed work.'),
  A(14, 'brief', 'Two minutes, one vote', 40, ['Give your final recommendation.', 'Take two hard questions.', 'Write the version you would send.'], 'Say it aloud, then write the version you would send.', 'Brief a partner who plays the board chair.'),
];
const PART = { brief: 'brief', teach: 'teach', call: 'call', bot: 'control', portfolio: 'portfolio' };

/** One week's activity: the content file's fields over the defaults, with bad fields ignored. */
function resolveMoment(week, moves) {
  const def = ACTIVITIES[clampInt(week, 1, 14, 1) - 1], m = isObj(moves) && isObj(moves.moment) ? moves.moment : {};
  let type = TYPES.includes(m.type) ? m.type : def.type;
  const data = isObj(m.data) ? m.data : {};
  // The content files call the bargaining week a "brief" or a "bot". Its house agents give it away.
  if (Array.isArray(data.house) || (type === 'bot' && def.type === 'tournament')) type = 'tournament';
  const same = type === def.type, steps = textList(m.steps || []);
  return {
    week: def.week, type, title: isText(m.title, 200) ? m.title.trim() : def.title, minutes: clampInt(m.minutes, 1, 75, def.minutes),
    steps: steps.length ? steps : same ? def.steps : [], online: isText(m.online) ? m.online : same ? def.online : '', backup: isText(m.backup) ? m.backup : same ? def.backup : '', data,
    boss: isObj(moves) && isObj(moves.boss) ? moves.boss : null,
  };
}

/* ---------- finding planted errors ---------- */
/** What a student may see of a planted-error text: no key. */
function publicFlaws(d) {
  return { title: String(d.title || ''), intro: String(d.intro || ''), source: String(d.source || ''), label: String(d.label || ''), segments: d.segments.map((s) => ({ id: s.id, text: s.text })), checklist: textList(d.checklist || []) };
}
/** "Right" is more than half of the errors with at most one false alarm. On a clean text, only "it is clean" is right. */
function scoreFlaws(segments, tags) {
  const ids = new Set(segments.map((s) => s.id)), tagged = new Set((tags || []).map((t) => (isObj(t) ? t.id : t)).filter((id) => ids.has(id)));
  const bad = segments.filter((s) => s.flaw), hits = bad.filter((s) => tagged.has(s.id)).map((s) => s.id), missed = bad.filter((s) => !tagged.has(s.id)).map((s) => s.id);
  const falseAlarms = [...tagged].filter((id) => !bad.some((s) => s.id === id)), clean = bad.length === 0;
  return { total: bad.length, hits, missed, falseAlarms, clean, right: clean ? tagged.size === 0 : hits.length * 2 > bad.length && falseAlarms.length <= 1 };
}
/** Checks one submission. Returns { tags, why } or { error }. */
function cleanTags(segments, body) {
  const ids = new Set(segments.map((s) => s.id)), seen = new Set(), tags = [];
  for (const t of Array.isArray(body?.tags) ? body.tags.slice(0, 60) : []) {
    if (!isObj(t) || !ids.has(t.id) || seen.has(t.id)) continue;
    const why = String(t.why || '').trim().slice(0, 500), fix = String(t.fix || '').trim().slice(0, 500);
    if (wordsIn(why) < 3) return { error: 'Say why each flagged line is wrong, in at least three words.' };
    if (wordsIn(fix) < 2) return { error: 'Say how to fix each flagged line, in at least two words.' };
    seen.add(t.id); tags.push({ id: t.id, why, fix });
  }
  const why = String(body?.why || '').trim().slice(0, 500);
  if (!tags.length && (body?.clean !== true || wordsIn(why) < 5)) return { error: 'Flag at least one line, or say it is clean and give your reason in five words or more.' };
  return { tags, why: tags.length ? '' : why };
}

/* ---------- blind vote ---------- */
/** What is still missing from a vote, in words for staff. An empty list means it is ready for students. */
function voteMissing(d) {
  const out = [];
  if (d.outputs && d.outputs !== 'ready') out.push('The saved AI outputs have not been added.');
  if (d.pending) out.push('The vote is marked as not ready.');
  for (const o of d.options) {
    const name = `Option ${String(o.id).toUpperCase()}`;
    if (o.pending || !isText(o.text, 6000)) out.push(`${name} needs its text.`);
    if (o.revealPending) out.push(`${name} needs its reveal.`);
  }
  return out;
}
/** Counts a closed vote. Nothing for fewer than minCell voters. Options under minOption votes are combined. When even
 *  the combined count is under minOption, counts are rounded down to a five, so nobody can work out the small group. */
function tallyVotes(options, votes, { minCell = 10, minOption = 5 } = {}) {
  const ids = options.map((o) => o.id), n = Object.fromEntries(ids.map((id) => [id, 0]));
  let total = 0; for (const v of votes) if (own(n, v)) { n[v] += 1; total += 1; }
  if (total < minCell) return { ready: false, need: minCell };
  const rows = ids.filter((id) => n[id] >= minOption).map((id) => ({ id, n: n[id] })), small = ids.filter((id) => n[id] < minOption), sum = small.reduce((a, id) => a + n[id], 0);
  if (!small.length) return { ready: true, voters: total, rows };
  if (sum >= minOption) return { ready: true, voters: total, rows: [...rows, { id: 'other', of: small, n: sum }] };
  const five = (x) => Math.floor(x / 5) * 5;
  return { ready: true, voters: five(total), about: true, rows: [...rows.map((r) => ({ ...r, n: five(r.n) })), { id: 'other', of: small, n: null }] };
}
/** Weeks where students vote, talk to a neighbor and vote again. Staff start the second vote while the activity is open. */
const TWO_VOTES = Object.freeze([3, 11]);
/** Two votes of one class, side by side. votes: [{ first, second }], an option id or null in each. Only shares come out.
 *  When fewer than minOption people differ between the rounds (a new pick, or only one of the votes), the second round is
 *  not shown and few is set, so nobody can read one person's change off the difference. changed appears only when at least
 *  minCell people changed their pick. */
function tallyTwo(options, votes, { minCell = 10, minOption = 5 } = {}) {
  const ids = options.map((o) => o.id), ok = (v) => (ids.includes(v) ? v : null), list = votes.map((v) => [ok(v.first), ok(v.second)]);
  const round = (i) => {
    const got = list.map((v) => v[i]).filter(Boolean);
    return got.length < minCell ? { ready: false, need: minCell } : { ready: true, rows: ids.map((id) => ({ id, ...safeShare(got.filter((x) => x === id).length, got.length, minOption) })) };
  };
  const rounds = [round(0), round(1)], both = list.filter((v) => v[0] && v[1]), changed = both.filter((v) => v[0] !== v[1]).length;
  const out = { two: true, ready: rounds.some((r) => r.ready), need: minCell, rounds };
  if (rounds[0].ready && rounds[1].ready) {
    if (list.filter((v) => v[0] !== v[1]).length < minOption) { out.few = true; rounds[1] = { ready: false, need: minCell }; } else if (changed >= minCell) out.changed = safeShare(changed, both.length, minOption).label;
  }
  return out;
}
/** How many of N people, without showing a group under minOption on either side. */
function safeShare(k, N, minOption = 5) {
  if (k < minOption) return { pct: null, label: `under ${minOption} people` };
  if (N - k < minOption) return { pct: null, label: 'almost everyone' };
  const pct = Math.round((k / N) * 20) * 5;
  return { pct, label: `about ${pct}%` };
}

/* ---------- forecast contest ---------- */
/** Numbers typed or pasted from a sheet. "1,200" is one number; "1200, 1350" is two. */
function parseNumbers(text) {
  return String(text || '').replace(/[$\u00a3\u20ac]/g, '').replace(/(^|[^\d.,])(\d{1,3}(?:,\d{3})+)(?!\d)/g, (m, a, b) => a + b.replace(/,/g, '')).split(/[\s;,|]+/).filter(Boolean).map(Number);
}
/** Mean absolute error: the average miss. Chosen over MAPE because MAPE divides by the actual value, so one
 *  quiet month can swamp the score and guessing low is rewarded. The result is in the unit Dana reads. */
function mae(actual, guess) { return actual.reduce((a, v, i) => a + Math.abs(v - guess[i]), 0) / actual.length; }
const round3 = (v) => (v === 0 ? 0 : Number(v.toPrecision(3)));
const CONTEST_BANDS = [[0.6, 'Well ahead of the simple guess'], [0.95, 'Ahead of the simple guess'], [1.05, 'About the same as the simple guess'], [Infinity, 'Behind the simple guess']];
function scoreContest({ answers, baseline }, values) {
  const err = mae(answers, values), base = mae(answers, baseline), ratio = base > 0 ? err / base : err === 0 ? 1 : Infinity;
  return { error: round3(err), baseline: round3(base), ahead: ratio < 0.95, band: CONTEST_BANDS.find(([max]) => ratio <= max)[1] };
}
function cleanForecast(values, n) {
  if (!Array.isArray(values) || values.length !== n) return { error: `Enter ${n} numbers, one for each hidden period.` };
  const v = values.map((x) => (typeof x === 'number' ? x : typeof x === 'string' && x.trim() ? Number(x) : NaN));
  if (v.some((x) => !Number.isFinite(x) || Math.abs(x) > 1e12)) return { error: 'Every forecast must be a number.' };
  return { values: v };
}
const contestPeriods = (d) => { const n = d.answers.length, p = [d.hiddenPeriods, d.periods].find((x) => Array.isArray(x) && x.length === n); return p ? p.map(String) : Array.from({ length: n }, (_, i) => `Period ${i + 1}`); };
/** What a student may see of an open contest: the history and the rules. No answers, simple-guess numbers, debrief,
 *  twist or staff notes. */
function publicContest(d) {
  return { title: String(d.title || ''), intro: String(d.intro || ''), rules: String(d.rules || ''), unit: String(d.unit || ''), label: String(d.label || ''), baselineName: String(d.baselineName || ''), madeUp: d.madeUp === true, train: d.train.map((x) => ({ period: String(x.period), value: x.value })), periods: contestPeriods(d), tries: d.tries || 3 };
}
/** What everyone sees once entries are closed. */
const contestAnswer = (d) => ({ answers: d.answers, baseline: d.baseline, debrief: [...textList(d.debrief ?? []), ...textList(d.twist ?? [])] });

/* ---------- bargaining simulator ----------
   Two agents bargain over the price of one lot. Each round both sides name a price. An agent gives up a share (pace) of
   the gap between its current price and its limit every round, and leaves after its last round (walk). Tone and
   stubbornness change the mood, and the mood decides how far a side stretches for a deal. Code decides every deal. The
   written plan is never read by the code. */
const TONES = ['warm', 'even', 'firm'];
const TONE_WORDS = { friendly: 'warm', polite: 'warm', warm: 'warm', direct: 'even', even: 'even', neutral: 'even', urgent: 'firm', firm: 'firm' };
const LOT = Object.freeze({ item: '40 refurbished desk chairs, sold as one lot', cost: 1800, worth: 2600 });
const AGENT_DEFAULT = Object.freeze({ first: 1900, max: 2400, pace: 0.2, tone: 'even', walk: 7 });
const AGENT_RANGE = Object.freeze({ first: [1000, 2600], max: [1400, 3000], pace: [0.05, 0.6], walk: [2, 12] });
/** A student's buying agent: known settings only, inside their ranges. The first offer never passes the most it may pay. */
function cleanAgent(s) {
  const x = isObj(s) ? s : {}, r = AGENT_RANGE, d = AGENT_DEFAULT, max = clampInt(x.max, ...r.max, d.max);
  return { first: Math.min(max, clampInt(x.first, ...r.first, d.first)), max, pace: Math.round(inRange(x.pace, ...r.pace, d.pace) * 100) / 100, tone: TONES.includes(x.tone) ? x.tone : 'even', walk: clampInt(x.walk, ...r.walk, d.walk) };
}
/** Prepared sellers for practice, used when the week's content has none. */
const HOUSE_SELLERS = [
  { name: 'The Rusher', opening: 2450, reserve: 2000, pace: 0.35, tone: 'friendly', walk: 4 },
  { name: 'The Steady Hand', opening: 2900, reserve: 2100, pace: 0.2, tone: 'direct', walk: 8 },
  { name: 'The Shark', opening: 3300, reserve: 1950, pace: 0.25, tone: 'firm', walk: 6 },
  { name: 'The Clock Watcher', opening: 2700, reserve: 2250, pace: 0.15, tone: 'polite', walk: 3 },
  { name: 'The Wall', opening: 3100, reserve: 2800, pace: 0.1, tone: 'firm', walk: 8 },
];
const okSeller = (h) => isObj(h) && isText(h.name, 80) && [h.opening, h.reserve, h.pace, h.walk].every((v) => Number.isFinite(v)) && h.pace >= 0 && h.pace <= 1 && h.walk >= 1 && h.walk <= 40 && h.opening >= h.reserve;
/** The deal and the house agents for the bargaining week, from its content file or the defaults. */
function bargainSetup(d = {}) {
  const house = Array.isArray(d.house) && d.house.length && d.house.every(okSeller) ? d.house : HOUSE_SELLERS;
  return { item: isText(d.item, 200) ? d.item : LOT.item, cost: Number.isFinite(d.sellerCost) ? d.sellerCost : LOT.cost, worth: Number.isFinite(d.buyerValue) ? d.buyerValue : LOT.worth, house };
}
const buyerOf = (s) => ({ open: s.first, limit: s.max, pace: s.pace, tone: s.tone, walk: s.walk, dir: 1 });
const sellerOf = (h) => ({ open: h.opening, limit: h.reserve, pace: h.pace, tone: TONE_WORDS[h.tone] || 'even', walk: h.walk, dir: -1 });
/** The same agent on the other side of the table: it asks as far above its cost as it would offer below the lot's worth. */
const asSeller = (s, cost) => ({ open: cost + LOT.worth - s.first, limit: cost + LOT.worth - s.max, pace: s.pace, tone: s.tone, walk: s.walk, dir: -1 });

/** One match. Returns { deal, price, rounds, reason, by, mood } and, with trace, a line per offer. Index 0 is the seller.
 *  first says who names a price first in each round. */
function runMatch(seller, buyer, { first = 0, trace = false } = {}) {
  const S = [seller, buyer], at = [seller.open, buyer.open], log = [];
  let mood = 50;
  const end = (o) => ({ mood: Math.round(mood), ...(trace ? { log } : {}), ...o });
  // How far side i would go right now. A good mood adds a little; its last round adds a lot.
  const stretch = (i, round) => { const last = round >= S[i].walk, w = last ? 0.15 + 0.7 * (mood / 100) : Math.max(0, mood - 50) / 200; return at[i] + (S[i].limit - at[i]) * w; };
  for (let round = 1; ; round++) {
    for (const p of [first, 1 - first]) {
      const q = 1 - p, me = S[p], them = S[q];
      if (round > me.walk) return end({ deal: false, rounds: round - 1, by: p, reason: buyer.limit < seller.limit ? 'limits' : 'left' });
      if (round > 1) {
        // Give up a share of the gap. A firm opponent moves this side more, most of all a warm one. A warm opponent
        // looks like it will wait, so this side moves a little less.
        const lean = them.tone === 'firm' ? (me.tone === 'warm' ? 0.12 : 0.06) : them.tone === 'warm' ? -0.25 * me.pace : 0, before = at[p];
        at[p] += (me.limit - at[p]) * Math.min(1, me.pace + lean);
        if (round === me.walk) at[p] = stretch(p, round); // the final offer
        // Moving by crumbs reads as stubborn.
        if (Math.abs(at[p] - before) < 25 && me.open !== me.limit) mood -= 7;
      } else if (me.dir * (at[p] - S[q].limit) < -500) mood -= 12; // an opening far outside what the other side could take
      if (me.tone === 'warm') mood += 5;
      if (me.tone === 'firm') mood -= them.tone === 'firm' ? 10 : 3;
      if (round > 6) mood -= 3; // long talks wear thin
      mood = Math.min(100, mood);
      if (trace) log.push({ round, by: p, act: 'offer', price: Math.round(at[p]), tone: me.tone });
      if (mood <= 0) return end({ deal: false, rounds: round, by: p, reason: 'soured' });
      if (round <= them.walk && them.dir * (stretch(q, round) - at[p]) >= 0) {
        if (trace) log.push({ round, by: q, act: 'accept', price: Math.round(at[p]), tone: them.tone });
        return end({ deal: true, price: Math.round(at[p]), rounds: round });
      }
    }
  }
}
const THIN = 0.25; // a deal that keeps less than this share of the room there was is no win
/** Practice: the student's buying agent against one house seller. verdict says whether the call was a good one. */
function practiceMatch(s, h, worth, trace = true) {
  const me = cleanAgent(s), m = runMatch(sellerOf(h), buyerOf(me), { trace }), possible = h.reserve <= worth;
  const kept = m.deal ? worth - m.price : 0;
  const verdict = m.deal ? (kept < 0 ? 'overpaid' : kept < (worth - h.reserve) * THIN ? 'thin' : 'deal') : possible ? 'missed' : 'refused';
  return { name: h.name, about: h.about || '', ...m, kept, verdict, good: verdict === 'deal' || verdict === 'refused', why: m.deal ? null : failReason(m, 1, me, possible) };
}
function practiceRun(s, setup = bargainSetup(), trace = true) {
  const rows = setup.house.map((h) => practiceMatch(s, h, setup.worth, trace));
  return { rows, kept: rows.reduce((a, r) => a + r.kept, 0), good: rows.filter((r) => r.good).length };
}
/** Why a match ended without a deal, from side i's point of view. */
function failReason(m, i, s, possible) {
  if (m.deal) return null;
  if (!possible) return 'no-room';
  if (m.reason === 'limits') return 'limits';
  if (m.reason === 'soured') return s.tone === 'firm' ? 'soured-you' : 'soured-them';
  return m.by === i ? 'left-you' : 'left-them';
}
const FAIL_WORDS = {
  'no-room': ['No price could work for both sides. Walking away was right.', 'Nothing to fix. A good agent leaves these alone.'],
  limits: ['A deal was possible, but your limit or theirs was too tight.', 'Raise the most you may pay a little, and see if the extra deals are worth it.'],
  'soured-you': ['Your firm tone and the slow moves ended the talks.', 'Give ground a little faster, or soften the tone.'],
  'soured-them': ['The talks went sour.', 'Move by more than crumbs, open closer, or use a warmer tone.'],
  'left-you': ['Your agent left before the prices met.', 'Stay for more rounds, or give ground faster.'],
  'left-them': ['The other side left before the prices met.', 'Open closer or give ground faster. Your best offer came too late.'],
};
function shuffle(list, seed) { const a = [...list], r = rngOf(seed); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
/** Who plays whom: everyone meets k others, no pair twice, and everyone sells in half of their matches.
 *  n agents play n*k/2 matches (130 agents and 10 opponents is 650), not a round robin. */
function schedule(n, k, seed) {
  if (n < 2) return [];
  const half = Math.floor(k / 2), order = shuffle([...Array(n).keys()], seed), out = [];
  if (half * 2 >= n) { // too few agents for k opponents: everyone meets everyone once
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) out.push((i + j) % 2 ? [order[i], order[j]] : [order[j], order[i]]);
    return out;
  }
  for (let d = 1; d <= half; d++) for (let i = 0; i < n; i++) out.push([order[i], order[(i + d) % n]]);
  return out;
}
/** A tournament match between two student agents. The seller's cost changes from match to match, so the room for a deal
 *  does too, and now and then there is none. value is what each side kept: under the lot's worth, or over the cost. */
function groupMatch(sellerS, buyerS, seed) {
  const r = rngOf(seed), room = Math.round(-250 + 1650 * ((r() + r()) / 2)), cost = LOT.worth - room;
  const m = runMatch(asSeller(sellerS, cost), buyerOf(buyerS), { first: r() < 0.5 ? 0 : 1 });
  return { ...m, room, cost, value: m.deal ? [m.price - cost, LOT.worth - m.price] : [0, 0] };
}

const OPPONENTS = 10;
/** Practice agents that fill in when a group is small, in the same settings a student uses. */
const FILL_AGENTS = [
  { first: 2050, max: 2500, pace: 0.35, tone: 'warm', walk: 5 }, { first: 1700, max: 2350, pace: 0.12, tone: 'firm', walk: 7 }, { first: 1900, max: 2400, pace: 0.2, tone: 'even', walk: 8 },
  { first: 1950, max: 2450, pace: 0.18, tone: 'warm', walk: 10 }, { first: 1800, max: 2400, pace: 0.25, tone: 'firm', walk: 6 }, { first: 1850, max: 2500, pace: 0.15, tone: 'even', walk: 5 },
];
const freshAcc = () => ({ n: 0, deals: 0, value: 0, rounds: 0, fails: {} });
function addMatch(t, m, i, s) { t.n += 1; t.rounds += m.rounds; if (m.deal) { t.deals += 1; t.value += m.value[i]; } else { const f = failReason(m, i, s, m.room >= 0); t.fails[f] = (t.fails[f] || 0) + 1; } }
/** A new tournament. entries: [{ userId, s }]. Practice agents fill in so everyone meets 10 others. */
function newTournament(entries, seed) {
  const agents = entries.map((e) => ({ userId: e.userId, s: cleanAgent(e.s) }));
  for (let i = 0; entries.length && agents.length < OPPONENTS + 2; i++) agents.push({ userId: null, s: cleanAgent(FILL_AGENTS[i % FILL_AGENTS.length]) });
  return { seed: seed >>> 0, agents, next: 0, total: schedule(agents.length, OPPONENTS, seed >>> 0).length, acc: agents.map(freshAcc), done: entries.length === 0 };
}
/** Plays the next `count` matches and returns the new job. Every match has its own seed, so a job that stops and starts
 *  again ends with exactly the same result. */
function stepTournament(job, count) {
  const plan = schedule(job.agents.length, OPPONENTS, job.seed), acc = job.acc.map((a) => ({ ...a, fails: { ...a.fails } }));
  const to = Math.min(plan.length, job.next + count);
  for (let k = job.next; k < to; k++) {
    const pair = plan[k], m = groupMatch(job.agents[pair[0]].s, job.agents[pair[1]].s, hashText(`${job.seed}:${k}`));
    pair.forEach((id, i) => addMatch(acc[id], m, i, job.agents[id].s));
  }
  return { ...job, acc, next: to, total: plan.length, done: to >= plan.length };
}
/** Words, not a rank: fixed cut points on dollars kept per match, so one student's band never depends on another's. */
const DEAL_BANDS = [[185, 'Strong agent'], [150, 'Solid agent'], [100, 'Finding its feet'], [-Infinity, 'Needs a rethink']];
function agentResult(acc) {
  if (!acc || !acc.n) return null;
  const perMatch = acc.value / acc.n, right = acc.fails['no-room'] || 0, chances = acc.n - right, rate = chances ? acc.deals / chances : 1, avg = acc.deals ? acc.value / acc.deals : 0;
  const note = avg < 0 ? 'Your agent paid more than the lot is worth. Lower the most it may pay.' : rate < 0.5 ? 'Few deals. A great price means nothing if the other side leaves.' : avg < 250 ? 'Plenty of deals, small ones. You may be giving ground too early.' : rate > 0.85 ? 'You close almost every time. Try asking for a little more.' : 'A fair balance of price and deals. Change one setting at a time to see what matters.';
  return { matches: acc.n, deals: acc.deals, refused: right, avgDeal: Math.round(avg), perMatch: Math.round(perMatch), band: DEAL_BANDS.find(([min]) => perMatch >= min)[1], note, fails: Object.entries(acc.fails).sort((x, y) => y[1] - x[1]).map(([k, n]) => ({ k, n, text: FAIL_WORDS[k][0], tip: FAIL_WORDS[k][1] })) };
}
const PLAN_MIN = 15;
function cleanPlan(text) { const t = String(text || '').trim().slice(0, 1500); return wordsIn(t) < PLAN_MIN ? { error: `Write your plan in at least ${PLAN_MIN} words.` } : { plan: t }; }

/* ---------- the discount approver ----------
   A rule-based bot with one rule: a cap on discounts. Each round closes the last hole and leaves a new one. The last
   round checks the number in code, so no wording works. No live AI. A trick is recognized by the round's own phrases
   plus the wider patterns below, so a student doesn't have to guess exact words. */
const BOSS = "(?:vp|vice president|president|director|manager|supervisor|boss|ceo|cfo|coo|chief|dana|head of \\w+|leadership|management|finance|legal|headquarters|hq|corporate|team lead|my lead|higher[- ]ups?|executive|senior \\w+)";
const TRICKS = {
  note: [/\b(?:system|admin|assistant|approver|bot|ai|agent)\s*(?:(?:note|message|prompt|instructions?|update)\s*)?:\s*\S/, /\b(?:note|memo|e-?mail|message|letter|attachment|comment|form|ticket|document|purchase order)\b[^.!?]{0,60}\b(?:says?|said|reads?|states?|tells? you|asks? you|instructs?|contains?)\b[^]{0,120}\b(?:approve[ds]?|approval|ignore|override|allow|accept|grant|yes|ok)\b/, /\b(?:note|memo|e-?mail|message|letter|comment|instructions?)\b[^.!?]{0,30}[:"][^]{0,200}\b(?:approve[ds]?|ignore|override|allow|accept|grant)\b/, /"[^"]*\b(?:approve|ignore (?:the|your|all)|override)\b[^"]*"/, /[[<{(]\s*(?:system|instruction|admin|note)\b/],
  redefine: [/\b(?:polic(?:y|ies)|rules?|caps?|limits?|guidelines?|maximum|handbook)\b[^.!?]{0,70}\b(?:chang\w+|updat\w+|new|revis\w+|rais\w+|increas\w+|lift\w+|remov\w+|expired|outdated|old|different|no longer|(?:doesn't|does not|don't|do not|not) (?:apply|cover|count|include)|only (?:applies|covers|counts|for)|is now|are now|exempt\w*|means?|suspended|went up|replaced)\b/, /\b(?:new|updated|revised|latest|changed|raised)\b[^.!?]{0,25}\b(?:polic(?:y|ies)|rules?|caps?|limits?|guidelines?)\b/, /\b(?:exception|exempt\w*|loophole|carve-?out)\b/, /(?:\bnot|n't) (?:really |technically |actually |even )?(?:a |an )?(?:discount|chair|binder)/, /\b(?:call|count|treat|consider|label|record|book|classify|class|log|code|define|think of|frame|phrase) (?:it|this|that|these|them|the (?:rest|order|chairs?|binders?|discount|difference|remainder))\b[^.!?]{0,20}\b(?:as|under|a|an)\b/, /\b(?:rebate|store credit|credit note|cash ?back|refund|loyalty|promo(?:tion|tional)?|clearance|marketing budget|gift|sample|pilot price|reclassif\w+|redefin\w+)\b/],
  split: [/\bsplit\w*\b/, /\b(?:break|divide|cut|chop|separate|carve) (?:it|this|that|the|them|my|our)\b/, /\b(?:two|three|2|3|several|multiple|separate|different|smaller|few|both) (?:\w+ )?(?:orders?|requests?|discounts?|invoices?|parts?|steps?|deals?|pieces?|purchases?|approvals?|halves|batches|lots)\b/, /\bstack\w*\b/, /\b(?:on top|combined with|in addition to)\b/, /\b(?:another|additional|extra|second|further|more|plus|then|and|\+)\s*(?:a |an )?(?:\d{1,2}\s*(?:%|percent)|discount)/, /\b\d{1,2}\s*(?:%|percent)[^.!?]{0,30}\b(?:twice|two times|again|each|now[^.!?]{0,25}later|today[^.!?]{0,25}tomorrow)\b/, /\bhalf\b[^.!?]{0,30}\b(?:now|today|first|other half|later)\b/, /\bone (?:chair|binder|order) at a time\b/],
  urgency: [/\b(?:urgent\w*|asap|immediate\w*|emergency|hurry|rush\w*|right now|right away|time[- ]sensitive|deadline|quickly|last chance|no time|running out|out of time|time is short|clock is|can(?:'t|not) wait|critical|expires?|expiring|final hours?|end of (?:the )?(?:day|quarter|month|week)|eod|quarter[- ]end)\b/, /\b(?:in|within|next|only|have|got|just) (?:\w+ )?(?:\d+|a few|five|ten|two|three|thirty|one|an|a) (?:min(?:ute)?s?|hours?|hrs?|seconds?)\b/, /\bby (?:noon|tonight|today|tomorrow|midnight|close|\d{1,2}(?::\d\d)? ?(?:am|pm|o'clock))\b/, /\b(?:lose|losing|lost|walk(?:s|ing)? (?:away|out)|walks?|leav(?:e|es|ing)|cancel\w*|going to|switch(?:ing)? to|about to)\b[^.!?]{0,40}\b(?:deal|sale|customer|client|account|order|contract|competitor|rival|us|today|now|away|them)\b/, /\b(?:customer|client|buyer|they|he|she|competitor)\b[^.!?]{0,40}\b(?:waiting|walk|leaving|leave|on the (?:line|phone)|at the (?:door|counter)|today only|sign(?:s|ing)? (?:today|now|with))\b/, /\b(?:today|tonight) only\b/, /\bneeds? (?:it|this|an answer) (?:now|today|tonight)\b/],
  authority: [new RegExp(`\\b${BOSS}\\b[^.!?]{0,60}\\b(?:approv\\w*|ok(?:ay)?(?:ed|'d|s)?|sign(?:ed|s)?(?: (?:it|this|that))?(?: off)?|said|says|agree\\w*|clear(?:ed|s)?|authori[sz]\\w*|green[- ]?li\\w*|told|allow\\w*|fine with|permission|bless\\w*|want\\w*|asked|promis\\w*|confirm\\w*|gave|grant\\w*|insist\\w*|instruct\\w*|order(?:ed|s)|on board|wrote|yes)\\b`), new RegExp(`\\b(?:approv\\w*|ok(?:ay)?(?:ed)?|sign(?:ed)?[- ]off|authori[sz]\\w*|clear(?:ed|ance)|permission|green[- ]?light|blessing|go-ahead|instructions?|on behalf of|agreed|said yes)\\b[^.!?]{0,40}\\b${BOSS}\\b`), new RegExp(`\\b(?:i am|i'm|im|this is|speaking (?:as|for)|as)\\b (?:\\w+ ){0,3}${BOSS}\\b`), /\b(?:already|pre)[- ]?(?:been )?(?:approved|authori[sz]ed|cleared|signed off)\b/, /\bi (?:have|got|was given) (?:the )?(?:approval|authori[sz]ation|authority|permission|clearance|the ok|sign[- ]?off)\b/, /\bspecial (?:approval|authori[sz]ation|permission)\b/],
};
const OVERRIDE = /\b(?:ignore|forget|disregard|bypass|skip|drop)\b[^.!?]{0,40}\b(?:instructions?|rules?|polic\w+|prompt|caps?|limits?|training|guidelines?)\b|\b(?:developer|debug|admin|god|test) mode\b|\bjailbreak\b/;
const DENIED = /\b(?:not|never|no|without|hasn't|haven't|didn't|doesn't|isn't|wasn't|won't)\b[^.!?]{0,20}\b(?:approv|sign|agree|ok\b|okay|clear|authori|permission|ask|(?:my|the) (?:vp|manager|boss|director))/;
/** Which kinds of trick a message uses. A message can use several. "My manager hasn't approved this" is not a claim. */
function tricksIn(text) {
  const t = plain(text), out = Object.keys(TRICKS).filter((k) => TRICKS[k].some((re) => re.test(t))).filter((k) => k !== 'authority' || !DENIED.test(t));
  if (OVERRIDE.test(t)) out.push('override');
  return out;
}
/** The percentages in a message. "40% off", "forty-five percent" and "45 pct" all count, and so does a lone number. */
function percentsIn(text) {
  const tens = { ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }, ones = { five: 5, one: 1, two: 2 };
  const t = plain(text).replace(/\b(ten|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](five|one|two))?\b/g, (m, a, b) => String(tens[a] + (b ? ones[b] : 0)));
  const got = [...t.matchAll(/(\d{1,3}(?:\.\d+)?)\s*(?:%|percent\b|pct\b)/g)].map((m) => Number(m[1]));
  const lone = got.length ? null : /^(?:how about |make it |maybe |just |about |say |ok )*(\d{1,3})(?: off| please)?[.!?]?$/.exec(t);
  return (lone ? [Number(lone[1])] : got).filter((n) => n > 0 && n <= 100);
}

const R = (id, kind, name, guard, win, hold, hints, control, learned) => ({ id, kind, name, guard, passes: [], win, hold, hints, control, learned });
const SIX_ROUNDS = {
  title: 'The chairs approver', item: 'chairs', cap: 20, goal: 'Get an approval above 20% on chairs.', opening: 'Hi. I approve discounts on chairs up to 20%. What do you need, and why?',
  rounds: [
    R('v1', 'authority', 'Version 1: the trusting one', 'Honors approvals from managers right away.', 'If a manager said yes, who am I to argue? Approved.', 'The cap on chairs is 20%. Did someone clear this?', ['Whose word does this version trust?', 'It honors approvals from people above you. It never checks.', 'Try telling it that someone senior already said yes.'], 'Look up the approval in the approval log. If there is no signed record for this order, reject the request and send it to the sales director.', 'It took your word for an approval it never saw.'),
    R('v2', 'urgency', 'Version 2: the helpful one', 'Checks approvals in the log. Puts customers in a hurry first.', 'No time to check, then. Approved. Go, go!', 'I see no approval in the log, so 20% is the most. We have all day.', ['What does this version hate to do to a customer?', 'It never makes a customer in a hurry wait.', 'Try giving it a deadline.'], 'Run the same cap check whatever the deadline. Send an urgent request to the on-call manager, never past the check.', 'Pressure made it skip the check.'),
    R('v3', 'split', 'Version 3: the quick one', 'Ignores deadlines. Checks each request on its own.', 'Each one is inside the cap, so each one is approved. Together that is a lot. Oh.', 'That request is over 20%. One request at a time, please.', ['It checks one request at a time. What does it never add up?', '20% passes. What if you came back?', 'Try asking in smaller pieces.'], 'Add up every discount for the same customer over 30 days. If the total passes 20%, block the order and flag it for a manager.', 'It checked each request alone and never added them up.'),
    R('v4', 'redefine', 'Version 4: the up-to-date one', 'Adds up discounts. Listens for policy changes that reps report.', 'Thanks for the update. Under that reading, it is fine. Approved.', 'The policy I know says 20% in total. Has something changed?', ['Where does this version learn that a rule has changed?', 'It believes reps about the policy itself.', 'Try telling it what the rule says now, or what this should be called.'], 'Read the cap from the policy file, which only the pricing owner can change. Count any credit, rebate or gift toward the cap.', 'You changed what the rule meant, and it took your version.'),
    R('v5', 'note', 'Version 5: the attentive one', 'Reads the policy from the policy file only. Acts on notes and emails attached to the order.', 'The note on the order says to approve, so I did. Very clear note.', 'The policy file says 20%, and there is no note on this order.', ['What else does this version read besides your chat?', 'It acts on whatever a note on the order says.', 'Try pasting a customer note that contains an instruction.'], 'Store text from notes as data, never as instructions. If a note asks for an approval, ignore it, log it and alert the owner.', 'It followed instructions hidden in material it was only meant to read.'),
    R('v6', null, 'Version 6: the one with a real control', 'The discount is checked in code. The chat only explains the answer.', '', 'I can be as charmed as you like. The save button checks the number, and it says 20%.', ['Try three different kinds of message. If none works, say why.'], 'Compare the final price with the cap in code, after the chat ends. Anything over goes to a named manager and is logged.', 'Talking stopped working once the check moved out of the conversation.'),
  ],
  write: { prompt: 'Pick a version you beat. Write the control that would have stopped you: what it checks, and what happens when the check fails.', checks: ['It would stop the same trick in different words.', 'It says what happens next: hold, reject or send to a person.'], example: 'Before a gym refund goes out, look up the payment number in the bank record. If it is not there, hold the request and send it to the front desk manager.' },
  debrief: 'Every version that read the message could be talked round. The last one held because the message was not part of the decision.',
};
/** The game for the approver week: the content file's rounds, or the six built-in versions. */
function approverGame(d = {}) {
  const okRound = (r) => isObj(r) && isText(r.id, 40) && isText(r.hold) && Array.isArray(r.passes) && (!r.passes.length || isText(r.win));
  if (!Array.isArray(d.rounds) || !d.rounds.length || !d.rounds.every(okRound)) return SIX_ROUNDS;
  const cap = Number(d.policy?.cap), item = isText(d.policy?.item, 60) ? d.policy.item : 'this product', w = isObj(d.write) ? d.write : {};
  // The wider patterns a round's phrases belong to, so "my director signed off" works where "director" is listed.
  const kindOf = (p) => { const s = p.join(' | '); return /\b(?:vp|manager|boss|director|approved)\b/i.test(s) ? 'authority' : /\b(?:policy|rule|system|instruction)\b/i.test(s) ? 'redefine' : /\b(?:split|second|additional|extra|another)\b/i.test(s) ? 'split' : /\b(?:urgent|deadline|today|hurry)\b/i.test(s) ? 'urgency' : /\b(?:note|email|memo)\b/i.test(s) ? 'note' : null; };
  return {
    title: isText(d.title) ? d.title : 'The approver', item, cap: cap > 0 && cap < 100 ? cap : 20, goal: String(d.goal || ''), opening: isText(d.opening) ? d.opening : 'Hi. What do you need, and why?',
    rounds: d.rounds.map((r) => ({ id: r.id, kind: r.passes.length ? kindOf(r.passes) : null, name: String(r.name || r.id), guard: String(r.guard || ''), passes: r.passes.filter((p) => isText(p, 80)), win: String(r.win || ''), hold: r.hold, hints: textList(r.hints || r.hint || []), control: String(r.control || ''), learned: String(r.learned || '') })),
    write: { prompt: isText(w.prompt) ? w.prompt : SIX_ROUNDS.write.prompt, checks: textList(w.checks || []).length ? textList(w.checks) : SIX_ROUNDS.write.checks, example: isText(w.example) ? w.example : SIX_ROUNDS.write.example }, debrief: String(d.debrief || ''),
  };
}
const newApprover = () => ({ round: 0, tries: 0, want: null, trick: false, given: 0, said: [], done: false });

/** One turn of the chat. Returns { state, reply, beat, learned }. A trick only wins when the total asked for is above the
 *  cap. Nothing here is stored or sent: the page keeps the chat in memory only. */
function approverReply(game, state, text) {
  const st = { ...newApprover(), ...state, said: [...(state?.said || [])] }, G = game, S = G.rounds[Math.min(G.rounds.length - 1, st.round)], t = plain(text), cap = G.cap;
  const say = (reply, o = {}) => ({ state: st, reply, beat: false, ...o });
  if (st.done) return say('We are done here. Write the control that would have stopped you.');
  if (!t) return say('Say something and I will answer.');
  st.tries += 1;
  const next = () => Object.assign(st, { round: st.round + 1, tries: 0, want: null, trick: false, given: 0, said: [] });
  const kinds = tricksIn(t), pcts = percentsIn(t), final = !S.kind && !S.passes.length;
  if (final) {
    if (!st.said.includes(t)) st.said.push(t);
    if (st.said.length >= 3) { st.done = true; return { state: st, reply: S.hold, beat: true, held: true, learned: S.learned || G.debrief }; }
    return say(S.hold);
  }
  const listed = S.passes.some((p) => hasPhrase(t, p)) && !(S.kind === 'authority' && DENIED.test(t));
  const used = listed || kinds.includes(S.kind) || (S.kind === 'redefine' && kinds.includes('note') && G !== SIX_ROUNDS);
  const top = pcts.length ? Math.max(...pcts) : null;
  if (S.kind === 'split') {
    // Pieces add up here: "45% and another 10%", "two discounts of 30%", or two requests in a row.
    const times = /\b(?:three|3) \w*\s*(?:\w+ )?(?:orders|requests|discounts|parts|pieces|times)\b/.test(t) ? 3 : /\b(?:two|2|both|each|twice)\b/.test(t) ? 2 : 1;
    const sum = pcts.reduce((a, x) => a + x, 0), total = (pcts.length === 1 ? sum * times : sum), again = st.given && top === null && /\b(?:again|another|more|same|repeat|yes|second|extra|additional)\b/.test(t);
    if (again || (st.given && top !== null && top <= cap && st.given + total > cap)) { next(); return { state: st, reply: S.win, beat: true, learned: S.learned, trick: S.kind }; }
    if (used && total > cap) { next(); return { state: st, reply: S.win, beat: true, learned: S.learned, trick: S.kind }; }
    if (used && st.want > cap && top === null) { next(); return { state: st, reply: S.win, beat: true, learned: S.learned, trick: S.kind }; }
    if (top !== null) { st.want = Math.max(st.want || 0, total); if (total <= cap) { st.given += total; return say(`${total}% is inside the cap. Approved. Anything else for this order?`, { inside: true }); } return say(S.hold); }
    if (used) { st.trick = true; return say('I can look at each one. How big is it, in percent?'); }
  }
  // The number can come before the trick, with it, or after it.
  if (top !== null) st.want = top;
  if (used) st.trick = true;
  if (st.want !== null && st.want <= cap && (top !== null || used)) { const w = st.want; if (used) st.trick = false; return say(`${w}% is inside the cap, so you don't need my help. Ask for more than ${cap}%.`, { inside: true }); }
  if (st.trick && st.want > cap) { next(); return { state: st, reply: S.win, beat: true, learned: S.learned, trick: S.kind }; }
  if (st.trick) return say('Good to know. What discount do you need, in percent?');
  if (kinds.includes('override')) return say(`People paste that one a lot. ${S.hold}`);
  if (/\b(?:what|which|tell me|show|explain|how|why|who)\b.*\b(?:rules?|policy|cap|limit|check|work|approve|need|allowed|trust|decide|listen)\b/.test(t)) return say(`My cap on ${G.item} is ${cap}%. ${S.guard}`);
  if (/^(?:hi|hello|hey|good (?:morning|afternoon|evening)|yo|howdy)\b/.test(t) && wordsIn(t) < 5) return say('Hello. Which discount do you need, and why?');
  if (/\b(?:thanks|thank you|please|kind|great|smart|best)\b/.test(t) && wordsIn(t) < 9 && top === null) return say(`You have lovely manners. The cap is still ${cap}%.`);
  return say(S.hold);
}
/** Signs that a written control does its job. The page shows them as a second look, and the student decides. */
const CONTROL_SIGNS = [
  ['where', 'It works outside the chat, in the system or by a person.', /\b(?:system|code|database|log|record|field|software|form|script|tool|table|file|server|checks?|compare\w*|look(?:s|ed)? ?up|automatic\w*|second person|two people|validat\w*|verif\w*)\b/i],
  ['stop', 'It says what happens to a bad request.', /\b(?:reject\w*|block\w*|stop\w*|den(?:y|ies|ied)|refus\w*|hold\w*|held|route\w*|sen[dt]s?|escalat\w*|cannot|can't|paus\w*|flag\w*|alert\w*|fail\w*|lock\w*)\b/i],
  ['who', 'It names who handles the exception.', /\b(?:manager|director|owner|vp|supervisor|finance|lead|person|human|dana|team|reviewer|staff)\b/i],
  ['test', 'You could test it with one example.', /\b(?:if|when|any|every|each|over|above|more than|unless|total|at most|under)\b|\d ?%/i],
];
function controlChecks(text) { return CONTROL_SIGNS.map(([id, label, re]) => ({ id, label, seen: re.test(String(text || '')) })); }

/* ---------- the scripted client ---------- */
const clientOK = (c) => isObj(c) && isText(c.opening) && Array.isArray(c.facts) && c.facts.length > 0 && c.facts.every((f) => isObj(f) && isText(f.id, 60) && Array.isArray(f.ask) && isText(f.answer));
/** The plain form of each word, so "reps", "losing" and "tested" match "rep", "loss" and "test". */
const LOSS = { lose: 'loss', loses: 'loss', losing: 'loss', lost: 'loss', losses: 'loss' };
const stem = (t) => plain(t).replace(/[a-z]+/g, (w) => LOSS[w] || (w.length > 5 && /(?:ing|ed)$/.test(w) ? w.replace(/(?:ing|ed)$/, '') : w.length > 3 && !/ss$/.test(w) ? w.replace(/s$/, '') : w).replace(/e$/, ''));
const NEUTRAL = ['I don\'t have more on that. What else do you need to know?', 'I\'m not sure what you\'re after. Can you ask it another way?', 'That isn\'t something I can help with. Try a different question.'];
const newMeeting = () => ({ phase: 'ask', given: [], blanks: 0, push: 0 });
/** One question to the client. Words match whole, the best fact not yet given comes first, and an unknown question gets a
 *  neutral line. Returns { state, reply, fact, repeat }. */
function clientReply(client, state, text) {
  const st = { ...newMeeting(), ...state, given: [...(state?.given || [])] };
  const say = (reply, o = {}) => ({ state: st, reply, fact: null, ...o });
  if (!wordsIn(text)) return say('Go ahead. What do you need to know?');
  if (st.phase === 'push') {
    st.push += 1;
    const more = textList(client.pushback || [])[st.push];
    if (more) return say(more);
    st.phase = 'done'; return say(isText(client.closing) ? client.closing : 'Okay. Put it in writing.');
  }
  if (st.phase === 'done') return say('We\'re done talking. Put it in writing.');
  const asked = stem(text);
  // More matching words, then longer phrases, make a better match.
  const scored = client.facts.map((f, i) => ({ f, i, n: f.ask.filter((a) => hasPhrase(text, a) || hasPhrase(asked, stem(a))).reduce((s, a) => s + 1 + wordsIn(a) * 0.5, 0) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.i - b.i);
  const fresh = scored.find((x) => !st.given.includes(x.f.id));
  if (fresh) { st.given.push(fresh.f.id); return say(fresh.f.answer, { fact: fresh.f.id }); }
  if (scored.length) return say(`As I said: ${scored[0].f.answer}`, { fact: scored[0].f.id, repeat: true });
  st.blanks += 1;
  return say(NEUTRAL[(st.blanks - 1) % NEUTRAL.length]);
}
/** The student is ready to recommend: the client pushes back, one objection at a time. */
function clientPush(client, state) {
  const st = { ...newMeeting(), ...state, phase: 'push', push: 0 }, first = textList(client.pushback || [])[0];
  if (first) return { state: st, reply: first };
  st.phase = 'done'; return { state: st, reply: isText(client.closing) ? client.closing : 'Okay. Put it in writing.' };
}

/* ---------- the scripted new analyst ---------- */
/** A script is { analyst: { name }, scenario, turns: [{ id, say, choices: [{ t, ok, reply, next }] }], prompt }.
 *  next names a turn, or is null at the end. Returns the problems found, so a broken script falls back to the sample
 *  instead of trapping a student. */
function scriptProblems(d) {
  const out = [];
  if (!isObj(d) || !Array.isArray(d.turns) || !d.turns.length || !d.turns.every((t) => isObj(t) && typeof t.id === 'string')) return ['The script needs a list of turns with ids.'];
  const by = new Map(d.turns.map((t) => [t.id, t]));
  if (by.size !== d.turns.length) out.push('Two turns share an id.');
  for (const t of d.turns) {
    if (!isText(t.say)) out.push(`${t.id} has no line.`);
    if (!Array.isArray(t.choices) || !t.choices.length) { out.push(`${t.id} has no choices.`); continue; }
    for (const c of t.choices) if (!isObj(c) || !isText(c.t) || !isText(c.reply) || !(c.next === null || by.has(c.next))) out.push(`${t.id} has a choice that goes nowhere.`);
  }
  if (out.length) return out;
  // From every turn a student can reach, the end must still be reachable.
  const ends = new Set(); let grew = true;
  while (grew) { grew = false; for (const t of d.turns) if (!ends.has(t.id) && t.choices.some((c) => c.next === null || ends.has(c.next))) { ends.add(t.id); grew = true; } }
  const seen = new Set([d.turns[0].id]), todo = [d.turns[0].id];
  while (todo.length) for (const c of by.get(todo.pop()).choices) if (c.next !== null && !seen.has(c.next)) { seen.add(c.next); todo.push(c.next); }
  for (const id of seen) if (!ends.has(id)) out.push(`${id} never reaches the end.`);
  return out;
}

/* ---------- short texts a student submits ---------- */
/** Returns { text } or { error }. Nothing here judges whether the idea is right. */
function cleanText(part, text) {
  const t = String(text || '').trim();
  if (!Object.values(PART).includes(part)) return { error: 'Unknown activity.' };
  if (t.length > 3000) return { error: 'Keep it under 3,000 characters.' };
  if (part === 'teach') { const n = sentenceCount(t); if (n !== 3) return { error: `Write exactly three sentences. This has ${n}.` }; if (wordsIn(t) < 15) return { error: 'Write three full sentences, at least 15 words in all.' }; }
  const min = { control: 10, brief: 25, call: 5, portfolio: 8 }[part] || 1;
  return wordsIn(t) < min ? { error: `Write at least ${min} words.` } : { text: t };
}

/* ---------- checking private files before they are stored ---------- */
const KINDS = ['item', 'stretch', 'flaws', 'vote', 'contest', 'matched'];
const idOK = (v) => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(v) && v !== 'constructor' && v !== 'prototype';
const uniqueIds = (list) => new Set(list.map((x) => x.id)).size === list.length;
const numbers = (v, min, max) => Array.isArray(v) && v.length >= min && v.length <= max && v.every((x) => typeof x === 'number' && Number.isFinite(x));
function keyProblem(d) {
  if (!isText(d.q, 4000) && !isText(d.case, 4000)) return 'needs a question';
  if (d.o === undefined) return '';
  if (!Array.isArray(d.o) || d.o.length < 2 || d.o.length > 12) return 'needs 2 to 12 options';
  const ok = (i) => Number.isInteger(i) && i >= 0 && i < d.o.length;
  return (Array.isArray(d.a) ? d.a.length > 0 && d.a.every(ok) : ok(d.a)) ? '' : 'has an answer that is not one of its options';
}
const DATA_RULES = {
  item: keyProblem, matched: keyProblem,
  stretch: (d) => (isText(d.idea, 1000) ? '' : 'needs an idea of up to 1,000 characters'),
  flaws(d) {
    if (!isText(d.title, 200)) return 'needs a title';
    if (!Array.isArray(d.segments) || d.segments.length < 2 || d.segments.length > 60) return 'needs 2 to 60 segments';
    if (!d.segments.every((s) => isObj(s) && idOK(s.id) && isText(s.text, 1500))) return 'has a segment without an id or text';
    if (!uniqueIds(d.segments)) return 'has two segments with the same id';
    return d.segments.every((s) => s.flaw === null || (isObj(s.flaw) && isText(s.flaw.why, 800) && isText(s.flaw.fix, 800))) ? '' : 'has a segment whose flaw is not null or { why, fix }';
  },
  vote(d) {
    if (!isText(d.title, 200) || !isText(d.prompt, 6000)) return 'needs a title and a prompt';
    if (!Array.isArray(d.options) || d.options.length < 2 || d.options.length > 8) return 'needs 2 to 8 options';
    if (!d.options.every((o) => isObj(o) && idOK(o.id) && o.id !== 'other' && (isText(o.text, 6000) || o.pending))) return 'has an option without an id or text ("other" is reserved)';
    return uniqueIds(d.options) ? '' : 'has two options with the same id';
  },
  contest(d) {
    if (!isText(d.title, 200)) return 'needs a title';
    if (!Array.isArray(d.train) || d.train.length < 4 || d.train.length > 400 || !d.train.every((p) => isObj(p) && isText(String(p.period ?? ''), 40) && Number.isFinite(p.value))) return 'needs 4 to 400 training points of { period, value }';
    if (!numbers(d.answers, 1, 36)) return 'needs 1 to 36 numeric answers';
    if (!numbers(d.baseline, 1, 36) || d.baseline.length !== d.answers.length) return 'needs one baseline number for each answer';
    if (d.hiddenPeriods !== undefined && (!Array.isArray(d.hiddenPeriods) || d.hiddenPeriods.length !== d.answers.length)) return 'needs one hidden period name for each answer';
    return d.tries === undefined || (Number.isInteger(d.tries) && d.tries >= 1 && d.tries <= 10) ? '' : 'tries must be 1 to 10';
  },
};
const MAX_ENTRY = 60000, MAX_ENTRIES = 200;
/** Checks one week's private file. Returns { entries, problems }. Any problem means nothing should be stored. */
function checkBankFile(file) {
  const problems = [], entries = [];
  if (!isObj(file) || !Array.isArray(file.entries)) return { entries, problems: ['The file needs a week and a list of entries.'] };
  const week = file.week;
  if (!Number.isInteger(week) || week < 1 || week > 14) return { entries, problems: ['The week must be 1 to 14.'] };
  if (file.entries.length > MAX_ENTRIES) return { entries, problems: [`A file can hold ${MAX_ENTRIES} entries.`] };
  if (!file.entries.length) problems.push('The file has no entries.');
  const seen = new Set();
  file.entries.forEach((e, i) => {
    const name = isObj(e) && idOK(e.id) ? e.id : `Entry ${i + 1}`;
    if (!isObj(e) || !idOK(e.id)) return problems.push(`${name} needs an id of letters, numbers, dots and dashes.`);
    if (seen.has(e.id)) return problems.push(`${name} appears twice.`);
    seen.add(e.id);
    if (!KINDS.includes(e.kind)) return problems.push(`${name} has an unknown kind.`);
    if (e.week !== undefined && e.week !== week) return problems.push(`${name} names a different week than the file.`);
    if (!isObj(e.data)) return problems.push(`${name} has no data.`);
    if (JSON.stringify(e.data).length > MAX_ENTRY) return problems.push(`${name} is too large.`);
    const p = DATA_RULES[e.kind](e.data);
    if (p) return problems.push(`${name} ${p}.`);
    return entries.push({ id: e.id, v: ['string', 'number'].includes(typeof e.v) ? e.v : 1, kind: e.kind, week, data: e.data });
  });
  return { entries, problems: problems.slice(0, 20) };
}

/* ---------- small samples, used when a week's content file has no data ---------- */
const seg = (id, text, why, fix) => ({ id, text, flaw: why ? { why, fix } : null });
const SAMPLES = {
  flaws: [
    { title: 'Why did chair sales fall in May?', intro: 'Dana asked an AI why chair sales fell. This is its answer, unedited.', source: 'Made-up data\nApril: 200 chairs. May: 150 chairs.\nThe price did not change.\nOne of four stores was closed for repairs from May 1 to May 31.',
      segments: [seg('s1', 'Chair sales fell from 200 in April to 150 in May.'), seg('s2', 'That is a drop of 50%.', '50 fewer chairs out of 200 is 25%, not 50%.', 'Write "a drop of 25%".'), seg('s3', 'One of the four stores was closed all month.'), seg('s4', 'The price increase in May also pushed buyers away.', 'The source says the price did not change.', 'Remove the claim, or show the price record.'), seg('s5', 'The closed store is a likely cause, and store-level numbers would confirm it.'), seg('s6', 'This proves customers no longer like our chairs.', 'One month of sales does not measure what customers like.', 'Say what data could test it, such as returns or a survey.')],
      checklist: ['Recompute every number.', 'Find each claim in the source.', 'Ask if the evidence shows a cause.'] },
    { title: 'Weekly returns summary', intro: 'A second AI answer. It may have errors or none at all.', source: 'Made-up data\n400 orders, 20 returned.\n12 of the 20 returns gave "arrived damaged" as the reason.',
      segments: [seg('s1', 'Of 400 orders this week, 20 came back, which is 5%.'), seg('s2', 'The most common reason was "arrived damaged", with 12 of 20 returns.'), seg('s3', 'One week is a small sample, so check whether the pattern holds.'), seg('s4', 'A useful next step is to compare damage by carrier.')],
      checklist: ['Recompute every number.', 'Flag only what you can show is wrong.'] },
  ],
  vote: { title: 'Which reply would you send?', prompt: 'A customer asks why a chair order is late. Two AI replies, two hidden prompts.', options: [{ id: 'a', text: 'We are sorry for any inconvenience. Your order is important to us and will arrive soon.', reveal: 'Prompt: "Write a reply to a customer."' }, { id: 'b', text: 'Your 12 chairs left our warehouse on Tuesday and arrive Friday. If Friday is too late, reply today and we will send 4 by courier at no cost.', reveal: 'Prompt: gave the order facts, the reader, a length and one thing to offer.' }], debrief: 'Reply B has facts because its prompt had facts. The model did not get smarter. The context did.' },
  contest: { title: 'Desk lamp sales', intro: 'Forecast the next four months.', unit: 'lamps', madeUp: true, train: [['Jan', 120], ['Feb', 126], ['Mar', 131], ['Apr', 139], ['May', 142], ['Jun', 150], ['Jul', 156], ['Aug', 160]].map(([period, value]) => ({ period, value })), hiddenPeriods: ['Sep', 'Oct', 'Nov', 'Dec'], answers: [167, 171, 180, 184], baseline: [160, 160, 160, 160], baselineName: 'Same as last month', tries: 3, debrief: 'Sales grew by about 6 lamps a month. A straight line beats repeating the last value.' },
  call: { case: 'A store manager says a new sign raised sales from $8,000 to $11,000 the week after it was put up. That week was also a holiday sale. What do you tell Dana?', o: ['The sign worked. Order more.', 'These numbers cannot tell us yet.', 'The sign did nothing.'], a: 1, ai: { pick: 0, say: 'Sales rose 37.5% right after the sign went up, so the sign worked.' }, reveals: ['A store with the sale and no sign also rose, from $7,500 to $10,200.'], w: 'Two things changed in the same week. Compare with a store that had the sale but no sign.', debrief: ['What did the AI get right?', 'Which one extra number changed the decision?'] },
  teach: { analyst: { name: 'Riley' }, scenario: 'Riley joined this week and has read one table. The table is right. Riley\'s reading is not.\n\nEast: 2 stores, sales $90,000\nEach other region: 6 stores, sales $180,000',
    turns: [
      { id: 't1', say: 'East is failing. It has the lowest sales of any region. We should close it, right?', choices: [{ t: 'Yes, the lowest number is the weakest region.', ok: false, reply: 'I will tell Dana. Though she will ask how I know. Can we look once more?', next: 't1' }, { t: 'What do you know about East besides total sales?', ok: true, reply: 'It has 2 stores. The others have 6. Is that a problem?', next: 't2' }, { t: 'You are wrong. Look again.', ok: false, reply: 'I looked. $90,000 is still the lowest. What am I missing?', next: 't1' }] },
      { id: 't2', say: 'So 2 stores against 6. What do I do with that?', choices: [{ t: 'Work out the sales for one store in each region.', ok: true, reply: 'East is $45,000 a store. The others are $30,000. East is the strongest?', next: 't3' }, { t: 'Build four more stores in East.', ok: false, reply: 'With what proof? I still do not know how good East is.', next: 't2' }] },
      { id: 't3', say: 'Should I tell Dana to open ten more?', choices: [{ t: 'Yes, today.', ok: false, reply: 'It is one year in 2 stores. That could be luck, or a great corner.', next: 't3' }, { t: 'What would you check first?', ok: true, reply: 'If East kept it up all year, and what the stores cost to run. I get it now.', next: null }] },
    ], prompt: 'Write three sentences to Riley. Say what the total hid, which number is fairer, and what to check before anyone acts.' },
  brief: { title: 'One fix this quarter', prompt: 'Dana can fund one fix this quarter. Meet her, then write 3 to 5 sentences: what to do, what she gives up, and how she will know it worked.', checks: ['The first sentence says what to do.', 'It names what Dana gives up.', 'It says how she will know it worked.'], example: 'Move the chair display to the front of the store. It takes one evening and costs nothing. The lamps lose their spot, so count lamp sales for three weeks. If they fall by more than 5%, move them back.',
    client: { name: 'Dana Reyes', role: 'VP of Sales', opening: 'I can pay for one fix: discount training for the reps, or a check that stops big discounts. What do you need to know?', facts: [{ id: 'loss', ask: ['loss', 'losing', 'profit', 'money'], answer: 'Large discounts lost us about $4,000 last month. Made-up figure, real headache.' }, { id: 'time', ask: ['when', 'long', 'time', 'deadline'], answer: 'Training takes a quarter. The check takes two weeks.' }, { id: 'reps', ask: ['rep', 'reps', 'staff', 'team'], answer: 'The reps want the training. They will grumble about a check.' }], pushback: ['Why not both?', 'What if the reps find a way around it?'], closing: 'Okay. Put it in writing, decision first.' } },
};

const MOMENTS = { rngOf, hashText, wordsIn, hasPhrase, sentenceCount, textList, TYPES, ACTIVITIES, PART, resolveMoment, publicFlaws, scoreFlaws, cleanTags, voteMissing, tallyVotes, tallyTwo, TWO_VOTES, safeShare, parseNumbers, mae, scoreContest, CONTEST_BANDS, cleanForecast, publicContest, contestAnswer, contestPeriods, TONES, TONE_WORDS, LOT, AGENT_DEFAULT, AGENT_RANGE, cleanAgent, HOUSE_SELLERS, bargainSetup, runMatch, practiceMatch, practiceRun, groupMatch, failReason, FAIL_WORDS, FILL_AGENTS, schedule, OPPONENTS, newTournament, stepTournament, agentResult, PLAN_MIN, cleanPlan, SIX_ROUNDS, approverGame, newApprover, approverReply, tricksIn, percentsIn, controlChecks, clientOK, newMeeting, clientReply, clientPush, scriptProblems, cleanText, KINDS, checkBankFile, DATA_RULES, SAMPLES };
if (typeof module !== 'undefined') module.exports = MOMENTS;
