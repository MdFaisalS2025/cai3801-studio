// The two Vertex adapters against a fake server on this machine: what they send, and what they do with cancels, limits,
// token counts, refusals, empty replies and errors. No test here reaches Google.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createProvider } from '../llm/index.js';

let server, base, reply, seen;
before(async () => {
  server = http.createServer((req, res) => {
    let body = ''; req.on('data', (d) => { body += d; }); req.on('end', () => {
      const r = { url: req.url, auth: req.headers.authorization, body: JSON.parse(body), left: false };
      res.on('close', () => { if (!res.writableFinished) r.left = true; });
      seen.push(r); const a = reply(r); if (!a) return; // no answer: the call hangs
      res.writeHead(a.status || 200, { 'content-type': 'application/json' }); res.end(JSON.stringify(a.body));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); });

const env = { GOOGLE_CLOUD_PROJECT: 'fictional-project', VERTEX_CLAUDE_MODEL: 'claude-test', GEMINI_MODEL: 'gemini-test' };
const ADAPTERS = {
  'vertex-gemini': {
    make: () => createProvider('vertex-gemini', env, { httpOptions: { baseUrl: base }, googleAuthOptions: { authClient: { getRequestHeaders: async () => new Headers({ authorization: 'Bearer fake' }) } } }),
    url: /\/projects\/fictional-project\/locations\/us-central1\/publishers\/google\/models\/gemini-test:generateContent$/,
    ok: (text, usage = { totalTokenCount: 42 }, more = {}) => ({ body: { candidates: [{ content: { role: 'model', parts: text ? [{ text }] : [] }, finishReason: 'STOP', ...more }], ...(usage ? { usageMetadata: usage } : {}) } }),
    cap: (b) => b.generationConfig.maxOutputTokens, sys: (b) => b.systemInstruction.parts[0].text, asked: (b) => b.contents.map((c) => c.role + ':' + c.parts[0].text),
    refusals: [{ body: { promptFeedback: { blockReason: 'SAFETY' }, usageMetadata: { totalTokenCount: 9 } } }, { body: { candidates: [{ content: { parts: [{ text: 'half an ans' }] }, finishReason: 'SAFETY' }], usageMetadata: { totalTokenCount: 9 } } }],
    cut: { finishReason: 'MAX_TOKENS' }, roles: ['user:one', 'model:two', 'user:three'],
  },
  'vertex-claude': {
    make: () => createProvider('vertex-claude', env, { baseUrl: base, getAccessToken: async () => 'fake' }),
    url: /\/projects\/fictional-project\/locations\/us-east5\/publishers\/anthropic\/models\/claude-test:rawPredict$/,
    ok: (text, usage = { input_tokens: 40, output_tokens: 2 }, more = {}) => ({ body: { content: text ? [{ type: 'text', text }] : [], stop_reason: 'end_turn', ...more, ...(usage ? { usage } : {}) } }),
    cap: (b) => b.max_tokens, sys: (b) => b.system, asked: (b) => b.messages.map((c) => c.role + ':' + c.content),
    refusals: [{ body: { content: [{ type: 'text', text: 'half an ans' }], stop_reason: 'refusal', usage: { input_tokens: 8, output_tokens: 1 } } }],
    cut: { stop_reason: 'max_tokens' }, roles: ['user:one', 'assistant:two', 'user:three'],
  },
};
const ask = (more = {}) => ({ system: 'Rules.', messages: [{ role: 'user', content: 'one' }, { role: 'assistant', content: 'two' }, { role: 'user', content: 'three' }], maxTokens: 77, ...more });

for (const [id, A] of Object.entries(ADAPTERS)) {
  const start = (r) => { seen = []; reply = typeof r === 'function' ? r : () => r; return A.make(); };
  test(`${id}: sends the rules, the turns, the reply limit and the token to the right address`, async () => {
    const out = await (await start(A.ok('Hello.'))).complete(ask());
    assert.equal(out.text, 'Hello.'); assert.equal(out.tokens, 42); assert.equal(out.refused, false); assert.equal(seen.length, 1);
    const r = seen[0]; assert.match(r.url, A.url); assert.equal(r.auth, 'Bearer fake'); assert.equal(A.cap(r.body), 77); assert.equal(A.sys(r.body), 'Rules.'); assert.deepEqual(A.asked(r.body), A.roles);
  });
  test(`${id}: a reply cut off by the limit is passed on, and cut-off JSON is not used`, async () => {
    const llm = await start(A.ok('{"a": 1, "b": "un', undefined, A.cut)); assert.equal((await llm.complete(ask())).text, '{"a": 1, "b": "un'); assert.equal((await llm.complete(ask({ json: true }))).json, null);
  });
  test(`${id}: no token count is reported as no count, never as 0`, async () => {
    assert.equal((await (await start(A.ok('Hi.', null))).complete(ask())).tokens, undefined);
  });
  test(`${id}: a refusal is marked, and nothing it wrote is passed on`, async () => {
    for (const r of A.refusals) { const out = await (await start(r)).complete(ask({ json: true })); assert.equal(out.refused, true); assert.equal(out.text, ''); assert.equal(out.json, null); assert.equal(out.tokens, 9); }
  });
  test(`${id}: an empty reply is empty text, not an error`, async () => {
    const out = await (await start(A.ok(''))).complete(ask({ json: true })); assert.deepEqual([out.text, out.json, out.refused], ['', null, false]);
  });
  test(`${id}: 429 and 500 give the status, no provider text, and no hidden retry`, async () => {
    for (const status of [429, 500]) {
      const llm = await start({ status, body: { error: { code: status, message: 'your prompt was SECRETWORD', status: 'X' } } });
      await assert.rejects(llm.complete(ask()), (e) => e.status === status && !/SECRETWORD/.test(e.message + e.stack + JSON.stringify(e)) && !e.cause); assert.equal(seen.length, 1, String(status));
    }
  });
  test(`${id}: a cancel ends the call and closes the connection`, async () => {
    const llm = await start(() => null), stop = new AbortController(), p = llm.complete(ask({ signal: stop.signal })); p.catch(() => {});
    for (let i = 0; i < 200 && !seen.length; i++) await new Promise((r) => setTimeout(r, 10));
    assert.equal(seen.length, 1); stop.abort(new Error('left')); await assert.rejects(p);
    for (let i = 0; i < 200 && !seen[0].left; i++) await new Promise((r) => setTimeout(r, 10)); assert.ok(seen[0].left, 'the server sees the connection close');
  });
}
