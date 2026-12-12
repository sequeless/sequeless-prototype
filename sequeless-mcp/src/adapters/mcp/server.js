import { Server } from '@modelcontextprotocol/server';
import { runTool, TOOLS } from './tools.js';

/**
 * Builds the MCP server over the core facade. The SDK is used here and in the CLI entry only (A1, D12).
 * @param {{core: object, serverInfo: {name: string, version: string}}} options
 * @returns {Server}
 */
export function createMcpServer({ core, serverInfo }) {
  const server = new Server(serverInfo, { capabilities: { tools: {} } });
  server.setRequestHandler('tools/list', async () => ({ tools: TOOLS }));
  server.setRequestHandler('tools/call', async (request) =>
    runTool(core, request.params.name, request.params.arguments),
  );
  return server;
}
