// The Studio page in pieces, for the class server only. The built studio.html is one file with everything inside it (the open
// demo needs that). Here its large styles and scripts become separate files, so a browser that has them only asks for the
// small page with the person's own data. Nothing here knows about people: app.js decides who gets which set.
//
//   student files  /app/<name>                 made from the page AFTER student-page.js took the answer keys out. The name
//                                              changes with the content, so browsers may keep them for a year.
//   staff files    /app/staff/<class>/<name>   every file of the full page that is not byte for byte a student file. They
//                                              hold answer keys, so app.js checks the person on each request.
//
// If the page isn't laid out as expected, split() gives null and app.js sends the whole page as before.
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { sha256 } from './security.js';

const gzip = promisify(zlib.gzip), brotli = promisify(zlib.brotliCompress);
const MOST_LEFT = 32 * 1024; // the page without its files is about 3 KB. More means something large was missed.
const KEYS = /const (LSETS|MOVES|REPAIRS|PLANS|PRACTICE|CASE_SAMPLE)=/;

/** The plain <style> and <script> blocks between the tags, as a browser reads them: [{ kind, from, to, body }]. */
function blocks(html) {
  const out = [], tag = /<!--|<(script|style)\b([^>]*)>/g;
  for (let m; (m = tag.exec(html));) {
    if (!m[1]) { const e = html.indexOf('-->', m.index + 4); if (e < 0) return null; tag.lastIndex = e + 3; continue; }
    const start = tag.lastIndex, close = new RegExp(`</${m[1]}[\\s/>]`, 'gi'); close.lastIndex = start;
    const c = close.exec(html); if (!c) return null;
    const to = html.indexOf('>', c.index) + 1; if (!to) return null;
    const body = html.slice(start, c.index);
    if (/<!--(?:(?!-->)[\s\S])*?(?:<script|$)/i.test(body)) return null; // an open comment: browsers may end this script somewhere else
    if (!m[2].trim()) out.push({ kind: m[1] === 'script' ? 'js' : 'css', from: m.index, to, body });
    else if (body.trim()) return null; // a block with attributes and its own text: not something this file knows
    tag.lastIndex = to;
  }
  return out;
}
const tagFor = (f, url) => (f.kind === 'js' ? `<script src="${url}"></script>` : `<link rel="stylesheet" href="${url}">`);

/** { files: [{ kind, name, body }], page(urlOf) } or null when the page is laid out differently. */
export function split(html) {
  const list = html.startsWith('<!doctype html>') && html.includes('<head>') ? blocks(html) : null;
  if (!list || !list.some((b) => b.kind === 'css') || !list.some((b) => b.kind === 'js')) return null;
  const parts = []; let at = 0;
  for (const b of list) { parts.push(html.slice(at, b.from)); at = b.to; }
  parts.push(html.slice(at));
  const left = parts.join('');
  if (left.length > MOST_LEFT || KEYS.test(left) || !left.trimEnd().endsWith('</html>')) return null;
  const files = list.map((b) => ({ kind: b.kind, body: b.body, name: `studio.${sha256(b.body).slice(0, 20)}.${b.kind}` }));
  return { files, page: (urlOf) => parts.reduce((s, p, i) => s + p + (files[i] ? tagFor(files[i], urlOf(files[i])) : ''), '') };
}

// Runs before the files load. When one can't be had (the Studio was updated while this page was on its way, the person signed
// out, or the connection dropped), nothing more runs: half a page could save something wrong. What was typed is not touched.
const GUARD = `(function(){addEventListener("error",function(e){var t=e.target,u=t&&(t.src||t.href);if(!u||!/^(SCRIPT|LINK)$/.test(t.tagName)||u.indexOf(location.origin+"/app/")!==0||document.readyState!=="loading")return;
window.stop();document.body.innerHTML='<main style="font:18px/1.5 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 20px"><div role="alert"><h1 style="font-size:1.6rem">Reload to open the Studio</h1><p>It was updated while this page was loading, or the connection dropped. Your saved work is safe.</p><p><button type="button" style="font:inherit;font-weight:700;padding:10px 20px;min-height:44px;cursor:pointer">Reload</button></p></div></main>';
document.title="Reload to open the Studio";var b=document.querySelector("button");b.onclick=function(){location.reload();};b.focus();},true);})();`;

/** Both sets of one built page. full: the page on disk. student: the same page without its keys, or null if that failed. */
export async function makeSets({ full, student, warn }) {
  const pack = async (f) => { const raw = Buffer.from(f.body); return { ...f, body: null, raw, gz: await gzip(raw, { level: 9 }), br: null }; };
  const cut = (html, who) => { const s = split(html); if (!s && /<script>/.test(html)) warn(`studio.html is laid out differently, so ${who} get it as one large file`); return s; };
  const stu = student == null ? null : cut(student, 'students'), all = cut(full, 'staff');
  const open = new Map(), staff = new Map();
  for (const f of stu?.files || []) open.set(f.name, await pack(f));
  for (const f of all?.files || []) if (!open.has(f.name)) staff.set(f.name, await pack(f));
  const ready = (html) => html.replace('<head>', () => `<head><script>${GUARD}</script>`);
  const studentPage = stu && ready(stu.page((f) => '/app/' + f.name));
  return {
    open, staff,
    /** The small page, or null when the whole one has to be sent. */
    student: () => studentPage,
    staffPage: (classId) => (all ? ready(all.page((f) => (open.has(f.name) ? '/app/' : `/app/staff/${classId}/`) + f.name)) : null),
    /** The best brotli takes seconds, so it is made once in the background, one file at a time. Until then gzip is sent. */
    async squeeze() {
      for (const f of [...open.values(), ...staff.values()]) f.br ??= await brotli(f.raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: f.raw.length } });
    },
  };
}

/** Sends one of the files in the smallest form the browser takes. The caller has set who may keep it. */
export function sendFile(req, res, f) {
  const [body, how] = f.br && req.acceptsEncodings('br') ? [f.br, 'br'] : req.acceptsEncodings('gzip') ? [f.gz, 'gzip'] : [f.raw, null];
  res.vary('Accept-Encoding'); if (how) res.set('Content-Encoding', how);
  // W/: the same content, whichever way it is packed
  res.set({ ETag: `W/"${f.name}"`, 'Content-Type': f.kind === 'js' ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8', 'Cross-Origin-Resource-Policy': 'same-origin' }).send(body);
}
