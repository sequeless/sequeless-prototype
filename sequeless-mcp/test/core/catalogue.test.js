import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCatalogue, children, resolveTemplate, value } from '../../src/core/catalogue.js';

const FIXTURES = new URL('../fixtures/discovery/', import.meta.url);
const ORIGIN = 'http://localhost:8080';
const ENTRY = `${ORIGIN}/api/entrypoint`;
const DOC = `${ORIGIN}/api/doc`;
const ACCEPT = 'application/ld+json, application/json;q=0.9';
const ENTRY_READ = 'The entry point could not be read.';
const DOC_READ = 'The ApiDocumentation could not be read.';
const NO_DOC = 'The entry point names no ApiDocumentation.';
const JSON_HEADERS = { 'content-type': 'application/ld+json' };
const XSD = 'http://www.w3.org/2001/XMLSchema#';

/** Reads a fixture, replacing the __BASE__ token when an origin is given. */
function fixture(name, origin) {
  const text = readFileSync(new URL(name, FIXTURES), 'utf8');
  return origin ? text.replaceAll('__BASE__', origin) : text;
}

/**
 * A fake HttpPort. It serves each route by URL and records every request. A route with `reject`
 * fails as a TransportError of that kind.
 */
function fakeHttp(routes) {
  const requests = [];
  return {
    requests,
    async request(req) {
      requests.push(req);
      const route = routes[req.url];
      if (!route) throw Object.assign(new Error('no route'), { name: 'TransportError', kind: 'network' });
      if (route.reject) throw Object.assign(new Error('failed'), { name: 'TransportError', kind: route.reject });
      return {
        status: route.status ?? 200,
        headers: route.headers ?? JSON_HEADERS,
        body: route.body,
        truncated: route.truncated ?? false,
      };
    },
  };
}

/** Routes for the ops fixtures on the local origin. */
function opsRoutes() {
  return {
    [ENTRY]: { body: fixture('entrypoint-ops.json') },
    [DOC]: { body: fixture('apidoc-ops.json') },
  };
}

/** Builds the catalogue for a route set and returns the operations, the warnings and the port. */
async function build(routes, entrypoint = ENTRY) {
  const http = fakeHttp(routes);
  const logs = [];
  const ops = await buildCatalogue({ http, entrypoint, log: (m) => logs.push(m) });
  return { ops, logs, http };
}

/** Asserts that a catalogue build fails with the given title. */
async function assertReadFailure(routes, title) {
  const http = fakeHttp(routes);
  await assert.rejects(
    buildCatalogue({ http, entrypoint: ENTRY, log: () => {} }),
    (err) => {
      assert.equal(err.toolError.title, title);
      return true;
    },
  );
}

test('resolveTemplate resolves the part before the first brace and keeps the braces', () => {
  assert.equal(
    resolveTemplate('/api/objects/Project/{id}{?expand}', ENTRY),
    'http://localhost:8080/api/objects/Project/{id}{?expand}',
  );
  assert.equal(resolveTemplate('https://host/x/{id}', ENTRY), 'https://host/x/{id}');
  assert.equal(resolveTemplate('/api/doc', ENTRY), 'http://localhost:8080/api/doc');
});

test('value and children read the expanded forms (D14)', () => {
  const node = {
    flag: [{ '@value': true }],
    link: [{ '@id': 'https://example.org/a' }],
    items: [{ '@id': 'https://example.org/b' }, { '@id': 'https://example.org/c' }],
  };
  assert.equal(value(node, 'flag'), true);
  assert.equal(value(node, 'link'), 'https://example.org/a');
  assert.equal(value(node, 'absent'), undefined);
  assert.equal(children(node, 'items').length, 2);
  assert.deepEqual(children(node, 'absent'), []);
});

test('the ApiDocumentation URL comes from the Link header part whose rel is the full IRI', async () => {
  const link =
    '</other>; rel="http://example.org/other", </api/doc>; rel="http://www.w3.org/ns/hydra/core#apiDocumentation"';
  const { ops, http } = await build({
    [ENTRY]: { body: fixture('entrypoint-main.json'), headers: { link } },
    [DOC]: { body: fixture('apidoc-main.json') },
  });
  assert.deepEqual(ops, []);
  assert.equal(http.requests[1].url, DOC);
});

test('without a Link header, hydra:apiDocumentation names the ApiDocumentation', async () => {
  const { ops, http } = await build({
    [ENTRY]: { body: fixture('entrypoint-main.json') },
    [DOC]: { body: fixture('apidoc-main.json') },
  });
  assert.deepEqual(ops, []);
  assert.equal(http.requests[1].url, DOC);
});

test('an entry point naming no ApiDocumentation fails with its title', async () => {
  await assertReadFailure(
    {
      [ENTRY]: {
        body: JSON.stringify({ '@context': { hydra: 'http://www.w3.org/ns/hydra/core#' }, '@type': 'hydra:Resource' }),
      },
    },
    NO_DOC,
  );
});

