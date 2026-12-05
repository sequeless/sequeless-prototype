/**
 * PROTOTYPE, throwaway. The help copy and the small edit helpers both type-editor variants share. The copy
 * is hand-written from docs/architecture/sq-vocabulary.md and the query rules in core-api; the API has no
 * endpoint that describes these settings (see the gap issues).
 */
import { computed, inject } from '@angular/core';
import { readCardinality, readClasses, readProperties, relabel, setCardinality, SQ, XSD } from '@sequeless/rdf';
import type { Cardinality, Datatype, PropertyView, QuadDelta, RdfStore } from '@sequeless/rdf';
import { DataFactory, Writer } from 'n3';

import { OntologySession } from '../session/ontology-session';

const { namedNode, literal, quad } = DataFactory;

export interface Hint {
  title: string;
  what: string;
  effect: string;
  turtle: string;
}

export const HINTS: Record<string, Hint> = {
  typeLabel: {
    title: 'Type label',
    what: 'The name people see for this kind of object, in the Objects menu and on every page title.',
    effect: 'Only the display name changes. The IRI, the URL (/objects/Name) and stored objects stay as they are.',
    turtle: 'ex:Task sq:label "Task" .',
  },
  label: {
    title: 'Property label',
    what: 'The name people see on the form field, the table column and the filter.',
    effect: 'Only the display name changes. The API name (the last part of the IRI) and stored values stay.',
    turtle: 'ex:dueDate sq:label "Due date" .',
  },
  required: {
    title: 'Required',
    what: 'Whether an object must have a value for this property.',
    effect: 'When on, create and edit reject an object without a value. Existing objects without one stay as they are until someone edits them.',
    turtle: 'owl:minCardinality 1   (off: no minimum)',
  },
  many: {
    title: 'Allow several values',
    what: 'Whether this property holds one value or a list.',
    effect: 'A list cannot be filtered, sorted or used as a facet, and the API returns it as an array. Turn it off to make the property filterable.',
    turtle: 'owl:maxCardinality 1   (on: no maximum)',
  },
  facet: {
    title: 'Facet',
    what: 'Shows the distinct values with counts on the browse page, as one-click filters.',
    effect: 'Works only for single-valued properties. Best for a small set of values such as a status.',
    turtle: 'sq:facet true',
  },
  searchable: {
    title: 'Searchable',
    what: 'Includes this property in the free-text search box.',
    effect: 'Every word typed in the search box must occur in some searchable property of the object.',
    turtle: 'sq:searchable true',
  },
  indexed: {
    title: 'Indexed',
    what: 'Asks the store to prepare an index for this property when the ontology is imported.',
    effect: 'Filters and sorts on it stay fast as data grows. No visible change for users.',
    turtle: 'sq:indexed true',
  },
  hidden: {
    title: 'Hidden',
    what: 'Keeps the property out of tables and forms.',
    effect: 'Values are still stored and still returned by the API.',
    turtle: 'sq:hidden true',
  },
  readOnly: {
    title: 'Read-only',
    what: 'People cannot type a value; the system sets it.',
    effect: 'A derived property is always read-only. A written value for it is never accepted.',
    turtle: 'sq:readOnly true',
  },
  import: {
    title: 'Review & import',
    what: 'Nothing here is saved until you import. Edits live in this browser tab; Undo steps back through them.',
    effect: 'Import replaces the whole ontology for everyone, at once. There is no server-side dry run and no check that someone else imported since you loaded, so the last import wins.',
    turtle: 'POST /api/ontology   (text/turtle, whole document)',
  },
};

export const DATATYPE_HELP: Record<Datatype, string> = {
  STRING: 'Text. Example: "Draft invoice".',
  BOOLEAN: 'Yes or no.',
  INTEGER: 'Whole number. Example: 3.',
  LONG: 'Large whole number.',
  DECIMAL: 'Exact decimal, good for money and hours. Example: 7.5.',
  DOUBLE: 'Approximate decimal, for measurements.',
  DATE: 'Calendar date. Example: 2027-03-01.',
  TIME: 'Time of day. Example: 14:30:00. Can be matched for equality only.',
  DATE_TIME: 'Date and time. Example: 2027-03-01T14:30:00Z.',
  DURATION: 'Length of time. Example: PT72H is 72 hours. Can be matched for equality only.',
  ANY_URI: 'A link. Can be matched for equality only.',
};

export const FLAGS = ['facet', 'searchable', 'indexed', 'hidden', 'readOnly'] as const;
export type Flag = (typeof FLAGS)[number];

