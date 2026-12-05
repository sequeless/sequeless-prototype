/**
 * PROTOTYPE, throwaway. The view-model and edits both automation editor variants share. An automation here
 * is one transition of a type's state machine: a trigger, an optional guard, and an ordered action list,
 * all stored as Turtle inside the ontology. Edits go into the browser's ontology session and are sent only
 * by "Review & import" (POST /api/ontology, whole document). rdf has no action edits, so the action list is
 * read and written here as raw quads.
 */
import { computed, inject } from '@angular/core';
import type { TriggerKind } from '@sequeless/core-api';
import { OntologySession } from '@sequeless/ontology';
import { readClasses, readProperties, readStateMachine, setGuard, setTransitionTrigger, SQ, RDF } from '@sequeless/rdf';
import type { QuadDelta, RdfStore, TransitionView, TriggerView } from '@sequeless/rdf';
import type { Quad, Term } from '@rdfjs/types';
import { DataFactory } from 'n3';

const { namedNode, literal, quad, blankNode } = DataFactory;
const RDF_NS = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
const FIRST = namedNode(RDF_NS + 'first');
const REST = namedNode(RDF_NS + 'rest');
const NIL = namedNode(RDF_NS + 'nil');
const q = (s: Term, p: Term, o: Term) => quad(s as never, p as never, o as never);

export const TRIGGERS: readonly { kind: TriggerKind; label: string; help: string }[] = [
  { kind: 'USER_ACTION', label: 'someone presses the button', help: 'Shown as a button on the object. Nothing happens until a person or an API caller fires it.' },
  { kind: 'ON_CHANGE', label: 'the object or a linked object changes', help: 'Checked after every save. Pick a link to also react when an object that points here changes.' },
  { kind: 'TIMER', label: 'time has passed in this state', help: 'Counts from the moment the object enters the "from" state. It cannot be cancelled once started.' },
  { kind: 'EXTERNAL_SIGNAL', label: 'another system sends a signal', help: 'Fired by POST /api/objects/{type}/{id}/signals/{name}.' },
];

export type ActionKind = 'Log' | 'Webhook' | 'SetProperty' | 'CreateObject';
export const ACTIONS: readonly { kind: ActionKind; label: string; fields: readonly { key: string; label: string; hint: string }[] }[] = [
  { kind: 'Log', label: 'Write a log line', fields: [{ key: 'message', label: 'Message', hint: 'Text; ${self.title} inserts a value' }] },
  {
    kind: 'Webhook',
    label: 'Call a webhook',
    fields: [
      { key: 'url', label: 'URL', hint: 'https://…  ${…} placeholders allowed' },
      { key: 'method', label: 'Method', hint: 'POST when left empty' },
      { key: 'body', label: 'Body', hint: '{"title": "${self.title}"}' },
    ],
  },
  {
    kind: 'SetProperty',
    label: 'Set a property',
    fields: [
      { key: 'property', label: 'Property', hint: 'the property to set, e.g. ex:status' },
      { key: 'expression', label: 'Expression', hint: "JEXL, e.g. 'done' or self.priority + 1" },
    ],
  },
];

export interface ActionView {
  kind: string;
  /** The kind in plain words, e.g. "Call a webhook". */
  label: string;
  summary: string;
  /** [field label, value], with property and type references shown by their labels. */
  fields: [string, string][];
}

export interface Rule extends TransitionView {
  key: string;
  /** A readable name. Transitions cannot carry a label of their own (issue #286), so it is derived from sq:name. */
  label: string;
  fromLabel: string;
  toLabel: string;
  actions: ActionView[];
}

function local(iri: string): string {
  return iri.slice(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1);
}

const KIND_LABELS: Record<string, string> = { SetProperty: 'Set a property', Webhook: 'Call a webhook', Log: 'Write a log line', CreateObject: 'Create an object' };
const FIELD_LABELS: Record<string, string> = { url: 'URL', method: 'Method', body: 'Body', message: 'Message', property: 'Property', expression: 'Value', value: 'Value', type: 'Object type', properties: 'Fields to set' };

