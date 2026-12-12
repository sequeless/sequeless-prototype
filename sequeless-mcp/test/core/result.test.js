import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shapeFailure, shapeSuccess, transportFailure } from '../../src/core/result.js';

const json = (body, extra = {}) => ({
  status: 200,
  headers: { 'content-type': 'application/json' },
  body,
  truncated: false,
  ...extra,
});

const problem = (body, extra = {}) => ({
  status: 409,
  headers: { 'content-type': 'application/problem+json' },
  body,
  truncated: false,
  ...extra,
});

test('a JSON success has every @ key removed at any depth and inside arrays', () => {
  const body = JSON.stringify({
    '@id': 'x',
    a: { '@type': 'T', b: 1 },
    c: [{ '@id': 'y', d: 2 }, 'plain'],
  });
  assert.deepEqual(shapeSuccess(json(body)), { ok: true, result: { a: { b: 1 }, c: [{ d: 2 }, 'plain'] } });
});

test('a truncated body is returned as text with truncated true, even when it parses as JSON', () => {
  const outcome = shapeSuccess(json('{"a":1}', { truncated: true }));
  assert.deepEqual(outcome, { ok: true, result: '{"a":1}', truncated: true });
});

test('an empty or whitespace body gives null', () => {
  assert.deepEqual(shapeSuccess(json('')), { ok: true, result: null });
  assert.deepEqual(shapeSuccess(json(' \n')), { ok: true, result: null });
});

test('a non-JSON 2xx body is returned as a string', () => {
  assert.deepEqual(shapeSuccess(json('plain text', { headers: {} })), { ok: true, result: 'plain text' });
});

test('a problem document gives title, detail and its extension members, dropping type, status and instance', () => {
  const body = JSON.stringify({
    type: 'urn:problem',
    title: 'Version conflict',
    detail: 'Expected version 3.',
    status: 409,
    instance: '/x',
    currentVersion: 4,
  });
  const outcome = shapeFailure(problem(body));
  assert.deepEqual(outcome, {
    ok: false,
    error: { title: 'Version conflict', detail: 'Expected version 3.', currentVersion: 4 },
  });
  assert.equal(JSON.stringify(outcome).includes('"status"'), false);
});

test('a problem document without a title gives the generic title', () => {
  const outcome = shapeFailure(problem(JSON.stringify({ detail: 'x' })));
  assert.deepEqual(outcome, { ok: false, error: { title: 'The request failed.', detail: 'x' } });
});

test('a non-problem failure gives the generic title and no detail', () => {
  const outcome = shapeFailure({
    status: 404,
    headers: { 'content-type': 'text/html' },
    body: '<html>not found</html>',
    truncated: false,
  });
  assert.deepEqual(outcome, { ok: false, error: { title: 'The request failed.' } });
});

test('a truncated problem document is never parsed and gives the generic title', () => {
  const outcome = shapeFailure(problem('{"title":"Version conflict"}', { truncated: true }));
  assert.deepEqual(outcome, { ok: false, error: { title: 'The request failed.' } });
});

test('a transport failure gives its title by kind, with no detail', () => {
  assert.deepEqual(transportFailure({ kind: 'timeout' }), { ok: false, error: { title: 'The request timed out.' } });
  assert.deepEqual(transportFailure({ kind: 'network' }), {
    ok: false,
    error: { title: 'The server could not be reached.' },
  });
  assert.deepEqual(transportFailure({ kind: 'other' }), { ok: false, error: { title: 'The request failed.' } });
  assert.deepEqual(transportFailure({ kind: 'constructor' }), { ok: false, error: { title: 'The request failed.' } });
});
