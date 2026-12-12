import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { scanSpecifiers, violations } from './boundary-scan.js';

const CORE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'core');

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return entry.endsWith('.js') ? [path] : [];
  });
}

test('src/core imports no node: specifier, no Node built-in and no MCP SDK package (check 2)', () => {
  const files = sourceFiles(CORE);
  assert.ok(files.length > 0, 'expected source files under src/core');
  for (const file of files) {
    const bad = violations(scanSpecifiers(readFileSync(file, 'utf8')));
    assert.deepEqual(bad, [], `${file} imports a forbidden specifier`);
  }
});
