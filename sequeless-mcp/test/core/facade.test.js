import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createCore } from '../../src/core/index.js';

const ENTRY_URL = 'http://fake.test/api/entrypoint';
const DOC_URL = 'http://fake.test/api/doc';
const CONTEXT = {
  hydra: 'http://www.w3.org/ns/hydra/core#',
  rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
  rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
  xsd: 'http://www.w3.org/2001/XMLSchema#',
  api: 'https://sequeless.org/ns/api#',
  ref: 'https://sequeless.org/ns/ref#',
};

function fixtureText(name) {
  return readFileSync(new URL(`../fixtures/discovery/${name}`, import.meta.url), 'utf8');
}

/** A fake HttpPort: serves the routes it is given (url -> {status, body, headers}), and records calls. */
function fakeHttp(routes) {
  const calls = [];
  return {
    calls,
    routes,
    async request(req) {
      calls.push(req);
      const route = routes.get(req.url) ?? { status: 404, body: '{}', headers: {} };
      return {
        status: route.status ?? 200,
        headers: route.headers ?? { 'content-type': 'application/ld+json' },
        body: route.body,
        truncated: false,
      };
    },
  };
}

function opsRoutes() {
  return new Map([
    [ENTRY_URL, { body: fixtureText('entrypoint-ops.json') }],
    [DOC_URL, { body: fixtureText('apidoc-ops.json') }],
  ]);
}

/** Documents with `count` GET operations named Thing.op<i>, titled "Op <i>" (for paging tests). */
function generatedRoutes(count) {
  const entry = {
    '@context': CONTEXT,
    '@type': ['hydra:Resource', 'api:EntryPoint'],
    'hydra:title': 'Sequeless API',
    'hydra:apiDocumentation': { '@id': '/api/doc' },
  };
  const properties = [];
  for (let i = 0; i < count; i += 1) {
    entry[`api:Thing.op${i}`] = {
      '@type': 'hydra:IriTemplate',
      'hydra:template': `/api/things/${i}`,
      'hydra:variableRepresentation': 'hydra:BasicRepresentation',
      'hydra:mapping': [],
    };
    properties.push({
      '@type': 'hydra:SupportedProperty',
      'hydra:title': `Read ${i}`,
      'hydra:readable': true,
      'hydra:writable': false,
      'hydra:property': {
        '@id': `api:Thing.op${i}`,
        '@type': 'hydra:TemplatedLink',
        'hydra:supportedOperation': [{
          '@type': 'hydra:Operation',
          'api:name': `Thing.op${i}`,
          'hydra:title': `Op ${i}`,
          'hydra:description': `Op ${i}.`,
          'hydra:method': 'GET',
        }],
      },
    });
  }
  const document = {
    '@context': CONTEXT,
    '@type': 'hydra:ApiDocumentation',
    'hydra:title': 'Sequeless API',
    'hydra:entrypoint': { '@id': '/api/entrypoint' },
    'hydra:supportedClass': [{
      '@id': 'api:EntryPoint',
      '@type': 'hydra:Class',
      'hydra:title': 'Sequeless API entry point',
      'hydra:supportedProperty': properties,
    }],
  };
  return new Map([
    [ENTRY_URL, { body: JSON.stringify(entry) }],
    [DOC_URL, { body: JSON.stringify(document) }],
  ]);
}

function jsonResponse(status, body, headers = { 'content-type': 'application/json' }) {
  return { status, headers, body: typeof body === 'string' ? body : JSON.stringify(body), truncated: false };
}

function coreWith({ routes, callResponder, now = () => 0, ttlSeconds = 300, log }) {
  const documentHttp = fakeHttp(routes);
  const callCalls = [];
  const callHttp = {
    calls: callCalls,
    async request(req) {
      callCalls.push(req);
      return callResponder(req);
    },
  };
  const core = createCore({ documentHttp, callHttp, entrypoint: ENTRY_URL, ttlSeconds, now, log });
  return { core, documentHttp, callHttp };
}

const NO_CALL = () => jsonResponse(404, {});

