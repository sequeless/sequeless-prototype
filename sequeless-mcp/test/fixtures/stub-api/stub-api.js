/**
 * A local stand-in for the Sequeless discovery documents and the Project routes (a helper for the
 * tests, not a test file). Modes: 'ops' serves the operation fixtures; 'main' serves the fixtures
 * of an API with no operations.
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const DISCOVERY = new URL('../discovery/', import.meta.url);
const LD_JSON = 'application/ld+json';
const PROBLEM_JSON = 'application/problem+json';
const LINK_TO_DOCUMENT =
  '</api/doc>; rel="http://www.w3.org/ns/hydra/core#apiDocumentation"';

function fixture(name) {
  return readFileSync(new URL(name, DISCOVERY), 'utf8');
}

function documentsFor(mode) {
  if (mode === 'ops') {
    return {
      entrypoint: { body: fixture('entrypoint-ops.json'), link: LINK_TO_DOCUMENT },
      document: fixture('apidoc-ops.json'),
    };
  }
  if (mode === 'main') {
    return { entrypoint: { body: fixture('entrypoint-main.json') }, document: fixture('apidoc-main.json') };
  }
  throw new Error(`Unknown stub mode: ${mode}`);
}

/** Every answer is JSON, never HTML, so a reflected value cannot run as script in a browser. */
function send(res, status, headers, body) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers, 'x-content-type-options': 'nosniff' });
  res.end(body);
}

/** The echo of a Project route: the raw query, the method, the id and the parsed body. */
function echo(req, res, rawBody) {
  const url = new URL(req.url, 'http://stub.local');
  const segments = url.pathname.split('/').filter(Boolean);
  const id = segments[3] ?? null;
  if (id === 'conflict') {
    return send(res, 409, { 'content-type': PROBLEM_JSON }, JSON.stringify({
      type: 'urn:problem',
      title: 'Version conflict',
      detail: 'Expected version 3.',
      status: 409,
      instance: '/x',
      currentVersion: 4,
    }));
  }
  if (id === 'gone' && req.method === 'DELETE') {
    return send(res, 204, {}, '');
  }
  if (id === 'big') {
    return send(res, 200, { 'content-type': 'application/json' }, JSON.stringify('x'.repeat(300 * 1024)));
  }
  const body = rawBody === '' ? null : JSON.parse(rawBody);
  const payload = {
    '@id': id === null ? '/api/objects/Project' : `/api/objects/Project/${id}`,
    id,
    method: req.method,
    query: url.search.slice(1),
    body,
  };
  return send(res, 200, { 'content-type': 'application/json' }, JSON.stringify(payload));
}

/**
 * Starts the stub on a local port.
 * @param {{mode: 'ops' | 'main'}} options
 * @returns {Promise<{origin: string, requests: Record<string, number>, close: () => Promise<void>}>}
 */
export function startStub({ mode }) {
  const { entrypoint, document } = documentsFor(mode);
  const requests = {};
  const server = createServer((req, res) => {
    const pathname = new URL(req.url, 'http://stub.local').pathname;
    requests[pathname] = (requests[pathname] ?? 0) + 1;
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      if (pathname === '/api/entrypoint') {
        const headers = { 'content-type': LD_JSON };
        if (entrypoint.link) headers.link = entrypoint.link;
        return send(res, 200, headers, entrypoint.body);
      }
      if (pathname === '/api/doc') {
        return send(res, 200, { 'content-type': LD_JSON }, document);
      }
      if (pathname.startsWith('/api/objects/Project')) {
        return echo(req, res, Buffer.concat(chunks).toString('utf8'));
      }
      return send(res, 404, { 'content-type': PROBLEM_JSON }, JSON.stringify({ title: 'Not found.' }));
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        origin: `http://127.0.0.1:${port}`,
        requests,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}
