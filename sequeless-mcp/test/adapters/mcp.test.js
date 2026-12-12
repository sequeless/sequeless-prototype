import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { startStub } from '../fixtures/stub-api/stub-api.js';

const MAIN = fileURLToPath(new URL('../../src/cli/main.js', import.meta.url));
const TOKEN = 'tok-SECRET-123';

/**
 * Starts src/cli/main.js and speaks newline-delimited JSON-RPC to it (no SDK client).
 * Records stderr and every stdout line so the tests can check both.
 */
function startServer(env) {
  const child = spawn(process.execPath, [MAIN], {
    env: { PATH: process.env.PATH ?? '', ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (chunk) => {
    stderr += chunk;
  });
  const stdoutLines = [];
  const pending = new Map();
  let nextId = 1;
  createInterface({ input: child.stdout }).on('line', (line) => {
    stdoutLines.push(line);
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    if (message.id !== undefined && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
  });
  const send = (message) => child.stdin.write(`${JSON.stringify(message)}\n`);
  return {
    child,
    stdoutLines,
    stderr: () => stderr,
    notify: (method, params) => send({ jsonrpc: '2.0', method, params }),
    request(method, params) {
      const id = nextId;
      nextId += 1;
      send({ jsonrpc: '2.0', id, method, params });
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`no response to ${method}`)), 15000);
        pending.set(id, (message) => {
          clearTimeout(timer);
          resolve(message);
        });
      });
    },
  };
}

async function connect(env) {
  const server = startServer(env);
  const initialized = await server.request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'test', version: '0' },
  });
  server.notify('notifications/initialized', {});
  return { server, initialized };
}

/** Calls a tool and checks that structuredContent equals the JSON of the one text item (D21). */
async function callTool(server, name, args) {
  const response = await server.request('tools/call', { name, arguments: args });
  assert.equal(response.error, undefined, JSON.stringify(response.error));
  const { result } = response;
  assert.deepEqual(result.structuredContent, JSON.parse(result.content[0].text));
  return result;
}

let stub;
let client;

before(async () => {
  stub = await startStub({ mode: 'ops' });
  client = await connect({ SEQUELESS_API_ENTRYPOINT: `${stub.origin}/api/entrypoint` });
});

after(async () => {
  client?.server.child.kill();
  await stub?.close();
});

test('the server answers initialize with its name and version from package.json, JSON-RPC only', () => {
  const { initialized } = client;
  assert.equal(initialized.result.serverInfo.name, 'sequeless-mcp');
  assert.equal(initialized.result.serverInfo.version, '0.1.0');
  for (const line of client.server.stdoutLines) JSON.parse(line);
});

test('tools/list gives exactly the three tools with their annotations and texts', async () => {
  const response = await client.server.request('tools/list', {});
  const tools = response.result.tools;
  assert.deepEqual(tools.map((tool) => tool.name), ['discover_operations', 'describe_operation', 'call_operation']);
  const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]));
  assert.equal(byName.discover_operations.title, 'Discover operations');
  assert.equal(byName.describe_operation.title, 'Describe operation');
  assert.equal(byName.call_operation.title, 'Call operation');
  assert.deepEqual(byName.discover_operations.annotations, { readOnlyHint: true, openWorldHint: true });
  assert.deepEqual(byName.describe_operation.annotations, { readOnlyHint: true, openWorldHint: true });
  assert.deepEqual(byName.call_operation.annotations, {
    readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true,
  });
  assert.equal(byName.discover_operations.description, 'List the operations available in this API workspace.');
  assert.equal(byName.call_operation.description, 'Run one operation with the given input.');
});

test('S7: each tool input has exactly its own top-level properties; name is required where listed', async () => {
  const response = await client.server.request('tools/list', {});
  const byName = Object.fromEntries(response.result.tools.map((tool) => [tool.name, tool]));
  assert.deepEqual(Object.keys(byName.discover_operations.inputSchema.properties).sort(), ['cursor', 'readOnly', 'text']);
  assert.deepEqual(Object.keys(byName.describe_operation.inputSchema.properties), ['name']);
  assert.deepEqual(Object.keys(byName.call_operation.inputSchema.properties).sort(), ['input', 'name']);
  assert.deepEqual(byName.describe_operation.inputSchema.required, ['name']);
  assert.deepEqual(byName.call_operation.inputSchema.required, ['name']);
  for (const tool of response.result.tools) {
    for (const forbidden of ['method', 'url', 'path', 'template', 'header', 'headers', 'status']) {
      assert.equal(Object.hasOwn(tool.inputSchema.properties, forbidden), false, `${tool.name} has ${forbidden}`);
    }
  }
});

