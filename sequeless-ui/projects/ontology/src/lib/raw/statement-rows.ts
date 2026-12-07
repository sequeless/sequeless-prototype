/**
 * Pure reading helpers for the statements editor. They name values, describe blank nodes, read RDF lists and typed
 * values, and collect owned blank nodes. They hold no state and use no Angular, so each rule is testable on a small store.
 */
import { OWL, RDF, SQ, XSD } from '@sequeless/rdf';
import type { RdfStore } from '@sequeless/rdf';
import type { Quad, Term } from '@rdfjs/types';
import { DataFactory } from 'n3';
import type { Quad_Object } from 'n3';

import { DATATYPE_NAMES, PREDICATES, show, TERM_NAMES } from '../shared/turtle-helpers';
import type { Prefixes } from '../shared/turtle-helpers';

const { namedNode, literal } = DataFactory;

export const RDF_NS = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
/** A list longer than this is read only up to here, so a broken list cannot hang the page. */
const MAX_LIST_ITEMS = 200;

/** How things are named: the document's prefixes, and the label of each thing the document declares. */
export interface Naming {
  readonly prefixes: Prefixes;
  labelOf(iri: string): string | undefined;
}

/** A thing's plain name: its name in TERM_NAMES, else its label, else its Turtle name. */
export function nameOf(term: Term, naming: Naming): string {
  return TERM_NAMES[term.value] ?? naming.labelOf(term.value) ?? show(term, naming.prefixes);
}

/** "Person (ex:Person)": the label where the thing has one, the Turtle name always. */
export function referenceName(term: Term, naming: Naming): string {
  const name = show(term, naming.prefixes);
  const label = TERM_NAMES[term.value] ?? DATATYPE_NAMES.find(([iri]) => iri === term.value)?.[1] ?? naming.labelOf(term.value);
  return label ? `${label} (${name})` : name;
}

/** A value as a person reads it: Yes or No for a boolean, the text of a literal, the name of a reference. */
export function valueText(term: Term, naming: Naming): string {
  if (term.termType === 'Literal') {
    return term.datatype.value === XSD.boolean ? (term.value === 'true' ? 'Yes' : 'No') : term.value;
  }
  return term.termType === 'BlankNode' ? '' : referenceName(term, naming);
}

/** The members of an RDF list (Turtle's round brackets), or null when the node is not one. */
export function listItems(store: RdfStore, node: Term): Term[] | null {
  const items: Term[] = [];
  let at: Term | undefined = node;
  while (at && at.value !== RDF_NS + 'nil' && items.length < MAX_LIST_ITEMS) {
    const first = store.match(at, namedNode(RDF_NS + 'first'), null)[0];
    if (!first) {
      return null;
    }
    items.push(first.object);
    at = store.match(at, namedNode(RDF_NS + 'rest'), null)[0]?.object;
  }
  return items;
}

/** The statements about a blank node, and about the blank nodes it holds, in turn. Named things are not followed. */
export function blankClosure(store: RdfStore, node: Term, seen = new Set<string>()): Quad[] {
  if (node.termType !== 'BlankNode' || seen.has(node.value)) {
    return [];
  }
  seen.add(node.value);
  const own = store.match(node, null, null);
  return [...own, ...own.flatMap((q) => blankClosure(store, q.object, seen))];
}

export interface NestedLine {
  depth: number;
  name: string;
  term: string;
  value: string;
}

/** Where a nested group is edited, when there is a place for it. */
export interface NestedWhere {
  note: string;
  text: string;
  link: string[];
  query: Record<string, string>;
}

/** A value that is itself a small group of statements: a rule, a transition, a list. */
export interface Nested {
  summary: string;
  lines: NestedLine[];
  where: NestedWhere | null;
  /** For a cardinality rule on a type: the field it names. */
  about: string | null;
}

const EDIT_AS_TURTLE: Pick<NestedWhere, 'text' | 'link' | 'query'> = { text: 'Edit as Turtle', link: ['/ontology/raw'], query: { view: 'code' } };

function localName(iri: string): string {
  return iri.slice(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1);
}

function describeCount(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}

/** A one-line description of a blank node: its list, its rule, its transition, or its type's name. */
export function summaryOf(store: RdfStore, node: Term, naming: Naming): string {
  const items = listItems(store, node);
  if (items) {
    return `A list of ${describeCount(items.length, 'item')}`;
  }
  const one = (iri: string) => store.match(node, namedNode(iri), null)[0]?.object ?? null;
  const type = one(RDF.type);
  if (type?.value === OWL.Restriction) {
    const field = one(OWL.onProperty);
    const name = field ? nameOf(field, naming) : 'a field';
    const values = (n: string) => `${n} value${n === '1' ? '' : 's'}`;
    const parts = [
      one(OWL.cardinality) && `Exactly ${values(one(OWL.cardinality)!.value)}`,
      one(OWL.minCardinality) && `At least ${values(one(OWL.minCardinality)!.value)}`,
      one(OWL.maxCardinality) && `At most ${values(one(OWL.maxCardinality)!.value)}`,
    ].filter(Boolean);
    return parts.length ? `${parts.join(' and ').replace(/ and A/g, ' and a')} for ${name}` : `A rule about ${name}`;
  }
  if (type?.value === SQ.Transition) {
    const from = one(SQ.from);
    const to = one(SQ.to);
    return `Transition “${one(SQ.name)?.value ?? '?'}”: ${from ? nameOf(from, naming) : '?'} → ${to ? nameOf(to, naming) : '?'}`;
  }
  return type ? nameOf(type, naming) : describeCount(store.match(node, null, null).length, 'nested statement');
}

