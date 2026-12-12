import { buildCatalogue } from './catalogue.js';
import { inputShape, splitInput } from './input-shape.js';
import { shapeFailure, shapeSuccess, transportFailure } from './result.js';
import { expand } from './uri-template.js';

const ACCEPT = 'application/ld+json, application/json;q=0.9';
const PAGE_SIZE = 50;
const CURSOR_PATTERN = /^[0-9]+$/;
const CURSOR_NOT_VALID = 'The cursor is not valid.';
const REQUEST_FAILED = 'The request failed.';

/** An Error that carries the ToolError the caller shows (the shape the core promises). */
function toolFailure(title) {
  return Object.assign(new Error(title), { toolError: { title } });
}

function toolErrorOf(err) {
  return err?.toolError ?? { title: REQUEST_FAILED };
}

function summaryOf(operation) {
  return {
    name: operation.name,
    title: operation.title,
    description: operation.description,
    readOnly: operation.readOnly,
    destructive: operation.destructive,
  };
}

function matchesText(operation, text) {
  const needle = text.toLowerCase();
  return [operation.name, operation.title, operation.description].some((part) =>
    part.toLowerCase().includes(needle),
  );
}

/**
 * The cursor is the decimal offset of the next page. It must be digits only and no larger than
 * the number of operations after filtering (D15).
 * @returns {number} the offset
 */
function offsetOf(cursor, count) {
  if (typeof cursor !== 'string' || !CURSOR_PATTERN.test(cursor)) throw toolFailure(CURSOR_NOT_VALID);
  const offset = Number(cursor);
  if (offset > count) throw toolFailure(CURSOR_NOT_VALID);
  return offset;
}

/**
 * The core facade: discovers and calls the operations of one API (D26).
 * @param {{
 *   documentHttp: import('./types.js').HttpPort,
 *   callHttp: import('./types.js').HttpPort,
 *   entrypoint: string,
 *   ttlSeconds: number,
 *   now: () => number,
 *   log?: (message: string) => void
 * }} options
 */
export function createCore({ documentHttp, callHttp, entrypoint, ttlSeconds, now, log }) {
  const ttlMs = ttlSeconds * 1000;
  /** @type {{operations: object[], builtAt: number} | null} */
  let cache = null;
  /** @type {Promise<object[]> | null} */
  let inFlight = null;

  // Concurrent callers share one build; a failed build leaves nothing cached (so the next call retries).
  function build() {
    if (inFlight === null) {
      inFlight = buildCatalogue({ http: documentHttp, entrypoint, log }).then(
        (operations) => {
          cache = { operations, builtAt: now() };
          inFlight = null;
          return operations;
        },
        (err) => {
          inFlight = null;
          throw err;
        },
      );
    }
    return inFlight;
  }

  function catalogue() {
    if (cache !== null && now() - cache.builtAt < ttlMs) return Promise.resolve(cache.operations);
    return build();
  }

  // An unknown name rebuilds the catalogue once; a second miss means the operation does not exist.
  async function findOperation(name) {
    const known = (operations) => operations.find((operation) => operation.name === name);
    const operation = known(await catalogue());
    if (operation !== undefined) return operation;
    return known(await build());
  }

  return {
    /**
     * @param {{text?: string, readOnly?: boolean, cursor?: string}} [query]
     */
    async discover({ text, readOnly, cursor } = {}) {
      const operations = await catalogue();
      const matched = operations.filter(
        (operation) =>
          (text === undefined || matchesText(operation, text)) &&
          (readOnly === undefined || operation.readOnly === readOnly),
      );
      const offset = cursor === undefined ? 0 : offsetOf(cursor, matched.length);
      const page = matched.slice(offset, offset + PAGE_SIZE);
      const next = offset + PAGE_SIZE < matched.length ? String(offset + PAGE_SIZE) : null;
      return { operations: page.map(summaryOf), nextCursor: next };
    },

    /**
     * @param {{name: string}} query
     */
    async describe({ name }) {
      const operation = await findOperation(name);
      if (operation === undefined) throw toolFailure(`The operation ${name} does not exist.`);
      return {
        ...summaryOf(operation),
        input: inputShape(operation),
        returns: operation.returns,
        outcomes: operation.outcomes,
      };
    },

    /**
     * Calls one operation. It never rejects for an API or catalogue problem (the outcome carries it).
     * @param {{name: string, input?: Record<string, unknown>}} query
     * @returns {Promise<import('./types.js').CallOutcome>}
     */
    async call({ name, input } = {}) {
      let operation;
      try {
        operation = await findOperation(name);
      } catch (err) {
        return { ok: false, error: toolErrorOf(err) };
      }
      if (operation === undefined) {
        return { ok: false, error: { title: `The operation ${name} does not exist.` } };
      }
      const split = splitInput(operation, input ?? {});
      if (!split.ok) return split;
      let url;
      try {
        url = expand(operation.template, split.variables);
      } catch {
        return { ok: false, error: { title: REQUEST_FAILED } };
      }
      const headers = { Accept: ACCEPT };
      const request = { method: operation.method, url, headers };
      if (split.body !== null) {
        headers['Content-Type'] = 'application/json';
        request.body = JSON.stringify(split.body);
      }
      let response;
      try {
        response = await callHttp.request(request);
      } catch (err) {
        if (err?.name === 'TransportError') return transportFailure(err);
        throw err;
      }
      return response.status >= 200 && response.status < 300
        ? shapeSuccess(response)
        : shapeFailure(response);
    },
  };
}
