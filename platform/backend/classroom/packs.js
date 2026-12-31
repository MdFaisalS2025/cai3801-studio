// Study packs with a sign-off, the weekly summary, tutor topics and the change log.
// Registered by modules.js. ctx is described in docs/FEATURE-CONTRACT.md.
//
// packs       {classId}:w{n}  title, points, items (public question ids), reads (reading ids), editedBy, signed { by, at } or null, rev
// changes     {classId}:w{n}  text, by, at, rev: what the staff changed in the course that week
// weektotals  most-missed questions ("items") and tutor topics ("topics") of a closed week, see week-totals.js
//
// Topics: the browser sends the week and a reading id, never the question. To count a student once, the server saves a code
// made from the account and a random key of that week. When the week closes, the counts are saved as bands and the key and
// every code are deleted. Until then someone with the database could match a code to an account, so nothing shows them.
import { createHmac, randomBytes } from 'node:crypto';
import { asNumber } from './security.js';
import { BY_ID } from './core-files.js';
import { answersBand, leastOf, share, weekTotals } from './week-totals.js';

export const TOPIC = /^[1-9][a-h]$/;
const MAX = { items: 8, reads: 6, title: 80, points: 1500, change: 400, missed: 8 };
const words = (id) => BY_ID[id].item.q || BY_ID[id].item.case;

/** The questions most often missed on the first try: [{ id, least, tried, missed }]. Public questions only. */
export function missedItems(progress, week, minCell) {
  const n = new Map();
  for (const p of progress) for (const [id, x] of Object.entries(p.items || {})) {
    if (BY_ID[id]?.week !== week || (x.first !== 0 && x.first !== 1)) continue;
    const c = n.get(id) || { all: 0, wrong: 0 }; c.all += 1; c.wrong += 1 - x.first; n.set(id, c);
  }
  return [...n].filter(([, c]) => c.all >= minCell).map(([id, c]) => ({ id, least: leastOf(c.all), tried: answersBand(c.all), missed: share(c.wrong, c.all) }))
    .filter((x) => x.missed !== 'almost no one').sort((a, b) => rank(b.missed) - rank(a.missed) || (a.id < b.id ? -1 : 1)).slice(0, MAX.missed);
}
const rank = (s) => (s === 'almost everyone' ? 100 : parseInt(s, 10));
/** counts: { [topic]: different students }. Topics under minCell are left out altogether. */
export const topicTotals = (counts, minCell) => Object.entries(counts).filter(([, n]) => n >= minCell).map(([topic, n]) => ({ topic, least: leastOf(n), students: answersBand(n) })).sort((a, b) => b.least - a.least || (a.topic < b.topic ? -1 : 1));

