// Notifications: notes in the Studio's bell, and optional browser push.
//
// Two sources, kept apart so a student never gets the same reminder twice:
//   events   things other people did (feedback released, a reply in your discussion group, an
//            announcement). Stored as notes for the bell; pushed to devices the student turned on.
//   nudges   reminders from the student's own progress (a week due tomorrow, the day they planned to
//            practice). The bell's reminders are worked out in the browser from the student's own data;
//            this file only sends the push version, to devices the student turned on.
//
// Push goes through the browser maker's push service, encrypted end to end (RFC 8291), so the service
// can't read it. Even so, payloads carry no grades, scores or names.

import webpush from 'web-push';
import { newId } from './security.js';
import { dueAt } from './calendar.js';
import { courseZone, dayNumber, localDate, localHour as hourIn, offsetAt, validZone } from './courseTime.js';
import { settingsOf } from './settings.js';
import { withPractice } from './credit.js';

const DAY = 86400000;
export const KINDS = ['grades', 'replies', 'announce', 'reminders', 'staff'];
// The browsers' push services. The server only ever sends to these, so a made-up "subscription"
// can't point it at another address (SSRF).
const PUSH_HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'push.services.mozilla.com', 'web.push.apple.com', 'push.apple.com', 'notify.windows.com'];
export function pushEndpointOk(endpoint) {
  let u;
  try { u = new URL(String(endpoint || '')); } catch { return false; }
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  return u.protocol === 'https:' && !u.port && !u.username && !u.password && PUSH_HOSTS.some((d) => h === d || h.endsWith('.' + d));
}

/* Words, in two tones the student picks. Fun is short and specific, never guilt. */
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** What a week still needs: its steps and its required moves, the two things Home asks for. */
const toGo = (d) => [d.left && count(d.left, 'step'), d.moves && count(d.moves, 'move')].filter(Boolean).join(' and ');
const T = {
  grades: (u, d) => (u.notify?.tone === 'plain'
    ? { title: `Feedback released: Week ${d.week}`, body: 'Your TA has reviewed your work. Open Grades & feedback to see it.' }
    : { title: `Week ${d.week} feedback just landed`, body: `${first(u)}, your TA read your work and left notes. Dot is dying to know what they said.` }),
  review: (u, d) => (u.notify?.tone === 'plain'
    ? { title: `Review answered: Week ${d.week}`, body: 'Your instructor answered your review request.' }
    : { title: 'Your review request has an answer', body: `The instructor took a second look at Week ${d.week}. It's in Grades & feedback.` }),
  replies: (u, d) => (u.notify?.tone === 'plain'
    ? { title: `New reply: Week ${d.week} discussion`, body: `${d.from} replied to your post.` }
    : { title: `${d.from} answered you`, body: `Someone in your Week ${d.week} group read your post and had thoughts. Your move, ${first(u)}.` }),
  announce: (u, d) => ({ title: `From ${d.from}`, body: d.text }),
  contactlist: (u, d) => ({ title: `Week ${d.week} contact list`, body: `${d.n} student${d.n === 1 ? '' : 's'} to check in with this week. The reasons are on the list.` }),
  contactnudge: (u, d) => ({ title: `Week ${d.week} contact list`, body: 'Nothing is recorded yet this week. If you already wrote to people, tick them off.' }),
  appeal: (u, d) => ({ title: 'Review requested', body: `${d.from} asked for a full review of Week ${d.week}.` }),
  due: (u, d) => (u.notify?.tone === 'plain'
    ? { title: `Week ${d.week} is due tomorrow`, body: `${toGo(d)} left.` }
    : { title: `${first(u)}, Week ${d.week} wraps up tomorrow`, body: `${toGo(d)} to go. Dana's waiting on the case file.` }),
  plan: (u, d) => (u.notify?.tone === 'plain'
    ? { title: 'Your planned practice day', body: `You planned Week ${d.week}'s practice set for today.` }
    : { title: "It's the day you picked", body: `Week ${d.week} practice set, as planned. Ten minutes, and future you says thanks.` }),
};
const first = (u) => String(u.name || '').trim().split(/\s+/)[0] || 'there';
// Push payloads stay generic: no grades, no other people's names.
const PUSH_SAFE = { grades: (d) => ({ title: 'CAI 3801', body: `Week ${d.week} feedback is ready.` }), review: (d) => ({ title: 'CAI 3801', body: 'Your review request has an answer.' }),
  replies: (d) => ({ title: 'CAI 3801', body: `New reply in your Week ${d.week} discussion.` }), announce: () => ({ title: 'CAI 3801', body: 'New announcement from your instructor.' }),
  contactlist: () => ({ title: 'CAI 3801', body: 'Your contact list for this week is ready.' }), // the Thursday reminder stays in the bell only
  appeal: () => ({ title: 'CAI 3801', body: 'A student asked for a full review.' }) };