test('a failed read gives the title of the document it came from', async () => {
  const entry = { body: fixture('entrypoint-main.json') };
  const doc = { body: fixture('apidoc-main.json') };
  await assertReadFailure({ [ENTRY]: { ...entry, status: 500 } }, ENTRY_READ);
  await assertReadFailure({ [ENTRY]: { ...entry, reject: 'timeout' } }, ENTRY_READ);
  await assertReadFailure({ [ENTRY]: { ...entry, truncated: true } }, ENTRY_READ);
  await assertReadFailure({ [ENTRY]: { body: 'not json' } }, ENTRY_READ);
  await assertReadFailure({ [ENTRY]: entry, [DOC]: { ...doc, status: 404 } }, DOC_READ);
  await assertReadFailure({ [ENTRY]: entry, [DOC]: { reject: 'network' } }, DOC_READ);
  await assertReadFailure({ [ENTRY]: entry, [DOC]: { body: '{' } }, DOC_READ);
});

test('every GET sends the discovery Accept header', async () => {
  const { http } = await build(opsRoutes());
  assert.equal(http.requests.length, 2);
  for (const req of http.requests) {
    assert.equal(req.method, 'GET');
    assert.equal(req.headers.Accept, ACCEPT);
  }
});

test('the entry point type is read as a string and as an array', async () => {
  const main = await build({ [ENTRY]: { body: fixture('entrypoint-main.json') }, [DOC]: { body: fixture('apidoc-main.json') } });
  const ops = await build(opsRoutes());
  assert.deepEqual(main.ops, []);
  assert.equal(ops.ops.length, 4);
});

test('the main fixtures give an empty catalogue', async () => {
  const { ops, logs } = await build({
    [ENTRY]: { body: fixture('entrypoint-main.json') },
    [DOC]: { body: fixture('apidoc-main.json') },
  });
  assert.deepEqual(ops, []);
  assert.deepEqual(logs, []);
});

test('the ops fixtures give four operations in document order', async () => {
  const { ops, logs } = await build(opsRoutes());
  assert.deepEqual(logs, []);
  assert.deepEqual(ops.map((op) => op.name), ['Project.browse', 'Project.read', 'Project.edit', 'Project.delete']);
  assert.deepEqual(ops.map((op) => op.method), ['GET', 'GET', 'PUT', 'DELETE']);
  assert.deepEqual(ops.map((op) => op.template), [
    `${ORIGIN}/api/objects/Project{?q,filter,sort,page,size,expand}`,
    `${ORIGIN}/api/objects/Project/{id}{?expand}`,
    `${ORIGIN}/api/objects/Project/{id}`,
    `${ORIGIN}/api/objects/Project/{id}`,
  ]);
  assert.deepEqual(ops.map((op) => op.readOnly), [true, true, false, false]);
  assert.deepEqual(ops.map((op) => op.destructive), [false, false, false, true]);
});

test('mappings come from the entry point template, with descriptions and required flags', async () => {
  const { ops } = await build(opsRoutes());
  const [browse, read] = ops;
  assert.equal(browse.mappings.length, 6);
  assert.ok(browse.mappings.every((m) => m.required === false));
  assert.equal(browse.mappings[0].variable, 'q');
  assert.equal(browse.mappings[0].description, 'Optional. Text to search for.');
  assert.deepEqual(read.mappings[0], { variable: 'id', description: 'The id of the Project.', required: true });
  assert.deepEqual(read.mappings[1], { variable: 'expand', description: 'Optional. Expand the listed relations.', required: false });
});

test('the returns title is the class title from the list, or the local name when the class is absent', async () => {
  const { ops } = await build(opsRoutes());
  assert.equal(ops[0].returns, 'Collection');
  assert.equal(ops[1].returns, 'Project');
  assert.equal(ops[2].returns, 'Project');
  assert.equal(ops[3].returns, null);
});

test('edit expects the request class, with the expander-read flags and kinds', async () => {
  const { ops } = await build(opsRoutes());
  const expects = ops[2].expects;
  assert.equal(expects.id, 'https://sequeless.org/ns/api#Project.EditRequest');
  assert.equal(expects.title, 'Project edit request');
  const [version, properties] = expects.properties;
  assert.equal(version.name, 'version');
  assert.equal(version.kind, 'datatype');
  assert.equal(version.range, `${XSD}long`);
  assert.equal(version.writable, true);
  assert.equal(version.required, true);
  assert.equal(properties.name, 'properties');
  assert.equal(properties.kind, 'class');
  assert.equal(properties.rangeClass.title, 'Project properties');
  assert.equal(ops[0].expects, null);
  assert.equal(ops[3].expects, null);
});

