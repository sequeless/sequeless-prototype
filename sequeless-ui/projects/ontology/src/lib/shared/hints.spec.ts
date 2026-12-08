/*
 * Contract [ONT-SHARED-HINTS]: typeEditing(typeIri) is the view model and the edits for one type's fields. rows()
 * lists the type's own fields with the cardinality that applies on this type, inherited() one group per super-type
 * (nearest first), card() the sample card. move() permutes the type's own position numbers as one undo step; the
 * setters write through the OntologySession. Inherited positions are never written.
 */
import { TestBed } from '@angular/core/testing';
import { OntologyClient } from '@sequeless/core-api';
import { of } from 'rxjs';

import { OntologySession } from '../session/ontology-session';
import { EX, FIXTURE_TTL, TASK } from '../testing/fixture';
import { typeEditing } from './hints';
import type { PropertyRow } from './hints';

const EPIC = `${EX}Epic`;
const ITEM = `${EX}Item`;
const BUG = `${EX}Bug`;
const CHORE = `${EX}Chore`;

/** The fixture plus a sub-type chain Epic < Task < Item, with fields on each level and a few sq: hints. */
const TTL = `${FIXTURE_TTL}
ex:score a owl:FunctionalProperty .
ex:Task rdfs:subClassOf [ a owl:Restriction ; owl:onProperty ex:score ; owl:maxCardinality "5"^^xsd:nonNegativeInteger ] .
ex:title sq:displayLabel true .
ex:score sq:displayLabel true .
ex:total sq:hidden true .

ex:Item a owl:Class ; sq:label "Item" .
ex:Task rdfs:subClassOf ex:Item .
ex:name a owl:DatatypeProperty ; rdfs:domain ex:Item ; rdfs:range xsd:string ; sq:label "Name" ; sq:displayOrder "9"^^xsd:integer .

ex:Epic a owl:Class ; rdfs:subClassOf ex:Task ; sq:label "Epic" ;
  rdfs:subClassOf [ a owl:Restriction ; owl:onProperty ex:title ; owl:minCardinality "2"^^xsd:nonNegativeInteger ] .
ex:epicSize a owl:DatatypeProperty ; rdfs:domain ex:Epic ; rdfs:range xsd:integer ; sq:label "Size" ; sq:displayOrder "5"^^xsd:integer .
ex:epicOwner a owl:DatatypeProperty ; rdfs:domain ex:Epic ; rdfs:range xsd:string ; sq:label "Owner" ; sq:displayOrder "6"^^xsd:integer .

ex:Bug a owl:Class ; rdfs:subClassOf ex:Task ; sq:label "Bug" .
ex:bugNote a owl:DatatypeProperty ; rdfs:domain ex:Bug ; rdfs:range xsd:string ; sq:label "Note" .
ex:bugCode a owl:DatatypeProperty ; rdfs:domain ex:Bug ; rdfs:range xsd:string ; sq:label "Code" ; sq:displayOrder "7"^^xsd:integer .

ex:Chore a owl:Class ; rdfs:subClassOf ex:Task ; sq:label "Chore" .
ex:choreA a owl:DatatypeProperty ; rdfs:domain ex:Chore ; rdfs:range xsd:string ; sq:label "Chore A" ; sq:displayOrder "3"^^xsd:integer .
ex:choreB a owl:DatatypeProperty ; rdfs:domain ex:Chore ; rdfs:range xsd:string ; sq:label "Chore B" ; sq:displayOrder "3"^^xsd:integer .
`;

async function setup() {
  TestBed.configureTestingModule({
    providers: [
      OntologySession,
      { provide: OntologyClient, useValue: { load: () => of(TTL), getWithEtag: () => of({ turtle: TTL, etag: null }) } },
    ],
  });
  const session = TestBed.inject(OntologySession);
  await session.load();
  const edit = (typeIri: string) => TestBed.runInInjectionContext(() => typeEditing(() => typeIri));
  return { session, edit };
}

const byName = (rows: readonly PropertyRow[], name: string): PropertyRow => {
  const row = rows.find((r) => r.name === name);
  if (!row) {
    throw new Error(`no field ${name}`);
  }
  return row;
};

const orders = (rows: readonly PropertyRow[]) => Object.fromEntries(rows.map((r) => [r.name, r.view.order]));

