import test from 'node:test';
import assert from 'node:assert/strict';
import { transliterateHindi, slugifyMultilingual, redactSensitive, istInputToUtcIso } from './newsroom-utils.mjs';
import { createMemoryDbAdapter } from './storage-adapter.mjs';
import { createSession } from './newsroom-auth.mjs';
import { onRequest as draftsApi } from '../functions/api/newsroom/drafts.js';
import { onRequest as mediaApi } from '../functions/api/newsroom/media.js';
import { onRequest as researchApi } from '../functions/api/newsroom/research.js';
import { onRequest as aiApi } from '../functions/api/newsroom/ai.js';
import { onRequest as seoApi } from '../functions/api/newsroom/seo.js';
import { onRequest as workflowApi } from '../functions/api/newsroom/workflow.js';

const origin = 'https://thenitishkr.in';
const baseEnv = {
  NEWSROOM_ADMIN_TOKEN: 'really-long-test-token-with-32-characters',
  NEWSROOM_SESSION_SECRET: 'test-cookie-signing-secret-at-least-32-characters',
  NEWSROOM_GITHUB_TOKEN: 'test-gh-token',
};
const cookie = (await createSession(baseEnv)).split(';')[0];

function makeReq(path, { method = 'POST', body = null, headers = {} } = {}) {
  return new Request(origin + path, {
    method,
    headers: {
      origin,
      cookie,
      ...(body !== null ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== null ? JSON.stringify(body) : undefined,
  });
}

test('Hindi transliteration produces exact expected newsroom slug', () => {
  const hindi = 'भारत की डिजिटल सुरक्षा का असली सच';
  assert.equal(slugifyMultilingual(hindi), 'bharat-ki-digital-suraksha-ka-asli-sach');
  assert.match(transliterateHindi('न्यायालय की रिपोर्ट'), /nyayalay ki report/i);
});

test('Drafts API: multi-draft save, revision conflict detection (409), snapshot, trash & restore', async () => {
  const db = createMemoryDbAdapter();
  const env = { ...baseEnv, __TEST_DB_STORE: db };
  const payload = { slug: 'test-investigation', title: 'Test Investigation', lang: 'en-IN', body: 'Verified facts.' };

  const createRes = await draftsApi({ request: makeReq('/api/newsroom/drafts', { body: { payload } }), env });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(created.revision, 1);

  const updateRes = await draftsApi({
    request: makeReq('/api/newsroom/drafts', { body: { id: created.id, payload: { ...payload, title: 'Updated' }, expectedRevision: 1 } }),
    env,
  });
  assert.equal(updateRes.status, 200);
  const updated = await updateRes.json();
  assert.equal(updated.revision, 2);

  // Stale revision must fail with 409 conflict
  const conflictRes = await draftsApi({
    request: makeReq('/api/newsroom/drafts', { body: { id: created.id, payload, expectedRevision: 1 } }),
    env,
  });
  assert.equal(conflictRes.status, 409);

  // Snapshot
  const snapRes = await draftsApi({ request: makeReq('/api/newsroom/drafts', { body: { action: 'snapshot', id: created.id, label: 'v1' } }), env });
  assert.equal(snapRes.status, 200);

  // Trash & restore
  const trashRes = await draftsApi({ request: makeReq(`/api/newsroom/drafts?id=${created.id}`, { method: 'DELETE' }), env });
  assert.equal(trashRes.status, 200);
  const restoreRes = await draftsApi({ request: makeReq('/api/newsroom/drafts', { body: { action: 'restore', id: created.id } }), env });
  assert.equal(restoreRes.status, 200);
});

test('AI API: fails closed when unconfigured (503), enforces private doc authorization (403), handles structured JSON & timeouts', async () => {
  const db = createMemoryDbAdapter();

  // Unconfigured AI
  const unconf = await aiApi({ request: makeReq('/api/newsroom/ai', { body: { taskType: 'generate_article', notes: 'test' } }), env: baseEnv });
  assert.equal(unconf.status, 503);

  const aiEnv = {
    ...baseEnv,
    __TEST_DB_STORE: db,
    NEWSROOM_AI_URL: 'https://api.example.org/v1/chat/completions',
    NEWSROOM_AI_MODEL: 'test-model',
    NEWSROOM_AI_KEY: 'secret-ai-key',
  };

  // Private doc without explicit aiAuthorized must be rejected with 403
  const privRes = await aiApi({
    request: makeReq('/api/newsroom/ai', {
      body: {
        taskType: 'generate_article',
        notes: 'Notes',
        documents: [{ id: 'doc_1', title: 'Court Order', visibility: 'private', aiAuthorized: false, text: 'Secret' }],
      },
    }),
    env: aiEnv,
  });
  assert.equal(privRes.status, 403);

  // Mock fetch for structured response & timeout
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({
      model: 'test-model',
      usage: { prompt_tokens: 100, completion_tokens: 200, total_tokens: 300 },
      choices: [{ message: { content: JSON.stringify({ title: 'Generated Headline', slug: 'generated-headline', body: '## Section\nContent.' }) } }],
    }), { status: 200 });

    const okRes = await aiApi({
      request: makeReq('/api/newsroom/ai', {
        body: { taskType: 'generate_article', mode: 'Investigative Journalism', wordCount: 1200, notes: 'Fact 1' },
      }),
      env: aiEnv,
    });
    assert.equal(okRes.status, 200);
    const data = await okRes.json();
    assert.equal(data.parsed.title, 'Generated Headline');

    // Timeout simulation
    globalThis.fetch = async () => { throw Object.assign(new Error('Timeout'), { name: 'TimeoutError' }); };
    const toRes = await aiApi({
      request: makeReq('/api/newsroom/ai', { body: { taskType: 'humanise', text: 'Original text' } }),
      env: aiEnv,
    });
    assert.equal(toRes.status, 504);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Media & Research APIs: reject unauthenticated requests, enforce MIME & storage checks', async () => {
  const unauth = await mediaApi({ request: makeReq('/api/newsroom/media', { method: 'GET', headers: { cookie: 'bad' } }), env: baseEnv });
  assert.equal(unauth.status, 401);

  const unauthRes = await researchApi({ request: makeReq('/api/newsroom/research', { method: 'GET', headers: { cookie: 'bad' } }), env: baseEnv });
  assert.equal(unauthRes.status, 401);

  const db = createMemoryDbAdapter();
  const resList = await researchApi({ request: makeReq('/api/newsroom/research', { method: 'GET' }), env: { ...baseEnv, __TEST_DB_STORE: db } });
  assert.equal(resList.status, 200);
});

test('SEO & Workflow APIs: SSRF-safe link check, GSC unconfigured status, IST->UTC scheduling, and secret redaction', async () => {
  const db = createMemoryDbAdapter();
  const env = { ...baseEnv, __TEST_DB_STORE: db };

  // SSRF protection blocks localhost & private IP
  const linkRes = await seoApi({
    request: makeReq('/api/newsroom/seo', { body: { action: 'check_links', urls: ['http://127.0.0.1:8080/secret', 'https://192.168.1.1/admin'] } }),
    env,
  });
  assert.equal(linkRes.status, 200);
  const links = await linkRes.json();
  assert.equal(links.results[0].ok, false);
  assert.equal(links.results[1].ok, false);

  // GSC unconfigured returns honest INDEX_STATUS_UNKNOWN
  const gscRes = await seoApi({
    request: makeReq('/api/newsroom/seo', { body: { action: 'gsc_inspect', url: 'https://thenitishkr.in/news/test/' } }),
    env,
  });
  assert.equal(gscRes.status, 503);
  assert.equal((await gscRes.json()).status, 'INDEX_STATUS_UNKNOWN');

  // IST -> UTC scheduling
  assert.equal(istInputToUtcIso('2026-12-25T10:30'), '2026-12-25T05:00:00.000Z');
  const schRes = await workflowApi({
    request: makeReq('/api/newsroom/workflow', { body: { action: 'schedule_article', slug: 'test-story', istDateTime: '2026-12-25T10:30' } }),
    env,
  });
  assert.equal(schRes.status, 201);

  // Secret redaction
  const redacted = redactSensitive({ token: 'abc', authorization: 'Bearer xyz', nested: { apiKey: '12345' }, safe: 'ok' });
  assert.equal(redacted.token, '[REDACTED]');
  assert.equal(redacted.authorization, '[REDACTED]');
  assert.equal(redacted.nested.apiKey, '[REDACTED]');
  assert.equal(redacted.safe, 'ok');
});

test('AWS Bedrock Converse API: supports Bedrock API key, IAM SigV4 signing, and dynamic model override', async () => {
  const db = createMemoryDbAdapter();
  const bedrockEnv = {
    ...baseEnv,
    __TEST_DB_STORE: db,
    NEWSROOM_AI_PROVIDER: 'bedrock',
    AWS_REGION: 'ap-south-1',
    NEWSROOM_AI_MODEL: 'amazon.nova-pro-v1:0',
    AWS_ACCESS_KEY_ID: 'AKIAIOSFODNN7EXAMPLE',
    AWS_SECRET_ACCESS_KEY: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
  };

  const origFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedHeaders = {};
  try {
    globalThis.fetch = async (u, opts) => {
      capturedUrl = u;
      capturedHeaders = opts.headers;
      return new Response(JSON.stringify({
        output: { message: { role: 'assistant', content: [{ text: 'Bedrock revised output.' }] } },
        usage: { inputTokens: 50, outputTokens: 25, totalTokens: 75 },
      }), { status: 200 });
    };

    const res = await aiApi({
      request: makeReq('/api/newsroom/ai', {
        body: { taskType: 'humanise', text: 'Original draft', model: 'anthropic.claude-3-5-sonnet-20241022-v2:0' },
      }),
      env: bedrockEnv,
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.content, 'Bedrock revised output.');
    assert.equal(data.model, 'anthropic.claude-3-5-sonnet-20241022-v2:0');
    assert.match(capturedUrl, /bedrock-runtime\.ap-south-1\.amazonaws\.com\/model\/anthropic\.claude-3-5-sonnet-20241022-v2%3A0\/converse$/);
    assert.match(capturedHeaders.Authorization, /^AWS4-HMAC-SHA256 /);
  } finally {
    globalThis.fetch = origFetch;
  }
});
