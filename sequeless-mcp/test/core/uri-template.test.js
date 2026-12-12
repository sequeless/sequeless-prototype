import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expand, percentEncode, UnsupportedTemplateError } from '../../src/core/uri-template.js';

const VARS = { var: 'value', hello: 'Hello World!', empty: '', path: '/foo/bar', x: 1024, y: 768 };

const CASES = [
  ['{var}', VARS, 'value'],
  ['{hello}', VARS, 'Hello%20World%21'],
  ['{empty}', VARS, ''],
  ['{undef}', VARS, ''],
  ['{path}', VARS, '%2Ffoo%2Fbar'],
  ['{x,y}', VARS, '1024,768'],
  ['{x,hello,y}', VARS, '1024,Hello%20World%21,768'],
  ['{?x,y}', VARS, '?x=1024&y=768'],
  ['{?x,y,empty}', VARS, '?x=1024&y=768&empty='],
  ['{?x,undef}', VARS, '?x=1024'],
  ['{?undef}', VARS, ''],
  ['/objects/Project/{id}{?expand}', { id: 'p1', expand: 'owner' }, '/objects/Project/p1?expand=owner'],
  ['/objects/Project/{id}{?expand}', { id: 'a/b?c' }, '/objects/Project/a%2Fb%3Fc'],
  ['{id}', { id: "it's (ok)*" }, 'it%27s%20%28ok%29%2A'],
];

for (const [template, variables, expected] of CASES) {
  test(`expand ${template} gives ${JSON.stringify(expected)}`, () => {
    assert.equal(expand(template, variables), expected);
  });
}

for (const template of ['{+path}', '{#x}', '{.x}', '{/x}', '{;x}', '{&x}', '{x*}', '{x:3}', '{x']) {
  test(`expand ${template} throws UnsupportedTemplateError`, () => {
    assert.throws(
      () => expand(template, { path: 'a', x: 1 }),
      (err) => err instanceof UnsupportedTemplateError && err.name === 'UnsupportedTemplateError',
    );
  });
}

test('percentEncode leaves only the unreserved set and encodes ! * \' ( )', () => {
  assert.equal(percentEncode("!*'()"), '%21%2A%27%28%29');
  assert.equal(percentEncode('AZaz09-._~'), 'AZaz09-._~');
});

test('percentEncode encodes multi-byte UTF-8 as upper-case bytes', () => {
  assert.equal(percentEncode('é'), '%C3%A9');
});

test('percentEncode stringifies numbers and booleans', () => {
  assert.equal(percentEncode(1024), '1024');
  assert.equal(percentEncode(true), 'true');
});
