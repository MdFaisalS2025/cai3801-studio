// What the sign-in pages and the privacy page say about stored data, compared with what the server stores.
const test = require("node:test"), assert = require("node:assert");
const { openLogin } = require("./login-page.js");
const JOIN = { className: "CAI 3801", term: "Spring 2027", instructor: "Dr. Ada Quinn", sections: ["001"], savePrompts: false };

test("the page behind a personal link explains how data is used, in words and not in code", async () => {
  for (const [url, api] of [["/claim#tok", (p) => (p === "/claim/info" ? { className: "CAI 3801", savePrompts: false } : null)], ["/join/ABC", (p) => (p === "/join/ABC" ? JOIN : null)]]) {
    const p = await openLogin(url, api);
    assert.match(p.text, /How your data is used/, url);
    assert.ok(!/=>|\$\{|undefined|\[object/.test(p.text), url + ": " + p.text);
  }
});
