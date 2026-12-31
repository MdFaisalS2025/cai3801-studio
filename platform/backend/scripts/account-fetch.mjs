// Scripts and tests talk to the class API without a page, so they say whose account they act for here, in one place.
// Importing this file makes fetch add x-cai-user to every /api/c call that has a sign-in cookie, as the Studio's pages
// do (studio-account.js). A call that sets the header itself, or sets it to undefined, is left alone.
const real = globalThis.fetch, seen = new Map();
/** The account id behind a sign-in cookie, or null. base: the server's address. */
export async function accountOf(base, cookie) {
  const key = base + ' ' + cookie;
  if (!seen.has(key)) {
    const j = await real(base + '/api/c/whoami', { headers: { cookie } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!j?.user) return null; // signed out: ask again next time
    seen.set(key, j.user.id);
  }
  return seen.get(key);
}
/** The headers for a request made without fetch. */
export const accountHeader = async (base, cookie) => { const id = cookie ? await accountOf(base, cookie) : null; return id ? { 'x-cai-user': id } : {}; };
globalThis.fetch = async (url, o = {}) => {
  const h = o.headers, u = typeof url === 'string' ? url : '';
  if (!h || !h.cookie || 'x-cai-user' in h || !u.includes('/api/c/') || (o.method || 'GET') === 'GET') {
    if (h && h['x-cai-user'] === undefined && 'x-cai-user' in h) { const { 'x-cai-user': _none, ...rest } = h; return real(url, { ...o, headers: rest }); }
    return real(url, o);
  }
  return real(url, { ...o, headers: { ...h, ...await accountHeader(new URL(u).origin, h.cookie) } });
};
