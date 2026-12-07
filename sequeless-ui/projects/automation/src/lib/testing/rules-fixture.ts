import { TestBed } from '@angular/core/testing';
import { OntologyClient } from '@sequeless/core-api';
import { ControlRegistry, OntologySession } from '@sequeless/ontology';
import { parseOntology } from '@sequeless/rdf';
import type { RdfStore } from '@sequeless/rdf';
import { of } from 'rxjs';

export const EX = 'http://ex.org/';
export const TASK = `${EX}Task`;
export const SUBTASK = `${EX}Subtask`;

/**
 * A type `Task` with an ordered state machine: one transition per trigger kind, `activate` with a label,
 * a guard and a message, Side effects of every kind (SetProperty, Log, Webhook, CreateObject with two
 * assignments), and `reopen` with none. `Subtask` has a relationship `parent` to `Task`.
 */
export const RULES_TURTLE = `@prefix ex: <${EX}> .
@prefix sq: <https://sequeless.dev/ns/meta#> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

ex:Task a owl:Class ; sq:label "Task" .
ex:Subtask a owl:Class ; sq:label "Subtask" .

ex:title a owl:DatatypeProperty ; rdfs:domain ex:Task ; rdfs:range xsd:string ; sq:label "Title" .
ex:status a owl:DatatypeProperty ; rdfs:domain ex:Task ; rdfs:range xsd:string ; sq:label "Status" .
ex:parent a owl:ObjectProperty ; rdfs:domain ex:Subtask ; rdfs:range ex:Task ; sq:label "Parent task" .

ex:TaskLifecycle a sq:StateMachine ;
  sq:appliesTo ex:Task ;
  sq:initialState ex:Draft ;
  sq:state ex:Draft, ex:Review, ex:Done ;
  sq:transition
    [ a sq:Transition ; sq:name "activate" ; sq:label "Start the task" ;
      sq:from ex:Draft ; sq:to ex:Review ;
      sq:trigger sq:UserAction ;
      sq:guard "self.title != null" ; sq:guardMessage "A task needs a title" ;
      sq:action
        ( [ a sq:SetProperty ; sq:property ex:status ; sq:expression "'review'" ]
          [ a sq:Log ; sq:message "Task started" ] ) ] ,
    [ a sq:Transition ; sq:name "autoClose" ;
      sq:from ex:Review ; sq:to ex:Done ;
      sq:trigger sq:OnChange ; sq:watch ex:parent ;
      sq:action
        ( [ a sq:Webhook ; sq:url "https://example.org/hooks/task-closed" ;
            sq:method "POST" ; sq:body "closed" ] ) ] ,
    [ a sq:Transition ; sq:name "expire_hold" ;
      sq:from ex:Review ; sq:to ex:Done ;
      sq:trigger sq:Timer ; sq:after "PT72H" ;
      sq:action
        ( [ a sq:CreateObject ; sq:type ex:Subtask ;
            sq:properties
              ( [ a sq:PropertyAssignment ; sq:property ex:title ;
                  sq:expression "'Follow up: ' + self.title" ]
                [ a sq:PropertyAssignment ; sq:property ex:status ; sq:value "open" ] ) ] ) ] ,
    [ a sq:Transition ; sq:name "reopen" ;
      sq:from ex:Done ; sq:to ex:Draft ;
      sq:trigger sq:ExternalSignal ; sq:signalName "reopen" ] .

ex:Draft a sq:State ; sq:label "Draft" ; sq:displayOrder "1"^^xsd:integer .
ex:Review a sq:State ; sq:label "Review" ; sq:displayOrder "2"^^xsd:integer .
ex:Done a sq:State ; sq:label "Done" ; sq:displayOrder "3"^^xsd:integer .
`;

/** The working store parsed from {@link RULES_TURTLE}. Each call returns a new store. */
export function ruleStore(): RdfStore {
  return parseOntology(RULES_TURTLE).store;
}

export async function loadSession(): Promise<OntologySession> {
  TestBed.configureTestingModule({
    providers: [
      OntologySession,
      ControlRegistry,
      {
        provide: OntologyClient,
        useValue: {
          load: () => of(RULES_TURTLE),
          getWithEtag: () => of({ turtle: RULES_TURTLE, etag: '"1"' }),
        },
      },
    ],
  });
  const session = TestBed.inject(OntologySession);
  await session.load();
  return session;
}
