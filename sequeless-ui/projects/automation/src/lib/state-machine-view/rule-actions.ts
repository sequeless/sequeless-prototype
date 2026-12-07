import type { Quad, Term } from '@rdfjs/types';
import type { ActionKind } from '@sequeless/core-api';
import { RDF, SQ, SQ_NS } from '@sequeless/rdf';
import type { RdfStore } from '@sequeless/rdf';
import { DataFactory } from 'n3';
import type { Quad_Object, Quad_Subject } from 'n3';

import type { ActionField, ActionValue, ActionView, Outcome, RuleReadOptions } from './rule-model';

const { blankNode, literal, namedNode, quad } = DataFactory;

const RDF_NS = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
const FIRST = namedNode(`${RDF_NS}first`);
const REST = namedNode(`${RDF_NS}rest`);
const NIL = namedNode(`${RDF_NS}nil`);
const RDF_TYPE = namedNode(RDF.type);
const ACTION = namedNode(SQ.action);

/**
 * The rdf class local name of each Side effect kind. This is the table `ACTION_CLASS` in rule-model.ts; rule-model
 * imports this file, so the copy here avoids an import cycle. Both are typed over ActionKind.
 */
const CLASS_NAME: Readonly<Record<ActionKind, string>> = {
  SET_PROPERTY: 'SetProperty',
  CREATE_OBJECT: 'CreateObject',
  WEBHOOK: 'Webhook',
  LOG: 'Log',
};

const KIND_OF_CLASS = new Map<string, ActionKind>(
  (Object.keys(CLASS_NAME) as ActionKind[]).map((kind) => [CLASS_NAME[kind], kind] as const),
);

/** Display labels for the parameters of a Side effect. A name not listed here is shown capitalised. */
const FIELD_LABEL: Partial<Record<string, string>> = {
  url: 'URL',
  method: 'Method',
  body: 'Body',
  message: 'Message',
  property: 'Property',
  expression: 'Value',
  value: 'Value',
};

/** The kinds the editor offers to add. CREATE_OBJECT is read and removed, never added here (decision 34). */
export const OFFERED_ACTION_KINDS: readonly ActionKind[] = ['SET_PROPERTY', 'WEBHOOK', 'LOG'];

/**
 * The Side effects of a transition, in list order. There is one view per list cell, so the index of a view is the
 * index {@link removeActionDelta} takes.
 */
export function readActions(
  store: RdfStore,
  transition: Term,
  options: RuleReadOptions,
): ActionView[] {
  const head = store.match(transition, ACTION, null)[0]?.object;
  return head ? listCells(store, head).map((cell) => readAction(store, cell, options)) : [];
}

/**
 * The quads that append one Side effect to the end of a transition's `sq:action` list, creating the list when there
 * is none. A blank value is skipped. A `property` value is written as the IRI `resolveProperty` returns for its name;
 * a name that does not resolve refuses the whole edit.
 */
export function addActionDelta(
  store: RdfStore,
  transition: Term,
  kind: ActionKind,
  values: readonly ActionValue[],
  resolveProperty: (name: string) => string | null,
): Outcome {
  if (kind === 'CREATE_OBJECT') {
    return { error: 'A new object is written in Turtle, not here.' };
  }
  const node = blankNode();
  const cell = blankNode();
  const added: Quad[] = [
    quad(node, RDF_TYPE, namedNode(`${SQ_NS}${CLASS_NAME[kind]}`)),
    quad(cell, FIRST, node),
    quad(cell, REST, NIL),
  ];
  for (const value of values) {
    const text = value.value.trim();
    if (text === '') {
      continue;
    }
    if (value.kind === 'literal') {
      added.push(quad(node, namedNode(value.predicate), literal(text)));
      continue;
    }
    const iri = resolveProperty(text);
    if (iri === null) {
      return { error: `Unknown property "${text}".` };
    }
    added.push(quad(node, namedNode(value.predicate), namedNode(iri)));
  }

  const link = store.match(transition, ACTION, null)[0];
  const cells = link ? listCells(store, link.object) : [];
  const last = cells[cells.length - 1];
  if (!link || last === undefined) {
    return {
      delta: {
        removed: link ? [link] : [],
        added: [...added, quad(transition as Quad_Subject, ACTION, cell)],
      },
    };
  }
  return {
    delta: {
      removed: store.match(last, REST, null),
      added: [...added, quad(last as Quad_Subject, REST, cell)],
    },
  };
}

/**
 * The quads that remove the Side effect at `index` of a transition's list, with the nodes it holds. An index outside
 * the list gives an empty delta, not an error.
 */