test('discover_operations lists the four operations of the stub', async () => {
  const result = await callTool(client.server, 'discover_operations', {});
  assert.equal(result.isError, undefined);
  assert.deepEqual(result.structuredContent.operations.map((op) => op.name), [
    'Project.browse', 'Project.read', 'Project.edit', 'Project.delete',
  ]);
  assert.equal(result.structuredContent.nextCursor, null);
});

test('describe_operation gives the input, the returned class title and the outcomes', async () => {
  const result = await callTool(client.server, 'describe_operation', { name: 'Project.edit' });
  assert.equal(result.isError, undefined);
  assert.equal(result.structuredContent.returns, 'Project');
  assert.deepEqual(result.structuredContent.input.required.sort(), ['id', 'properties', 'version']);
  assert.equal(result.structuredContent.outcomes.length, 5);
});

test('call_operation read returns the echoed object, with the query expanded from the variables', async () => {
  const result = await callTool(client.server, 'call_operation', {
    name: 'Project.read', input: { id: 'p1', expand: 'owner' },
  });
  assert.equal(result.isError, undefined);
  assert.deepEqual(result.structuredContent.result, { id: 'p1', method: 'GET', query: 'expand=owner', body: null });
});

test('D34: a nested scalar stays a scalar and a nested array stays an array through call_operation', async () => {
  const result = await callTool(client.server, 'call_operation', {
    name: 'Project.edit',
    input: { id: 'p1', version: 3, properties: { name: 'Ada', owner: ['u1'] } },
  });
  assert.equal(result.isError, undefined);
  assert.deepEqual(result.structuredContent.result.body, {
    version: 3,
    properties: { name: 'Ada', owner: ['u1'] },
  });
});

test('a 204 gives a null result', async () => {
  const result = await callTool(client.server, 'call_operation', { name: 'Project.delete', input: { id: 'gone' } });
  assert.equal(result.isError, undefined);
  assert.deepEqual(result.structuredContent, { ok: true, result: null });
});

test('a 409 problem gives its title, detail and currentVersion, with isError', async () => {
  const result = await callTool(client.server, 'call_operation', { name: 'Project.read', input: { id: 'conflict' } });
  assert.equal(result.isError, true);
  assert.deepEqual(result.structuredContent, {
    ok: false,
    error: { title: 'Version conflict', detail: 'Expected version 3.', currentVersion: 4 },
  });
});

test('a body over the result cap is returned as text with truncated true', async () => {
  const result = await callTool(client.server, 'call_operation', { name: 'Project.read', input: { id: 'big' } });
  assert.equal(result.isError, undefined);
  assert.equal(result.structuredContent.truncated, true);
  assert.equal(typeof result.structuredContent.result, 'string');
});

test('an unknown operation gives isError with the does-not-exist title', async () => {
  const result = await callTool(client.server, 'call_operation', { name: 'Nope' });
  assert.equal(result.isError, true);
  assert.deepEqual(result.structuredContent, { ok: false, error: { title: 'The operation Nope does not exist.' } });
});

test('describe_operation of an unknown name gives isError', async () => {
  const result = await callTool(client.server, 'describe_operation', { name: 'Nope' });
  assert.equal(result.isError, true);
  assert.deepEqual(result.structuredContent, { title: 'The operation Nope does not exist.' });
});

test('an API with no operations lists none, without isError', async () => {
  const mainStub = await startStub({ mode: 'main' });
  const { server } = await connect({ SEQUELESS_API_ENTRYPOINT: `${mainStub.origin}/api/entrypoint` });
  try {
    const result = await callTool(server, 'discover_operations', {});
    assert.equal(result.isError, undefined);
    assert.deepEqual(result.structuredContent, { operations: [], nextCursor: null });
  } finally {
    server.child.kill();
    await mainStub.close();
  }
});

test('S4: the token never appears in stderr or in tool output, including on a failure', async () => {
  const { server } = await connect({
    SEQUELESS_API_ENTRYPOINT: `${stub.origin}/api/missing`,
    SEQUELESS_API_TOKEN: TOKEN,
  });
  try {
    const result = await callTool(server, 'discover_operations', {});
    assert.equal(result.isError, true);
    assert.deepEqual(result.structuredContent, { title: 'The entry point could not be read.' });
    assert.equal(server.stderr().includes(TOKEN), false);
    assert.equal(JSON.stringify(result).includes(TOKEN), false);
    for (const line of server.stdoutLines) assert.equal(line.includes(TOKEN), false);
  } finally {
    server.child.kill();
  }
});
