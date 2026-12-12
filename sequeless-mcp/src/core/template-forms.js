/**
 * The three URI template forms the MCP accepts: simple {x}, simple list {x,y}
 * and form-style query {?x,y}. Variable names are [A-Za-z0-9_]+ (D10).
 */

/** Matches one {...} expression; group 1 is its body. Build a fresh RegExp from `source` to avoid lastIndex state. */
export const TEMPLATE_EXPRESSION = /\{([^{}]*)\}/g;

const SUPPORTED_BODY = /^\??[A-Za-z0-9_]+(,[A-Za-z0-9_]+)*$/;

/**
 * True when every expression in the template is one of the three supported forms
 * and no brace remains outside the expressions.
 * @param {string} template
 * @returns {boolean}
 */
export function isSupportedTemplate(template) {
  if (typeof template !== 'string') return false;
  const pattern = new RegExp(TEMPLATE_EXPRESSION.source, 'g');
  let outside = '';
  let last = 0;
  let match;
  while ((match = pattern.exec(template)) !== null) {
    if (!SUPPORTED_BODY.test(match[1])) return false;
    outside += template.slice(last, match.index);
    last = match.index + match[0].length;
  }
  outside += template.slice(last);
  return !/[{}]/.test(outside);
}