/** The statements of a blank node, one line each, with blank nodes indented under the line that holds them. */
export function linesOf(store: RdfStore, node: Term, naming: Naming, depth = 0, seen = new Set<string>()): NestedLine[] {
  if (seen.has(node.value)) {
    return [];
  }
  seen.add(node.value);
  const child = (name: string, term: string, object: Term): NestedLine[] => [
    { depth, name, term, value: object.termType === 'BlankNode' ? summaryOf(store, object, naming) : valueText(object, naming) },
    ...(object.termType === 'BlankNode' ? linesOf(store, object, naming, depth + 1, seen) : []),
  ];
  const items = listItems(store, node);
  if (items) {
    return items.flatMap((item, i) => child(`Item ${i + 1}`, '', item));
  }
  return store.match(node, null, null).flatMap((q) => {
    const term = show(q.predicate, naming.prefixes);
    return child(PREDICATES[q.predicate.value]?.name ?? term, term, q.object);
  });
}

/**
 * Describes a blank node that is the value of a statement about `subject`. `where` names the place that edits it:
 * the rules editor for a transition, Edit as Turtle for the rest. `about` is set for a cardinality rule on a type.
 */
export function describeNested(store: RdfStore, node: Term, subject: { term: Term; kind: string }, naming: Naming): Nested {
  const isA = (iri: string) => store.match(node, namedNode(RDF.type), namedNode(iri)).length > 0;
  let where: NestedWhere | null = {
    note: 'A group of statements with no name of its own. This page lists it but has no form for it; it is changed as text.',
    ...EDIT_AS_TURTLE,
  };
  let about: string | null = null;
  if (isA(OWL.Restriction)) {
    about = subject.kind === 'Types' ? (store.match(node, namedNode(OWL.onProperty), null)[0]?.object.value ?? null) : null;
    where = {
      note: 'A rule about how many values a field takes. The field it names is not one this type has, so there is no control for it here; it is changed as text.',
      ...EDIT_AS_TURTLE,
    };
  } else if (isA(SQ.Transition)) {
    const type = store.match(subject.term, namedNode(SQ.appliesTo), null)[0]?.object.value;
    const name = store.match(node, namedNode(SQ.name), null)[0]?.object.value;
    where = type
      ? {
          note: 'A transition, with its trigger, condition and actions, is edited in the rules editor. That editor reads the imported schema, so import pending changes first.',
          text: `Open “${name ?? 'this transition'}” in the rules editor`,
          link: ['/automation', localName(type)],
          query: name ? { transition: name } : {},
        }
      : {
          note: 'A transition of a state machine that is not tied to a type yet. Add “Applies to type” first; then it opens in the rules editor.',
          text: '',
          link: [],
          query: {},
        };
  } else if (store.match(null, namedNode('http://www.w3.org/ns/shacl#property'), node).length) {
    where = { note: 'A validation rule for one field (a SHACL property shape). There is no form for validation rules yet; it is changed as text.', ...EDIT_AS_TURTLE };
  } else if (store.match(null, namedNode(SQ.derivedBy), node).length) {
    where = { note: 'The rule that computes this field. There is no form for computed fields yet; it is changed as text.', ...EDIT_AS_TURTLE };
  }
  return { summary: summaryOf(store, node, naming), lines: linesOf(store, node, naming), where, about };
}

/** Resolves `prefix:name` with the document's prefixes, or `<iri>`. Null when the prefix is not declared. */
export function resolveName(name: string, prefixes: Prefixes): ReturnType<typeof namedNode> | null {
  const iri = /^<(.+)>$/.exec(name);
  if (iri) {
    return namedNode(iri[1]);
  }
  const colon = name.indexOf(':');
  if (colon < 0) {
    return null;
  }
  const base = prefixes[name.slice(0, colon)];
  const local = name.slice(colon + 1);
  return base !== undefined && local ? namedNode(base + local) : null;
}

export type ParsedValue = { ok: true; term: Quad_Object } | { ok: false; message: string };

/**
 * A typed value for the advanced box. `prefix:name` is a reference, `true` and `false` are booleans, and a whole
 * number keeps its type. Anything else is text, and a reference with an unknown prefix is refused with a message.
 */
export function parseValue(text: string, prefixes: Prefixes): ParsedValue {
  if (/^<.+>$/.test(text) || /^[A-Za-z][\w-]*:[\w-]+$/.test(text)) {
    const node = resolveName(text, prefixes);
    return node
      ? { ok: true, term: node }
      : { ok: false, message: `“${text}” looks like a reference, but its prefix is not one this schema knows (${Object.keys(prefixes).join(', ')}).` };
  }
  if (text === 'true' || text === 'false') {
    return { ok: true, term: literal(text, namedNode(XSD.boolean)) };
  }
  return { ok: true, term: /^-?\d+$/.test(text) ? literal(text, namedNode(XSD.integer)) : literal(text) };
}
