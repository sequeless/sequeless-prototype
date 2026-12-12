/**
 * URI template expansion for the three supported forms (D10): simple {x}, simple list {x,y}
 * and form-style query {?x,y}. Values are percent-encoded so that only the RFC 3986 unreserved
 * set stays as it is (S5).
 */
import { isSupportedTemplate, TEMPLATE_EXPRESSION } from './template-forms.js';

const ENCODER = new TextEncoder();
const UNRESERVED_ASCII = /^[A-Za-z0-9\-._~]$/;

/** Thrown when a template uses a form outside the three supported ones. */
export class UnsupportedTemplateError extends Error {
  constructor() {
    super('The URI template uses an unsupported form.');
    this.name = 'UnsupportedTemplateError';
  }
}

/**
 * Percent-encodes a value: every UTF-8 byte except the unreserved set becomes %XX (upper case).
 * @param {string|number|boolean} value
 * @returns {string}
 */
export function percentEncode(value) {
  let out = '';
  for (const byte of ENCODER.encode(String(value))) {
    const char = String.fromCharCode(byte);
    out += byte < 128 && UNRESERVED_ASCII.test(char)
      ? char
      : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
  }
  return out;
}

/** A variable counts as set when it is an own property and is neither undefined nor null. */
function isSet(variables, name) {
  return Object.hasOwn(variables, name) && variables[name] !== undefined && variables[name] !== null;
}

function expression(body, variables) {
  const query = body.startsWith('?');
  const names = (query ? body.slice(1) : body).split(',');
  const set = names.filter((name) => isSet(variables, name));
  if (set.length === 0) return '';
  if (query) {
    return `?${set.map((name) => `${name}=${percentEncode(variables[name])}`).join('&')}`;
  }
  return set.map((name) => percentEncode(variables[name])).join(',');
}

/**
 * Expands a template with the given variables. Unset variables expand to nothing.
 * @param {string} template a template in one of the three supported forms
 * @param {Record<string, string|number|boolean>} variables
 * @returns {string}
 * @throws {UnsupportedTemplateError} when the template uses another form
 */
export function expand(template, variables) {
  if (!isSupportedTemplate(template)) throw new UnsupportedTemplateError();
  const values = variables ?? {};
  const pattern = new RegExp(TEMPLATE_EXPRESSION.source, 'g');
  return template.replace(pattern, (_match, body) => expression(body, values));
}
