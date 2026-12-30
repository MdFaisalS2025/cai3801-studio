// Runs the built Studio page in Node with a small stand-in for the browser, so tests can draw every page,
// click, type and check where focus went. No packages needed. Used by studio-page.test.js.
const fs = require("fs"), path = require("path"), vm = require("vm");
const STUDIO = fs.readFileSync(path.join(__dirname, "..", "studio.html"), "utf8");
const VOID = new Set("area,base,br,col,hr,img,input,link,meta,source,track,wbr".split(","));
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: "\u00a0" };
const unesc = (s) => s.replace(/&(#\d+|\w+);/g, (m, e) => (e[0] === "#" ? String.fromCodePoint(+e.slice(1)) : ENT[e] || m));
const escT = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const camel = (k) => k.replace(/-([a-z])/g, (m, c) => c.toUpperCase()), kebab = (k) => k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());

class Ev { constructor(type, o) { Object.assign(this, { type, bubbles: true, key: "", defaultPrevented: false, _stop: 0 }, o || {}); } preventDefault() { this.defaultPrevented = true; } stopPropagation() { this._stop = Math.max(this._stop, 1); } stopImmediatePropagation() { this._stop = 2; } }
class Target {
  addEventListener(t, f, o) { (this._l = this._l || []).push({ t, f, cap: o === true || !!(o && o.capture), once: !!(o && o.once) }); }
  removeEventListener(t, f) { this._l = (this._l || []).filter((x) => x.t !== t || x.f !== f); }
  _run(e, cap) { for (const x of [...(this._l || [])]) { if (x.t !== e.type || (cap != null && x.cap !== cap)) continue; if (x.once) this.removeEventListener(x.t, x.f); x.f.call(this, e); if (e._stop === 2) return; } if (cap !== true && typeof this["on" + e.type] === "function") this["on" + e.type](e); }
}
class Text { constructor(s) { this.data = s; this.parentNode = null; } get textContent() { return this.data; } get outerHTML() { return escT(this.data); } }
class El extends Target {
  constructor(doc, tag) { super(); this.ownerDocument = doc; this.localName = tag; this.tagName = tag.toUpperCase(); this.attrs = {}; this.childNodes = []; this.parentNode = null; this._style = {}; this.scrollTop = 0; this.scrollLeft = 0; this.offsetParent = {}; this.clientWidth = 100; this.scrollWidth = 100;
    this.style = new Proxy(this._style, { get: (t, k) => t[k] ?? "" });
    this.dataset = new Proxy({}, { get: (t, k) => (typeof k === "string" ? this.attrs["data-" + kebab(k)] : undefined), set: (t, k, v) => { this.attrs["data-" + kebab(k)] = String(v); return true; }, has: (t, k) => "data-" + kebab(k) in this.attrs, deleteProperty: (t, k) => { delete this.attrs["data-" + kebab(k)]; return true; }, ownKeys: () => Object.keys(this.attrs).filter((k) => k.startsWith("data-")).map((k) => camel(k.slice(5))), getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }); }
  get content() { return this; }
  get id() { return this.attrs.id || ""; } set id(v) { this.attrs.id = v; }
  get className() { return this.attrs.class || ""; } set className(v) { this.attrs.class = v; }
  get classList() { const el = this, get = () => el.className.split(/\s+/).filter(Boolean), put = (a) => { el.className = [...new Set(a)].join(" "); }; return { contains: (c) => get().includes(c), add: (...c) => put([...get(), ...c]), remove: (...c) => put(get().filter((x) => !c.includes(x))), toggle: (c, f) => { const on = f === undefined ? !get().includes(c) : !!f; put(on ? [...get(), c] : get().filter((x) => x !== c)); return on; } }; }
  get type() { return this.attrs.type || (this.localName === "button" ? "submit" : this.localName === "input" ? "text" : ""); } set type(v) { this.attrs.type = v; }
  get children() { return this.childNodes.filter((n) => n instanceof El); }
  get firstElementChild() { return this.children[0] || null; }
  get parentElement() { return this.parentNode instanceof El ? this.parentNode : null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === this.ownerDocument.documentElement; }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(""); } set textContent(v) { this._clear(); this._add([new Text(String(v))]); }
  get innerText() { return this.textContent; }
  get innerHTML() { return this.childNodes.map((n) => n.outerHTML).join(""); } set innerHTML(h) { this._clear(); this._add(parse(this.ownerDocument, String(h))); }
  get outerHTML() { const a = Object.entries(this.attrs).map(([k, v]) => ` ${k}="${escT(v).replace(/"/g, "&quot;")}"`).join(""); return `<${this.localName}${a}>` + (VOID.has(this.localName) ? "" : this.innerHTML + `</${this.localName}>`); }
  set outerHTML(h) { this.replaceWith(...parse(this.ownerDocument, h)); }
  _clear() { const a = this.ownerDocument.activeElement; if (a !== this && this.contains(a)) this.ownerDocument.activeElement = this.ownerDocument.body; this.childNodes.forEach((n) => { n.parentNode = null; }); this.childNodes = []; }
  _add(ns, at) { ns = ns.map((n) => (typeof n === "string" ? new Text(n) : n)); ns.forEach((n) => { if (n.parentNode) n.remove(); n.parentNode = this; }); this.childNodes.splice(at === undefined ? this.childNodes.length : at, 0, ...ns); }
  append(...n) { this._add(n); } prepend(...n) { this._add(n, 0); } appendChild(n) { this._add([n]); return n; } replaceChildren(...n) { this._clear(); this._add(n); }
  _idx() { return this.parentNode.childNodes.indexOf(this); }
  after(...n) { this.parentNode._add(n, this._idx() + 1); } before(...n) { this.parentNode._add(n, this._idx()); }
  remove() { const p = this.parentNode; if (!p) return; const d = this.ownerDocument; if (this.contains(d.activeElement)) d.activeElement = d.body; p.childNodes.splice(this._idx(), 1); this.parentNode = null; }
  replaceWith(...n) { const p = this.parentNode, i = this._idx(); this.remove(); p._add(n, i); }
  insertAdjacentHTML(w, h) { this._adj(w, parse(this.ownerDocument, h)); } insertAdjacentElement(w, e) { this._adj(w, [e]); }
  _adj(w, n) { w = w.toLowerCase(); if (w === "beforeend") this._add(n); else if (w === "afterbegin") this._add(n, 0); else if (w === "afterend") this.after(...n); else this.before(...n); }
  contains(n) { while (n) { if (n === this) return true; n = n.parentNode; } return false; }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; } setAttribute(k, v) { this.attrs[k] = String(v); } removeAttribute(k) { delete this.attrs[k]; } hasAttribute(k) { return k in this.attrs; }
  get disabled() { return "disabled" in this.attrs; } set disabled(v) { this._flag("disabled", v); }
  get hidden() { return "hidden" in this.attrs; } set hidden(v) { this._flag("hidden", v); }
  get open() { return "open" in this.attrs; } set open(v) { this._flag("open", v); }
  _flag(k, v) { if (v) this.attrs[k] = ""; else delete this.attrs[k]; }
  get checked() { return this._checked ?? "checked" in this.attrs; } set checked(v) { this._checked = !!v; if (v && this.type === "radio") this.ownerDocument.querySelectorAll(`input[name="${this.attrs.name}"]`).forEach((x) => { if (x !== this) x._checked = false; }); }
  get value() { if (this._value !== undefined) return this._value; if (this.localName === "textarea") return this.textContent; if (this.localName === "select") { const o = this.querySelectorAll("option"), s = o.find((x) => x.hasAttribute("selected")) || o[0]; return s ? s.value : ""; } if (this.localName === "option") return this.attrs.value ?? this.textContent; return this.attrs.value ?? (this.type === "radio" || this.type === "checkbox" ? "on" : ""); }
  set value(v) { this._value = String(v); }
  get min() { return this.attrs.min || ""; } get max() { return this.attrs.max || ""; } get name() { return this.attrs.name || ""; } set tabIndex(v) { this.attrs.tabindex = String(v); }
  matches(s) { return matches(this, s); }
  closest(s) { let n = this; while (n instanceof El) { if (n.matches(s)) return n; n = n.parentNode; } return null; }
  querySelectorAll(s) { const out = []; (function walk(n) { for (const c of n.children) { if (matches(c, s)) out.push(c); walk(c); } })(this); return out; }
  querySelector(s) { return this.querySelectorAll(s)[0] || null; }
  focus() { if (!this.isConnected || this.disabled) return; const d = this.ownerDocument; if (d.activeElement === this) return; d.activeElement = this; }
  blur() { if (this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = this.ownerDocument.body; }
  setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; } select() {}
  scrollIntoView() {} animate() { return {}; } attachShadow() { const r = new El(this.ownerDocument, "shadow"); r.parentNode = null; return r; }
  showModal() { this.open = true; } show() { this.open = true; } close() { if (this.open) { this.open = false; this.dispatchEvent(new Ev("close", { bubbles: false })); } }
  getContext() { return null; } getBoundingClientRect() { return { top: 0, left: 0, width: 0, height: 0 }; }
  click() { if (this.disabled) return; const t = this.type; if (this.localName === "input" && t === "checkbox") this.checked = !this.checked; else if (this.localName === "input" && t === "radio") this.checked = true; this.dispatchEvent(new Ev("click")); if (this.localName === "input" && (t === "checkbox" || t === "radio")) this.dispatchEvent(new Ev("change")); }
  dispatchEvent(e) { e.target = this; const p = []; let n = this; while (n) { p.push(n); n = n.parentNode; } if (this.isConnected) p.push(this.ownerDocument, this.ownerDocument.defaultView);
    for (let i = p.length - 1; i > 0; i--) { p[i]._run(e, true); if (e._stop) return !e.defaultPrevented; }
    p[0]._run(e, null); if (e._stop || !e.bubbles) return !e.defaultPrevented; for (let i = 1; i < p.length; i++) { p[i]._run(e, false); if (e._stop) break; } return !e.defaultPrevented; }
}
function parse(doc, h) { const root = new El(doc, "x"), st = [root]; let i = 0;
  const text = (s) => { if (s) st[st.length - 1]._add([new Text(unesc(s))]); };
  while (i < h.length) { const lt = h.indexOf("<", i); if (lt < 0) { text(h.slice(i)); break; } text(h.slice(i, lt)); i = lt;
    if (h.startsWith("<!--", i)) { const e = h.indexOf("-->", i); i = e < 0 ? h.length : e + 3; continue; }
    const name = /^<(\/?)([a-zA-Z][\w-]*)/.exec(h.slice(i, i + 40)); if (!name) { text("<"); i++; continue; }
    let j = i + name[0].length, q = ""; for (; j < h.length; j++) { const c = h[j]; if (q) { if (c === q) q = ""; } else if (c === '"' || c === "'") q = c; else if (c === ">") break; }
    const inner = h.slice(i + name[0].length, j), tag = name[2].toLowerCase(); i = j + 1;
    if (name[1]) { const k = st.map((x) => x.localName).lastIndexOf(tag); if (k > 0) st.length = k; continue; }
    const el = new El(doc, tag); for (const a of inner.matchAll(/([^\s=\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) if (!(a[1] in el.attrs)) el.attrs[a[1]] = unesc(a[2] ?? a[3] ?? a[4] ?? "");
    st[st.length - 1]._add([el]); if (VOID.has(tag) || /\/\s*$/.test(inner)) continue;
    if (/^(textarea|style|script|title)$/.test(tag)) { const e = h.indexOf("</" + tag, i); el._add([new Text(unesc(h.slice(i, e)))]); i = h.indexOf(">", e) + 1; } else st.push(el); }
  const out = root.childNodes; out.forEach((n) => { n.parentNode = null; }); root.childNodes = []; return out; }
const cache = new Map();
function compile(sel) { if (cache.has(sel)) return cache.get(sel); const parts = []; let depth = 0, cur = ""; for (const c of sel) { if ("([".includes(c)) depth++; if (")]".includes(c)) depth--; if (c === "," && !depth) { parts.push(cur); cur = ""; } else cur += c; } parts.push(cur);
  const out = parts.map((p) => { const seq = []; let comb = " "; const re = /\s*([>+~])\s*|\s+|((?:[\w*-]+)?(?:[#.][\w-]+|\[[^\]]*\]|:[\w-]+(?:\((?:[^()]|\([^()]*\))*\))?)*)/gy; const s = p.trim(); re.lastIndex = 0; let m; while (re.lastIndex < s.length && (m = re.exec(s))) { if (m[1]) comb = m[1]; else if (m[2]) { seq.push({ comb, s: m[2] }); comb = " "; } else if (!m[0]) throw new Error("selector " + sel); } return seq; }); cache.set(sel, out); return out; }
function simple(el, s) { const tag = /^[\w*-]+/.exec(s); if (tag && tag[0] !== "*" && tag[0].toLowerCase() !== el.localName) return false; const re = /#([\w-]+)|\.([\w-]+)|\[([^\]=~^$*|]+)(?:([~^$*|]?=)"?((?:[^"\]\\]|\\.)*)"?)?\]|:([\w-]+)(?:\(((?:[^()]|\([^()]*\))*)\))?/g; re.lastIndex = tag ? tag[0].length : 0; let m;
  while ((m = re.exec(s))) { if (m[1] && el.id !== m[1]) return false; if (m[2] && !el.classList.contains(m[2])) return false;
    if (m[3]) { const v = el.attrs[m[3].trim()]; if (v === undefined) return false; const w = m[5] === undefined ? undefined : m[5].replace(/\\(.)/g, "$1"); if (m[4] === "=" && v !== w) return false; if (m[4] === "^=" && !v.startsWith(w)) return false; if (m[4] === "$=" && !v.endsWith(w)) return false; if (m[4] === "*=" && !v.includes(w)) return false; }
    if (m[6]) { if (m[6] === "not") { if (matches(el, m[7])) return false; } else if (m[6] === "checked") { if (!el.checked) return false; } else if (m[6] === "focus") { if (el.ownerDocument.activeElement !== el) return false; } else if (m[6] === "disabled") { if (!el.disabled) return false; } else if (m[6] === "first-child") { if (el.parentNode.children[0] !== el) return false; } else throw new Error("pseudo " + s); } }
  return true; }
function matches(el, sel) { return compile(sel).some((seq) => { const go = (n, i) => { if (!(n instanceof El) || !simple(n, seq[i].s)) return false; if (!i) return true; if (seq[i].comb === ">") return go(n.parentNode, i - 1); if (seq[i].comb === "+") { const k = n.parentNode.children; return go(k[k.indexOf(n) - 1], i - 1); } for (let p = n.parentNode; p; p = p.parentNode) if (go(p, i - 1)) return true; return false; }; return go(el, seq.length - 1); }); }

/* open({boot, persona, state, api, html}) draws the page. full: storage keys (a pattern) this browser has no room for. html: the page as a server sent it, instead of studio.html. boot makes it a real class; api(method, path, body) answers the server. */
function open(o) { o = o || {}; const timers = [], HTML = o.html || STUDIO; let tid = 0;
  const store = (d) => { const s = Object.assign({}, d), hide = (k, f) => Object.defineProperty(s, k, { value: f }); hide("getItem", (k) => (Object.hasOwn(s, k) ? s[k] : null)); hide("setItem", (k, v) => { if (o.full && o.full.test(k)) throw new Error("QuotaExceededError"); s[k] = String(v); }); hide("removeItem", (k) => { delete s[k]; }); return s; };
  const doc = new Target(); doc.documentElement = new El(doc, "html"); doc.head = new El(doc, "head"); doc.body = new El(doc, "body"); doc.documentElement._add([doc.head, doc.body]); doc.activeElement = doc.body; doc.visibilityState = "visible"; doc.title = ""; doc.cookie = "";
  doc.createElement = (t) => new El(doc, t.toLowerCase()); doc.getElementById = (id) => doc.documentElement.querySelectorAll("*").find((e) => e.id === id) || null; doc.querySelector = (s) => doc.documentElement.querySelector(s); doc.querySelectorAll = (s) => doc.documentElement.querySelectorAll(s); doc.dispatchEvent = (e) => doc._run(e, null);
  const win = new Target(), calls = [], fetched = [], heads = []; doc.defaultView = win; const loc = { hash: "", hostname: o.host || "studio.example.edu", origin: "https://studio.example.edu", href: "https://studio.example.edu/", reload() {}, search: "" }, hist = [""]; let at = 0;
  Object.assign(win, { document: doc, location: loc, localStorage: store(o.local), sessionStorage: store(), console: { log() {}, warn() {}, error() {}, info() {} }, navigator: { userAgent: "test" }, matchMedia: () => ({ matches: true, addEventListener() {} }), innerWidth: 1280, innerHeight: 800, scrollX: 0, scrollY: 0, scrollTo: (x, y) => { win.scrollY = typeof x === "object" ? x.top : y; },
    history: { state: null, pushState: (s, t, h) => { hist.length = at + 1; hist.push(h); at++; loc.hash = h; }, replaceState: (s, t, h) => { hist[at] = h; loc.hash = h; }, back: () => { if (!at) return; at--; loc.hash = hist[at]; win._run(new Ev("popstate"), null); } },
    setTimeout: (f, ms) => { timers.push({ id: ++tid, f, ms: ms || 0 }); return tid; }, clearTimeout: (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); }, setInterval: () => ++tid, clearInterval() {}, requestAnimationFrame: (f) => win.setTimeout(f, 0),
    fetch: async (u, x) => { fetched.push(String(u)); if (!o.boot) throw new Error("offline"); const m = (x && x.method) || "GET", p = String(u).replace(/^\/api\/c/, ""), b = x && x.body ? JSON.parse(x.body) : undefined; calls.push([m, p, b]); heads.push((x && x.headers) || {}); const r = o.api ? await o.api(m, p, b) : undefined; if (r && r.status && r.body) return { ok: false, status: r.status, json: async () => r.body }; const st = r === undefined ? 500 : (r && r.$status) || 200; return { ok: st < 400, status: st, json: async () => (r === undefined ? { message: "failed" } : JSON.parse(JSON.stringify(r))) }; },
    Event: Ev, CSS: { escape: (s) => s }, TextEncoder, TextDecoder, URL, URLSearchParams, AbortController, structuredClone, Option: function (t, v) { const e = doc.createElement("option"); e.textContent = t; e.value = v; return e; }, HTMLElement: El, confirm: () => { throw new Error("native confirm"); }, prompt: () => { throw new Error("native prompt"); }, alert: () => { throw new Error("native alert"); } });
  win.dispatchEvent = (e) => win._run(e, null);  win.addEventListener = win.addEventListener.bind(win); win.removeEventListener = win.removeEventListener.bind(win);
  win.window = win; win.self = win; win.parent = win; win.top = win; if (o.boot) win.CAI_BOOT = JSON.parse(JSON.stringify(o.boot));
  if (o.state || o.persona) win.localStorage.setItem("studio-v1", JSON.stringify(Object.assign({ persona: o.persona || "student", view: { ta: "tahome", faculty: "fhome" }[o.persona] || "home", order: "2027", seeded: true }, o.state || {})));
  const cut = HTML.indexOf("<script>"); doc.body.innerHTML = HTML.slice(HTML.indexOf("</style>") + 8, cut); if (o.hash) loc.hash = hist[0] = o.hash;
  vm.createContext(win); for (const m of HTML.slice(cut).matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(m[1], win);
  const page = { win, doc, calls, fetched, heads, run: (s) => vm.runInContext(s, win), $: (s) => doc.querySelector(s), $$: (s) => doc.querySelectorAll(s), text: () => doc.getElementById("view").textContent, html: () => doc.getElementById("view").innerHTML,
    settle: async (ms) => { for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r)); for (let k = 0; k < 40; k++) { const due = timers.filter((t) => t.ms <= (ms ?? 800)); if (!due.length) break; due.forEach((t) => { const i = timers.indexOf(t); if (i >= 0) { timers.splice(i, 1); t.f(); } }); for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r)); } },
    click: (s) => { const e = typeof s === "string" ? doc.querySelector(s) : s; if (!e) throw new Error("nothing to click: " + s); e.focus(); e.click(); return e; }, type: (s, v) => { const e = doc.querySelector(s); if (!e) throw new Error("no field: " + s); e.focus(); e.value = v; e.selectionStart = e.selectionEnd = v.length; e.dispatchEvent(new Ev("input")); return e; }, key: (k, x) => (doc.activeElement || doc.body).dispatchEvent(new Ev("keydown", Object.assign({ key: k }, x || {}))), fire: (t) => win._run(new Ev(t), null) };
  return page; }
/* a small fictional class */
function boot(role, x) { return Object.assign({ user: { id: "u1", name: role === "student" ? "Riley Morgan" : role === "ta" ? "Jamie Fox" : "Ada Quinn", email: "u1@example.edu", role, section: "001", sections: ["001"] }, class: { name: "CAI 3801", term: "Spring 2027", now: 12, termStart: "2027-01-11", sections: ["001"], joinCode: "ABC123", joinOpen: true, instructor: "Dr. Ada Quinn", dues: {}, acts: {}, features: {} }, state: {}, revs: {}, grades: [], snapshot: role === "student" ? undefined : snapshot() }, x || {}); }
function snapshot() { return { class: { name: "CAI 3801", term: "Spring 2027", now: 12, termStart: "2027-01-11", sections: ["001"], joinCode: "ABC123", joinOpen: true, dues: {}, acts: {} }, students: [{ id: "s1", name: "Riley Morgan", email: "riley@example.edu", section: "001", weeks: [4, 4, 3, 2, 4, 4, 1, 0, 2, 4, 3, 1], lastActive: 1, tutorQ: 2, quiz: {}, createdAt: "2027-01-12T00:00:00Z", lastSeen: null }], staff: [{ id: "u1", name: "Jamie Fox", role: "ta", email: "u1@example.edu", sections: ["001"] }], prompts: [], resets: [], reports: [], waiting: [], appeals: [], calib: [], rubrics: {}, subStats: { todo: 1, faculty: 0, released: 0, appeals: 0 } }; }
module.exports = { open, boot, snapshot, Ev };
