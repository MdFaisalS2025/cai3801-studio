// Passwords, session tokens, one-time links and simple rate limits.
// Follows the OWASP Password Storage and Session Management cheat sheets: scrypt with a
// per-user salt, 256-bit random session tokens stored only as hashes, HttpOnly + SameSite
// cookies, Secure when served over HTTPS.

import crypto from 'node:crypto';
import os from 'node:os';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
// OWASP lists N=2^15, r=8, p=3 as equal in strength to N=2^17, r=8, p=1, and it needs 32 MiB
// instead of 128 MiB per hash. That matters on a small free-tier server when a class signs in at once.
const SCRYPT = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
/** Passwords hashed at once. Node has four worker threads, shared with compression and file reads, so one always stays
 *  free. On a small server one processor also has to be left for answering everyone else. Speed per sign-in is the same. */
export const hashSlots = (cores) => Math.max(1, Math.min(3, cores - 1));
const SLOTS = hashSlots(os.availableParallelism());
let running = 0; const waiting = [];
/** How many sign-ins may wait for a hashing slot. Past this, waiting would take longer than a person will. */
export const passwordQueue = { max: 200, slots: SLOTS, full: () => running >= SLOTS && waiting.length >= passwordQueue.max };
export class BusyError extends Error { constructor() { super('The password queue is full.'); this.code = 'busy'; } }
async function gate(fn) {
  if (passwordQueue.full()) throw new BusyError();
  if (running >= SLOTS) await new Promise((r) => waiting.push(r));
  running += 1;
  try { return await fn(); } finally { running -= 1; const next = waiting.shift(); if (next) next(); }
}
/** Runs fn while holding a place under each name, [[name, most]], so one person or address can't take the whole queue. */
const held = new Map();
export async function withPlaces(places, fn) {
  if (places.some(([k, most]) => (held.get(k) || 0) >= most)) throw new BusyError();
  for (const [k] of places) held.set(k, (held.get(k) || 0) + 1);
  try { return await fn(); } finally { for (const [k] of places) if (held.get(k) > 1) held.set(k, held.get(k) - 1); else held.delete(k); }
}
const KEYLEN = 32;

export async function hashPassword(pw, opts = SCRYPT) {
  const salt = crypto.randomBytes(16);
  const key = await gate(() => scrypt(pw.normalize('NFKC'), salt, KEYLEN, opts));
  return ['scrypt', opts.N, opts.r, opts.p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

export async function verifyPassword(pw, stored) {
  if (typeof stored !== 'string') return false;
  const [alg, N, r, p, salt, key] = stored.split('$');
  if (alg !== 'scrypt') return false;
  const want = Buffer.from(key, 'base64url');
  const got = await gate(() => scrypt(String(pw).normalize('NFKC'), Buffer.from(salt, 'base64url'), want.length, { N: +N, r: +r, p: +p, maxmem: 256 * 1024 * 1024 }));
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

/** Checks a new password. Returns an error message or null. */
export function passwordProblem(pw, email = '') {
  if (typeof pw !== 'string' || pw.length < 10) return 'Use at least 10 characters.';
  if (pw.length > 200) return 'That password is too long.';
  if (email && pw.toLowerCase().includes(String(email).split('@')[0].toLowerCase()) && String(email).split('@')[0].length >= 4) return "Don't use your email name in the password.";
  if (/^(.)\1+$/.test(pw) || /^(0123456789|1234567890|password\d*|qwertyuiop)$/i.test(pw)) return 'That password is too easy to guess.';
  return null;
}

export const newToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
export const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('base64url');
export const newId = (prefix) => `${prefix}_${crypto.randomBytes(9).toString('base64url')}`;

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
export function newJoinCode(len = 8) {
  const b = crypto.randomBytes(len);
  let s = '';
  for (let i = 0; i < len; i++) s += CODE_ALPHABET[b[i] % CODE_ALPHABET.length];
  return s.slice(0, 4) + '-' + s.slice(4);
}
/** Text from a request. An object where text belongs is a bad request, not a crash (app.js answers 400). */
export function asText(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'object') throw Object.assign(new TypeError('Text was expected.'), { code: 'not_text' });
  return String(v);
}
/** The same for a number: an object is never one. */
export const asNumber = (v) => (typeof v === 'object' ? NaN : Number(v));

export const normCode = (c) => asText(c).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(.{4})(.+)$/, '$1-$2');

export const normEmail = (e) => asText(e).trim().toLowerCase();
export const validEmail = (e) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e);

