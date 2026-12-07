/**
 * The words the Turtle editor completes. They are every sq: term, the common owl, rdfs, xsd and sh terms, and the
 * names of the things the document declares. The list is built from the document each time it is parsed.
 */
import { SQ, SQ_NS } from '@sequeless/rdf';

const COMMON_TERMS = [
  'owl:Class',
  'owl:DatatypeProperty',
  'owl:ObjectProperty',
  'owl:Restriction',
  'owl:onProperty',
  'owl:minCardinality',
  'owl:maxCardinality',
  'rdfs:domain',
  'rdfs:range',
  'rdfs:subClassOf',
  'rdfs:label',
  'xsd:string',
  'xsd:integer',
  'xsd:decimal',
  'xsd:boolean',
  'xsd:date',
  'xsd:dateTime',
  'xsd:duration',
  'sh:NodeShape',
  'sh:targetClass',
  'sh:property',
  'sh:path',
  'sh:minInclusive',
  'sh:maxInclusive',
  'sh:pattern',
];

const SQ_TERMS = Object.values(SQ).map((iri) => 'sq:' + iri.slice(SQ_NS.length));

/** Completion words for the document: unique, with the sq: terms first. */
export function turtleWords(subjectNames: readonly string[]): string[] {
  return [...new Set([...SQ_TERMS, ...COMMON_TERMS, ...subjectNames])];
}
