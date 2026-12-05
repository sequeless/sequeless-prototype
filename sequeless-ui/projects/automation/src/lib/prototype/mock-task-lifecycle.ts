/**
 * PROTOTYPE, throwaway. A made-up state machine for Task, so the automation editor has a second, richer
 * example to judge. It is added to the ontology session in the browser only, as an unsaved edit: the
 * server's ontology has no Task state machine and is not changed unless someone presses "Review & import".
 * It covers all four trigger kinds, guards with messages, and three action kinds.
 */
import type { OntologySession } from '@sequeless/ontology';
import { readStateMachine } from '@sequeless/rdf';
import type { Quad } from '@rdfjs/types';
import { Parser } from 'n3';

const TURTLE = `
ex:TaskLifecycle
    a sq:StateMachine ;
    sq:appliesTo ex:Task ;
    sq:initialState ex:TaskTodo ;
    sq:state ex:TaskTodo, ex:TaskInProgress, ex:TaskBlocked, ex:TaskInReview, ex:TaskDone ;
    sq:transition
        [ a sq:Transition ; sq:name "start" ;
          sq:from ex:TaskTodo ; sq:to ex:TaskInProgress ;
          sq:trigger sq:UserAction ;
          sq:guard "self.assignedTo != null" ;
          sq:guardMessage "Assign the task to someone before starting it" ;
          sq:action ( [ a sq:SetProperty ; sq:property ex:status ; sq:expression "'in-progress'" ] ) ] ,
        [ a sq:Transition ; sq:name "block" ;
          sq:from ex:TaskInProgress ; sq:to ex:TaskBlocked ;
          sq:trigger sq:UserAction ;
          sq:action ( [ a sq:SetProperty ; sq:property ex:status ; sq:expression "'blocked'" ]
                      [ a sq:Log ; sq:message "Task blocked: \${self.title}" ] ) ] ,
        [ a sq:Transition ; sq:name "unblock" ;
          sq:from ex:TaskBlocked ; sq:to ex:TaskInProgress ;
          sq:trigger sq:ExternalSignal ; sq:signalName "unblocked" ;
          sq:action ( [ a sq:SetProperty ; sq:property ex:status ; sq:expression "'in-progress'" ] ) ] ,
        [ a sq:Transition ; sq:name "escalate" ;
          sq:from ex:TaskBlocked ; sq:to ex:TaskInReview ;
          sq:trigger sq:Timer ; sq:after "PT48H" ;
          sq:action ( [ a sq:Webhook ; sq:url "https://example.org/hooks/task-escalated" ; sq:method "POST" ;
                        sq:body "{\\"task\\": \\"\${self.title}\\", \\"priority\\": \${self.priority}}" ] ) ] ,
        [ a sq:Transition ; sq:name "submit" ;
          sq:from ex:TaskInProgress ; sq:to ex:TaskInReview ;
          sq:trigger sq:UserAction ;
          sq:guard "self.estimatedHours != null && self.estimatedHours > 0" ;
          sq:guardMessage "Record the hours before sending the task for review" ] ,
        [ a sq:Transition ; sq:name "approve" ;
          sq:from ex:TaskInReview ; sq:to ex:TaskDone ;
          sq:trigger sq:UserAction ;
          sq:action ( [ a sq:SetProperty ; sq:property ex:status ; sq:expression "'done'" ]
                      [ a sq:Webhook ; sq:url "https://example.org/hooks/task-done" ; sq:method "POST" ;
                        sq:body "{\\"task\\": \\"\${self.title}\\"}" ] ) ] ,
        [ a sq:Transition ; sq:name "reject" ;
          sq:from ex:TaskInReview ; sq:to ex:TaskInProgress ;
          sq:trigger sq:UserAction ] ,
        [ a sq:Transition ; sq:name "autoApprove" ;
          sq:from ex:TaskInReview ; sq:to ex:TaskDone ;
          sq:trigger sq:Timer ; sq:after "P7D" ;
          sq:guard "self.priority <= 2" ;
          sq:guardMessage "Only low-priority tasks are approved automatically" ] ,
        [ a sq:Transition ; sq:name "reopen" ;
          sq:from ex:TaskDone ; sq:to ex:TaskInProgress ;
          sq:trigger sq:OnChange ;
          sq:guard "self.status != 'done'" ;
          sq:guardMessage "The task is still marked done" ] .

ex:TaskTodo       a sq:State ; sq:label "To do"       ; sq:displayOrder 1 .
ex:TaskInProgress a sq:State ; sq:label "In progress" ; sq:displayOrder 2 .
ex:TaskBlocked    a sq:State ; sq:label "Blocked"     ; sq:displayOrder 3 .
ex:TaskInReview   a sq:State ; sq:label "In review"   ; sq:displayOrder 4 .
ex:TaskDone       a sq:State ; sq:label "Done"        ; sq:displayOrder 5 .
`;

/**
 * Adds the mock to the session when the type is Task and it has no state machine. Returns whether it did.
 * Blank nodes get their own prefix so they cannot collide with the ones already in the document.
 */
export function addMockTaskLifecycle(session: OntologySession, typeIri: string): boolean {
  const store = session.store();
  const prefixes = session.baseDocument()?.prefixes ?? {};
  if (!store || !/[#/]Task$/.test(typeIri) || readStateMachine(store, typeIri) !== null || !prefixes['ex'] || !prefixes['sq']) {
    return false;
  }
  const header = Object.entries(prefixes).map(([name, iri]) => `@prefix ${name}: <${iri}> .`).join('\n');
  const quads = new Parser({ format: 'text/turtle', blankNodePrefix: '_:mockTask' }).parse(header + TURTLE) as Quad[];
  session.apply({ removed: [], added: quads });
  return true;
}
