/** Reading helpers for the Turtle editors: how a term is written, the subjects of a document, the changes against the loaded one, and the snippets and predicate names the editors offer. */
import { OWL, RDF, RDFS, SQ, XSD } from '@sequeless/rdf';
import type { RdfStore } from '@sequeless/rdf';
import type { Quad, Term } from '@rdfjs/types';

export type Prefixes = Readonly<Record<string, string>>;

/** A term the way a person writes it in Turtle: `ex:Task`, `"text"`, `42`, `[ … ]`. */
export function show(term: Term, prefixes: Prefixes): string {
  if (term.termType === 'Literal') {
    return /#(integer|decimal|boolean|nonNegativeInteger)$/.test(term.datatype.value) ? term.value : JSON.stringify(term.value);
  }
  if (term.termType === 'BlankNode') {
    return '[ … ]';
  }
  if (term.value === RDF.type) {
    return 'a';
  }
  for (const [name, iri] of Object.entries(prefixes)) {
    if (term.value.startsWith(iri) && /^[\w-]*$/.test(term.value.slice(iri.length))) {
      return `${name}:${term.value.slice(iri.length)}`;
    }
  }
  return `<${term.value}>`;
}

const KINDS: readonly [string, string][] = [
  [OWL.Class, 'Types'],
  [OWL.DatatypeProperty, 'Attributes'],
  [OWL.ObjectProperty, 'Relationships'],
  [SQ.StateMachine, 'State machines'],
  [SQ.State, 'States'],
  ['http://www.w3.org/ns/shacl#NodeShape', 'Validation shapes'],
];

export interface Subject {
  term: Term;
  name: string;
  /** The `sq:label` (or `rdfs:label`), when the thing has one. */
  label: string | null;
  kind: string;
  triples: number;
}

/** Every named subject, grouped by what it is. */
export function subjects(store: RdfStore, prefixes: Prefixes): Subject[] {
  const seen = new Map<string, Subject>();
  for (const q of store.quads()) {
    if (q.subject.termType !== 'NamedNode') {
      continue;
    }
    let s = seen.get(q.subject.value);
    if (!s) {
      s = { term: q.subject, name: show(q.subject, prefixes), label: null, kind: 'Other', triples: 0 };
      seen.set(q.subject.value, s);
    }
    s.triples++;
    if (q.predicate.value === RDF.type) {
      s.kind = KINDS.find(([iri]) => iri === q.object.value)?.[1] ?? s.kind;
    }
    if (q.object.termType === 'Literal' && (q.predicate.value === SQ.label || (q.predicate.value === RDFS.label && s.label === null))) {
      s.label = q.object.value;
    }
  }
  const order = [...KINDS.map(([, k]) => k), 'Other'];
  return [...seen.values()].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.name.localeCompare(b.name));
}

const key = (q: Quad) => `${q.subject.value} ${q.predicate.value} ${q.object.termType}:${q.object.value}`;
const named = (q: Quad) => q.subject.termType !== 'BlankNode' && q.object.termType !== 'BlankNode';

/** Triples added and removed against the loaded document. Blank-node triples are left out: their labels change on every parse. */
export function changes(base: readonly Quad[], now: readonly Quad[], prefixes: Prefixes): { added: string[]; removed: string[] } {
  const line = (q: Quad) => `${show(q.subject, prefixes)} ${show(q.predicate, prefixes)} ${show(q.object, prefixes)}`;
  const baseKeys = new Set(base.filter(named).map(key));
  const nowKeys = new Set(now.filter(named).map(key));
  return {
    added: now.filter((q) => named(q) && !baseKeys.has(key(q))).map(line),
    removed: base.filter((q) => named(q) && !nowKeys.has(key(q))).map(line),
  };
}

