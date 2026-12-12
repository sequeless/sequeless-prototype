/**
 * The three MCP tools over the core facade (D21). Output is the core's object: structuredContent
 * holds it, and one text item holds the same object as JSON. Failures set isError.
 */

const NAME_REQUIRED = 'The operation name is required.';
const REQUEST_FAILED = 'The request failed.';

/** The MCP tool list: names, titles, descriptions, raw JSON Schema inputs and annotations. */
export const TOOLS = [
  {
    name: 'discover_operations',
    title: 'Discover operations',
    description: 'List the operations available in this API workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description: 'Only operations whose name, title or description contains this text.',
        },
        readOnly: {
          type: 'boolean',
          description: 'true for operations that only read, false for the others.',
        },
        cursor: {
          type: 'string',
          description: 'The nextCursor of the previous page.',
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'describe_operation',
    title: 'Describe operation',
    description: 'Describe one operation: its input, what it returns and its possible outcomes.',
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'The operation name, as listed by discover_operations.',
        },
      },
      required: ['name'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: 'call_operation',
    title: 'Call operation',
    description: 'Run one operation with the given input.',
    inputSchema: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'The operation name, as listed by discover_operations.',
        },
        input: {
          type: 'object',
          description: 'The operation input, as described by describe_operation.',
        },
      },
      required: ['name'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
];

/**
 * A tool result: the output object as structuredContent and as one JSON text item.
 * @param {object} output
 * @param {boolean} isError
 */
function toolResult(output, isError) {
  const result = {
    content: [{ type: 'text', text: JSON.stringify(output) }],
    structuredContent: output,
  };
  if (isError) result.isError = true;
  return result;
}

/** The error object of a thrown facade error (a ToolError), or the generic failure title. */
function errorOutput(err) {
  return err?.toolError ?? { title: REQUEST_FAILED };
}

/**
 * Runs one tool call against the core facade.
 * @param {{
 *   discover: Function, describe: Function, call: Function
 * }} core the facade from createCore
 * @param {string} name the tool name
 * @param {Record<string, unknown>} args the tool arguments
 */
export async function runTool(core, name, args) {
  const input = args ?? {};
  try {
    if (name === 'discover_operations') {
      return toolResult(await core.discover(input), false);
    }
    if (name === 'describe_operation') {
      if (typeof input.name !== 'string') return toolResult({ title: NAME_REQUIRED }, true);
      return toolResult(await core.describe({ name: input.name }), false);
    }
    if (name === 'call_operation') {
      if (typeof input.name !== 'string') {
        return toolResult({ ok: false, error: { title: NAME_REQUIRED } }, true);
      }
      const outcome = await core.call({ name: input.name, input: input.input });
      return toolResult(outcome, !outcome.ok);
    }
    throw new Error(`Unknown tool: ${name}`);
  } catch (err) {
    if (name === 'call_operation') {
      return toolResult({ ok: false, error: errorOutput(err) }, true);
    }
    return toolResult(errorOutput(err), true);
  }
}