function setFlag(store: RdfStore, propertyIri: string, flag: Flag, on: boolean): QuadDelta {
  const subject = namedNode(propertyIri);
  const predicate = namedNode(SQ[flag]);
  return {
    removed: store.match(subject, predicate, null),
    added: on ? [quad(subject, predicate, literal('true', namedNode(XSD.boolean)))] : [],
  };
}

export interface PropertyRow {
  view: PropertyView;
  name: string;
  cardinality: Cardinality;
  sentence: string;
  consequences: string[];
}

function localName(iri: string): string {
  return iri.slice(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1);
}

/** What the current settings mean for someone using the Objects pages. */
function consequences(p: PropertyView, c: Cardinality): string[] {
  const single = c.max === 1;
  const computedOnRead = p.derivation !== null && !p.derivation.materialised;
  const queryable = single && !computedOnRead;
  return [
    p.hidden ? '✗ Hidden from tables and forms' : '✓ Shown as a table column and a form field',
    c.min >= 1 ? '✓ Must be filled in to save' : '· Optional',
    queryable ? '✓ Can be filtered and sorted' : `✗ Cannot be filtered or sorted (${single ? 'computed on read' : 'holds several values'})`,
    p.facet ? (queryable ? '✓ Offered as a one-click facet with counts' : '⚠ Marked as a facet, but ignored while it cannot be filtered') : '· Not a facet',
    p.searchable ? '✓ Found by the free-text search box' : '· Not found by free-text search',
    p.readOnly ? '✗ People cannot edit it' : '✓ Editable',
  ];
}

function sentence(p: PropertyView, c: Cardinality, classes: ReadonlyMap<string, string>): string {
  const kind = p.kind === 'attribute' ? p.datatype.toLowerCase().replace('_', ' ') : `link to ${classes.get(p.targetTypeIri) ?? localName(p.targetTypeIri)}`;
  const count = c.max === 1 ? (c.min >= 1 ? 'exactly one, required' : 'at most one, optional') : c.min >= 1 ? 'one or more' : 'any number';
  const flags = FLAGS.filter((f) => p[f]).join(', ');
  return `${kind} · ${count}${p.derivation ? ' · computed' : ''}${flags ? ' · ' + flags : ''}`;
}

/** The view-model and the edits both variants use; each variant creates one in its constructor. */
export function typeEditing(typeIri: () => string) {
  const session = inject(OntologySession);
  const store = () => {
    session.revision();
    return session.store();
  };
  const cls = computed(() => {
    const s = store();
    return s ? (readClasses(s).find((c) => c.iri === typeIri()) ?? null) : null;
  });
  const rows = computed<PropertyRow[]>(() => {
    const s = store();
    if (!s) {
      return [];
    }
    const classes = new Map(readClasses(s).map((c) => [c.iri, c.label ?? localName(c.iri)]));
    return readProperties(s)
      .filter((p) => p.domainIri === typeIri())
      .map((view) => {
        const cardinality = readCardinality(s, typeIri(), view.iri);
        return { view, name: localName(view.iri), cardinality, sentence: sentence(view, cardinality, classes), consequences: consequences(view, cardinality) };
      });
  });
  const apply = (make: (s: RdfStore) => QuadDelta) => {
    const s = session.store();
    if (s) {
      const delta = make(s);
      if (delta.added.length || delta.removed.length) {
        session.apply(delta);
      }
    }
  };
  return {
    session,
    cls,
    rows,
    localName,
    relabel: (iri: string, label: string) => label.trim() && apply((s) => relabel(s, iri, label.trim())),
    setRequired: (row: PropertyRow, on: boolean) =>
      apply((s) => setCardinality(s, typeIri(), row.view.iri, { min: on ? 1 : 0, max: row.cardinality.max })),
    setMany: (row: PropertyRow, on: boolean) =>
      apply((s) => setCardinality(s, typeIri(), row.view.iri, { min: row.cardinality.min, max: on ? null : 1 })),
    setFlag: (row: PropertyRow, flag: Flag, on: boolean) => apply((s) => setFlag(s, row.view.iri, flag, on)),
    /** The triples whose subject is this IRI, as Turtle, so the reader sees what a control writes. */
    turtleOf: (iri: string): string => {
      const s = store();
      if (!s) {
        return '';
      }
      const writer = new Writer({ prefixes: session.baseDocument()?.prefixes ?? {} });
      writer.addQuads(s.match(namedNode(iri), null, null) as never);
      let out = '';
      writer.end((_e, result: string) => (out = result));
      return out.replace(/^@prefix[^\n]*\n/gm, '').trim();
    },
  };
}