export const SNIPPETS: readonly { label: string; text: string }[] = [
  { label: 'Type', text: '\nex:NewType a owl:Class ;\n    sq:label "New type" .\n' },
  {
    label: 'Attribute',
    text: '\nex:newAttribute a owl:DatatypeProperty ;\n    rdfs:domain ex:Task ;\n    rdfs:range xsd:string ;\n    sq:label "New attribute" ;\n    sq:facet false ;\n    sq:searchable false .\n',
  },
  {
    label: 'Relationship',
    text: '\nex:newLink a owl:ObjectProperty ;\n    rdfs:domain ex:Task ;\n    rdfs:range ex:Person ;\n    sq:label "New link" .\n',
  },
  {
    label: 'Transition',
    text: '\n        [ a sq:Transition ; sq:name "newTransition" ;\n          sq:from ex:Draft ; sq:to ex:Active ;\n          sq:trigger sq:UserAction ;\n          sq:guard "self.owner != null" ;\n          sq:guardMessage "Explain why it is not allowed" ] ,\n',
  },
  { label: 'Webhook action', text: '\n              [ a sq:Webhook ;\n                sq:url "https://example.org/hook" ;\n                sq:method "POST" ;\n                sq:body "{\\"title\\": \\"${self.title}\\"}" ]\n' },
  {
    label: 'Validation rule',
    text: '\nex:NewShape a sh:NodeShape ;\n    sh:targetClass ex:Task ;\n    sh:property [\n        sh:path ex:priority ;\n        sh:minInclusive 1 ;\n        sh:maxInclusive 5 ;\n    ] .\n',
  },
];

/**
 * What a statement's value is, which decides the control that edits it: a switch, a number box, a dropdown of
 * the things it can point to, or free text.
 */
export type ValueKind = 'boolean' | 'integer' | 'text' | 'type' | 'range' | 'state' | 'property' | 'thing';

export interface PredicateInfo {
  /** The plain-language name shown first; the Turtle term stays beside it. */
  name: string;
  /** One line for the "Add a statement" picker. */
  help: string;
  value: ValueKind;
  /** The kinds of thing (group names from `subjects`) the picker offers it for. */
  on: readonly string[];
  /** May be stated more than once about the same thing. */
  many?: boolean;
}

const SH = 'http://www.w3.org/ns/shacl#';
const FIELDS = ['Attributes', 'Relationships'];
const SHOWN = ['Types', ...FIELDS];

