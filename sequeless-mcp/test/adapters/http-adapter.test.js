import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHttpAdapter, TransportError } from '../../src/adapters/http/http-adapter.js';

const MAX = 262144;

/**
 * Starts a local server on 127.0.0.1 with an ephemeral port (A6).
 * @param {http.RequestListener} handler
 */
function listen(handler) {
  const server = http.createServer(handler);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        origin: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise((done) => {
            server.closeAllConnections();
            server.close(() => done());
          }),
      });
    });
  });
}

/**
 * @param {() => boolean} predicate
 * @param {number} ms
 */
async function waitFor(predicate, ms) {
  const end = Date.now() + ms;
  while (!predicate()) {
    if (Date.now() > end) return false;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return true;
}

test('GET sends the caller headers and returns status, lower-case headers and body', async () => {
  let seen;
  const s = await listen((req, res) => {
    seen = { method: req.method, url: req.url, accept: req.headers.accept, caller: req.headers['x-caller'] };
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('X-Custom-Header', 'yes');
    res.end('{"ok":true}');
  });
  try {
    const adapter = createHttpAdapter({ timeoutMs: 5000, entryOrigin: s.origin, maxBytes: MAX });
    const r = await adapter.request({
      method: 'GET',
      url: `${s.origin}/items?a=1`,
      headers: { Accept: 'application/json', 'X-Caller': 'v' },
    });
    assert.equal(seen.method, 'GET');
    assert.equal(seen.url, '/items?a=1');
    assert.equal(seen.accept, 'application/json');
    assert.equal(seen.caller, 'v');
    assert.equal(r.status, 200);
    assert.equal(r.body, '{"ok":true}');
    assert.equal(r.truncated, false);
    assert.equal(r.headers['x-custom-header'], 'yes');
    assert.equal(r.headers['content-type'], 'application/json');
    assert.equal(r.headers['X-Custom-Header'], undefined);
  } finally {
    await s.close();
  }
});

test('a 404 resolves with its status rather than rejecting', async () => {
  const s = await listen((req, res) => {
    res.writeHead(404, { 'Content-Type': 'application/problem+json' });
    res.end('{"title":"Nope"}');
  });
  try {
    const adapter = createHttpAdapter({ timeoutMs: 5000, entryOrigin: s.origin, maxBytes: MAX });
    const r = await adapter.request({ method: 'GET', url: `${s.origin}/missing`, headers: {} });
    assert.equal(r.status, 404);
    assert.equal(r.body, '{"title":"Nope"}');
  } finally {
    await s.close();
  }
});

test('a request that outlives timeoutMs rejects with a timeout TransportError', async () => {
  const s = await listen(() => {
    // never answers
  });
  try {
    const adapter = createHttpAdapter({ timeoutMs: 100, bearerToken: 'TOKEN-AAA', entryOrigin: s.origin, maxBytes: MAX });
    await assert.rejects(adapter.request({ method: 'GET', url: `${s.origin}/slow`, headers: {} }), (err) => {
      assert.ok(err instanceof TransportError);
      assert.equal(err.name, 'TransportError');
      assert.equal(err.kind, 'timeout');
      assert.equal(err.message, 'The request timed out.');
      assert.ok(!err.message.includes('TOKEN-AAA'));
      return true;
    });
  } finally {
    await s.close();
  }
});

test('connection refused rejects with a network TransportError', async () => {
  const probe = http.createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  const adapter = createHttpAdapter({ timeoutMs: 5000, entryOrigin: origin, maxBytes: MAX });
  await assert.rejects(adapter.request({ method: 'GET', url: `${origin}/`, headers: {} }), (err) => {
    assert.ok(err instanceof TransportError);
    assert.equal(err.name, 'TransportError');
    assert.equal(err.kind, 'network');
    assert.equal(err.message, 'The server could not be reached.');
    return true;
  });
});

test('an invalid URL rejects with a network TransportError and no token', async () => {
  const token = 'TOKEN-BBB';
  const adapter = createHttpAdapter({ timeoutMs: 5000, bearerToken: token, entryOrigin: 'http://127.0.0.1:1', maxBytes: MAX });
  await assert.rejects(adapter.request({ method: 'GET', url: 'not a url', headers: {} }), (err) => {
    assert.ok(err instanceof TransportError);
    assert.equal(err.kind, 'network');
    assert.equal(err.message, 'The server could not be reached.');
    assert.ok(!err.message.includes(token));
    assert.ok(!JSON.stringify(err).includes(token));
    return true;
  });
});

test('a body longer than maxBytes is cut to maxBytes, marked truncated, and the read stops', async () => {
  let clientGone = false;
  const s = await listen((req, res) => {
    res.on('error', () => {});
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    const timer = setInterval(() => res.write('x'.repeat(1024)), 5);
    res.on('close', () => {
      clientGone = true;
      clearInterval(timer);
    });
  });
  try {
    const adapter = createHttpAdapter({ timeoutMs: 5000, entryOrigin: s.origin, maxBytes: 100 });
    const r = await adapter.request({ method: 'GET', url: `${s.origin}/big`, headers: {} });
    assert.equal(r.truncated, true);
    assert.equal(r.body, 'x'.repeat(100));
    assert.equal(await waitFor(() => clientGone, 2000), true, 'the server should see the client stop reading');
  } finally {
    await s.close();
  }
});

test('a body of exactly maxBytes is not truncated', async () => {
  const s = await listen((req, res) => res.end('y'.repeat(100)));
  try {
    const adapter = createHttpAdapter({ timeoutMs: 5000, entryOrigin: s.origin, maxBytes: 100 });
    const r = await adapter.request({ method: 'GET', url: `${s.origin}/exact`, headers: {} });
    assert.equal(r.truncated, false);
    assert.equal(r.body, 'y'.repeat(100));
  } finally {
    await s.close();
  }
});

test('a three-byte character straddling maxBytes is dropped whole, with no replacement character', async () => {
  // bytes: 61 62 63 64 | E2 82 AC (the euro sign) | 7A
  const body = 'abcd€z';
  const s = await listen((req, res) => res.end(body));
  try {
    for (const maxBytes of [5, 6]) {
      const adapter = createHttpAdapter({ timeoutMs: 5000, entryOrigin: s.origin, maxBytes });
      const r = await adapter.request({ method: 'GET', url: `${s.origin}/euro`, headers: {} });
      assert.equal(r.truncated, true, `maxBytes ${maxBytes}`);
      assert.equal(r.body, 'abcd', `maxBytes ${maxBytes}`);
      assert.equal(r.body.includes('�'), false, `maxBytes ${maxBytes}`);
    }
  } finally {
    await s.close();
  }
});

test('a two-byte character straddling maxBytes is dropped whole', async () => {
  // bytes: 61 62 63 | C3 A9 (e acute) | 7A
  const s = await listen((req, res) => res.end('abcéz'));
  try {
    const adapter = createHttpAdapter({ timeoutMs: 5000, entryOrigin: s.origin, maxBytes: 4 });
    const r = await adapter.request({ method: 'GET', url: `${s.origin}/accent`, headers: {} });
    assert.equal(r.truncated, true);
    assert.equal(r.body, 'abc');
    assert.equal(r.body.includes('�'), false);
  } finally {
    await s.close();
  }
});

test('a character starting exactly at the cut is kept whole', async () => {
  // bytes: 61 62 63 64 | E2 82 AC: the cut at 4 lands on the lead byte
  const s = await listen((req, res) => res.end('abcd€z'));
  try {
    const adapter = createHttpAdapter({ timeoutMs: 5000, entryOrigin: s.origin, maxBytes: 4 });
    const r = await adapter.request({ method: 'GET', url: `${s.origin}/lead`, headers: {} });
    assert.equal(r.truncated, true);
    assert.equal(r.body, 'abcd');
  } finally {
    await s.close();
  }
});

test('a redirect is not followed and comes back as a 3xx result', async () => {
  let reachedTarget = false;
  const s = await listen((req, res) => {
    if (req.url === '/target') {
      reachedTarget = true;
      res.end('followed');
      return;
    }
    res.writeHead(302, { Location: '/target' });
    res.end();
  });
  try {
    const adapter = createHttpAdapter({ timeoutMs: 5000, entryOrigin: s.origin, maxBytes: MAX });
    const r = await adapter.request({ method: 'GET', url: `${s.origin}/start`, headers: {} });
    assert.equal(r.status, 302);
    assert.equal(r.headers.location, '/target');
    assert.equal(reachedTarget, false);
  } finally {
    await s.close();
  }
});

test('the bearer token goes only to the entry origin, and a caller Authorization is dropped elsewhere', async () => {
  const seen = {};
  const a = await listen((req, res) => {
    seen.a = req.headers.authorization;
    res.end('a');
  });
  const b = await listen((req, res) => {
    seen.b = req.headers.authorization;
    res.end('b');
  });
  try {
    const adapter = createHttpAdapter({ timeoutMs: 5000, bearerToken: 'secret-token', entryOrigin: a.origin, maxBytes: MAX });
    await adapter.request({ method: 'GET', url: `${a.origin}/x`, headers: {} });
    await adapter.request({ method: 'GET', url: `${b.origin}/x`, headers: { Authorization: 'Bearer caller' } });
    assert.equal(seen.a, 'Bearer secret-token');
    assert.equal(seen.b, undefined);
  } finally {
    await a.close();
    await b.close();
  }
});

test('repeated response headers are joined with ", " and names are lower-cased', async () => {
  const s = await listen((req, res) => {
    res.setHeader('X-Multi', ['one', 'two']);
    res.setHeader('X-Mixed-Case', 'v');
    res.end();
  });
  try {
    const adapter = createHttpAdapter({ timeoutMs: 5000, entryOrigin: s.origin, maxBytes: MAX });
    const r = await adapter.request({ method: 'GET', url: `${s.origin}/headers`, headers: {} });
    assert.equal(r.headers['x-multi'], 'one, two');
    assert.equal(r.headers['x-mixed-case'], 'v');
  } finally {
    await s.close();
  }
});

test('an empty 204 response has an empty body and is not truncated', async () => {
  const s = await listen((req, res) => {
    res.writeHead(204);
    res.end();
  });
  try {
    const adapter = createHttpAdapter({ timeoutMs: 5000, entryOrigin: s.origin, maxBytes: MAX });
    const r = await adapter.request({ method: 'DELETE', url: `${s.origin}/gone`, headers: {} });
    assert.equal(r.status, 204);
    assert.equal(r.body, '');
    assert.equal(r.truncated, false);
  } finally {
    await s.close();
  }
});
