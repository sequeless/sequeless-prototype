/**
 * Helper for the boundary tests (not a test file). It reads the module specifiers of a source
 * text and reports the ones that break the core rule: no node: specifier, no Node built-in and
 * no MCP SDK package (check 2).
 */
import { builtinModules } from 'node:module';

const PATTERNS = [
  /\bfrom\s*(['"])([^'"\n]+)\1/g,
  /\bimport\s*(['"])([^'"\n]+)\1/g,
  /\bimport\s*\(\s*(['"])([^'"\n]+)\1\s*\)/g,
  /\brequire\s*\(\s*(['"])([^'"\n]+)\1\s*\)/g,
];

/**
 * The module specifiers of a source text, in order of the pattern that found them.
 * Relative specifiers are ignored.
 * @param {string} sourceText
 * @returns {string[]}
 */
export function scanSpecifiers(sourceText) {
  const found = [];
  for (const pattern of PATTERNS) {
    for (const match of sourceText.matchAll(pattern)) found.push(match[2]);
  }
  return found.filter((specifier) => !specifier.startsWith('.') && !specifier.startsWith('/'));
}

/**
 * The specifiers that break the rule.
 * @param {string[]} specifiers
 * @returns {string[]}
 */
export function violations(specifiers) {
  return specifiers.filter((specifier) => {
    if (specifier.startsWith('node:')) return true;
    if (specifier.startsWith('@modelcontextprotocol/')) return true;
    return builtinModules.includes(specifier.split('/')[0]);
  });
}
