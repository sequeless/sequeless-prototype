import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scanSpecifiers, violations } from './boundary-scan.js';

const CORE_FILES = [
  '../../src/core/uri-template.js',
  '../../src/core/input-shape.js',
  '../../src/core/result.js',
  '../../src/core/template-forms.js',
];

test('the W2b core files import no node: specifier, no Node built-in and no SDK package', () => {
  for (const rel of CORE_FILES) {
    const text = readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.deepEqual(violations(scanSpecifiers(text)), [], rel);
  }
});

test('the scan catches every banned form (self-test)', () => {
  const sample = [
    "import a from 'node:fs';",
    "import b from  'fs';",
    "import 'readline';",
    "const c = await import('zlib');",
    'const d = require("timers/promises");',
    "export * from 'fs/promises';",
    "import e from '@modelcontextprotocol/server';",
  ].join('\n');
  const caught = violations(scanSpecifiers(sample)).sort();
  assert.deepEqual(caught, [
    '@modelcontextprotocol/server',
    'fs',
    'fs/promises',
    'node:fs',
    'readline',
    'timers/promises',
    'zlib',
  ]);
});

test('the scan ignores relative specifiers and allows a package such as jsonld', () => {
  const sample = [
    "import x from './y.js';",
    "import j from 'jsonld';",
    "export { z } from '../w.js';",
  ].join('\n');
  assert.deepEqual(scanSpecifiers(sample), ['jsonld']);
  assert.deepEqual(violations(scanSpecifiers(sample)), []);
});
