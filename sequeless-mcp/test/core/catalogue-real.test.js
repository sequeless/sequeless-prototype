import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildCatalogue } from '../../src/core/catalogue.js';
import { isSupportedTemplate } from '../../src/core/template-forms.js';

const REAL_ENTRY = fileURLToPath(new URL('../fixtures/real-entrypoint.json', import.meta.url));
const REAL_DOC = fileURLToPath(new URL('../fixtures/real-apidoc.json', import.meta.url));
const ENTRY = 'http://localhost:8080/api/entrypoint';
const PRESENT = existsSync(REAL_ENTRY) && existsSync(REAL_DOC);

test(
  'the captured discovery documents give generic catalogue properties',
  { skip: PRESENT ? false : 'the real fixtures are added in the end-to-end step' },
  async () => {
    const entryText = readFileSync(REAL_ENTRY, 'utf8');
    const docText = readFileSync(REAL_DOC, 'utf8');
    const http = {
      async request(req) {
        return { status: 200, headers: {}, body: req.url === ENTRY ? entryText : docText, truncated: false };
      },
    };
    const ops = await buildCatalogue({ http, entrypoint: ENTRY, log: () => {} });
    assert.ok(ops.length > 0, 'the captured API has operations');
    const names = ops.map((op) => op.name);
    assert.equal(new Set(names).size, names.length, 'names are unique');
    for (const name of names) assert.match(name, /^[A-Za-z][A-Za-z0-9_.-]*$/);
    for (const op of ops) {
      assert.ok(isSupportedTemplate(op.template.replace(/^https?:\/\/[^/]+/, '')), `template of ${op.name}`);
      assert.ok(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(op.method), `method of ${op.name}`);
    }
  },
);
