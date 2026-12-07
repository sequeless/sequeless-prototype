import { ChangeDetectionStrategy, Component } from '@angular/core';

import { SqStateMachineGraph } from '../state-machine-graph/state-machine-graph';
import { DS_DEMO_STYLES } from './ds-demo-styles';
import { SAMPLE_STATE_MACHINE } from './ds-sample-data';

@Component({
  selector: 'sq-ds-state-graph',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqStateMachineGraph],
  template: `
    <section class="ds-section">
      <h2 class="sq-h2">State graph</h2>
      <article class="demo">
        <header>
          <h3>State machine graph</h3>
          <code>&lt;sq-state-machine-graph [stateMachine]&gt;</code>
          <p>
            The lifecycle of a type: its states as boxes, its transitions as arrows. Each arrow names what fires it: a
            person, a guard, a change, a timer or a signal.
          </p>
        </header>
        <div class="stage" data-demo="state-graph">
          <sq-state-machine-graph [stateMachine]="machine" />
        </div>
      </article>
    </section>
  `,
  styles: [DS_DEMO_STYLES],
})
export class DsStateGraph {
  protected readonly machine = SAMPLE_STATE_MACHINE;
}
