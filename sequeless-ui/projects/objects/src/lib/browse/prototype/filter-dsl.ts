/**
 * PROTOTYPE, throwaway. A browser-side reading of the sequeless-filter DSL (docs/filter-dsl.md in that
 * repository), limited to what GET /api/objects/{type} can express today: conditions joined by `and`.
 * `or`, parentheses, the `any` wildcard and `is like` are recognised and refused with a message, because
 * the REST API cannot take them (issue #285). The real parser and completion engine live in filter-core.
 */
import { isRelationshipProperty } from '@sequeless/core-api';
import type { FilterClause, FilterOperator, PropertyResponse } from '@sequeless/core-api';

type Op = FilterOperator | 'like';

/** Canonical phrase first, then aliases, as in the DSL's operator table. */
const OPERATORS: readonly { op: Op; phrases: readonly string[]; unary?: boolean }[] = [
  { op: 'gte', phrases: ['>=', 'is greater than or equal to', 'gte'] },
  { op: 'lte', phrases: ['<=', 'is less than or equal to', 'lte'] },
  { op: 'ne', phrases: ['is not', '!=', 'is not equal to', 'not equals'] },
  { op: 'in', phrases: ['is in', 'in'] },
  { op: 'like', phrases: ['is like', 'like', 'is not like', 'not like'] },
  { op: 'eq', phrases: ['is', '=', 'is equal to', 'equal to', 'equals'] },
  { op: 'gt', phrases: ['>', 'is greater than', 'gt'] },
  { op: 'lt', phrases: ['<', 'is less than', 'lt'] },
  { op: 'contains', phrases: ['contains'] },
  { op: 'startswith', phrases: ['starts with', 'starts_with'] },
  { op: 'notnull', phrases: ['exists'], unary: true },
  { op: 'isnull', phrases: ['does not exist', 'not exists'], unary: true },
];
const BY_LENGTH = OPERATORS.flatMap((o) => o.phrases.map((phrase) => ({ ...o, phrase }))).sort((a, b) => b.phrase.length - a.phrase.length);
const ORDERED = ['INTEGER', 'LONG', 'DECIMAL', 'DOUBLE', 'DATE', 'DATE_TIME'];
const NUMERIC = ['INTEGER', 'LONG', 'DECIMAL', 'DOUBLE'];

/** The operators the server accepts for a property (DefaultObjectQueryService.operatorApplicable). */
export function operatorsFor(p: PropertyResponse): Op[] {
  const base: Op[] = ['eq', 'ne', 'in', 'notnull', 'isnull'];
  if (isRelationshipProperty(p)) {
    return base;
  }
  return [...base, ...(ORDERED.includes(p.datatype) ? (['gt', 'gte', 'lt', 'lte'] as Op[]) : []), ...(p.datatype === 'STRING' ? (['contains', 'startswith'] as Op[]) : [])];
}

export const canonical = (op: Op): string => OPERATORS.find((o) => o.op === op)!.phrases[0];

/** Splits on a keyword that stands outside quotes and brackets. */
function splitTop(text: string, keyword: 'and' | 'or'): string[] {
  const parts: string[] = [];
  let quote = '';
  let depth = 0;
  let start = 0;
  const re = new RegExp(`^\\s+${keyword}\\s+`, 'i');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      quote = c === quote ? '' : quote;
    } else if (c === "'" || c === '"') {
      quote = c;
    } else if (c === '[' || c === '(') {
      depth++;
    } else if (c === ']' || c === ')') {
      depth--;
    } else if (depth === 0 && /\s/.test(c)) {
      const m = re.exec(text.slice(i));
      if (m) {
        parts.push(text.slice(start, i));
        start = i + m[0].length;
        i = start - 1;
      }
    }
  }
  parts.push(text.slice(start));
  return parts;
}

function unquote(raw: string): string {
  const v = raw.trim();
  const q = v[0];
  return (q === "'" || q === '"') && v.endsWith(q) && v.length > 1 ? v.slice(1, -1).split(q + q).join(q) : v;
}