test('the nested class keeps each property kind, and absent flags read as false', async () => {
  const { ops } = await build(opsRoutes());
  const nested = ops[2].expects.properties[1].rangeClass.properties;
  const byName = Object.fromEntries(nested.map((p) => [p.name, p]));
  assert.equal(byName.name.kind, 'datatype');
  assert.equal(byName.name.range, `${XSD}string`);
  assert.equal(byName.budget.range, `${XSD}decimal`);
  assert.equal(byName.startDate.range, `${XSD}date`);
  assert.equal(byName.done.range, `${XSD}boolean`);
  assert.equal(byName.name.required, false);
  assert.equal(byName.name.writable, true);
  assert.equal(byName.rating.kind, 'datatype');
  assert.equal(byName.rating.range, `${XSD}gYear`);
  assert.equal(byName.owner.kind, 'link');
  assert.equal(byName.owner.rangeTitle, 'User');
  assert.equal(byName.owner.rangeClass, null);
  assert.equal(byName.sponsor.kind, 'link');
  assert.equal(byName.sponsor.rangeTitle, 'Org');
  assert.equal(byName.sponsor.range, 'https://sequeless.org/ns/ref#Org');
  assert.equal(byName.name.multiple, false);
  assert.equal(byName.owner.multiple, true);
  assert.equal(byName.budget.multiple, null);
});

test('a clash drops the operation with one warning, and a duplicate keeps the first', async () => {
  const { ops, logs } = await build({
    [ENTRY]: { body: fixture('entrypoint-clash.json') },
    [DOC]: { body: fixture('apidoc-clash.json') },
  });
  assert.deepEqual(ops.map((op) => op.name), ['Thing.read']);
  assert.equal(ops[0].description, 'Read the Thing.');
  assert.equal(logs.length, 2);
  assert.ok(logs[0].includes('Thing.edit'));
  assert.ok(logs[1].includes('Thing.read'));
});

test('an unsupported template and a link without a template are each dropped with one warning', async () => {
  const { ops, logs } = await build({
    [ENTRY]: { body: fixture('entrypoint-unsupported.json') },
    [DOC]: { body: fixture('apidoc-unsupported.json') },
  });
  assert.deepEqual(ops.map((op) => op.name), ['Thing.read']);
  assert.equal(logs.length, 2);
  assert.ok(logs[0].includes('Thing.raw'));
  assert.ok(logs[1].includes('Thing.ghost'));
});

test('a cycle between types builds, and the class cache points back to the same model', async () => {
  const { ops } = await build({
    [ENTRY]: { body: fixture('entrypoint-cycle.json') },
    [DOC]: { body: fixture('apidoc-cycle.json') },
  });
  assert.deepEqual(ops.map((op) => op.name), ['Node.edit']);
  const nodeProps = ops[0].expects.properties[1].rangeClass;
  assert.equal(nodeProps.title, 'Node properties');
  const parent = nodeProps.properties.find((p) => p.name === 'parent');
  assert.equal(parent.rangeClass, nodeProps);
  const peer = nodeProps.properties.find((p) => p.name === 'peer');
  assert.equal(peer.rangeClass.title, 'Peer properties');
  const back = peer.rangeClass.properties.find((p) => p.name === 'back');
  assert.equal(back.rangeClass, nodeProps);
});

test('a remote @context fails the entry point read with no further request', async () => {
  const http = fakeHttp({ [ENTRY]: { body: fixture('entrypoint-remote-context.json') } });
  await assert.rejects(buildCatalogue({ http, entrypoint: ENTRY, log: () => {} }), (err) => {
    assert.equal(err.toolError.title, ENTRY_READ);
    return true;
  });
  assert.equal(http.requests.length, 1);
});

test('the absolute fixtures resolve every IRI against the fake origin', async () => {
  const origin = 'http://fake.test';
  const entry = `${origin}/api/entrypoint`;
  const { ops, logs } = await build(
    {
      [entry]: { body: fixture('entrypoint-absolute.json', origin) },
      [`${origin}/api/doc`]: { body: fixture('apidoc-absolute.json', origin) },
    },
    entry,
  );
  assert.deepEqual(logs, []);
  assert.deepEqual(ops.map((op) => op.name), ['Project.read']);
  assert.equal(ops[0].template, `${origin}/api/objects/Project/{id}{?expand}`);
  assert.equal(ops[0].returns, 'Project');
  assert.equal(ops[0].expects, null);
});

test('the edit outcomes are the five possible-status titles in order', async () => {
  const { ops } = await build(opsRoutes());
  assert.deepEqual(ops[2].outcomes, [
    'The updated object',
    'A structural/SHACL validation failure, or a body/If-Match version mismatch',
    'No such type, or no such object',
    'The stored object is not at the expected version',
    'Neither a body version nor an If-Match header was supplied',
  ]);
});
