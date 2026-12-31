const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'studio-ai.js'), 'utf8');
function studio(fetch) {
  const storage = () => {
    const items = new Map();
    return { getItem: key => items.get(key), setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key) };
  };
  const context = vm.createContext({
    fetch, URL, AbortSignal, window: { CAI_BOOT: { user: { id: 'student-1' } } },
    sessionStorage: storage(), localStorage: storage(),
  });
  vm.runInContext(source, context);
  vm.runInContext('setKeyNotice(true)', context); // the person has accepted the note about using their own key
  return vm.runInContext('({ cleanEndpoint, cleanModel, listModels, byokChat, detectAI, setEndpoint, setModelPref, setProvider, AI })', context);
}

const json = (data, status = 200) => new Response(JSON.stringify(data), { status });

test('Gemini and Anthropic discovery follows provider cursors and retains new model names', async () => {
  const ai = studio(async url => {
    if (url.hostname === 'generativelanguage.googleapis.com') {
      const names = url.searchParams.has('pageToken') ? ['gemma-custom'] : ['gemini-first'];
      return json({ models: names.map(name => ({ name: 'models/' + name, supportedGenerationMethods: ['generateContent'] })),
        nextPageToken: url.searchParams.has('pageToken') ? undefined : 'next' });
    }
    return url.searchParams.has('after_id')
      ? json({ data: [{ id: 'new-claude-alias' }], has_more: false })
      : json({ data: [{ id: 'claude-first' }], has_more: true, last_id: 'claude-first' });
  });
  assert.deepEqual(Array.from(await ai.listModels('gemini', 'test-key')), ['gemini-first', 'gemma-custom']);
  assert.deepEqual(Array.from(await ai.listModels('anthropic', 'test-key')), ['claude-first', 'new-claude-alias']);
});

test('custom model selection works without discovery or an API key and survives reconnect', async () => {
  const ai = studio(async (url, options) => {
    assert.equal(url, 'http://localhost:11434/v1/chat/completions');
    assert.equal(options.headers.authorization, undefined);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.equal(JSON.parse(options.body).model, 'local/team-model:experimental');
    return json({ choices: [{ message: { content: 'ready' } }] });
  });
  ai.setProvider('custom');
  ai.setEndpoint(ai.cleanEndpoint('http://localhost:11434/v1/'));
  ai.setModelPref('local/team-model:experimental', 'custom');
  await ai.detectAI();
  assert.equal(ai.AI.model, 'local/team-model:experimental');
  assert.equal((await ai.byokChat('hello')).text, 'ready');
});

test('an unlisted model keeps the same ID when optional JSON parameters are rejected', async () => {
  let requests = 0;
  const ai = studio(async (url, options) => {
    assert.equal(url, 'https://models.example.test/v1/chat/completions');
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'team/preview');
    assert.equal(options.headers.authorization, 'Bearer synthetic-key');
    if (++requests === 1) return json({ error: { message: 'Unsupported response_format' } }, 422);
    assert.equal(body.temperature, undefined);
    assert.equal(body.response_format, undefined);
    assert.match(body.messages.at(-1).content, /JSON/);
    return json({ choices: [{ message: { content: '{"ok":true}' } }] });
  });
  const result = await ai.byokChat('hello', { json: true }, {
    provider: 'custom', key: 'synthetic-key', model: 'team/preview', base: 'https://models.example.test/v1',
  });
  assert.equal(requests, 2);
  assert.equal(result.text, '{"ok":true}');
});

test('custom base URLs require HTTPS or a loopback HTTP address and contain no credentials', () => {
  const ai = studio(() => {});
  assert.equal(ai.cleanEndpoint('https://models.example.test/v1/'), 'https://models.example.test/v1');
  assert.equal(ai.cleanModel('gemini', ' models/gemini-alias '), 'gemini-alias');
  for (const url of ['http://example.test/v1', 'https://user:secret@example.test/v1', 'https://example.test/v1?key=x', 'https://example.test/v1/chat/completions']) {
    assert.throws(() => ai.cleanEndpoint(url));
  }
});
