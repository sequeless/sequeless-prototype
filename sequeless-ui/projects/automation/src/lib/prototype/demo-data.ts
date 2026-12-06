/**
 * PROTOTYPE, throwaway. Demo data for the automation variants, so the editor can be judged with something
 * in it. Mock appears only where the API has no source, and the UI labels which is which:
 *   - Real: the objects of the type, from GET /api/objects/{type}. For a type whose state machine is on the
 *     server (Project) their states are real too, and so is the answer to "which user actions may this object
 *     take now", from GET /api/objects/{type}/{id}/transitions. That answer follows the imported ontology.
 *   - Mock: a state for each object of a type whose state machine is only the browser mock (Task), derived
 *     from its `status`; the run history and waiting timers of every rule on every type (no endpoint, issue
 *     #281); and guard checks worked out in the browser (no dry run, issue #282), used where the server has
 *     no answer: every transition of a mock state machine, and automatic transitions everywhere.
 * The mock is deterministic: the same objects and rules always give the same numbers.
 */
import { computed, effect, inject, signal } from '@angular/core';
import { ObjectsClient } from '@sequeless/core-api';
import type { BusinessObjectResponse, TransitionResponse } from '@sequeless/core-api';
import { firstValueFrom } from 'rxjs';

import type { automationEditing, Rule } from './automation-editing';
import { evaluateGuard } from './safe-guard';

export interface DemoRun {
  ago: string;
  object: string;
  outcome: 'committed' | 'refused' | 'failed';
  detail: string;
}

export interface DemoCheck {
  rule: string;
  available: boolean;
  reason: string;
}

function hash(text: string): number {
  let h = 2166136261;
  for (const c of text) {
    h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  }
  return h >>> 0;
}

