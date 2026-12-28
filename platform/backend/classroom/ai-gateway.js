// The course's own AI (class setting aiSource 'usf', and a model on this server). Off in every other case.
// POST /ai/task {task, fields}: a fixed list of tasks (ai-tasks.js). The server holds the instructions.
// Every call to a model goes through run(): burst and daily limits per person, a daily budget for the class, a fair
// queue, one time limit, one retry at most. What people type and what the model answers are never logged or stored.
// What is kept: how many requests a person made today (for their limit), and counts per class and day.
import fs from 'node:fs';
import path from 'node:path';
import { aiOpen, relayOpen, aiChosen } from './ai-source.js';
import { TASKS, FieldError, buildTask, scrub } from './ai-tasks.js';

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
/** A limit from the environment. A value that isn't a whole number counts as 0, so a typing mistake can't lift a limit. */
export function limit(env, name, fallback, logger) {
  const raw = env[name]; if (raw === undefined || raw === '') return fallback;
  const n = Number(raw); if (Number.isSafeInteger(n) && n >= 0) return n;
  logger?.error?.(`${name} is not a whole number. It counts as 0, so the course AI is held back.`); return 0;
}
const size = (s) => Math.ceil(Buffer.byteLength(String(s || '')) / 3);// tokens, guessed on the high side

