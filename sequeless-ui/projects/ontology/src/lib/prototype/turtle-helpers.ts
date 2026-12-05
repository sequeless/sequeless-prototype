/** PROTOTYPE, throwaway. Reading helpers both Turtle editor variants share. */
import { OWL, RDF, SQ } from '@sequeless/rdf';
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
      s = { term: q.subject, name: show(q.subject, prefixes), kind: 'Other', triples: 0 };
      seen.set(q.subject.value, s);
    }
    s.triples++;
    if (q.predicate.value === RDF.type) {
      s.kind = KINDS.find(([iri]) => iri === q.object.value)?.[1] ?? s.kind;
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