/** Runs fn over a list, at most n at a time. */
async function pool(list, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) await fn(list[i++]); }));
}

export function createNotifier({ store, env = {}, logger = console, clock = () => Date.now(), later = (p) => p.catch((e) => logger.error('push', e?.message || e)), devices = 5, pushMs = 10_000, send = (sub, body, opts) => webpush.sendNotification(sub, body, opts) }) {
  let keys = null;
  async function vapid() {
    if (keys) return keys;
    if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) keys = { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY };
    else {
      // Made once and kept in the database, so subscriptions survive restarts. Two servers starting
      // together can't both make one: create() is insert-once.
      const k = await store.get('meta', 'vapid');
      if (k?.publicKey) keys = k;
      else { const g = webpush.generateVAPIDKeys(); keys = (await store.create('meta', 'vapid', g)) ? g : await store.get('meta', 'vapid'); }
    }
    const subject = env.VAPID_SUBJECT || (String(env.PUBLIC_URL || '').startsWith('https://') ? env.PUBLIC_URL : 'mailto:noreply@cai3801.invalid');
    webpush.setVapidDetails(subject, keys.publicKey, keys.privateKey);
    return keys;
  }
  const zone = courseZone(env);
  // This student's clock. The browser sends its time zone by name. Older records hold only getTimezoneOffset() in
  // minutes from the day it was saved, which is an hour off after the clocks change. If that offset is one the course
  // zone uses, the student is taken to be in the course zone. Any other old offset is used as it is.
  const courseOffsets = [0, 6].map((m) => -offsetAt(Date.UTC(new Date().getUTCFullYear(), m, 15, 12), zone) / 60000);
  function local(u, now) {
    const n = u.notify || {};
    const z = validZone(n.zone) ? n.zone : !Number.isFinite(n.tz) || courseOffsets.includes(n.tz) ? zone : null;
    if (z) return { hour: hourIn(now, z), dateOf: (ms) => localDate(ms, z) };
    return { hour: new Date(now - n.tz * 60000).getUTCHours(), dateOf: (ms) => new Date(ms - n.tz * 60000).toISOString().slice(0, 10) };
  }
  const localHour = (u, now) => local(u, now).hour;
  const quietNow = (u, now) => u.notify?.quiet !== false && (localHour(u, now) >= 22 || localHour(u, now) < 8);
  const muted = (u, kind) => (u.notify?.mute || []).includes(kind);

  const inTime = (p) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('timed out')), pushMs); })]).finally(() => clearTimeout(t)); };
  /** To a person's newest devices, all at once, so the slowest push service costs pushMs and no more. */
  async function push(user, payload) {
    const subs = (await store.find('pushsubs', { userId: user.id })).sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))).slice(0, devices);
    if (!subs.length) return 0;
    await vapid();
    let sent = 0;
    await Promise.all(subs.map(async (s) => {
      if (!pushEndpointOk(s.sub?.endpoint)) { await store.del('pushsubs', s.id); return; }
      try { await inTime(send(s.sub, JSON.stringify({ ...payload, url: payload.url || '/' }), { TTL: 86400, timeout: pushMs })); sent += 1; }
      catch (e) {
        // 404 and 410 mean the browser dropped the subscription; forget it.
        if (e.statusCode === 404 || e.statusCode === 410) await store.del('pushsubs', s.id);
        else logger.error('push failed', e.statusCode || e.message);
      }
    }));
    return sent;
  }
  const noteFor = (user, kind, template, data, view) => {
    const words = T[template](user, data);
    // about: the person the note names (an appeal, a reply, an announcement), so deleting that person removes it too.
    return { userId: user.id, classId: user.classId, kind, template, title: words.title, body: words.body, view: view || null, at: new Date(clock()).toISOString(), read: false, ...(data?.about ? { about: data.about } : {}) };
  };
  const wantsPush = (user, template) => user.notify?.push && !quietNow(user, clock()) && PUSH_SAFE[template];
  const urlFor = (view) => (typeof view?.view === 'string' && /^[a-z]+$/.test(view.view) ? `/#${view.view}` : '/'); // the page a tap opens
  async function pushOne(user, template, data, view) { try { return await push(user, { ...PUSH_SAFE[template](data), tag: template, url: urlFor(view) }); } catch (e) { logger.error('push', e?.message || e); return 0; } }
  /** The same event for many people. The notes are saved together; pushing() then sends the device messages, a few at
   *  a time, so the caller can answer first. key names the notes, so a retry of a send that stopped partway adds only what is missing. */
  async function broadcast(users, kind, template, data, view, { key = null, retry = false } = {}) {
    const list = users.filter((u) => u && !u.disabled && !muted(u, kind));
    let docs = list.map((u) => ({ ...noteFor(u, kind, template, data, view), id: key ? `ntf_${key}_${u.id}` : newId('ntf') }));
    if (key && retry) { const missing = []; await pool(docs, 10, async (d) => { if (!await store.get('notes', d.id)) missing.push(d); }); docs = missing; }
    if (store.putMany) await store.putMany('notes', docs);
    else await pool(docs, 10, (d) => store.put('notes', d.id, d));
    return { pushing: () => pool(list.filter((u) => wantsPush(u, template)), 6, (u) => pushOne(u, template, data, view)) };
  }
  /** An event for one user: a note in the bell, and a push if they turned it on. kind is one of KINDS. The push goes out
   *  after this returns: a caller may hold a lock or have someone waiting for an answer. */
  async function event(user, kind, template, data, view) {
    if (!user || user.disabled || muted(user, kind)) return null;
    const doc = noteFor(user, kind, template, data, view);
    const id = newId('ntf');
    await store.put('notes', id, doc);
    if (wantsPush(user, template)) later(pushOne(user, template, data, view));
    return { ...doc, id };
  }
  /** The hourly reminder job: push only, for students who turned push on (the bell works these out itself). */
  async function nudges(weekOf, movesLeft = async () => 0) {
    const now = clock();
    let sent = 0;
    for (const cls of await store.find('classes')) {
      const w = weekOf(cls, new Date(now));
      const due = Array.from({ length: 14 }, (_, i) => dueAt(cls, i + 1, zone));
      const users = (await store.find('users', { classId: cls.id })).filter((u) => u.role === 'student' && !u.disabled && u.notify?.push);
      for (const u of users) {
        const at = local(u, now);
        if (quietNow(u, now) || at.hour < 9) continue;
        let stats = await store.get('stats', u.id);
        if (settingsOf(cls).serverMarking) stats = withPractice(stats, await store.get('progress', u.id), cls.markedFrom);
        // The student's own calendar day, compared with the day the deadline falls on where they are.
        const today = at.dateOf(now), tomorrow = dayNumber(today) + 1;
        const tryOnce = async (key, template, data) => {
          if (muted(u, 'reminders')) return;
          if (!(await store.create('nudgelog', `${u.id}:${key}`, { userId: u.id, classId: cls.id, at: new Date(now).toISOString(), exp: now + 30 * DAY }))) return;
          const words = T[template](u, data);
          sent += await push(u, { title: words.title, body: words.body, tag: key });
        };
        // Any week can be due tomorrow: the instructor may have moved its date into another week.
        for (let k = settingsOf(cls).firstWeek; k <= 14; k += 1) {
          const left = Math.max(0, 4 - (stats?.weeks?.[k] || []).length);
          if (due[k - 1] === null || dayNumber(at.dateOf(due[k - 1])) !== tomorrow) continue;
          const moves = await movesLeft(u, cls, k);
          if (left || moves) await tryOnce(`due:w${k}`, 'due', { week: k, left, moves });
        }
        if ((stats?.weeks?.[w] || []).length >= 4 || due[13] !== null && now > due[13]) continue; // finished, or the class is over
        const st = await store.get('state', `${u.id}:studio`);
        const plan = st?.data?.plan?.[w];
        const dayName = new Date(today + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
        if (plan && plan === dayName && !(stats?.weeks?.[w] || []).includes(`w${w}-practice`)) await tryOnce(`plan:w${w}`, 'plan', { week: w });
      }
    }
    return sent;
  }
  return { vapid, push, event, broadcast, nudges, quietNow, KINDS };
}