/** "autoApprove" -> "Auto approve", "expire_hold" -> "Expire hold". */
export function humanize(name: string): string {
  const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function cells(store: RdfStore, head: Term): Term[] {
  const out: Term[] = [];
  for (let cell = head; cell.termType === 'BlankNode' && out.length < 100; ) {
    out.push(cell);
    cell = store.match(cell, REST, null)[0]?.object ?? NIL;
  }
  return out;
}

function closure(store: RdfStore, node: Term, seen = new Set<string>()): Quad[] {
  if (node.termType !== 'BlankNode' || seen.has(node.value)) {
    return [];
  }
  seen.add(node.value);
  const own = store.match(node, null, null);
  return [...own, ...own.flatMap((x) => closure(store, x.object, seen))];
}

function readActions(store: RdfStore, transition: Term, labelOf: (iri: string) => string): ActionView[] {
  const head = store.match(transition, namedNode(SQ.action), null)[0]?.object;
  if (!head) {
    return [];
  }
  return cells(store, head).map((cell) => {
    const node = store.match(cell, FIRST, null)[0]?.object;
    const own = node ? store.match(node, null, null) : [];
    const kind = local(own.find((x) => x.predicate.value === RDF.type)?.object.value ?? '#Unknown');
    const fields = own
      .filter((x) => x.predicate.value !== RDF.type)
      .map((x): [string, string] => [
        local(x.predicate.value),
        x.object.termType === 'BlankNode' ? `${cells(store, x.object).length} field(s), edit in Turtle` : x.object.termType === 'NamedNode' ? labelOf(x.object.value) : x.object.value,
      ]);
    const value = (key: string) => fields.find(([k]) => k === key)?.[1] ?? '';
    const summary =
      kind === 'Webhook' ? `${value('method') || 'POST'} ${value('url')}` : kind === 'Log' ? `“${value('message')}”` : kind === 'SetProperty' ? `${value('property')} = ${value('expression') || value('value')}` : kind === 'CreateObject' ? `a new ${value('type')}` : kind;
    return { kind, label: KIND_LABELS[kind] ?? humanize(kind), summary, fields: fields.map(([k, v]): [string, string] => [FIELD_LABELS[k] ?? humanize(k), v]) };
  });
}

function addAction(store: RdfStore, transition: Term, kind: ActionKind, values: Record<string, string>, resolve: (name: string) => string): QuadDelta {
  const node = blankNode();
  const cell = blankNode();
  const added: Quad[] = [q(node, namedNode(RDF.type), namedNode(SQ[kind])), q(cell, FIRST, node), q(cell, REST, NIL)];
  for (const [key, value] of Object.entries(values)) {
    if (value.trim() !== '') {
      added.push(q(node, namedNode(SQ[key as keyof typeof SQ]), key === 'property' ? namedNode(resolve(value.trim())) : literal(value)));
    }
  }
  const link = store.match(transition, namedNode(SQ.action), null)[0];
  const list = link ? cells(store, link.object) : [];
  if (list.length === 0) {
    return { removed: link ? [link] : [], added: [...added, q(transition, namedNode(SQ.action), cell)] };
  }
  const last = list[list.length - 1];
  return { removed: store.match(last, REST, null), added: [...added, q(last, REST, cell)] };
}

function removeAction(store: RdfStore, transition: Term, index: number): QuadDelta {
  const link = store.match(transition, namedNode(SQ.action), null)[0];
  const list = link ? cells(store, link.object) : [];
  const cell = list[index];
  if (!link || !cell) {
    return { added: [], removed: [] };
  }
  const next = store.match(cell, REST, null)[0]?.object ?? NIL;
  const gone = [...store.match(cell, null, null), ...closure(store, store.match(cell, FIRST, null)[0]?.object ?? NIL)];
  if (index === 0) {
    return { removed: [link, ...gone], added: next.termType === 'BlankNode' ? [q(transition, namedNode(SQ.action), next)] : [] };
  }
  const previous = list[index - 1];
  return { removed: [...store.match(previous, REST, null), ...gone], added: [q(previous, REST, next)] };
}

/** Each variant creates one of these in its constructor. */
export function automationEditing(typeIri: () => string) {
  const session = inject(OntologySession);
  const store = () => {
    session.revision();
    return session.store();
  };
  const machine = computed(() => {
    const s = store();
    return s && typeIri() ? readStateMachine(s, typeIri()) : null;
  });
  const rules = computed<Rule[]>(() => {
    const s = store();
    const m = machine();
    if (!s || !m) {
      return [];
    }
    const label = (iri: string) => m.states.find((x) => x.iri === iri)?.label ?? local(iri);
    const names = new Map<string, string>([...readClasses(s).map((c): [string, string] => [c.iri, c.label ?? local(c.iri)]), ...readProperties(s).map((p): [string, string] => [p.iri, p.label ?? local(p.iri)])]);
    const labelOf = (iri: string) => names.get(iri) ?? local(iri);
    return m.transitions.map((t, i) => ({ ...t, key: t.name ?? String(i), label: humanize(t.name ?? `Transition ${i + 1}`), fromLabel: label(t.fromIri), toLabel: label(t.toIri), actions: readActions(s, t.node, labelOf) }));
  });
  /** The properties a guard can read through `self.`, own and inherited. */
  const properties = computed(() => {
    const s = store();
    if (!s) {
      return [];
    }
    const classes = readClasses(s);
    const domains = new Set<string>();
    const walk = (iri: string) => {
      if (!domains.has(iri)) {
        domains.add(iri);
        classes.find((c) => c.iri === iri)?.superClassIris.forEach(walk);
      }
    };
    walk(typeIri());
    return readProperties(s).filter((p) => domains.has(p.domainIri));
  });
  /** Relationships on other types that point at this type: what an ON_CHANGE rule can watch. */
  const watchable = computed(() => {
    const s = store();
    return s ? readProperties(s).filter((p) => p.kind === 'relationship' && p.targetTypeIri === typeIri()) : [];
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
  const resolve = (name: string) => {
    const [prefix, rest] = name.split(':');
    const base = session.baseDocument()?.prefixes[prefix];
    return base !== undefined && rest !== undefined ? base + rest : (properties().find((p) => local(p.iri) === name)?.iri ?? name);
  };
  const replace = (node: Term, predicate: string, object: Term) =>
    apply((s) => ({ removed: s.match(node, namedNode(predicate), null), added: [q(node, namedNode(predicate), object)] }));

  /** The display label of a type or property, for anything that would otherwise show an IRI's local name. */
  const labelOf = (iri: string): string => {
    const s = store();
    if (!s) {
      return local(iri);
    }
    return readProperties(s).find((p) => p.iri === iri)?.label ?? readClasses(s).find((c) => c.iri === iri)?.label ?? local(iri);
  };

  return {
    session,
    machine,
    rules,
    properties,
    watchable,
    local,
    labelOf,
    setTrigger: (rule: Rule, trigger: TriggerView) => apply((s) => setTransitionTrigger(s, rule.node, trigger)),
    setKind: (rule: Rule, kind: TriggerKind) =>
      apply((s) =>
        setTransitionTrigger(
          s,
          rule.node,
          kind === 'ON_CHANGE' ? { kind, watchIris: [] } : kind === 'TIMER' ? { kind, after: 'PT24H' } : kind === 'EXTERNAL_SIGNAL' ? { kind, signalName: rule.name ?? 'signal' } : { kind },
        ),
      ),
    setGuard: (rule: Rule, guard: string, message: string) => apply((s) => setGuard(s, rule.node, guard.trim() || null, message.trim() || null)),
    setFrom: (rule: Rule, iri: string) => replace(rule.node, SQ.from, namedNode(iri)),
    setTo: (rule: Rule, iri: string) => replace(rule.node, SQ.to, namedNode(iri)),
    rename: (rule: Rule, name: string) => name.trim() && replace(rule.node, SQ.name, literal(name.trim())),
    addAction: (rule: Rule, kind: ActionKind, values: Record<string, string>) => apply((s) => addAction(s, rule.node, kind, values, resolve)),
    removeAction: (rule: Rule, index: number) => apply((s) => removeAction(s, rule.node, index)),
    addRule: () => {
      const m = machine();
      if (!m || m.states.length === 0) {
        return;
      }
      const node = blankNode();
      const from = m.states[0].iri;
      const to = (m.states[1] ?? m.states[0]).iri;
      session.apply({
        removed: [],
        added: [
          q(namedNode(m.iri), namedNode(SQ.transition), node),
          q(node, namedNode(RDF.type), namedNode(SQ.Transition)),
          q(node, namedNode(SQ.name), literal('rule' + (m.transitions.length + 1))),
          q(node, namedNode(SQ.from), namedNode(from)),
          q(node, namedNode(SQ.to), namedNode(to)),
          q(node, namedNode(SQ.trigger), namedNode(SQ.UserAction)),
        ],
      });
    },
    removeRule: (rule: Rule) =>
      apply((s) => {
        const m = machine()!;
        return { removed: [...s.match(namedNode(m.iri), namedNode(SQ.transition), rule.node), ...closure(s, rule.node)], added: [] };
      }),
  };
}

/** "PT72H" <-> { amount: 72, unit: 'H' } for the simple cases the timer control offers. */
export function splitDuration(iso: string): { amount: number; unit: 'M' | 'H' | 'D' } {
  const day = /^P(\d+)D$/.exec(iso);
  const time = /^PT(\d+)([HM])$/.exec(iso);
  return day ? { amount: Number(day[1]), unit: 'D' } : time ? { amount: Number(time[1]), unit: time[2] as 'H' | 'M' } : { amount: 24, unit: 'H' };
}

export function joinDuration(amount: number, unit: string): string {
  return unit === 'D' ? `P${amount}D` : `PT${amount}${unit}`;
}