test('discover lists the four operations in document order, with their read flags', async () => {
  const { core } = coreWith({ routes: opsRoutes(), callResponder: NO_CALL });
  const page = await core.discover({});
  assert.deepEqual(page.operations.map((op) => op.name), [
    'Project.browse', 'Project.read', 'Project.edit', 'Project.delete',
  ]);
  assert.deepEqual(page.operations.map((op) => op.readOnly), [true, true, false, false]);
  assert.equal(page.nextCursor, null);
});

test('discover filters by text (case-insensitive) and by readOnly before paging', async () => {
  const { core } = coreWith({ routes: opsRoutes(), callResponder: NO_CALL });
  assert.deepEqual((await core.discover({ text: 'BROWSE' })).operations.map((op) => op.name), ['Project.browse']);
  assert.deepEqual((await core.discover({ readOnly: true })).operations.map((op) => op.name), [
    'Project.browse', 'Project.read',
  ]);
  assert.deepEqual((await core.discover({ readOnly: false })).operations.map((op) => op.name), [
    'Project.edit', 'Project.delete',
  ]);
});

test('describe gives the input shape, the returned class title and the outcomes', async () => {
  const { core } = coreWith({ routes: opsRoutes(), callResponder: NO_CALL });
  const described = await core.describe({ name: 'Project.edit' });
  assert.equal(described.returns, 'Project');
  assert.equal(described.outcomes.length, 5);
  assert.deepEqual(described.input.required.sort(), ['id', 'properties', 'version']);
});

test('describe of an unknown name rejects with the does-not-exist title', async () => {
  const { core } = coreWith({ routes: opsRoutes(), callResponder: NO_CALL });
  await assert.rejects(
    () => core.describe({ name: 'Nope' }),
    (err) => err.toolError?.title === 'The operation Nope does not exist.',
  );
});

test('the catalogue is cached for its TTL, then rebuilt on expiry', async () => {
  const clock = { t: 0 };
  const { core, documentHttp } = coreWith({
    routes: opsRoutes(), callResponder: NO_CALL, now: () => clock.t, ttlSeconds: 60,
  });
  await core.discover({});
  clock.t = 59_000;
  await core.discover({});
  assert.equal(documentHttp.calls.length, 2, 'inside the TTL: entry point and ApiDocumentation fetched once');
  clock.t = 61_000;
  await core.discover({});
  assert.equal(documentHttp.calls.length, 4, 'after the TTL: both documents fetched again');
});

test('concurrent callers share one in-flight build', async () => {
  const { core, documentHttp } = coreWith({ routes: opsRoutes(), callResponder: NO_CALL });
  await Promise.all([core.discover({}), core.discover({}), core.discover({})]);
  assert.equal(documentHttp.calls.length, 2);
});

test('a failed build is not cached: the next call retries and succeeds', async () => {
  const routes = new Map();
  const { core, documentHttp } = coreWith({ routes, callResponder: NO_CALL });
  await assert.rejects(
    () => core.discover({}),
    (err) => err.toolError?.title === 'The entry point could not be read.',
  );
  for (const [url, route] of opsRoutes()) routes.set(url, route);
  const page = await core.discover({});
  assert.equal(page.operations.length, 4);
  assert.equal(documentHttp.calls.length, 3, 'one failed entry point read, then two for the successful build');
});

test('an unknown name rebuilds the catalogue once, then reports it does not exist, with no request made', async () => {
  const { core, documentHttp, callHttp } = coreWith({ routes: opsRoutes(), callResponder: NO_CALL });
  await core.discover({});
  assert.equal(documentHttp.calls.length, 2);
  const outcome = await core.call({ name: 'Nope' });
  assert.deepEqual(outcome, { ok: false, error: { title: 'The operation Nope does not exist.' } });
  assert.equal(documentHttp.calls.length, 4, 'one rebuild for the unknown name');
  assert.equal(callHttp.calls.length, 0, 'no request is made for an unknown operation');
});

test('a catalogue failure during call gives the failing step error as the outcome', async () => {
  const { core } = coreWith({ routes: new Map(), callResponder: NO_CALL });
  const outcome = await core.call({ name: 'Project.read', input: { id: 'p1' } });
  assert.deepEqual(outcome, { ok: false, error: { title: 'The entry point could not be read.' } });
});

