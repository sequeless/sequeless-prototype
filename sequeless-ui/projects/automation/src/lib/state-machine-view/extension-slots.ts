/**
 * Contract (state-machine-view/extension-slots.ts): the seams of the automation editor. U-AUTO-EDIT created them empty.
 * U-AUTO-RUNS fills them: the Try it and Runs inspector tabs, the guard check under the condition box and the object
 * counts per state. The host passes these bindings on to the inspector and the diagram unchanged.
 */
import { computed, inject } from '@angular/core';
import type { InputSignal, Signal, Type } from '@angular/core';
import type { TypeDetailResponse } from '@sequeless/core-api';

import { AutomationSummary } from '../runs/automation-summary';
import { SqGuardCheck } from '../runs/guard-check';
import { SqRuleRuns } from '../runs/rule-runs';
import { SqRuleTryIt } from '../runs/rule-try-it';

/** A tab the inspector shows after Trigger, Condition and Actions. Its component gets the inputs `rule`, `typeName` and `descriptor`. */
export interface InspectorTab {
  id: string;
  label: string;
  component: Type<unknown>;
}

/** What the guard check component provides: the expression it checks and the type it checks against. */
export interface GuardCheckContract {
  expression: InputSignal<string>;
  typeName: InputSignal<string>;
}

export const EXTRA_TABS: readonly InspectorTab[] = [
  { id: 'try', label: 'Try it', component: SqRuleTryIt },
  { id: 'runs', label: 'Runs', component: SqRuleRuns },
];

export const GUARD_CHECK: Type<GuardCheckContract> | null = SqGuardCheck;

/**
 * Object counts keyed by state IRI, or null when no count is known. The 30-day summary of the descriptor's type gives
 * the counts. The host provides the summary service, so this must run in the host's injection context.
 */
export function stateCounts(
  descriptor: Signal<TypeDetailResponse | null>,
): Signal<ReadonlyMap<string, number> | null> {
  const summary = inject(AutomationSummary);
  summary.follow(computed(() => descriptor()?.name ?? null));
  return computed(() => {
    const detail = descriptor();
    const response = summary.summary();
    if (detail === null || response === null) {
      return null;
    }
    const iriByName = new Map((detail.stateMachine?.states ?? []).map((state) => [state.name, state.iri]));
    const counts = new Map<string, number>();
    for (const { state, objects } of response.states) {
      const iri = iriByName.get(state);
      if (iri !== undefined) {
        counts.set(iri, objects);
      }
    }
    return counts;
  });
}
