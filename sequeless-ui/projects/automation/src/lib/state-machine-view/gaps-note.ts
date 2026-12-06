import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { StateMachineResponse } from '@sequeless/core-api';
import { SqNotice } from '@sequeless/ui-kit';

import { hasAutomatedTransitions } from './transition-format';

/** What this screen cannot show, said plainly rather than faked (D8). */
@Component({
  selector: 'sq-automation-gaps-note',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqNotice],
  template: `
    <sq-notice kind="info" class="sq-gaps-note" summary="Timers show their duration only, with no countdown.">
      The server exposes no scheduled timers, and there is no outbox or automation history view either.
    </sq-notice>
    @if (hidden()) {
      <sq-notice kind="attention" class="sq-gaps-note" data-hidden-hint>
        This type shows no automated transitions; the server may be hiding them.
      </sq-notice>
    }
  `,
  styles: `
    :host { display: block; max-width: 900px; margin-top: 16px; }
  `,
})
export class AutomationGapsNote {
  readonly sm = input<StateMachineResponse | null>(null);

  protected readonly hidden = computed(() => {
    const sm = this.sm();
    return sm !== null && !hasAutomatedTransitions(sm);
  });
}
