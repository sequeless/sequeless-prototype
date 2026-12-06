import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { StateMachineResponse } from '@sequeless/core-api';
import { SqStateMachineGraph } from '@sequeless/ui-kit';

import { describeTransition } from './transition-format';

/**
 * The default diagram: ui-kit's graph, which cannot be clicked, plus a transition list and a state list
 * that carry the selections (D2).
 */
@Component({
  selector: 'sq-kit-state-machine-diagram',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqStateMachineGraph],
  template: `
    <div class="sq-card graph"><sq-state-machine-graph [stateMachine]="stateMachine()" /></div>
    <h3 class="sq-h2">Transitions</h3>
    <ul class="sq-list" aria-label="Transitions">
      @for (t of stateMachine().transitions; track t.name) {
        <li>
          <a
            href="#"
            [class.on]="t.name === selectedTransition()"
            [attr.data-transition]="t.name"
            [attr.aria-current]="t.name === selectedTransition() ? 'true' : null"
            (click)="$event.preventDefault(); transitionSelect.emit(t.name)"
          >
            <strong>{{ t.name }}</strong> <small class="sq-badge" [attr.data-trigger]="t.trigger">{{ t.trigger }}</small>
            <span>{{ describe(t) }}</span>
          </a>
        </li>
      }
    </ul>
    <h3 class="sq-h2">States</h3>
    <ul class="sq-list" aria-label="States">
      @for (s of stateMachine().states; track s.iri) {
        <li>
          <a href="#" [attr.data-state]="s.iri" (click)="$event.preventDefault(); stateSelect.emit(s.iri)">
            <strong>{{ s.label }}</strong>
            <span>See the objects in this state</span>
          </a>
        </li>
      }
    </ul>
  `,
  styles: `
    :host { display: block; max-width: 900px; }
    .graph { overflow-x: auto; }
    .sq-h2 { margin-bottom: 8px; }
    .sq-list a.on { background: var(--sq-brand-100); }
  `,
})
export class SqKitStateMachineDiagram {
  readonly stateMachine = input.required<StateMachineResponse>();
  readonly selectedTransition = input<string | null>(null);
  readonly transitionSelect = output<string>();
  readonly stateSelect = output<string>();

  private readonly labels = computed(
    () => new Map(this.stateMachine().states.map((s) => [s.iri, s.label])),
  );

  protected describe(t: StateMachineResponse['transitions'][number]): string {
    return describeTransition(t, (iri) => this.labels().get(iri) ?? iri);
  }
}