describe('typeEditing', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('rows lists own fields with their range (0..1, 1..many)', async () => {
    const { edit } = await setup();
    const ranges = Object.fromEntries(edit(TASK).rows().map((r) => [r.name, r.range]));
    expect(ranges).toEqual({ parent: '0..many', score: '0..1', title: '1..many', total: '0..many' });
  });

  it('a restriction on the type raises the minimum', async () => {
    const { edit } = await setup();
    const title = byName(edit(EPIC).inherited().flatMap((g) => g.rows), 'title');
    expect(title.cardinality).toEqual({ min: 2, max: null });
    expect(title.range).toBe('2..many');
  });

  it('a functional property is single-valued whatever the type says', async () => {
    const { edit } = await setup();
    const score = byName(edit(TASK).rows(), 'score');
    expect(score.functional).toBe(true);
    expect(score.cardinality).toEqual({ min: 0, max: 1 });
  });

  it('inherited groups the super-type fields, nearest first', async () => {
    const { edit } = await setup();
    const groups = edit(EPIC).inherited();
    expect(groups.map((g) => g.name)).toEqual(['Task', 'Item']);
    expect(edit(EPIC).ancestors().map((c) => c.iri)).toEqual([TASK, ITEM]);
    expect(groups[0].rows.map((r) => r.name)).toEqual(['title', 'score', 'total', 'parent']);
  });

  it('move swaps two own fields among their own position numbers', async () => {
    const { edit } = await setup();
    const task = edit(TASK);
    task.move(byName(task.rows(), 'title'), 1);
    expect(orders(task.rows())).toMatchObject({ score: 1, title: 2, total: 3, parent: 4 });
  });

  it('move leaves inherited positions alone', async () => {
    const { edit } = await setup();
    const epic = edit(EPIC);
    epic.move(byName(epic.rows(), 'epicSize'), 1);
    expect(orders(epic.rows())).toEqual({ epicOwner: 5, epicSize: 6 });
    expect(orders(epic.inherited().flatMap((g) => g.rows))).toEqual({ title: 1, score: 2, total: 3, parent: 4, name: 9 });
  });

  it('move writes 1..n when positions are missing or shared', async () => {
    const { edit } = await setup();
    const bug = edit(BUG);
    bug.move(byName(bug.rows(), 'bugCode'), 1);
    expect(orders(bug.rows())).toEqual({ bugNote: 1, bugCode: 2 });

    const chore = edit(CHORE);
    chore.move(byName(chore.rows(), 'choreA'), 1);
    expect(orders(chore.rows())).toEqual({ choreB: 1, choreA: 2 });
  });

  it('move is one undo step', async () => {
    const { session, edit } = await setup();
    const task = edit(TASK);
    task.move(byName(task.rows(), 'title'), 1);
    expect(session.canUndo()).toBe(true);
    session.undo();
    expect(session.canUndo()).toBe(false);
    expect(orders(task.rows())).toMatchObject({ title: 1, score: 2 });
  });

  it('setDisplayLabel keeps one name field per type', async () => {
    const { edit } = await setup();
    const task = edit(TASK);
    expect(task.rows().filter((r) => r.displayLabel).map((r) => r.name)).toEqual(['title', 'score']);
    task.setDisplayLabel(byName(task.rows(), 'total'), true);
    expect(task.rows().filter((r) => r.displayLabel).map((r) => r.name)).toEqual(['total']);
  });

  it('setFlag writes and clears a boolean flag', async () => {
    const { edit } = await setup();
    const task = edit(TASK);
    task.setFlag(byName(task.rows(), 'parent'), 'searchable', true);
    expect(byName(task.rows(), 'parent').view.searchable).toBe(true);
    task.setFlag(byName(task.rows(), 'parent'), 'searchable', false);
    expect(byName(task.rows(), 'parent').view.searchable).toBe(false);
  });

  it('card puts the first visible field in the heading, lists hidden ones, and reports a name clash', async () => {
    const { edit } = await setup();
    const card = edit(TASK).card();
    expect(card.title?.label).toBe('Title');
    expect(card.lines.map((l) => l.label)).toEqual(['Score', 'Parent', 'Name']);
    expect(card.hidden).toEqual(['Total']);
    expect(card.nameField).toBe('Title');
    expect(card.nameClash).toBe(true);
  });

  it('consequences say a list cannot be filtered', async () => {
    const { edit } = await setup();
    const title = byName(edit(TASK).rows(), 'title');
    expect(title.consequences).toContain('✗ Cannot be filtered or sorted (holds several values)');
  });
});
