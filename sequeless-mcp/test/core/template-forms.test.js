import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSupportedTemplate, TEMPLATE_EXPRESSION } from '../../src/core/template-forms.js';

test('supported forms are accepted', () => {
  for (const template of ['{id}', '{x,y}', '{?x,y}', '/objects/Project/{id}{?expand}', '/api/doc']) {
    assert.equal(isSupportedTemplate(template), true, template);
  }
});

test('unsupported forms are rejected', () => {
  for (const template of [
    '{+path}', '{#x}', '{.x}', '{/x}', '{;x}', '{&x}', '{x*}', '{x:3}', '{x', 'x}', '{}', '{?}',
  ]) {
    assert.equal(isSupportedTemplate(template), false, template);
  }
});

test('a non-string is rejected', () => {
  assert.equal(isSupportedTemplate(undefined), false);
});

test('TEMPLATE_EXPRESSION is a global expression with one group', () => {
  assert.ok(TEMPLATE_EXPRESSION instanceof RegExp);
  assert.ok(TEMPLATE_EXPRESSION.global);
  assert.equal('{id}'.replace(TEMPLATE_EXPRESSION, '$1'), 'id');
});
