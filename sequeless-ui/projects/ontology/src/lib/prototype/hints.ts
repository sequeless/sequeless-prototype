/**
 * PROTOTYPE, throwaway. The help copy and the small edit helpers both type-editor variants share. The copy
 * is hand-written from docs/architecture/sq-vocabulary.md and the query rules in core-api; the API has no
 * endpoint that describes these settings (see the gap issues).
 */
import { computed, inject } from '@angular/core';
import { RDF, readCardinality, readClasses, readProperties, relabel, setCardinality, SQ, XSD } from '@sequeless/rdf';
import type { Cardinality, ClassView, Datatype, PropertyView, QuadDelta, RdfStore } from '@sequeless/rdf';
import type { Quad } from '@rdfjs/types';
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
  cardinality: {
    title: 'How many values',
    what: 'Whether an object must have a value for this field, and whether it holds one value or a list. This is the field\u2019s cardinality.',
    effect: 'A minimum of 1 or more makes the field required: create and edit reject an object without a value. A field that allows more than one value is a list: it cannot be filtered, sorted or used as a facet, and the API returns it as an array.',
    turtle: 'owl:minCardinality 1 ; owl:maxCardinality 3   (no line: no limit)',
  },
  order: {
    title: 'Field order',
    what: 'The order of table columns, form fields and the lines on a card; the first visible field is the card\u2019s heading.',
    effect: 'A field has one position number, shared by every type that has it. So the arrows reorder this type\u2019s own fields among the positions they already hold; inherited fields keep the position set on their own type.',
    turtle: 'sq:displayOrder 3',
  },
  displayLabel: {
    title: 'Use as the object\u2019s name',
    what: 'The value shown wherever another object links to one of these, for example in a facet or a link, instead of an internal id.',
    effect: 'One field per type, and only an attribute can be it. If several are marked, the first in field order wins. It does not pick the heading of a card: that is the first visible field, so move this field to the top if it should be both.',
    turtle: 'sq:displayLabel true',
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

/** Rewrites `sq:displayOrder` so the given properties hold the given positions; unchanged ones are left alone. */
function setDisplayOrder(store: RdfStore, positions: readonly { iri: string; order: number }[]): QuadDelta {
  const predicate = namedNode(SQ.displayOrder);
  const removed: Quad[] = [];
  const added: Quad[] = [];
  for (const { iri, order } of positions) {
    const subject = namedNode(iri);
    const old = store.match(subject, predicate, null);
    if (old.length !== 1 || old[0].object.value !== String(order)) {
      removed.push(...old);
      added.push(quad(subject, predicate, literal(String(order), namedNode(XSD.integer))));
    }
  }
  return { removed, added };
}

/** Marks one property (or none) of the given ones as the display label: `sq:displayLabel true` on it, off the others. */
function setDisplayLabel(store: RdfStore, propertyIris: readonly string[], chosen: string | null): QuadDelta {
  const predicate = namedNode(SQ.displayLabel);
  const removed = propertyIris.filter((iri) => iri !== chosen).flatMap((iri) => store.match(namedNode(iri), predicate, null));
  const subject = chosen ? namedNode(chosen) : null;
  const on = subject ? store.match(subject, predicate, null) : [];
  if (subject && !on.some((q) => q.object.value === 'true')) {
    return { removed: [...removed, ...on], added: [quad(subject, predicate, literal('true', namedNode(XSD.boolean)))] };
  }
  return { removed, added: [] };
}

/** The four everyday cardinalities; anything else is "Custom". */
export const CARDINALITY_PRESETS: readonly { key: string; label: string; min: number; max: number | null }[] = [
  { key: '0..1', label: 'Optional, one value (0..1)', min: 0, max: 1 },
  { key: '1..1', label: 'Required, one value (1..1)', min: 1, max: 1 },
  { key: '0..many', label: 'Optional list (0..many)', min: 0, max: null },
  { key: '1..many', label: 'Required list (1..many)', min: 1, max: null },
];

export function rangeOf(c: Cardinality): string {
  return `${c.min}..${c.max ?? 'many'}`;
}

export interface PropertyRow {
  view: PropertyView;
  name: string;
  cardinality: Cardinality;
  /** The cardinality as a range, "0..1" or "1..many". */
  range: string;
  /** `owl:FunctionalProperty`: single-valued by its own declaration, whatever the type says. */
  functional: boolean;
  /** Carries `sq:displayLabel true`. */
  displayLabel: boolean;
  sentence: string;
  consequences: string[];
}

export interface InheritedGroup {
  type: ClassView;
  name: string;
  label: string;
  rows: PropertyRow[];
}

export interface CardPreview {
  title: { label: string; sample: string } | null;
  lines: { iri: string; label: string; sample: string; inherited: boolean }[];
  hidden: string[];
  /** The field whose value names the object where another object links to it, if any. */
  nameField: string | null;
  /** More than one field is marked as the name; the first in order wins. */
  nameClash: boolean;
}

const SAMPLES: Record<Datatype, string> = {
  STRING: '',
  BOOLEAN: 'Yes',
  INTEGER: '3',
  LONG: '1200',
  DECIMAL: '7.5',
  DOUBLE: '0.25',
  DATE: '2027-03-01',
  TIME: '14:30',
  DATE_TIME: '2027-03-01 14:30',
  DURATION: '72 hours',
  ANY_URI: 'https://example.org',
};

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
  const preset = CARDINALITY_PRESETS.find((x) => x.min === c.min && x.max === c.max);
  const count = preset ? preset.label.toLowerCase() : `${c.min >= 1 ? 'required' : 'optional'}, ${c.max === null ? `${c.min} or more` : `${c.min} to ${c.max}`} values (${rangeOf(c)})`;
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
  /** The type's super-types, nearest first. */
  const ancestors = computed<ClassView[]>(() => {
    const s = store();
    if (!s) {
      return [];
    }
    const byIri = new Map(readClasses(s).map((c) => [c.iri, c]));
    const out: ClassView[] = [];
    let level = byIri.get(typeIri())?.superClassIris ?? [];
    while (level.length) {
      const found = level.map((iri) => byIri.get(iri)).filter((c): c is ClassView => !!c && !out.includes(c) && c.iri !== typeIri());
      out.push(...found);
      level = found.flatMap((c) => c.superClassIris);
    }
    return out;
  });
  /** Rows for the properties declared on `domainIri`, with the cardinality that applies on this type. */
  const rowsOf = (s: RdfStore, domainIri: string, restrictedOn: readonly string[]): PropertyRow[] => {
    const classes = new Map(readClasses(s).map((c) => [c.iri, c.label ?? localName(c.iri)]));
    const isTrue = (iri: string, predicate: string) => s.match(namedNode(iri), namedNode(predicate), null).some((q) => q.object.value === 'true');
    return readProperties(s)
      .filter((p) => p.domainIri === domainIri)
      .map((view) => {
        const functional = s.match(namedNode(view.iri), namedNode(RDF.type), namedNode('http://www.w3.org/2002/07/owl#FunctionalProperty')).length > 0;
        const cardinality: Cardinality = { min: 0, max: functional ? 1 : null };
        for (const typeIri of restrictedOn) {
          const c = readCardinality(s, typeIri, view.iri);
          cardinality.min = Math.max(cardinality.min, c.min);
          cardinality.max = c.max === null ? cardinality.max : cardinality.max === null ? c.max : Math.min(cardinality.max, c.max);
        }
        return {
          view,
          name: localName(view.iri),
          cardinality,
          range: rangeOf(cardinality),
          functional,
          displayLabel: isTrue(view.iri, SQ.displayLabel),
          sentence: sentence(view, cardinality, classes),
          consequences: consequences(view, cardinality),
        };
      });
  };
  const rows = computed<PropertyRow[]>(() => {
    const s = store();
    return s ? rowsOf(s, typeIri(), [typeIri()]) : [];
  });
  /** The properties the type gets from its super-types, read-only here, one group per super-type. */
  const inherited = computed<InheritedGroup[]>(() => {
    const s = store();
    if (!s) {
      return [];
    }
    const chain = [typeIri(), ...ancestors().map((c) => c.iri)];
    return ancestors()
      .map((type) => ({ type, name: localName(type.iri), label: type.label ?? localName(type.iri), rows: rowsOf(s, type.iri, chain) }))
      .filter((g) => g.rows.length);
  });
  /** A sample card, the way the browse page draws one: fields in (position, IRI) order, as the server sorts them. */
  const card = computed<CardPreview>(() => {
    const s = store();
    const classes = new Map((s ? readClasses(s) : []).map((c) => [c.iri, c.label ?? localName(c.iri)]));
    const own = new Set(rows().map((r) => r.view.iri));
    const all = [...rows(), ...inherited().flatMap((g) => g.rows)].sort(
      (a, b) => (a.view.order ?? Infinity) - (b.view.order ?? Infinity) || (a.view.iri < b.view.iri ? -1 : 1),
    );
    const sample = (r: PropertyRow) => {
      const label = r.view.label ?? r.name;
      const one = r.view.kind === 'relationship' ? `A ${classes.get(r.view.targetTypeIri) ?? localName(r.view.targetTypeIri)}` : SAMPLES[r.view.datatype] || `Example ${label.toLowerCase()}`;
      return r.cardinality.max === 1 ? one : `${one}, …`;
    };
    const shown = all.filter((r) => !r.view.hidden).map((r) => ({ iri: r.view.iri, label: r.view.label ?? r.name, sample: sample(r), inherited: !own.has(r.view.iri) }));
    const names = all.filter((r) => r.displayLabel && r.view.kind === 'attribute');
    return {
      title: shown[0] ? { ...shown[0], sample: shown[0].sample.replace(/, …$/, '') } : null,
      lines: shown.slice(1),
      hidden: all.filter((r) => r.view.hidden).map((r) => r.view.label ?? r.name),
      nameField: names[0] ? (names[0].view.label ?? names[0].name) : null,
      nameClash: names.length > 1,
    };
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
    inherited,
    card,
    localName,
    setCardinality: (row: PropertyRow, c: Cardinality) => apply((s) => setCardinality(s, typeIri(), row.view.iri, c)),
    /** Moves one of the type's own fields up (-1) or down (+1) among the positions its own fields hold; one undo step. */
    move: (row: PropertyRow, by: -1 | 1) => {
      const list = rows();
      const from = list.indexOf(row);
      const to = from + by;
      if (from < 0 || to < 0 || to >= list.length) {
        return;
      }
      const orders = list.map((r) => r.view.order);
      const usable = orders.every((o) => o !== null) && new Set(orders).size === orders.length;
      const slots = usable ? (orders as number[]) : list.map((_, i) => i + 1);
      const moved = [...list];
      moved.splice(to, 0, ...moved.splice(from, 1));
      apply((s) => setDisplayOrder(s, moved.map((r, i) => ({ iri: r.view.iri, order: slots[i] }))));
    },
    setDisplayLabel: (row: PropertyRow, on: boolean) => apply((s) => setDisplayLabel(s, rows().map((r) => r.view.iri), on ? row.view.iri : null)),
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
