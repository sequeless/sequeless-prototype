/**
 * The HTTP adapter: the only module that touches the network. It implements the
 * HttpPort typedef from src/core/types.js with the global fetch.
 */

const TIMEOUT_MESSAGE = 'The request timed out.';
const NETWORK_MESSAGE = 'The server could not be reached.';

/**
 * A transport problem. Core recognises it by its name, never by importing this module.
 */
export class TransportError extends Error {
  /**
   * @param {'timeout'|'network'} kind
   * @param {string} message
   */
  constructor(kind, message) {
    super(message);
    this.name = 'TransportError';
    this.kind = kind;
  }
}

/**
 * @param {{timeoutMs: number, bearerToken?: string, entryOrigin: string, maxBytes: number}} options
 * @returns {import('../../core/types.js').HttpPort}
 */
export function createHttpAdapter({ timeoutMs, bearerToken, entryOrigin, maxBytes }) {
  const trustedOrigin = new URL(entryOrigin).origin;
  const options = { timeoutMs, bearerToken, trustedOrigin, maxBytes };
  return {
    request: (req) => send(req, options),
  };
}

/**
 * @param {import('../../core/types.js').HttpRequest} req
 * @param {{timeoutMs: number, bearerToken?: string, trustedOrigin: string, maxBytes: number}} options
 * @returns {Promise<import('../../core/types.js').HttpResponse>}
 */
async function send(req, { timeoutMs, bearerToken, trustedOrigin, maxBytes }) {
  try {
    const headers = withoutAuthorization(req.headers ?? {});
    // The bearer token goes only to the entry origin (S2); any other Authorization is dropped above.
    if (bearerToken && new URL(req.url).origin === trustedOrigin) {
      headers.Authorization = `Bearer ${bearerToken}`;
    }
    /** @type {RequestInit} */
    const init = {
      method: req.method,
      headers,
      redirect: 'manual', // S3: a 3xx is a result, never followed
      signal: AbortSignal.timeout(timeoutMs),
    };
    if (req.body !== undefined) init.body = req.body;
    const response = await fetch(req.url, init);
    const body = await readCut(response.body, maxBytes);
    return {
      status: response.status,
      headers: headersToRecord(response.headers),
      body: body.text,
      truncated: body.truncated,
    };
  } catch (err) {
    throw toTransportError(err);
  }
}

/**
 * @param {Record<string, string>} headers
 * @returns {Record<string, string>}
 */
function withoutAuthorization(headers) {
  const kept = {};
  for (const [name, value] of Object.entries(headers)) {
    if (name.toLowerCase() !== 'authorization') kept[name] = value;
  }
  return kept;
}

/**
 * Lower-case names come from the Headers iterator; repeated values are joined with ", ".
 * @param {Headers} headers
 * @returns {Record<string, string>}
 */
function headersToRecord(headers) {
  const record = {};
  for (const [name, value] of headers) {
    record[name] = record[name] === undefined ? value : `${record[name]}, ${value}`;
  }
  return record;
}

/**
 * Reads at most maxBytes bytes, stopping the stream at the byte limit (S6). One byte past
 * the limit is read so that a longer body can be told from an exact-length one. When the
 * body is truncated, the cut backs off by at most three bytes while the byte just past it
 * is a UTF-8 continuation byte, so that no character is split (D30).
 * @param {ReadableStream<Uint8Array> | null} stream
 * @param {number} maxBytes
 * @returns {Promise<{text: string, truncated: boolean}>}
 */
async function readCut(stream, maxBytes) {
  if (!stream) return { text: '', truncated: false };
  const reader = stream.getReader();
  const wanted = maxBytes + 1;
  const chunks = [];
  let total = 0;
  while (total < wanted) {
    const { done, value } = await reader.read();
    if (done) break;
    const take = Math.min(value.byteLength, wanted - total);
    chunks.push(value.subarray(0, take));
    total += take;
  }
  if (total === wanted) await reader.cancel().catch(() => {});
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  if (total < wanted) return { text: decode(bytes), truncated: false };
  let cut = maxBytes;
  for (let steps = 0; steps < 3 && isContinuation(bytes[cut]); steps += 1) cut -= 1;
  return { text: decode(bytes.subarray(0, Math.max(cut, 0))), truncated: true };
}

/**
 * @param {number | undefined} byte
 * @returns {boolean}
 */
function isContinuation(byte) {
  return byte !== undefined && (byte & 0xc0) === 0x80;
}

/**
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function decode(bytes) {
  return new TextDecoder('utf-8').decode(bytes);
}

/**
 * A TimeoutError from AbortSignal.timeout gives kind 'timeout'; every other failure gives
 * kind 'network'. The messages are fixed, so no token or URL can reach them (S4).
 * @param {unknown} err
 * @returns {TransportError}
 */
function toTransportError(err) {
  if (err && err.name === 'TimeoutError') return new TransportError('timeout', TIMEOUT_MESSAGE);
  return new TransportError('network', NETWORK_MESSAGE);
}