export function register(api, ctx) {
  const { store, clock, auth, bad, HttpError, classOf, settingsOf, withLock, whileActive, staffRoute, str } = ctx;
  const totals = weekTotals(ctx), idOf = (cid, w) => `${cid}:w${w}`, now = () => new Date(clock()).toISOString();
  const weekNow = (cls) => ctx.weekOf(cls, new Date(clock()));
  const weekParam = (v) => { const w = asNumber(v); if (!Number.isInteger(w) || w < 1 || w > 14) throw bad('Choose a week from 1 to 14.'); return w; };
  const conflict = () => new HttpError(409, 'changed', 'Someone else changed this. Load it again, then make your change.');
  const revOf = (b) => { if (!Number.isInteger(b?.rev) || b.rev < 0) throw bad('Load the page again.'); return b.rev; };

  /* ---------- tutor topics ---------- */
  const codeOf = (key, userId) => createHmac('sha256', key).update(userId).digest('hex').slice(0, 24);
  const limit = ctx.rateLimiter({ max: 120, windowMs: 60 * 60_000 });
  const topicLock = (cid, fn) => withLock('topics:' + cid, fn);
  api.post('/me/topics', auth('student'), async (req, res) => {
    const cls = await classOf(req.user), week = weekParam(req.body?.week), { topic } = req.body, id = idOf(cls.id, week);
    if (typeof topic !== 'string' || !TOPIC.test(topic)) throw bad('Unknown topic.');
    if (week !== weekNow(cls)) throw bad('Topics are counted for the current week.');
    if (settingsOf(cls).serverMarking && ctx.dueAt(cls, week) != null && limit.hit(req.user.id)) await whileActive(req.user.id, () => topicLock(cls.id, async () => {
      if (totals.closed(cls, week) || await totals.saved(cls, week, 'topics')) return;
      let key = (await store.get('topickeys', id))?.key;
      if (!key) { await store.create('topickeys', id, { classId: cls.id, week, key: randomBytes(32).toString('hex') }); key = (await store.get('topickeys', id)).key; }
      const code = codeOf(key, req.user.id);
      await store.create('topiccodes', `${id}:${topic}:${code}`, { classId: cls.id, week, topic, code });
    }));
    res.json({ ok: true }); // the same answer whether or not it was counted
  });
  ctx.onErase.push(async function topicCodes(user) {
    return topicLock(user.classId, async () => {
      const keys = await store.find('topickeys', { classId: user.classId }); let n = 0;
      if (keys.length) { const mine = new Set(keys.map((k) => codeOf(k.key, user.id))); for (const c of await store.find('topiccodes', { classId: user.classId })) if (mine.has(c.code)) { await store.del('topiccodes', c.id); n += 1; } }
      return { topiccodes: n };
    });
  });
  /** Saves a closed week's topic bands, then deletes its codes and key. A stop halfway is finished by the next run. */
  async function closeTopics(cls, week, minCell) {
    if (!totals.closed(cls, week) && !await totals.saved(cls, week, 'topics')) return null;
    const mine = async () => (await store.find('topiccodes', { classId: cls.id })).filter((c) => c.week === week);
    return topicLock(cls.id, async () => {
      const doc = await totals.total(cls, week, 'topics', minCell, async () => { const n = {}; for (const c of await mine()) n[c.topic] = (n[c.topic] || 0) + 1; return topicTotals(n, minCell); });
      if (await store.get('topickeys', idOf(cls.id, week))) { for (const c of await mine()) await store.del('topiccodes', c.id); await store.del('topickeys', idOf(cls.id, week)); }
      return doc;
    });
  }
  const closeItems = (cls, week, minCell) => totals.total(cls, week, 'items', minCell, async () => missedItems(await store.find('progress', { classId: cls.id }), week, minCell));
  ctx.sweeps.push(async function weeklySummary(cls) {
    const { serverMarking, minCell } = settingsOf(cls);
    // Every key that is still there belongs to a week that isn't finished with, however old.
    for (const k of await store.find('topickeys', { classId: cls.id })) await closeTopics(cls, k.week, minCell);
    if (serverMarking) for (const w of [weekNow(cls) - 1, weekNow(cls)]) if (w > 0) await closeItems(cls, w, minCell);
  });

  /* ---------- the weekly summary and the pack ---------- */
  const nameOf = async (id) => (id && (await store.get('users', id))?.name) || 'a former staff member';
  const staffPack = async (p) => (p ? { week: p.week, title: p.title, points: p.points, items: p.items, reads: p.reads, rev: p.rev, editedBy: await nameOf(p.editedBy), signed: p.signed ? { by: await nameOf(p.signed.by), at: p.signed.at } : null } : null);
  const staffChange = async (c) => (c ? { text: c.text, by: await nameOf(c.by), at: c.at, rev: c.rev } : null);
  staffRoute('get', '/class/weekly/:week', { action: 'weekly summary', kind: 'class' }, async (req, res) => {
    const cls = req.cls, week = weekParam(req.params.week), { minCell } = settingsOf(cls), id = idOf(cls.id, week);
    const [items, topics, pack, changes] = await Promise.all([closeItems(cls, week, minCell), closeTopics(cls, week, minCell), store.get('packs', id), store.find('changes', { classId: cls.id })]);
    const shown = (doc) => (doc?.data || []).filter((x) => totals.showable(doc, x.least, minCell));
    res.json({
      week, now: weekNow(cls), open: !items, smallest: minCell,
      missed: shown(items).map(({ id: item, tried, missed }) => ({ id: item, q: words(item), tried, missed })), topics: shown(topics).map(({ topic, students }) => ({ topic, students })),
      questions: Object.values(BY_ID).filter((i) => i.week === week).map((i) => ({ id: i.id, q: words(i.id) })),
      pack: await staffPack(pack), change: await staffChange(changes.find((c) => c.week === week)), changes: changes.filter((c) => c.week).sort((a, b) => a.week - b.week).map((c) => ({ week: c.week, text: c.text })),
    });
  });
  staffRoute('post', '/class/packs/:week', { action: 'edit study pack', kind: 'class' }, async (req, res) => {
    const week = weekParam(req.params.week), b = req.body || {}, rev = revOf(b), id = idOf(req.cls.id, week);
    const title = str(b.title, MAX.title), points = str(b.points, MAX.points), items = b.items, reads = b.reads;
    if (!title) throw bad('Give the pack a title.');
    if (!points) throw bad('Write what students should review.');
    if (!Array.isArray(items) || items.length > MAX.items || items.some((i) => typeof i !== 'string' || BY_ID[i]?.week !== week)) throw bad(`Choose up to ${MAX.items} practice questions from week ${week}.`);
    if (!Array.isArray(reads) || reads.length > MAX.reads || reads.some((r) => typeof r !== 'string' || !TOPIC.test(r))) throw bad(`Choose up to ${MAX.reads} readings.`);
    // Any change removes the sign-off: students only ever see words that somebody approved as they are.
    const doc = { classId: req.cls.id, week, title, points, items: [...new Set(items)], reads: [...new Set(reads)], editedBy: req.user.id, at: now(), signed: null };
    if (!await store.putIf('packs', id, doc, rev)) throw conflict();
    res.json({ pack: await staffPack(await store.get('packs', id)) });
  });
  staffRoute('post', '/class/packs/:week/sign', { action: 'sign study pack', kind: 'class' }, async (req, res) => {
    const id = idOf(req.cls.id, weekParam(req.params.week)), rev = revOf(req.body), p = await store.get('packs', id);
    if (typeof req.body.on !== 'boolean') throw bad('Say whether to sign it off.');
    if (!p) throw new HttpError(404, 'not_found', 'Save the pack first.');
    if (p.rev !== rev || !await store.putIf('packs', id, { ...p, signed: req.body.on ? { by: req.user.id, at: now() } : null }, rev)) throw conflict();
    res.json({ pack: await staffPack(await store.get('packs', id)) });
  });
  staffRoute('post', '/class/changes/:week', { action: 'log course change', kind: 'class' }, async (req, res) => {
    const week = weekParam(req.params.week), rev = revOf(req.body), text = str(req.body.text, MAX.change), id = idOf(req.cls.id, week);
    if (!text) throw bad('Say what you changed, in one or two sentences.');
    if (!await store.putIf('changes', id, { classId: req.cls.id, week, text, by: req.user.id, at: now() }, rev)) throw conflict();
    res.json({ change: await staffChange(await store.get('changes', id)) });
  });
  api.get('/me/packs', auth('student'), async (req, res) => {
    const cls = await classOf(req.user), w = weekNow(cls);
    const packs = (await store.find('packs', { classId: cls.id })).filter((p) => p.signed && p.week <= w).sort((a, b) => b.week - a.week);
    res.json({ packs: packs.map((p) => ({ week: p.week, title: p.title, points: p.points, items: p.items.filter((i) => BY_ID[i]).map((i) => ({ id: i, q: words(i) })), reads: p.reads })) });
  });
}