export function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const raw = part.slice(i + 1).trim();
    // Another site on the same domain can set a cookie that isn't valid percent-encoding. Keep it as it is.
    let v = raw; try { v = decodeURIComponent(raw); } catch { /* not encoded */ }
    out[part.slice(0, i).trim()] = v;
  }
  return out;
}

/** The cookie of a browser that has signed in before: a random id, then a code for each of the last few accounts. A code can
 *  only be made with the server's key and that account's present password hash, so a new password ends it. */
const KNOWN_MAX = 5, codeFor = (key, id, user) => crypto.createHmac('sha256', key).update(`${id}|${user.id}|${user.pw}`).digest('base64url');
const knownParts = (value) => { const p = String(value || '').slice(0, 400).split('.'); return /^[\w-]{22}$/.test(p[0]) && p.slice(1).every((c) => /^[\w-]{43}$/.test(c)) ? p : null; };
/** The browser's id if it has signed in to this account, otherwise null. */
export function knownBrowser(key, value, user) {
  const p = knownParts(value); if (!p || !user?.pw) return null;
  const want = Buffer.from(codeFor(key, p[0], user));
  return p.slice(1, KNOWN_MAX + 1).some((c) => crypto.timingSafeEqual(Buffer.from(c), want)) ? p[0] : null;
}
export function rememberBrowser(key, value, user) {
  const [id, ...codes] = knownParts(value) || [newToken(16)], mine = codeFor(key, id, user);
  return [id, mine, ...codes.filter((c) => c !== mine)].slice(0, KNOWN_MAX + 1).join('.');
}

export function sessionCookie(name, value, { secure, maxAgeSec, path = '/' }) {
  return [`${name}=${value}`, `Path=${path}`, 'HttpOnly', 'SameSite=Lax', secure ? 'Secure' : '', `Max-Age=${maxAgeSec}`].filter(Boolean).join('; ');
}

/** Fixed-window limiter kept in memory. Good for one instance; use a shared store if you scale out.
 *  Keys are kept as hashes, so a long key costs no more than a short one. */
export function rateLimiter({ max, windowMs, maxKeys = 50_000, now = () => Date.now() }) {
  const hits = new Map(); // oldest window first
  return {
    /** Counts one more, or n more, and says whether that is still within the limit. */
    hit(rawKey, n = 1) {
      const key = sha256(rawKey), t = now();
      const h = hits.get(key);
      if (h && t - h.start <= windowMs) { h.n += n; return h.n <= max; }
      // Windows all last the same time, so the expired ones are at the front.
      hits.delete(key);
      for (const [k, v] of hits) { if (t - v.start <= windowMs && hits.size < maxKeys) break; hits.delete(k); }
      hits.set(key, { start: t, n });
      return max >= n;
    },
    /** Is the limit used up? Asking costs nothing. */
    full(rawKey) { const h = hits.get(sha256(rawKey)); return max < 1 || (!!h && now() - h.start <= windowMs && h.n >= max); },
    /** Takes one back, for a try that never happened. */
    undo(rawKey) { const h = hits.get(sha256(rawKey)); if (h && h.n > 0) h.n -= 1; },
    reset(rawKey) { hits.delete(sha256(rawKey)); },
    get size() { return hits.size; },
  };
}
