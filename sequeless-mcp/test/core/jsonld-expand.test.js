import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expandDocument } from '../../src/core/jsonld-expand.js';

const HYDRA = 'http://www.w3.org/ns/hydra/core#';

test('expands an inline-context document in JSON-LD 1.1 mode and resolves a relative @id', async () => {
  const doc = {
    '@context': { hydra: HYDRA, name: 'https://sequeless.dev/ns/ref#name' },
    '@id': '/api/x/1',
    name: 'x',
    'hydra:title': 'T',
  };
  const expanded = await expandDocument(doc, 'http://localhost:8080/api/doc');
  assert.equal(expanded.length, 1);
  assert.equal(expanded[0]['@id'], 'http://localhost:8080/api/x/1');
  assert.deepEqual(expanded[0][HYDRA + 'title'], [{ '@value': 'T' }]);
  assert.deepEqual(expanded[0]['https://sequeless.dev/ns/ref#name'], [{ '@value': 'x' }]);
});

test('a remote @context is refused with a one-line error (S1)', async () => {
  await assert.rejects(
    expandDocument({ '@context': 'https://example.invalid/ctx', '@id': '/x' }, 'http://localhost:8080/api/doc'),
    (err) => {
      assert.equal(typeof err.message, 'string');
      assert.equal(err.message.includes('\n'), false);
      return true;
    },
  );
});