export function register(api, ctx) {
  const { store, env, llm, logger, clock, auth, HttpError, bad, rateLimiter, withLock, classOf, staffRoute, siteDir, caseCore } = ctx;
  const L = {
    day: limit(env, 'AI_CLASS_DAILY_TOKENS', 2_000_000, logger), total: limit(env, 'AI_CLASS_TOTAL_TOKENS', null, logger),
    burst: limit(env, 'AI_BURST_PER_MINUTE', 8, logger), staffDay: limit(env, 'AI_STAFF_DAILY', 200, logger),
    running: Math.max(1, limit(env, 'AI_CONCURRENCY', 8, logger)), waiting: limit(env, 'AI_QUEUE', 60, logger),
    ms: Math.max(50, limit(env, 'AI_TIMEOUT_MS', 20_000, logger)),
  };
  const tz = env.COURSE_TZ || 'America/New_York';
  const today = () => new Date(clock()).toLocaleDateString('en-CA', { timeZone: tz });
  const burst = rateLimiter({ max: L.burst, windowMs: 60_000 });
  const queue = fairQueue({ running: L.running, waiting: L.waiting });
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
  const countPerson = (user, max, n = 1) => withLock('aiuse:' + user.id, async () => {
    const day = today(), was = await store.get('aiuse', user.id), used = was?.day === day ? was.n : 0;
    if (n > 0 && used >= max) throw new HttpError(429, 'ai_limit', `You have used today's ${max} AI requests. It resets tomorrow.`);
    await store.put('aiuse', user.id, { classId: user.classId, userId: user.id, day, n: Math.max(0, used + n) });
  });
  const changeDay = (cid, day, fn) => withLock('aibudget:' + cid, async () => {
    const id = `${cid}:${day}`, sum = `${cid}:total`;
    const [d, t] = [await store.get('aibudget', id) || { classId: cid, day, tokens: 0, tasks: {} }, await store.get('aibudget', sum) || { classId: cid, day: 'total', tokens: 0 }];
    const before = d.tokens; fn(d, t);
    t.tokens = Math.max(0, t.tokens + d.tokens - before);
    await store.put('aibudget', id, d); await store.put('aibudget', sum, t);
  });
  /** Sets tokens aside before a call. If the server stops during the call they stay counted. */
  const setAside = (cid, day, n) => changeDay(cid, day, (d, t) => {
    if (d.tokens + n > L.day || (L.total !== null && t.tokens + n > L.total)) throw E.budget();
    d.tokens += n;
  });

  /**
   * One request to the model, inside every limit. Throws an HttpError the page understands.
   * allowed() is asked again just before the call, so turning AI off also stops requests that are waiting.
   */
  async function run({ user, cls, task, system, messages, json = false, maxTokens = 1500, slow = false, signal, allowed = () => true, read = (o) => o }) {
    if (!llm) throw E.none();
    if (!burst.hit(user.id)) throw new HttpError(429, 'slow_down', 'That was a lot of questions at once. Wait a minute, then try again.');
    const day = today(), est = size(system) + messages.reduce((a, m) => a + size(m.content), 0) + maxTokens;
    await countPerson(user, user.role === 'student' ? (cls?.aiDailyLimit ?? 150) : L.staffDay);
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
          spent += (Number.isFinite(out?.tokens) && out.tokens > 0 ? out.tokens : est - maxTokens + size(out?.text)) - est;
          const r = read(out); if (!r) throw Object.assign(new Error('unusable'), { unusable: true });
          ok = true; return r;
        } catch (err) {
          if (stop.signal.aborted || err === late || err === left) throw stop.signal.reason;
          if (err.status >= 400) spent -= est;// the provider refused it, so nothing was used
          const again = !(err.status >= 400 && err.status < 500 && err.status !== 429);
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
      logger.error('ai task failed', task, Number.isInteger(err?.status) ? err.status : err?.unusable ? 'unusable answer' : 'no answer');
      throw E.failed();
    } finally {
      clearTimeout(timer); signal?.removeEventListener('abort', onLeft); release?.();
      try {
        const took = Date.now() - t0;
        await changeDay(cls.id, day, (d) => {
          d.tokens = Math.max(0, d.tokens + spent - aside);
          if (!called) return;
          const x = d.tasks[task] || (d.tasks[task] = { n: 0, ok: 0, failed: 0, tokens: 0, ms: 0 });
          x.n += 1; x[ok ? 'ok' : 'failed'] += 1; x.tokens += spent; x.ms += took;
        });
        if (!called) await back();
      } catch (e) { logger.error('ai count not saved', e?.code || 'store error'); }
    }
  }
  ctx.aiRun = run;

  /** Aborts when the person closes the page or presses Stop. */
  const leaving = (res) => { const c = new AbortController(); res.on('close', () => { if (!res.writableFinished) c.abort(); }); return c.signal; };
  const names = new Map();
  /** Names in the class, for scrub(). Kept in memory for ten minutes. */
  async function classNames(cid) {
    const hit = names.get(cid); if (hit && clock() - hit.at < 600_000) return hit.list;
    // the roster too, for students who haven't joined yet
    const list = [...new Set([...await store.find('users', { classId: cid }), ...await store.find('roster', { classId: cid })].map((u) => u.name))].map((name) => ({ name }));
    names.set(cid, { at: clock(), list }); return list;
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
    if (!llm) throw E.none();
    if (typeof task !== 'string' || !Object.hasOwn(TASKS, task)) throw bad('No such AI task.');
    const T = TASKS[task]; let lab = null, plan;
    if (T.needs) {
      if (!caseCore) throw E.none();
      const s = (await store.get('state', `${req.user.id}:lab`))?.data;
      if (!s || !(s.unlocked >= T.needs) || !(s.state in caseCore.STATE_ABBR)) throw new HttpError(409, 'not_ready', 'Finish the earlier lab steps first.');
      lab = { state: s.state, caseId: s.caseId };
    }
    try { plan = buildTask(task, req.body.fields, { course: course(), who: req.user, others: await classNames(cls.id), lab, cases: caseCore }); }
    catch (e) { if (e instanceof FieldError) throw bad(e.message); throw e; }
    if (plan.reply) return res.json({ text: plan.reply });
    const out = await run({ user: req.user, cls, task, ...plan, slow: T.slow, signal: leaving(res), allowed: async () => aiChosen(await classOf(req.user)) });
    if (!res.destroyed) res.json(out);
  });

  // The open relay, for classes made before settings existed. Any class that has chosen an AI source uses the tasks above.
  api.post('/ai', auth(), async (req, res) => {
    const cls = await classOf(req.user);
    if (!relayOpen(cls)) throw E.off();
    if (!llm) throw E.none();
    const messages = (Array.isArray(req.body?.messages) ? req.body.messages : []).slice(-24)
      .map((m) => ({ role: m?.role === 'assistant' ? 'assistant' : 'user', content: scrub(String(m?.content ?? '').slice(0, 30_000), req.user) })).filter((m) => m.content);
    if (!messages.length) throw bad('No message.');
    if (messages.reduce((a, m) => a + m.content.length, 0) > 120_000) throw new HttpError(413, 'too_big', 'That request is too long.');
    const out = await run({ user: req.user, cls, task: 'relay', messages, json: !!req.body.json, maxTokens: 9000, slow: true, signal: leaving(res), allowed: async () => relayOpen(await classOf(req.user)), read: (o) => (o?.text ? { text: o.text, ...(req.body.json ? { json: o.json ?? null } : {}) } : null) });
    if (!res.destroyed) res.json(out);
  });

  // Faculty: today's use, in counts. Nothing here says who asked, or what.
  staffRoute('get', '/class/ai-use', { action: 'AI use counts', roles: ['faculty'], kind: 'class' }, async (req, res) => {
    const cls = req.cls, day = today(), d = await store.get('aibudget', `${cls.id}:${day}`), all = await store.get('aibudget', `${cls.id}:total`);
    const label = { relay: 'Other AI requests', firstpass: 'First passes on submissions' };
    const tasks = Object.entries(d?.tasks || {}).map(([t, x]) => ({ task: TASKS[t]?.label || label[t] || 'Other', n: x.n, ok: x.ok, failed: x.failed })).sort((a, b) => b.n - a.n);
    const sum = (k) => tasks.reduce((a, x) => a + x[k], 0);
    res.json({ on: !!llm && aiOpen(cls), model: !!llm, day, requests: sum('n'), answered: sum('ok'), failed: sum('failed'), tasks,
      budget: { used: d?.tokens || 0, daily: L.day, total: L.total, totalUsed: all?.tokens || 0 }, perStudent: cls.aiDailyLimit ?? 150 });
  });
}