/** Plain-language names for the predicates an ontology uses. A predicate missing here shows its Turtle name. */
export const PREDICATES: Readonly<Record<string, PredicateInfo>> = {
  [RDF.type]: { name: 'Is a', help: 'What kind of thing this is.', value: 'thing', on: [] },
  [SQ.label]: { name: 'Label', help: 'The name people see for it.', value: 'text', on: [...SHOWN, 'States'] },
  [RDFS.label]: { name: 'Label (generic)', help: 'A label from another vocabulary; "Label" wins when both are present.', value: 'text', on: [] },
  [RDFS.subClassOf]: { name: 'Is a kind of', help: 'The parent type. This type gets all of the parent\u2019s fields.', value: 'type', on: ['Types'], many: true },
  [SQ.abstract]: { name: 'Abstract', help: 'When on, no objects of this type can be created, only of its sub-types.', value: 'boolean', on: ['Types'] },
  [RDFS.domain]: { name: 'Belongs to type', help: 'The type that has this field.', value: 'type', on: FIELDS },
  [RDFS.range]: { name: 'Holds / links to', help: 'What a value is: a kind of data for an attribute, another type for a relationship.', value: 'range', on: FIELDS },
  [SQ.facet]: { name: 'Facet', help: 'Offer its distinct values, with counts, as one-click filters on the browse page.', value: 'boolean', on: FIELDS },
  [SQ.searchable]: { name: 'Searchable', help: 'Include it in the free-text search box.', value: 'boolean', on: FIELDS },
  [SQ.indexed]: { name: 'Indexed', help: 'Prepare an index so filters and sorts on it stay fast.', value: 'boolean', on: FIELDS },
  [SQ.hidden]: { name: 'Hidden', help: 'Keep it out of tables, forms and cards. Values are still stored.', value: 'boolean', on: SHOWN },
  [SQ.readOnly]: { name: 'Read-only', help: 'People cannot type a value; the system sets it.', value: 'boolean', on: FIELDS },
  [SQ.displayLabel]: { name: 'Names the object', help: 'Its value is shown when another object links to this one, instead of an id.', value: 'boolean', on: ['Attributes'] },
  [SQ.displayOrder]: { name: 'Position', help: 'Where it comes in tables, forms and cards. Lower numbers come first.', value: 'integer', on: [...SHOWN, 'States'] },
  [SQ.displayGroup]: { name: 'Group', help: 'A heading it is shown under, such as "Planning".', value: 'text', on: SHOWN },
  [OWL.inverseOf]: { name: 'Is the reverse of', help: 'The relationship that points back the other way.', value: 'property', on: ['Relationships'] },
  [SQ.derivedBy]: { name: 'Computed by', help: 'A rule that calculates the value instead of storing it.', value: 'thing', on: [] },
  [SQ.function]: { name: 'Calculation', help: '', value: 'thing', on: [] },
  [SQ.over]: { name: 'Over objects of type', help: '', value: 'type', on: [] },
  [SQ.via]: { name: 'Found through', help: '', value: 'property', on: [] },
  [SQ.of]: { name: 'Of field', help: '', value: 'property', on: [] },
  [SQ.filter]: { name: 'Only those where', help: '', value: 'thing', on: [] },
  [SQ.property]: { name: 'Field', help: '', value: 'property', on: [] },
  [SQ.operator]: { name: 'Comparison', help: '', value: 'thing', on: [] },
  [SQ.value]: { name: 'Value', help: '', value: 'text', on: [] },
  [SQ.pluginName]: { name: 'Plugin', help: '', value: 'text', on: [] },
  [SQ.materialised]: { name: 'Kept up to date in storage', help: '', value: 'boolean', on: [] },
  [SQ.appliesTo]: { name: 'Applies to type', help: 'The type whose objects move through these states.', value: 'type', on: ['State machines'] },
  [SQ.initialState]: { name: 'Starts in state', help: 'The state a new object begins in.', value: 'state', on: ['State machines'] },
  [SQ.state]: { name: 'Has state', help: 'A state an object can be in.', value: 'state', on: ['State machines'], many: true },
  [SQ.transition]: { name: 'Has transition', help: '', value: 'thing', on: [] },
  [SQ.name]: { name: 'Name', help: '', value: 'text', on: [] },
  [SQ.from]: { name: 'From state', help: '', value: 'state', on: [] },
  [SQ.to]: { name: 'To state', help: '', value: 'state', on: [] },
  [SQ.trigger]: { name: 'Happens when', help: '', value: 'thing', on: [] },
  [SQ.guard]: { name: 'Allowed only if', help: '', value: 'text', on: [] },
  [SQ.guardMessage]: { name: 'Message when not allowed', help: '', value: 'text', on: [] },
  [SQ.action]: { name: 'Then does', help: '', value: 'thing', on: [] },
  [SQ.expression]: { name: 'Set to', help: '', value: 'text', on: [] },
  [SQ.type]: { name: 'Of type', help: '', value: 'type', on: [] },
  [SQ.properties]: { name: 'With fields', help: '', value: 'thing', on: [] },
  [SQ.url]: { name: 'Web address', help: '', value: 'text', on: [] },
  [SQ.method]: { name: 'Method', help: '', value: 'text', on: [] },
  [SQ.body]: { name: 'Content sent', help: '', value: 'text', on: [] },
  [SQ.message]: { name: 'Message', help: '', value: 'text', on: [] },
  [SQ.watch]: { name: 'Watches field', help: '', value: 'property', on: [] },
  [SQ.after]: { name: 'After', help: '', value: 'text', on: [] },
  [SQ.signalName]: { name: 'Signal name', help: '', value: 'text', on: [] },
  [OWL.onProperty]: { name: 'About field', help: '', value: 'property', on: [] },
  [OWL.minCardinality]: { name: 'At least', help: '', value: 'integer', on: [] },
  [OWL.maxCardinality]: { name: 'At most', help: '', value: 'integer', on: [] },
  [OWL.cardinality]: { name: 'Exactly', help: '', value: 'integer', on: [] },
  ['http://www.w3.org/2002/07/owl#imports']: { name: 'Builds on', help: '', value: 'thing', on: [] },
  [SH + 'targetClass']: { name: 'Checks objects of type', help: 'The type this validation applies to.', value: 'type', on: ['Validation shapes'] },
  [SH + 'property']: { name: 'Rule for a field', help: '', value: 'thing', on: [] },
  [SH + 'path']: { name: 'Field', help: '', value: 'property', on: [] },
  [SH + 'minInclusive']: { name: 'Not below', help: '', value: 'integer', on: [] },
  [SH + 'maxInclusive']: { name: 'Not above', help: '', value: 'integer', on: [] },
  [SH + 'pattern']: { name: 'Must match pattern', help: '', value: 'text', on: [] },
};