test('call expands the template, sends the discovery Accept header and no body for a read', async () => {
  const responder = () => jsonResponse(200, { '@id': '/api/objects/Project/p1', id: 'p1' });
  const { core, callHttp } = coreWith({ routes: opsRoutes(), callResponder: responder });
  const outcome = await core.call({ name: 'Project.read', input: { id: 'p1', expand: 'owner' } });
  assert.deepEqual(outcome, { ok: true, result: { id: 'p1' } });
  assert.equal(callHttp.calls.length, 1);
  const [req] = callHttp.calls;
  assert.equal(req.method, 'GET');
  assert.equal(req.url, 'http://fake.test/api/objects/Project/p1?expand=owner');
  assert.equal(req.headers.Accept, 'application/ld+json, application/json;q=0.9');
  assert.equal(req.headers['Content-Type'], undefined);
  assert.equal(req.body, undefined);
});

test('call sends the envelope as a JSON body with Content-Type for a write', async () => {
  const responder = () => jsonResponse(200, { ok: true });
  const { core, callHttp } = coreWith({ routes: opsRoutes(), callResponder: responder });
  await core.call({
    name: 'Project.edit',
    input: { id: 'p1', version: 3, properties: { name: 'Ada', owner: ['u1'] } },
  });
  const [req] = callHttp.calls;
  assert.equal(req.method, 'PUT');
  assert.equal(req.url, 'http://fake.test/api/objects/Project/p1');
  assert.equal(req.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(req.body), { version: 3, properties: { name: 'Ada', owner: ['u1'] } });
});

test('a non-2xx problem response gives its title, detail and extension members, without the status', async () => {
  const problem = {
    type: 'urn:problem', title: 'Version conflict', detail: 'Expected version 3.', status: 409, instance: '/x', currentVersion: 4,
  };
  const responder = () => jsonResponse(409, problem, { 'content-type': 'application/problem+json' });
  const { core } = coreWith({ routes: opsRoutes(), callResponder: responder });
  const outcome = await core.call({ name: 'Project.edit', input: { id: 'p1', version: 3, properties: {} } });
  assert.deepEqual(outcome, {
    ok: false,
    error: { title: 'Version conflict', detail: 'Expected version 3.', currentVersion: 4 },
  });
});

test('a transport error gives its one-line title and no detail', async () => {
  const responder = () => {
    throw Object.assign(new Error('x'), { name: 'TransportError', kind: 'timeout' });
  };
  const { core } = coreWith({ routes: opsRoutes(), callResponder: responder });
  const outcome = await core.call({ name: 'Project.read', input: { id: 'p1' } });
  assert.deepEqual(outcome, { ok: false, error: { title: 'The request timed out.' } });
});

test('a missing required variable is reported before any request', async () => {
  const { core, callHttp } = coreWith({ routes: opsRoutes(), callResponder: NO_CALL });
  const outcome = await core.call({ name: 'Project.read', input: {} });
  assert.deepEqual(outcome, { ok: false, error: { title: 'The input id is required.' } });
  assert.equal(callHttp.calls.length, 0);
});

test('pages hold 50 operations, then the rest; the cursor is validated', async () => {
  const { core } = coreWith({ routes: generatedRoutes(51), callResponder: NO_CALL });
  const first = await core.discover({});
  assert.equal(first.operations.length, 50);
  assert.equal(first.nextCursor, '50');
  const second = await core.discover({ cursor: '50' });
  assert.deepEqual(second.operations.map((op) => op.name), ['Thing.op50']);
  assert.equal(second.nextCursor, null);
  const atCount = await core.discover({ cursor: '51' });
  assert.deepEqual(atCount, { operations: [], nextCursor: null });
  for (const bad of ['52', 'abc', '-1']) {
    await assert.rejects(
      () => core.discover({ cursor: bad }),
      (err) => err.toolError?.title === 'The cursor is not valid.',
      `cursor ${bad}`,
    );
  }
});

test('a filter applies before paging: the cursor is checked against the filtered count', async () => {
  const { core } = coreWith({ routes: generatedRoutes(51), callResponder: NO_CALL });
  const matched = await core.discover({ text: 'Op 5' });
  assert.deepEqual(matched.operations.map((op) => op.name), ['Thing.op5', 'Thing.op50']);
  assert.equal(matched.nextCursor, null);
  await assert.rejects(
    () => core.discover({ readOnly: false, cursor: '1' }),
    (err) => err.toolError?.title === 'The cursor is not valid.',
  );
});
