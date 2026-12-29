// Runs login.html in Node with a very small stand-in for the browser: enough to draw one of its pages.
const fs = require("fs"), path = require("path"), vm = require("vm");
const HTML = fs.readFileSync(path.join(__dirname, "..", "login.html"), "utf8");
/** Opens a page such as "/privacy" or "/claim". api(path, body) gives the server's answers. Resolves with the card's HTML and text. */
async function openLogin(url, api = () => ({})) {
  const [pathname, hash = ""] = url.split("#"), made = {};
  const el = () => ({ style: {}, innerHTML: "", textContent: "", value: "", focus() {}, insertAdjacentHTML() {} });
  const document = { title: "", querySelector: (s) => (made[s] ??= el()), addEventListener() {} };
  const win = { document, location: { pathname, hash: hash && "#" + hash, href: url }, history: { replaceState() {} }, console,
    fetch: async (p, o) => { const j = api(p.replace("/api/c", ""), o && o.body ? JSON.parse(o.body) : null); return { ok: !!j, json: async () => j || { message: "Not found." } }; } };
  vm.createContext(win); vm.runInContext(/<script>([\s\S]*?)<\/script>/.exec(HTML)[1], win);
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
  const html = made["#card"].innerHTML;
  return { win, html, title: document.title, run: (s) => vm.runInContext(s, win), text: html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim() };
}
module.exports = { openLogin, HTML };
