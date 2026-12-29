// The course's own AI (class setting aiSource 'usf', and a model on this server). Off in every other case.
// POST /ai/task {task, fields}: a fixed list of tasks (ai-tasks.js). The server holds the instructions.
// Every call to a model goes through run(): burst and daily limits per person, a daily budget for the class, a fair
// queue, one time limit, one retry at most. What people type and what the model answers are never logged or stored.
// What is kept: how many requests a person made today (for their limit), and counts per class and day.
// Staff never see today's counts: a number that moves when one person asks gives that person away. They see the day
// before, worked out once, in bands, and only when enough different students asked.
import fs from 'node:fs';
import path from 'node:path';
import { aiOpen, relayOpen, aiChosen } from './ai-source.js';
import { TASKS, FieldError, buildTask, scrub } from './ai-tasks.js';
import { SAFETY } from './core-files.js';
import { settingsOf } from './settings.js';
import { answersBand, leastOf, share } from './week-totals.js';

/** Takes turns between people: whoever has waited longest goes first, one request at a time each, then back in line. */
export function fairQueue({ running, waiting, perPerson = 2 }) {
  const lines = new Map(), open = new Map();
  let busy = 0, held = 0;
  const next = () => {
    while (busy < running && lines.size) {
      const [who, jobs] = lines.entries().next().value, job = jobs.shift();
      lines.delete(who); if (jobs.length) lines.set(who, jobs);
      held -= 1; busy += 1; job.start();
    }
  };
  return {
    /** Resolves with a function that gives the place back. Rejects with code 'busy' when full, or when signal aborts. */
    enter(who, signal) {
      if ((open.get(who) || 0) >= perPerson || held >= waiting) return Promise.reject(Object.assign(new Error('busy'), { code: 'busy' }));
      if (signal?.aborted) return Promise.reject(signal.reason);
      open.set(who, (open.get(who) || 0) + 1);
      const leave = () => { const n = open.get(who) - 1; if (n) open.set(who, n); else open.delete(who); };
      return new Promise((resolve, reject) => {
        const quit = () => { const jobs = lines.get(who), i = jobs ? jobs.indexOf(job) : -1; if (i < 0) return; jobs.splice(i, 1); if (!jobs.length) lines.delete(who); held -= 1; leave(); reject(signal.reason); };
        const job = { start() { signal?.removeEventListener('abort', quit); let out = false; resolve(() => { if (out) return; out = true; busy -= 1; leave(); next(); }); } };
        signal?.addEventListener('abort', quit, { once: true });
        if (!lines.has(who)) lines.set(who, []);
        lines.get(who).push(job); held += 1; next();
      });
    },
    get size() { return { busy, held }; },
  };
}
/**
 * The limits from the environment, and the names of the settings that are missing or not usable. The course AI stays
 * off until that list is empty: there is no built-in spending limit, so forgetting one can't mean "no limit".
 */
export function limits(env) {
  const missing = [];
  const n = (name, fallback, min = 1) => {
    const raw = String(env[name] ?? '').trim(), v = raw === '' ? fallback : Number(raw);
    if (Number.isSafeInteger(v) && v >= min) return v;
    missing.push(name); return 0;
  };
  return { day: n('AI_CLASS_DAILY_TOKENS'), total: n('AI_CLASS_TOTAL_TOKENS'), burst: n('AI_BURST_PER_MINUTE', 8), staffDay: n('AI_STAFF_DAILY', 200),
    running: n('AI_CONCURRENCY', 8), waiting: n('AI_QUEUE', 60, 0), ms: n('AI_TIMEOUT_MS', 20_000, 50), missing };
}
/** Requests a student may make today. Only a class with no number at all gets 150; a broken one gets 0. */
const studentDay = (cls) => { const n = cls?.aiDailyLimit ?? 150; return Number.isSafeInteger(n) && n > 0 ? n : 0; };
const MAX_FIELDS = 80_000;// characters of JSON. The largest task, App Builder, takes 27,000 characters of text
const size = (s) => Math.ceil(Buffer.byteLength(String(s || '')) / 3);// tokens, guessed on the high side

