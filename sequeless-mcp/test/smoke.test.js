import { test } from 'node:test';
import assert from 'node:assert/strict';

test('types.js loads and declares no runtime exports', async () => {
  const types = await import('../src/core/types.js');
  assert.deepEqual(Object.keys(types), []);
});
