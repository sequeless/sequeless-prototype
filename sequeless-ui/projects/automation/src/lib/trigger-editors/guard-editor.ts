import { ChangeDetectionStrategy, Component, effect, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { SqField } from '@sequeless/ui-kit';
import type { OntologyEditorPanelContext } from '@sequeless/ontology';
import { setGuard } from '@sequeless/rdf';

const blankToNull = (text: string): string | null => (text.trim() === '' ? null : text);

/**
 * The guard expression and failure message of the selected transition (the `transition-guard` slot). There is
 * no validation endpoint, so nothing here checks the expression (D11).
 */
@Component({
  selector: 'sq-guard-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, SqField],
  template: `
    @if (context().transition) {
      <div class="sq-form">
        <sq-field label="Guard" note="(JEXL)" hint="Allowed only if this is true. The expression is checked by the server on import, not here.">
          <textarea rows="2" [formControl]="guard" (change)="commit()"></textarea>
        </sq-field>
        <sq-field label="Failure message" hint="What a person is told when the guard stops them.">
          <input [formControl]="message" (change)="commit()" />
        </sq-field>
      </div>
    } @else {
      <p class="sq-hint">Select a transition to edit its guard.</p>
    }
  `,
  styles: `
    :host { display: block; margin-top: 16px; }
  `,
})
export class SqGuardEditor {
  readonly context = input.required<OntologyEditorPanelContext>();

  protected readonly guard = new FormControl('', { nonNullable: true });
  protected readonly message = new FormControl('', { nonNullable: true });

  constructor() {
    effect(() => {
      const transition = this.context().transition;
      this.guard.setValue(transition?.guard ?? '', { emitEvent: false });
      this.message.setValue(transition?.guardMessage ?? '', { emitEvent: false });
    });
  }

  protected commit(): void {
    const { transition, session } = this.context();
    const store = session.store();
    if (!transition || !store) {
      return;
    }
    const delta = setGuard(store, transition.node, blankToNull(this.guard.value), blankToNull(this.message.value));
    if (delta.added.length || delta.removed.length) {
      session.apply(delta);
    }
  }
}