export function register(api, ctx) {
  const { store, env, llm, logger, clock, auth, HttpError, bad, rateLimiter, withLock, whileActive, today, classOf, staffRoute, siteDir, caseCore } = ctx;
  const L = limits(env);
  /** Settings the operator still has to fix. Empty means the course AI may run. app.js and the pages read this too. */
  const missing = ctx.aiMissing = [...(llm ? [] : ['LLM_PROVIDER']), ...L.missing];
  if (llm && missing.length) logger.error(`The course AI is off. Missing or not usable: ${missing.join(', ')}. See BACKEND.md.`);
  const burst = rateLimiter({ max: Math.max(1, L.burst), windowMs: 60_000 });
  const queue = fairQueue({ running: Math.max(1, L.running), waiting: L.waiting });
  const E = {
    none: () => new HttpError(503, 'no_ai', 'The course AI isn\'t set up. Everything here works without it.'),
    off: () => new HttpError(403, 'ai_off', 'This class does not use the course AI.'),
    budget: () => new HttpError(503, 'ai_budget', 'The course AI has reached the class limit. Everything here works without it.'),
    busy: () => new HttpError(503, 'ai_busy', 'The course AI is busy. Here is the version without AI. Try again in a minute.'),
    late: () => new HttpError(503, 'ai_timeout', 'The course AI took too long. Here is the version without AI.'),
    failed: () => new HttpError(503, 'ai_error', 'The course AI didn\'t answer. Here is the version without AI.'),
  };

  // ---------- counts and limits, kept in the database so a restart doesn't reset them ----------
  /** Counts one request toward a person's day, or takes one back. */
  const countPerson = (user, max, n = 1) => whileActive(user.id, () => withLock('aiuse:' + user.id, async () => {
    const day = today(), was = await store.get('aiuse', user.id), used = was?.day === day ? was.n : 0;
    if (n > 0 && !(used < max)) throw new HttpError(429, 'ai_limit', `You have used today's ${max} AI requests. It resets tomorrow.`);
    await store.put('aiuse', user.id, { classId: user.classId, userId: user.id, day, n: Math.max(0, used + n), ...(was?.day === day && was.asked ? { asked: true } : {}) });
  }));
  /** True once per student and day: their first request that reached the model. The day then counts one more student. */
  const firstToday = (user, day) => whileActive(user.id, () => withLock('aiuse:' + user.id, async () => {
    const was = await store.get('aiuse', user.id); if (was?.day !== day || was.asked) return false;
    await store.put('aiuse', user.id, { ...was, asked: true }); return true;
  })).catch(() => false);// the account was turned off meanwhile
  const changeDay = (cid, day, fn) => withLock('aibudget:' + cid, async () => {
    const id = `${cid}:${day}`, sum = `${cid}:total`;
    const [d, t] = [await store.get('aibudget', id) || { classId: cid, day, tokens: 0, tasks: {} }, await store.get('aibudget', sum) || { classId: cid, day: 'total', tokens: 0 }];
    const before = d.tokens; fn(d, t);
    t.tokens = Math.max(0, t.tokens + d.tokens - before);
    await store.put('aibudget', id, d); await store.put('aibudget', sum, t);
  });
  /** Sets tokens aside before a call. If the server stops during the call they stay counted. */
  const setAside = (cid, day, n) => changeDay(cid, day, (d, t) => {
    if (!(d.tokens + n <= L.day && t.tokens + n <= L.total)) throw E.budget();// written so a damaged count also stops here
    d.tokens += n;
  });

  // Size first, then the per-minute limit, and only then the safety check, the name removal and the prompt. So nobody can
  // keep the server busy with long texts. Over the limit a student still sees who to call: the page checks before it sends.
  const tooBig = () => new HttpError(413, 'too_big', 'That request is too long.');
  /** One turn of the per-minute limit. Routes that read the text take it first and pass turn: true to run(). */
  const takeTurn = ctx.aiTurn = (user) => { if (!burst.hit(user.id)) throw new HttpError(429, 'slow_down', 'That was a lot of questions at once. Wait a minute, then try again.'); };

  /**
   * One request to the model, inside every limit. Throws an HttpError the page understands.
   * allowed() is asked again just before the call, so turning AI off also stops requests that are waiting.
   */
  async function run({ user, cls, task, turn = false, system, messages, json = false, maxTokens = 1500, slow = false, signal, allowed = () => true, read = (o) => o }) {
    if (missing.length) throw E.none();
    if (!turn) takeTurn(user);
    const day = today(), est = size(system) + messages.reduce((a, m) => a + size(m.content), 0) + maxTokens;
    await countPerson(user, user.role === 'student' ? studentDay(cls) : L.staffDay);
    const back = () => countPerson(user, 0, -1);
    try { await setAside(cls.id, day, est); } catch (e) { await back(); throw e; }

    const stop = new AbortController(), late = Symbol('late'), left = Symbol('left');
    const ms = L.ms * (slow ? 3 : 1), t0 = Date.now(), timer = setTimeout(() => stop.abort(late), ms);
    const onLeft = () => stop.abort(left);
    if (signal?.aborted) onLeft(); else signal?.addEventListener('abort', onLeft, { once: true });
    const gone = new Promise((_, no) => { stop.signal.addEventListener('abort', () => no(stop.signal.reason), { once: true }); if (stop.signal.aborted) no(stop.signal.reason); });
    gone.catch(() => {});
    // aside: tokens set aside so far. spent: what the calls used, or the estimate when we can't know
    let release = null, called = false, aside = est, spent = 0, ok = false;
    try {
      release = await queue.enter(user.id, stop.signal);
      if (!await allowed()) throw E.off();
      for (let go = 1; ; go += 1) {
        called = true; spent += est;
        try {
          const out = await Promise.race([llm.complete({ system, messages, json, maxTokens, signal: stop.signal }), gone]);
          // no usable count from the provider: keep the whole amount set aside, which is the most the call could use
          if (Number.isFinite(out?.tokens) && out.tokens > 0) spent += Math.ceil(out.tokens) - est;
          const r = out?.refused ? null : read(out); if (!r) throw Object.assign(new Error('unusable'), { unusable: true, refused: !!out?.refused });
          ok = true; return r;
        } catch (err) {
          if (stop.signal.aborted || err === late || err === left) throw stop.signal.reason;
          if (err.status >= 400) spent -= est;// the provider refused it, so nothing was used
          const again = !err.refused && !(err.status >= 400 && err.status < 500 && err.status !== 429);
          if (go > 1 || !again || Date.now() - t0 > ms / 2) throw err;
          await setAside(cls.id, day, est); aside += est;// a retry has to fit in the budget too
        }
      }
    } catch (err) {
      if (err === late) throw E.late();
      if (err === left) throw new HttpError(499, 'left', 'Stopped.');
      if (err?.code === 'busy') throw E.busy();
      if (err instanceof HttpError) throw err;
      // never the message: a provider's error text can repeat the prompt
      logger.error('ai task failed', task, Number.isInteger(err?.status) ? err.status : err?.refused ? 'refused' : err?.unusable ? 'unusable answer' : 'no answer');
      throw E.failed();
    } finally {
      clearTimeout(timer); signal?.removeEventListener('abort', onLeft); release?.();
      try {
        const took = Date.now() - t0, kid = user.role === 'student', first = called && kid && await firstToday(user, day);
        await changeDay(cls.id, day, (d) => {
          d.tokens = Math.max(0, d.tokens + spent - aside);
          if (!called) return;
          const x = d.tasks[task] || (d.tasks[task] = { n: 0, ok: 0, failed: 0, tokens: 0, ms: 0 });
          x.n += 1; x[ok ? 'ok' : 'failed'] += 1; x.tokens += spent; x.ms += took;
          if (kid) { const s = d.students || (d.students = { people: 0, n: 0, ok: 0 }); s.people += first ? 1 : 0; s.n += 1; s.ok += ok ? 1 : 0; }
        });
        if (!called) await back();
      } catch (e) { logger.error('ai count not saved', e?.code || 'store error'); }
    }
  }
  ctx.aiRun = run;

  /** Aborts when the person closes the page or presses Stop. */
  const leaving = (res) => { const c = new AbortController(); res.on('close', () => { if (!res.writableFinished) c.abort(); }); return c.signal; };
  const names = new Map(), turn = new Map();
  /** Call after a name is added or changed, so the next question uses the new list. */
  ctx.dropNames = (cid) => { turn.set(cid, (turn.get(cid) || 0) + 1); names.delete(cid); };
  /** Names in the class, for scrub(). Kept in memory for ten minutes, or until someone joins. */
  async function classNames(cid) {
    const hit = names.get(cid); if (hit && clock() - hit.at < 600_000) return hit.list;
    const now = turn.get(cid);
    // the roster too, for students who haven't joined yet
    const list = [...new Set([...await store.find('users', { classId: cid }), ...await store.find('roster', { classId: cid })].map((u) => u.name))].map((name) => ({ name }));
    if (turn.get(cid) === now) names.set(cid, { at: clock(), list });// not a list read before someone joined
    return list;
  }
  let courseFile = null;
  /** Reading parts, exercises and week questions (build-ai-course.js). */
  function course() {
    const f = path.join(siteDir, 'ai-course.json');
    try { const at = fs.statSync(f).mtimeMs; if (courseFile?.at !== at) courseFile = { at, data: JSON.parse(fs.readFileSync(f, 'utf8')) }; return courseFile.data; }
    catch { logger.error('ai-course.json is missing from the site. Run build-site.js.'); throw E.none(); }
  }

  api.post('/ai/task', auth(), async (req, res) => {
    const task = req.body?.task, cls = await classOf(req.user);
    if (!aiChosen(cls)) throw E.off();
    if (missing.length) throw E.none();
    if (typeof task !== 'string' || !Object.hasOwn(TASKS, task)) throw bad('No such AI task.');
    if (JSON.stringify(req.body.fields ?? null).length > MAX_FIELDS) throw tooBig();
    takeTurn(req.user);
    const T = TASKS[task]; let lab = null, plan;
    if (T.needs) {
      if (!caseCore) throw E.none();
      const s = (await store.get('state', `${req.user.id}:lab`))?.data;
      if (!s || !(s.unlocked >= T.needs) || !(s.state in caseCore.STATE_ABBR)) throw new HttpError(409, 'not_ready', 'Finish the earlier lab steps first.');
      lab = { state: s.state, caseId: s.caseId };
    }
    try { plan = buildTask(task, req.body.fields, { course: course(), who: req.user, others: await classNames(cls.id), lab, cases: caseCore }); }
    catch (e) { if (e instanceof FieldError) throw bad(e.message); throw e; }
    if (plan.help) return res.json({ help: true, text: plan.help });
    if (plan.reply) return res.json({ text: plan.reply });
    const out = await run({ user: req.user, cls, task, turn: true, ...plan, slow: T.slow, signal: leaving(res), allowed: async () => aiChosen(await classOf(req.user)) });
    if (!res.destroyed) res.json(out);
  });

  // The open relay, for classes made before settings existed. Any class that has chosen an AI source uses the tasks above.
  api.post('/ai', auth(), async (req, res) => {
    const cls = await classOf(req.user);
    if (!relayOpen(cls)) throw E.off();
    if (missing.length) throw E.none();
    const typed = (Array.isArray(req.body?.messages) ? req.body.messages : []).slice(-24)
      .map((m) => ({ role: m?.role === 'assistant' ? 'assistant' : 'user', content: String(m?.content ?? '').slice(0, 30_000) })).filter((m) => m.content);
    if (!typed.length) throw bad('No message.');
    if (typed.reduce((a, m) => a + m.content.length, 0) > 120_000) throw tooBig();
    takeTurn(req.user);
    if (typed.some((m) => m.role === 'user' && SAFETY.needsHelp(m.content))) return res.json({ help: true, text: SAFETY.HELP_TEXT });
    const messages = typed.map((m) => ({ ...m, content: scrub(m.content, req.user) }));
    const out = await run({ user: req.user, cls, task: 'relay', turn: true, messages, json: !!req.body.json, maxTokens: 9000, slow: true, signal: leaving(res), allowed: async () => relayOpen(await classOf(req.user)), read: (o) => (o?.text ? { text: o.text, ...(req.body.json ? { json: o.json ?? null } : {}) } : null) });
    if (!res.destroyed) res.json(out);
  });

  /** How much of a limit is used, in three words. One question can't be read from it. A damaged count reads as used up. */
  const level = (used, limit) => (!(used < limit * 0.95) ? 'almost out' : used >= limit * 0.8 ? 'high' : 'low');
  /** The day before, for staff. Saved the first time it is asked for and never worked out again. */
  async function dayBefore(cls) {
    const day = new Date(Date.parse(today() + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10), id = `${cls.id}:${day}:shown`, min = settingsOf(cls).minCell;
    let out = await store.get('aibudget', id);
    if (!out) {
      const was = await store.get('aibudget', `${cls.id}:${day}`), s = was?.students;
      if (!was) return { day, few: true };// nobody looks the same as a few, and there is nothing to save
      out = { classId: cls.id, day: 'shown', min, ...(s && s.people >= min ? { least: leastOf(s.people), requests: answersBand(s.n), answered: share(s.ok, s.n).replace('everyone', 'all').replace('no one', 'none') } : {}) };
      if (!await store.create('aibudget', id, out)) out = await store.get('aibudget', id);
    }
    return out.requests && (min <= out.min || out.least >= min) ? { day, requests: out.requests, answered: out.answered } : { day, few: true };
  }
  // Faculty: is it on, is a limit close, and what the day before looked like. Nothing here says who asked, or what.
  staffRoute('get', '/class/ai-use', { action: 'AI use counts', roles: ['faculty'], kind: 'class' }, async (req, res) => {
    const cls = req.cls, d = await store.get('aibudget', `${cls.id}:${today()}`), all = await store.get('aibudget', `${cls.id}:total`);
    res.json({ on: !missing.length && aiOpen(cls), missing, today: level(d ? d.tokens : 0, L.day), term: level(all ? all.tokens : 0, L.total), perStudent: studentDay(cls), last: await dayBefore(cls) });
  });
}
