/**
 * Contract (state-machine-view/extension-slots.ts): the seams U-AUTO-RUNS fills. Here they are empty: no extra
 * inspector tabs, no guard check component and no state counts, so the editor shows only what it reads from the
 * working store. The host passes these bindings on to the inspector and the diagram unchanged.
 */
import { signal } from '@angular/core';
import type { InputSignal, Signal, Type } from '@angular/core';
import type { TypeDetailResponse } from '@sequeless/core-api';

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

export const EXTRA_TABS: readonly InspectorTab[] = [];

export const GUARD_CHECK: Type<GuardCheckContract> | null = null;

/** Object counts keyed by state IRI, or null when no counts are shown. Always null here. */
export function stateCounts(
  descriptor: Signal<TypeDetailResponse | null>,
): Signal<ReadonlyMap<string, number> | null> {
  // U-AUTO-RUNS counts objects per state from the descriptor; this placeholder reads nothing.
  void descriptor;
  return signal<ReadonlyMap<string, number> | null>(null);
}
