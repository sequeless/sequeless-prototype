#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createHttpAdapter } from '../adapters/http/http-adapter.js';
import { createMcpServer } from '../adapters/mcp/server.js';
import { createCore } from '../core/index.js';
import { ConfigError, readConfig, SERVER_NAME } from './config.js';

/** The largest discovery document read (D19), in bytes. */
const DOCUMENT_MAX_BYTES = 4194304;

function writeStderrLine(message) {
  process.stderr.write(`${message}\n`);
}

function main() {
  let config;
  try {
    config = readConfig(process.env);
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err;
    writeStderrLine(err.message);
    process.exitCode = 2;
    return;
  }
  const version = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
  const shared = {
    timeoutMs: config.timeoutSeconds * 1000,
    bearerToken: config.bearerToken,
    entryOrigin: config.entryOrigin,
  };
  const core = createCore({
    documentHttp: createHttpAdapter({ ...shared, maxBytes: DOCUMENT_MAX_BYTES }),
    callHttp: createHttpAdapter({ ...shared, maxBytes: config.maxResultBytes }),
    entrypoint: config.entrypoint,
    ttlSeconds: config.catalogueTtlSeconds,
    now: Date.now,
    log: writeStderrLine,
  });
  const server = createMcpServer({ core, serverInfo: { name: SERVER_NAME, version } });
  serveStdio(() => server);
}

main();
