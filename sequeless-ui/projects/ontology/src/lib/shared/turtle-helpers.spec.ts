/*
 * Contract [ONT-SHARED-TURTLE]: the reading helpers of the Turtle editors. show() writes a term the way a person writes
 * it; subjects() groups the named subjects by what they are, in a fixed order; changes() lists the named triples added
 * and removed against the loaded document, leaving blank nodes out; the snippets are valid Turtle.
 */
import { parseOntology, RDF, SQ_NS, XSD } from '@sequeless/rdf';
import { DataFactory } from 'n3';

import { EX } from '../testing/fixture';
import { changes, show, SNIPPETS, subjects } from './turtle-helpers';

const PREFIXES = {
  ex: EX,
  sq: SQ_NS,
  owl: 'http://www.w3.org/2002/07/owl#',
  rdfs: 'http://www.w3.org/2000/01/rdf-schema#',
  xsd: 'http://www.w3.org/2001/XMLSchema#',
  sh: 'http://www.w3.org/ns/shacl#',
};

const HEADER = Object.entries(PREFIXES)
  .map(([name, iri]) => `@prefix ${name}: <${iri}> .`)
  .join('\n');

const { namedNode, literal } = DataFactory;

describe('turtle-helpers', () => {
  it('show writes prefixed names, a, numbers and quoted text', () => {
    expect(show(namedNode(`${EX}Task`), PREFIXES)).toBe('ex:Task');
    expect(show(namedNode(RDF.type), PREFIXES)).toBe('a');
    expect(show(literal('3', namedNode(XSD.integer)), PREFIXES)).toBe('3');
    expect(show(literal('true', namedNode(XSD.boolean)), PREFIXES)).toBe('true');
    expect(show(literal('Draft invoice'), PREFIXES)).toBe('"Draft invoice"');
    expect(show(namedNode('http://other.example/x'), PREFIXES)).toBe('<http://other.example/x>');
  });

  it('subjects groups by kind in the fixed order', () => {
    const store = parseOntology(`${HEADER}
ex:loose ex:note "free text" .
ex:Zed a owl:Class ; sq:label "Zed" .
ex:Alpha a owl:Class .
ex:title a owl:DatatypeProperty ; sq:label "Title" .
ex:parent a owl:ObjectProperty .
ex:Lifecycle a sq:StateMachine .
ex:Open a sq:State .
`).store;
    expect(subjects(store, PREFIXES).map((s) => [s.name, s.kind])).toEqual([
      ['ex:Alpha', 'Types'],
      ['ex:Zed', 'Types'],
      ['ex:title', 'Attributes'],
      ['ex:parent', 'Relationships'],
      ['ex:Lifecycle', 'State machines'],
      ['ex:Open', 'States'],
      ['ex:loose', 'Other'],
    ]);
    expect(subjects(store, PREFIXES).find((s) => s.name === 'ex:Zed')?.label).toBe('Zed');
  });

  it('changes ignores blank-node triples', () => {
    const base = parseOntology(`${HEADER}
ex:Task a owl:Class ; sq:label "Task" ;
  rdfs:subClassOf [ owl:onProperty ex:title ] .
`).store.quads();
    const now = parseOntology(`${HEADER}
ex:Task a owl:Class ; sq:label "Work" ;
  rdfs:subClassOf [ owl:onProperty ex:title ; owl:minCardinality 2 ] .
`).store.quads();
    expect(changes(base, now, PREFIXES)).toEqual({
      added: ['ex:Task sq:label "Work"'],
      removed: ['ex:Task sq:label "Task"'],
    });
  });

  it('the Type, Attribute, Relationship and Validation rule snippets parse inside a document with the ex, sq, owl, rdfs, xsd and sh prefixes', () => {
    for (const label of ['Type', 'Attribute', 'Relationship', 'Validation rule']) {
      const snippet = SNIPPETS.find((s) => s.label === label);
      expect(snippet, label).toBeDefined();
      expect(() => parseOntology(HEADER + '\n' + snippet!.text), label).not.toThrow();
    }
  });
});
