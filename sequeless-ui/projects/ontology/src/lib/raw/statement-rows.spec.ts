/*
 * Contract (statement-rows.ts): pure reading helpers of the statements editor. A nested group is described by its kind.
 * The closure follows blank nodes only. A typed value is read from text.
 */
import type { Term } from '@rdfjs/types';
import { OWL, parseOntology, SQ, XSD } from '@sequeless/rdf';
import type { RdfStore } from '@sequeless/rdf';
import { DataFactory } from 'n3';

import { blankClosure, describeNested, nameOf, parseValue, resolveName } from './statement-rows';
import type { Naming } from './statement-rows';

const { namedNode } = DataFactory;

const EX = 'http://ex.org/';
const TURTLE = `@prefix ex: <${EX}> .
@prefix sq: <https://sequeless.org/ns/meta#> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .

ex:Task a owl:Class ; sq:label "Task" ;
  rdfs:subClassOf [ a owl:Restriction ; owl:onProperty ex:title ; owl:minCardinality 1 ] .
ex:title a owl:DatatypeProperty ; rdfs:domain ex:Task ; sq:label "Title" .
ex:TaskLifecycle a sq:StateMachine ; sq:appliesTo ex:Task ;
  sq:transition [ a sq:Transition ; sq:name "complete" ; sq:from ex:Open ; sq:to ex:Done ] .
ex:Open a sq:State ; sq:label "Open" .
ex:Done a sq:State ; sq:label "Done" .
ex:Tags ex:list ( "a" "b" ) .
ex:Holder sq:nested [ sq:first "1" ; sq:deeper [ sq:value "2" ] ] ; sq:named ex:Open .
`;

const store: RdfStore = parseOntology(TURTLE).store;
const prefixes = { ex: EX, sq: 'https://sequeless.org/ns/meta#', owl: 'http://www.w3.org/2002/07/owl#', rdfs: 'http://www.w3.org/2000/01/rdf-schema#' };
const labels: Record<string, string> = { [`${EX}title`]: 'Title', [`${EX}Open`]: 'Open', [`${EX}Done`]: 'Done' };
const naming: Naming = { prefixes, labelOf: (iri) => labels[iri] };

/** The one object of a subject and predicate, typed as a term. */
const objectOf = (subject: string, predicate: string): Term => store.match(namedNode(subject), namedNode(predicate), null)[0].object;

describe('statement rows', () => {
  it('describes a restriction, a transition and an RDF list', () => {
    const restriction = objectOf(`${EX}Task`, 'http://www.w3.org/2000/01/rdf-schema#subClassOf');
    const restrictionGroup = describeNested(store, restriction, { term: namedNode(`${EX}Task`), kind: 'Types' }, naming);

    expect(restrictionGroup.summary).toBe('At least 1 value for Title');
    expect(restrictionGroup.about).toBe(`${EX}title`);

    const transition = objectOf(`${EX}TaskLifecycle`, 'https://sequeless.org/ns/meta#transition');
    const transitionGroup = describeNested(store, transition, { term: namedNode(`${EX}TaskLifecycle`), kind: 'State machines' }, naming);

    expect(transitionGroup.summary).toBe('Transition “complete”: Open → Done');
    expect(transitionGroup.where?.link).toEqual(['/automation', 'Task']);
    expect(transitionGroup.where?.query).toEqual({ transition: 'complete' });

    const list = objectOf(`${EX}Tags`, `${EX}list`);
    const listGroup = describeNested(store, list, { term: namedNode(`${EX}Tags`), kind: 'Other' }, naming);

    expect(listGroup.summary).toBe('A list of 2 items');
    expect(listGroup.lines.map((line) => [line.name, line.value])).toEqual([
      ['Item 1', 'a'],
      ['Item 2', 'b'],
    ]);
  });

  it('names a thing by its type name, its label, or its Turtle name', () => {
    expect(nameOf(namedNode(OWL.Class), naming)).toBe('Type');
    expect(nameOf(namedNode(`${EX}title`), naming)).toBe('Title');
    expect(nameOf(namedNode(`${EX}Other`), naming)).toBe('ex:Other');
  });

  it('closure follows blank nodes only', () => {
    const holder = objectOf(`${EX}Holder`, `https://sequeless.org/ns/meta#nested`);

    const closure = blankClosure(store, holder);

    expect(closure.map((q) => q.predicate.value).sort()).toEqual([
      'https://sequeless.org/ns/meta#deeper',
      'https://sequeless.org/ns/meta#first',
      'https://sequeless.org/ns/meta#value',
    ]);
    expect(closure.some((q) => q.subject.value === `${EX}Open` || q.object.value === `${EX}Open`)).toBe(false);
    expect(blankClosure(store, namedNode(`${EX}Open`))).toEqual([]);
  });

  it('parses reference, boolean, integer and text values', () => {
    const reference = parseValue('ex:Task', prefixes);
    const boolean = parseValue('true', prefixes);
    const integer = parseValue('42', prefixes);
    const text = parseValue('Hello there', prefixes);

    expect(reference).toEqual({ ok: true, term: expect.objectContaining({ termType: 'NamedNode', value: `${EX}Task` }) });
    expect(boolean).toEqual({ ok: true, term: expect.objectContaining({ value: 'true', datatype: expect.objectContaining({ value: XSD.boolean }) }) });
    expect(integer).toEqual({ ok: true, term: expect.objectContaining({ value: '42', datatype: expect.objectContaining({ value: XSD.integer }) }) });
    expect(text).toEqual({ ok: true, term: expect.objectContaining({ value: 'Hello there', datatype: expect.objectContaining({ value: XSD.string }) }) });
  });

  it('refuses a reference whose prefix is not declared, with a message', () => {
    const result = parseValue('nope:Thing', prefixes);

    expect(result.ok).toBe(false);
    expect(!result.ok && result.message).toContain('its prefix is not one this schema knows');
  });

  it('resolves a prefixed name and an angle-bracketed IRI', () => {
    expect(resolveName('sq:label', prefixes)?.value).toBe(SQ.label);
    expect(resolveName('<http://a.example/b>', prefixes)?.value).toBe('http://a.example/b');
    expect(resolveName('no-colon', prefixes)).toBeNull();
  });
});
