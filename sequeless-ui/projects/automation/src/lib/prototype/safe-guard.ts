/**
 * PROTOTYPE, throwaway. Reads a guard without running it as code. Guard text comes from the ontology, which
 * other people author, so it must never reach `eval` or `new Function`. This accepts only: literals,
 * `self.<name>`, parentheses, `!`, unary `-`, and the operators || && == != < <= > >= + - * /. Anything else
 * (calls, indexing, other identifiers) is refused with a message. It is not JEXL; the server is the authority.
 */
type Value = string | number | boolean | null;

const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|(self\.[A-Za-z_]\w*)|(true|false|null)\b|(\|\||&&|==|!=|<=|>=|[<>+\-*/!()]))/y;
const LEVELS: readonly (readonly string[])[] = [['||'], ['&&'], ['==', '!='], ['<', '<=', '>', '>='], ['+', '-'], ['*', '/']];

export function evaluateGuard(guard: string, self: Readonly<Record<string, unknown>>): boolean {
  const tokens: { kind: 'value' | 'op'; value: Value; op: string }[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < guard.length) {
    if (/^\s*$/.test(guard.slice(TOKEN.lastIndex))) {
      break;
    }
    const at = TOKEN.lastIndex;
    const m = TOKEN.exec(guard);
    if (!m) {
      throw new Error(`cannot read “${guard.slice(at).trim().slice(0, 20)}” here`);
    }
    if (m[1] !== undefined) {
      tokens.push({ kind: 'value', value: Number(m[1]), op: '' });
    } else if (m[2] !== undefined || m[3] !== undefined) {
      tokens.push({ kind: 'value', value: (m[2] ?? m[3]).replace(/\\(.)/g, '$1'), op: '' });
    } else if (m[4] !== undefined) {
      const name = m[4].slice(5);
      const raw = Object.prototype.hasOwnProperty.call(self, name) ? self[name] : null;
      const one = Array.isArray(raw) ? (raw.length ? raw[0] : null) : raw;
      tokens.push({ kind: 'value', value: one === undefined || typeof one === 'object' ? null : (one as Value), op: '' });
    } else if (m[5] !== undefined) {
      tokens.push({ kind: 'value', value: m[5] === 'null' ? null : m[5] === 'true', op: '' });
    } else {
      tokens.push({ kind: 'op', value: null, op: m[6] });
    }
  }
  let i = 0;
  const peek = () => (tokens[i]?.kind === 'op' ? tokens[i].op : '');

  const primary = (): Value => {
    const t = tokens[i++];
    if (!t) {
      throw new Error('the expression ends too early');
    }
    if (t.kind === 'value') {
      return t.value;
    }
    if (t.op === '(') {
      const v = binary(0);
      if (tokens[i++]?.op !== ')') {
        throw new Error('a “)” is missing');
      }
      return v;
    }
    if (t.op === '!') {
      return !primary();
    }
    if (t.op === '-') {
      return -Number(primary());
    }
    throw new Error(`“${t.op}” is not expected here`);
  };

  const apply = (op: string, a: Value, b: Value): Value => {
    switch (op) {
      case '||': return Boolean(a) || Boolean(b);
      case '&&': return Boolean(a) && Boolean(b);
      case '==': return a === b;
      case '!=': return a !== b;
      case '<': return a !== null && b !== null && a < b;
      case '<=': return a !== null && b !== null && a <= b;
      case '>': return a !== null && b !== null && a > b;
      case '>=': return a !== null && b !== null && a >= b;
      case '+': return typeof a === 'string' || typeof b === 'string' ? String(a ?? '') + String(b ?? '') : Number(a) + Number(b);
      case '-': return Number(a) - Number(b);
      case '*': return Number(a) * Number(b);
      default: return Number(a) / Number(b);
    }
  };

  function binary(level: number): Value {
    if (level === LEVELS.length) {
      return primary();
    }
    let left = binary(level + 1);
    while (LEVELS[level].includes(peek())) {
      const op = tokens[i++].op;
      left = apply(op, left, binary(level + 1));
    }
    return left;
  }

  const result = binary(0);
  if (i < tokens.length) {
    throw new Error(`“${tokens[i].op || tokens[i].value}” is not expected here`);
  }
  return Boolean(result);
}
