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
export const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(.{4})(.+)$/, '$1-$2');

export const normEmail = (e) => String(e || '').trim().toLowerCase();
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

export function sessionCookie(name, value, { secure, maxAgeSec }) {
  return [`${name}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', secure ? 'Secure' : '', `Max-Age=${maxAgeSec}`].filter(Boolean).join('; ');
}

/** Fixed-window limiter kept in memory. Good for one instance; use a shared store if you scale out.
 *  Keys are kept as hashes, so a long key costs no more than a short one. */
export function rateLimiter({ max, windowMs, maxKeys = 50_000, now = () => Date.now() }) {
  const hits = new Map(); // oldest window first
  return {
    hit(rawKey) {
      const key = sha256(rawKey), t = now();
      const h = hits.get(key);
      if (h && t - h.start <= windowMs) { h.n += 1; return h.n <= max; }
      // Windows all last the same time, so the expired ones are at the front.
      hits.delete(key);
      for (const [k, v] of hits) { if (t - v.start <= windowMs && hits.size < maxKeys) break; hits.delete(k); }
      hits.set(key, { start: t, n: 1 });
      return max >= 1;
    },
    reset(rawKey) { hits.delete(sha256(rawKey)); },
    get size() { return hits.size; },
  };
}
