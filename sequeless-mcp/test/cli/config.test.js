import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { ConfigError, readConfig, SERVER_NAME } from '../../src/cli/config.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const MAIN = join(HERE, '..', '..', 'src', 'cli', 'main.js');
const ENTRY = 'http://127.0.0.1:9/api/entrypoint';
const NUMBER_VARIABLES = [
  'SEQUELESS_MCP_CATALOGUE_TTL',
  'SEQUELESS_MCP_TIMEOUT',
  'SEQUELESS_MCP_MAX_RESULT_BYTES',
];
const BAD_NUMBERS = ['0', '-1', '1.5', 'abc'];

test('the server name is sequeless-mcp (D24)', () => {
  assert.equal(SERVER_NAME, 'sequeless-mcp');
});

test('defaults: TTL 300, timeout 30, result cap 262144, origin from the entry point', () => {
  const config = readConfig({ SEQUELESS_API_ENTRYPOINT: ENTRY });
  assert.equal(config.catalogueTtlSeconds, 300);
  assert.equal(config.timeoutSeconds, 30);
  assert.equal(config.maxResultBytes, 262144);
  assert.equal(config.entryOrigin, 'http://127.0.0.1:9');
  assert.equal(config.entrypoint, ENTRY);
  assert.equal(config.bearerToken, undefined);
});

test('a set token is kept; an empty token is absent', () => {
  assert.equal(readConfig({ SEQUELESS_API_ENTRYPOINT: ENTRY, SEQUELESS_API_TOKEN: 'abc' }).bearerToken, 'abc');
  assert.equal(readConfig({ SEQUELESS_API_ENTRYPOINT: ENTRY, SEQUELESS_API_TOKEN: '' }).bearerToken, undefined);
});

test('a missing entry point is a ConfigError that names SEQUELESS_API_ENTRYPOINT', () => {
  assert.throws(
    () => readConfig({}),
    (err) => err instanceof ConfigError && err.variable === 'SEQUELESS_API_ENTRYPOINT'
      && err.message.includes('SEQUELESS_API_ENTRYPOINT'),
  );
});

test('an entry point that is not an http or https URL is rejected', () => {
  assert.throws(() => readConfig({ SEQUELESS_API_ENTRYPOINT: 'ftp://example.invalid/x' }), ConfigError);
  assert.throws(() => readConfig({ SEQUELESS_API_ENTRYPOINT: 'not a url' }), ConfigError);
});

for (const variable of NUMBER_VARIABLES) {
  for (const bad of BAD_NUMBERS) {
    test(`${variable}=${bad} is rejected and named`, () => {
      assert.throws(
        () => readConfig({ SEQUELESS_API_ENTRYPOINT: ENTRY, [variable]: bad }),
        (err) => err instanceof ConfigError && err.variable === variable && err.message.includes(variable),
      );
    });
  }
}

test('a positive whole number is accepted for each variable', () => {
  const config = readConfig({
    SEQUELESS_API_ENTRYPOINT: ENTRY,
    SEQUELESS_MCP_CATALOGUE_TTL: '10',
    SEQUELESS_MCP_TIMEOUT: '5',
    SEQUELESS_MCP_MAX_RESULT_BYTES: '1024',
  });
  assert.equal(config.catalogueTtlSeconds, 10);
  assert.equal(config.timeoutSeconds, 5);
  assert.equal(config.maxResultBytes, 1024);
});

function runMain(env) {
  return spawnSync(process.execPath, [MAIN], {
    env: { PATH: process.env.PATH ?? '', ...env },
    input: '',
    encoding: 'utf8',
    timeout: 10000,
  });
}

test('a missing entry point exits 2 with the variable named on stderr and nothing on stdout', () => {
  const result = runMain({});
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /SEQUELESS_API_ENTRYPOINT/);
});

for (const variable of NUMBER_VARIABLES) {
  test(`an invalid ${variable} exits 2 before any protocol output`, () => {
    const result = runMain({ SEQUELESS_API_ENTRYPOINT: ENTRY, [variable]: '0' });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, new RegExp(variable));
  });
}