/** A small seeded generator, so the mock does not change between renders. */
function random(seed: number): () => number {
  let a = seed || 1;
  // mulberry32
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function title(o: BusinessObjectResponse): string {
  const t = o.properties['title'] ?? o.properties['name'];
  return String(Array.isArray(t) ? t[0] : (t ?? o.id));
}

function ago(minutes: number): string {
  return minutes < 60 ? `${minutes} min ago` : minutes < 1440 ? `${Math.round(minutes / 60)} h ago` : `${Math.round(minutes / 1440)} d ago`;
}

export function demoData(typeName: () => string, edit: ReturnType<typeof automationEditing>) {
  const client = inject(ObjectsClient);
  const objects = signal<readonly BusinessObjectResponse[]>([]);

  effect(() => {
    const name = typeName();
    if (name) {
      void firstValueFrom(client.browse(name, { page: 0, size: 200, sort: [], facets: [], filters: [] })).then(
        (page) => objects.set(page.items),
        () => objects.set([]),
      );
    }
  });

  /** True when no object carries a state from the server, so the states shown are made up. */
  const statesMocked = computed(() => objects().length > 0 && objects().every((o) => o.state === null));
  /** True when the server keeps a state for these objects, so it can be asked which transitions one may take. */
  const statesReal = computed(() => objects().some((o) => o.state !== null));

  const stateOf = (o: BusinessObjectResponse): string => {
    const states = edit.machine()?.states ?? [];
    if (states.length === 0) {
      return '';
    }
    if (o.state !== null) {
      return states.find((s) => edit.local(s.iri) === o.state || s.label === o.state)?.iri ?? states[0].iri;
    }
    // Mock: follow the object's own `status` where it has one, else spread objects over the states.
    const status = String(o.properties['status'] ?? '');
    const byStatus: Record<string, number> = { open: 0, 'in-progress': 1, blocked: 2, done: states.length - 1 };
    const h = hash(o.id);
    const index = status in byStatus ? (status === 'in-progress' && h % 3 === 0 ? Math.min(3, states.length - 1) : byStatus[status]) : h % states.length;
    return states[Math.min(index, states.length - 1)].iri;
  };

  const byState = computed(() => {
    const map = new Map<string, BusinessObjectResponse[]>();
    for (const o of objects()) {
      const iri = stateOf(o);
      map.set(iri, [...(map.get(iri) ?? []), o]);
    }
    return map;
  });

  /** Mock: what the server would say about one rule for one object, worked out here. Guards are read by a small whitelist evaluator, never run as code. */
  const check = (rule: Rule, o: BusinessObjectResponse): DemoCheck => {
    if (rule.fromIri !== stateOf(o)) {
      return { rule: rule.key, available: false, reason: `Only from ${rule.fromLabel}` };
    }
    if (!rule.guard) {
      return { rule: rule.key, available: true, reason: '' };
    }
    try {
      const self = Object.fromEntries(edit.properties().map((p) => [edit.local(p.iri), o.properties[edit.local(p.iri)] ?? null]));
      const ok = evaluateGuard(rule.guard, self);
      return { rule: rule.key, available: ok, reason: ok ? '' : (rule.guardMessage ?? 'The condition is not met') };
    } catch (error) {
      return { rule: rule.key, available: false, reason: `This preview cannot read the condition (${error instanceof Error ? error.message : error}); the server decides` };
    }
  };

  /** Mock: a plausible recent history for each rule. */
  const runs = computed(() => {
    const all = objects();
    const map = new Map<string, DemoRun[]>();
    for (const rule of edit.rules()) {
      const next = random(hash(rule.key));
      const list: DemoRun[] = [];
      let minutes = 0;
      const count = all.length === 0 ? 0 : 3 + Math.floor(next() * 6);
      for (let i = 0; i < count; i++) {
        minutes += 7 + Math.floor(next() * (rule.trigger.kind === 'USER_ACTION' ? 300 : 900));
        const o = all[Math.floor(next() * all.length)];
        const roll = next();
        const webhook = rule.actions.find((a) => a.kind === 'Webhook');
        const outcome: DemoRun['outcome'] = rule.guard && roll < 0.25 ? 'refused' : webhook && roll > 0.85 ? 'failed' : 'committed';
        list.push({
          ago: ago(minutes),
          object: title(o),
          outcome,
          detail:
            outcome === 'refused'
              ? (rule.guardMessage ?? 'Condition not met')
              : outcome === 'failed'
                ? `Moved to ${rule.toLabel}, then ${webhook!.summary} returned 503 after 3 attempts`
                : `${rule.fromLabel} → ${rule.toLabel}${rule.actions.length ? `, ${rule.actions.length} action(s) done` : ''}`,
        });
      }
      map.set(rule.key, list);
    }
    return map;
  });

  return {
    objects,
    statesMocked,
    statesReal,
    /** Real: the user-action transitions the server lists for one object, under the imported ontology. */
    serverTransitions: (o: BusinessObjectResponse): Promise<TransitionResponse[]> => firstValueFrom(client.transitions(o.type, o.id)),
    stateOf,
    title,
    count: (stateIri: string) => byState().get(stateIri)?.length ?? 0,
    inState: (stateIri: string) => byState().get(stateIri) ?? [],
    check,
    runs: (rule: Rule) => runs().get(rule.key) ?? [],
    /** One line for a rule: how often it ran and whether anything went wrong. */
    runSummary: (rule: Rule): string => {
      const list = runs().get(rule.key) ?? [];
      if (list.length === 0) {
        return 'No runs yet';
      }
      const failed = list.filter((r) => r.outcome === 'failed').length;
      const refused = list.filter((r) => r.outcome === 'refused').length;
      return `${list.length} runs · last ${list[0].ago}${refused ? ` · ${refused} refused` : ''}${failed ? ` · ${failed} failed` : ''}`;
    },
    /** Mock: objects sitting in a timer rule's "from" state, i.e. with a timer running. */
    waiting: (rule: Rule): number => (rule.trigger.kind === 'TIMER' ? (byState().get(rule.fromIri)?.length ?? 0) : 0),
  };
}