/** Plain names for what a thing can be (the value of "Is a") and for the built-in individuals. */
export const TERM_NAMES: Readonly<Record<string, string>> = {
  [OWL.Class]: 'Type',
  [OWL.DatatypeProperty]: 'Attribute (a field that holds a value)',
  [OWL.ObjectProperty]: 'Relationship (a field that links to another object)',
  ['http://www.w3.org/2002/07/owl#FunctionalProperty']: 'Single-valued field',
  [OWL.TransitiveProperty]: 'Relationship that chains (A to B and B to C means A to C)',
  [OWL.Restriction]: 'Rule about how many values',
  ['http://www.w3.org/2002/07/owl#Ontology']: 'Schema document',
  [SQ.StateMachine]: 'State machine',
  [SQ.State]: 'State',
  [SQ.Transition]: 'Transition',
  [SQ.Rollup]: 'Roll-up calculation',
  [SQ.Plugin]: 'Plugin calculation',
  [SQ.Criterion]: 'Condition',
  [SQ.SetProperty]: 'Set a field',
  [SQ.CreateObject]: 'Create an object',
  [SQ.PropertyAssignment]: 'Field value',
  [SQ.Webhook]: 'Call a web address',
  [SQ.Log]: 'Write a log line',
  [SQ.UserAction]: 'A person asks for it',
  [SQ.OnChange]: 'A watched field changes',
  [SQ.Timer]: 'Time has passed',
  [SQ.ExternalSignal]: 'A signal arrives from outside',
  [SQ.count]: 'Count',
  [SQ.sum]: 'Sum',
  [SQ.min]: 'Smallest',
  [SQ.max]: 'Largest',
  [SQ.avg]: 'Average',
  [SQ.eq]: 'is',
  [SQ.ne]: 'is not',
  [SH + 'NodeShape']: 'Validation shape',
};

/** The kinds of data an attribute can hold, with names a person recognises. */
export const DATATYPE_NAMES: readonly [string, string][] = [
  [XSD.string, 'Text'],
  [XSD.boolean, 'Yes / no'],
  [XSD.integer, 'Whole number'],
  [XSD.long, 'Large whole number'],
  [XSD.decimal, 'Decimal number'],
  [XSD.double, 'Approximate number'],
  [XSD.date, 'Date'],
  [XSD.time, 'Time of day'],
  [XSD.dateTime, 'Date and time'],
  [XSD.duration, 'Length of time'],
  [XSD.anyURI, 'Link (URL)'],
];

export const NUMERIC = /#(integer|long|decimal|double|nonNegativeInteger|positiveInteger|int)$/;