export interface Parsed {
  filters: FilterClause[];
  errors: string[];
}

export function parseFilter(text: string, property: (name: string) => PropertyResponse | undefined, toId: (property: string, label: string) => string): Parsed {
  const filters: FilterClause[] = [];
  const errors: string[] = [];
  if (text.trim() === '') {
    return { filters, errors };
  }
  if (splitTop(text, 'or').length > 1 || /^\s*\(/.test(text)) {
    errors.push('“or” and parentheses are part of the filter language, but the REST API only joins conditions with “and” today (issue #285).');
    return { filters, errors };
  }
  for (const clause of splitTop(text, 'and').map((c) => c.trim()).filter(Boolean)) {
    const m = /^([A-Za-z_][\w.]*)\s*(.*)$/.exec(clause);
    if (!m) {
      errors.push(`Cannot read “${clause}”. A condition is: field, operator, value.`);
      continue;
    }
    const [, path, rest] = m;
    if (path.toLowerCase() === 'any') {
      errors.push('“any” (match any field) is not available over the REST API yet (issue #285). Use the search box for free text.');
      continue;
    }
    const p = property(path);
    if (!p) {
      errors.push(`There is no field “${path}”.`);
      continue;
    }
    const lower = rest.toLowerCase();
    const found = BY_LENGTH.find((o) => lower.startsWith(o.phrase) && (/^\W/.test(o.phrase) || /^($|[\s'"\[])/.test(lower.slice(o.phrase.length))));
    if (!found) {
      errors.push(rest ? `“${rest.split(/\s/)[0]}” is not an operator. Try: ${operatorsFor(p).map(canonical).join(', ')}.` : `${path}: add an operator, for example “${path} is …”.`);
      continue;
    }
    if (found.op === 'like') {
      errors.push('“is like” is not available over the REST API yet (issue #285). Use “contains” or “starts with”.');
      continue;
    }
    if (!operatorsFor(p).includes(found.op)) {
      errors.push(`“${found.phrase}” does not apply to ${p.label}. It accepts: ${operatorsFor(p).map(canonical).join(', ')}.`);
      continue;
    }
    const value = rest.slice(found.phrase.length).trim();
    if (found.unary) {
      filters.push({ property: path, op: found.op });
    } else if (value === '') {
      errors.push(`${path} ${found.phrase}: add a value.`);
    } else if (value.toLowerCase() === 'null' && (found.op === 'eq' || found.op === 'ne')) {
      filters.push({ property: path, op: found.op === 'eq' ? 'isnull' : 'notnull' });
    } else if (found.op === 'in') {
      const items = (/^\[(.*)\]$/.exec(value)?.[1] ?? value).match(/'(?:[^']|'')*'|"(?:[^"]|"")*"|[^,\s][^,]*/g) ?? [];
      filters.push({ property: path, op: 'in', value: items.map((v) => toId(path, unquote(v))) });
    } else {
      filters.push({ property: path, op: found.op, value: toId(path, unquote(value)) });
    }
  }
  return { filters, errors };
}

/** Canonical DSL text for the current filters: strings single-quoted, numbers and booleans bare. */
export function serializeFilter(filters: readonly FilterClause[], property: (name: string) => PropertyResponse | undefined, toLabel: (property: string, id: string) => string): string {
  const literal = (name: string, raw: string) => {
    const p = property(name);
    const bare = p && !isRelationshipProperty(p) && (NUMERIC.includes(p.datatype) || p.datatype === 'BOOLEAN');
    return bare ? raw : `'${toLabel(name, raw).split("'").join("''")}'`;
  };
  return filters
    .map((c) => {
      if (c.op === 'isnull' || c.op === 'notnull') {
        return `${c.property} ${canonical(c.op)}`;
      }
      const values = Array.isArray(c.value) ? c.value : [c.value as string];
      return c.op === 'in' ? `${c.property} is in [${values.map((v) => literal(c.property, v)).join(', ')}]` : `${c.property} ${canonical(c.op)} ${literal(c.property, values[0])}`;
    })
    .join(' and ');
}

export interface Completion {
  /** What the cursor is on, shown above the list. */
  expecting: 'field' | 'operator' | 'value' | 'and';
  /** Index in the text from which a chosen option replaces. */
  from: number;
  options: { label: string; hint: string; insert: string }[];
}

/** What could come next at the end of the text: the same four positions filter-core's CompletionEngine names. */
export function completeFilter(text: string, fields: readonly PropertyResponse[], values: (property: string) => readonly { value: string; hint: string }[]): Completion {
  const clauses = splitTop(text, 'and');
  const clause = clauses[clauses.length - 1];
  const start = text.length - clause.length;
  const lead = clause.length - clause.trimStart().length;
  const body = clause.trimStart();
  const m = /^([A-Za-z_][\w.]*)(\s+)(.*)$/.exec(body);
  const fieldOptions = (prefix: string) =>
    fields
      .filter((p) => p.name.toLowerCase().startsWith(prefix.toLowerCase()) || p.label.toLowerCase().startsWith(prefix.toLowerCase()))
      .map((p) => ({ label: p.name, hint: `${p.label} · ${isRelationshipProperty(p) ? 'link' : p.datatype.toLowerCase().replace('_', ' ')}`, insert: p.name + ' ' }));
  if (!m) {
    return { expecting: 'field', from: start + lead, options: fieldOptions(body) };
  }
  const [, path, gap, rest] = m;
  const p = fields.find((f) => f.name === path);
  if (!p) {
    return { expecting: 'field', from: start + lead, options: fieldOptions(path) };
  }
  const restFrom = start + lead + path.length + gap.length;
  const lower = rest.toLowerCase();
  const found = BY_LENGTH.find((o) => o.op !== 'like' && lower.startsWith(o.phrase) && /^($|[\s'"\[\d-])/.test(lower.slice(o.phrase.length)));
  const typingOperator = !found || (lower === found.phrase && operatorsFor(p).some((op) => canonical(op).startsWith(lower) && canonical(op) !== lower));
  if (typingOperator) {
    const options = operatorsFor(p)
      .map(canonical)
      .filter((phrase) => phrase.startsWith(lower))
      .map((phrase) => ({ label: phrase, hint: '', insert: phrase + (OPERATORS.find((o) => o.phrases[0] === phrase)?.unary ? ' and ' : phrase === 'is in' ? ' [' : ' ') }));
    return { expecting: 'operator', from: restFrom, options };
  }
  if (found!.unary) {
    return { expecting: 'and', from: text.length, options: /\s$/.test(text) ? [{ label: 'and', hint: 'add another condition', insert: 'and ' }] : [] };
  }
  const valueText = rest.slice(found!.phrase.length);
  const valueFrom = restFrom + found!.phrase.length;
  const list = found!.op === 'in';
  const closed = list ? /\]\s*$/.test(valueText) : /^\s*('(?:[^']|'')*'|"[^"]*"|[^\s'"]+)\s+$/.test(valueText);
  if (closed) {
    return { expecting: 'and', from: text.length, options: [{ label: 'and', hint: 'add another condition', insert: (/\s$/.test(text) ? '' : ' ') + 'and ' }] };
  }
  // The item being typed: after the last comma or the opening bracket for a list, else the whole value.
  const cut = list ? Math.max(valueText.lastIndexOf(','), valueText.lastIndexOf('[')) + 1 : 0;
  const partial = valueText.slice(cut).trim().replace(/^['"]/, '').toLowerCase();
  const bare = !isRelationshipProperty(p) && (NUMERIC.includes(p.datatype) || p.datatype === 'BOOLEAN');
  const options = values(p.name)
    .filter((v) => v.value.toLowerCase().startsWith(partial))
    .map((v) => ({ label: v.value, hint: v.hint, insert: (cut || !list ? ' ' : '') + (bare ? v.value : `'${v.value.split("'").join("''")}'`) + (list ? '' : ' ') }));
  return { expecting: 'value', from: valueFrom + cut, options };
}