export function removeActionDelta(store: RdfStore, transition: Term, index: number): Outcome {
  const link = store.match(transition, ACTION, null)[0];
  const cells = link ? listCells(store, link.object) : [];
  const cell = cells[index];
  if (!link || cell === undefined) {
    return { delta: { added: [], removed: [] } };
  }
  const next = store.match(cell, REST, null)[0]?.object ?? NIL;
  const holder = store.match(cell, FIRST, null)[0]?.object;
  const gone = [...store.match(cell, null, null), ...(holder ? closure(store, holder) : [])];
  if (index === 0) {
    const newHead = quad(transition as Quad_Subject, ACTION, next as Quad_Object);
    return {
      delta: {
        removed: [link, ...gone],
        added: next.termType === 'BlankNode' ? [newHead] : [],
      },
    };
  }
  const previous = cells[index - 1];
  return {
    delta: {
      removed: [...store.match(previous, REST, null), ...gone],
      added: [quad(previous as Quad_Subject, REST, next as Quad_Object)],
    },
  };
}

function readAction(store: RdfStore, cell: Term, options: RuleReadOptions): ActionView {
  const node = store.match(cell, FIRST, null)[0]?.object ?? cell;
  const className = shortName(store.match(node, RDF_TYPE, null)[0]?.object.value ?? '');
  const kind: string = KIND_OF_CLASS.get(className) ?? (className || 'Unknown');
  const label = options.kindLabel(kind);
  if (kind === 'CREATE_OBJECT') {
    const type = textOf(store, node, SQ.type, options) ?? '';
    return {
      node,
      kind,
      label,
      summary: `a new ${type}`,
      fields: readAssignments(store, node, options),
      editable: false,
    };
  }
  const fields = readParameters(store, node, options);
  return { node, kind, label, summary: summaryOf(kind, fields), fields, editable: true };
}

function summaryOf(kind: string, fields: readonly ActionField[]): string {
  const value = (name: string): string => fields.find((field) => field.name === name)?.value ?? '';
  switch (kind) {
    case 'WEBHOOK':
      return `${value('method') || 'POST'} ${value('url')}`;
    case 'LOG':
      return `“${value('message')}”`;
    case 'SET_PROPERTY':
      return `${value('property')} = ${value('expression') || value('value')}`;
    default:
      return kind;
  }
}

/** Every predicate of a Side effect except its class, whose object is a name or a literal. */
function readParameters(store: RdfStore, node: Term, options: RuleReadOptions): ActionField[] {
  return store.match(node, null, null).flatMap((q): ActionField[] => {
    const value = termText(q.object, options);
    if (q.predicate.value === RDF.type || value === null) {
      return [];
    }
    const name = shortName(q.predicate.value);
    return [{ name, label: FIELD_LABEL[name] ?? capitalise(name), value }];
  });
}

/**
 * The assignments of a CreateObject, each shown as the property's label and its value (`sq:value`, else
 * `sq:expression`). An assignment with no property is left out.
 */
function readAssignments(store: RdfStore, node: Term, options: RuleReadOptions): ActionField[] {
  const head = store.match(node, namedNode(SQ.properties), null)[0]?.object;
  if (!head) {
    return [];
  }
  return listCells(store, head).flatMap((cell): ActionField[] => {
    const assignment = store.match(cell, FIRST, null)[0]?.object;
    if (!assignment) {
      return [];
    }
    const property = store.match(assignment, namedNode(SQ.property), null)[0]?.object;
    if (property?.termType !== 'NamedNode') {
      return [];
    }
    const label = options.labelOf(property.value);
    const value =
      textOf(store, assignment, SQ.value, options) ??
      textOf(store, assignment, SQ.expression, options) ??
      '';
    return [{ name: label, label, value }];
  });
}

/** The text of the first object of `predicate` on `subject`; null when there is none or it is a blank node. */
function textOf(
  store: RdfStore,
  subject: Term,
  predicate: string,
  options: RuleReadOptions,
): string | null {
  const object = store.match(subject, namedNode(predicate), null)[0]?.object;
  return object ? termText(object, options) : null;
}

/** A name is shown by its label; a literal by its text; a blank node has no text. */
function termText(term: Term, options: RuleReadOptions): string | null {
  if (term.termType === 'NamedNode') {
    return options.labelOf(term.value);
  }
  if (term.termType === 'Literal') {
    return term.value;
  }
  return null;
}

/** The cells of an rdf list, from `head`. A cell that repeats or is not a blank node ends the list. */
function listCells(store: RdfStore, head: Term): Term[] {
  const cells: Term[] = [];
  const seen = new Set<string>();
  let cell: Term = head;
  while (cell.termType === 'BlankNode' && !seen.has(cell.value)) {
    seen.add(cell.value);
    cells.push(cell);
    cell = store.match(cell, REST, null)[0]?.object ?? NIL;
  }
  return cells;
}

/** The quads of a blank node and of the blank nodes it holds, each node visited once. */
function closure(store: RdfStore, node: Term, seen = new Set<string>()): Quad[] {
  if (node.termType !== 'BlankNode' || seen.has(node.value)) {
    return [];
  }
  seen.add(node.value);
  const own = store.match(node, null, null);
  return [...own, ...own.flatMap((q) => closure(store, q.object, seen))];
}

function shortName(iri: string): string {
  return iri.slice(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1);
}

function capitalise(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}
