/**
 * Shapes an HTTP response or a transport failure into a call outcome (D17, D18).
 * Works on strings only: byte-level cutting happens in the adapter (D30).
 */

const FAILED = 'The request failed.';
const PROBLEM_TYPE = 'application/problem+json';
const TRANSPORT_TITLES = {
  timeout: 'The request timed out.',
  network: 'The server could not be reached.',
};
/** Problem members that are not passed on: type, status and instance are dropped, title and detail are named. */
const DROPPED_PROBLEM_MEMBERS = new Set(['type', 'status', 'instance', 'title', 'detail']);

/** Removes every key that starts with '@', at any depth and inside arrays. */
function stripAt(value) {
  if (Array.isArray(value)) return value.map(stripAt);
  if (value !== null && typeof value === 'object') {
    const kept = Object.entries(value)
      .filter(([key]) => !key.startsWith('@'))
      .map(([key, inner]) => [key, stripAt(inner)]);
    return Object.fromEntries(kept);
  }
  return value;
}

/**
 * The outcome of a 2xx response. A truncated body is returned as text and never parsed (D18).
 * A non-JSON body is returned as a string; an empty body gives null.
 * @param {import('./types.js').HttpResponse} response
 * @returns {import('./types.js').CallOutcome}
 */
export function shapeSuccess(response) {
  if (response.truncated) return { ok: true, result: response.body, truncated: true };
  if (response.body.trim() === '') return { ok: true, result: null };
  let parsed;
  try {
    parsed = JSON.parse(response.body);
  } catch {
    return { ok: true, result: response.body };
  }
  return { ok: true, result: stripAt(parsed) };
}

/** The error object of a failed response: a problem document's title, detail and extension members (D17). */
function failureError(response) {
  const contentType = (response.headers?.['content-type'] ?? '').toLowerCase();
  if (response.truncated || !contentType.includes(PROBLEM_TYPE)) return { title: FAILED };
  let problem;
  try {
    problem = JSON.parse(response.body);
  } catch {
    return { title: FAILED };
  }
  if (problem === null || typeof problem !== 'object' || Array.isArray(problem)) return { title: FAILED };
  const title = typeof problem.title === 'string' && problem.title !== '' ? problem.title : FAILED;
  const extensions = Object.entries(problem).filter(([key]) => !DROPPED_PROBLEM_MEMBERS.has(key));
  const error = { ...Object.fromEntries(extensions), title };
  if (typeof problem.detail === 'string') error.detail = problem.detail;
  return error;
}

/**
 * The outcome of a non-2xx response (D17). The status code is never shown.
 * @param {import('./types.js').HttpResponse} response
 * @returns {import('./types.js').CallOutcome}
 */
export function shapeFailure(response) {
  return { ok: false, error: failureError(response) };
}

/**
 * The outcome of a transport failure: a one-line title by kind, no detail.
 * @param {{kind?: string}} err a TransportError (duck-typed)
 * @returns {import('./types.js').CallOutcome}
 */
export function transportFailure(err) {
  const kind = err?.kind;
  const title = typeof kind === 'string' && Object.hasOwn(TRANSPORT_TITLES, kind)
    ? TRANSPORT_TITLES[kind]
    : FAILED;
  return { ok: false, error: { title } };
}
