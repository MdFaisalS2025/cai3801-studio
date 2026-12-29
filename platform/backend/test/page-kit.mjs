// A served Studio page the way a browser ends up with it: each /app/ file is asked for with the same cookie and put in place.
export const FILE = /<script src="(\/app\/[^"]+)"><\/script>|<link rel="stylesheet" href="(\/app\/[^"]+)">/g;
export const filesOf = (html) => [...html.matchAll(FILE)].map((m) => m[1] || m[2]);
/** get(path) answers { status or s, text }. */
export async function whole(get, html) {
  const got = new Map();
  for (const p of filesOf(html)) { const r = await get(p); if ((r.status ?? r.s) !== 200) throw new Error(`${p} ${r.status ?? r.s}`); got.set(p, r.text); }
  return html.replace(FILE, (m, js, css) => (js ? `<script>${got.get(js)}</script>` : `<style>${got.get(css)}</style>`));
}
