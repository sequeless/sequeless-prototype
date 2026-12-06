import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { SqField } from '@sequeless/ui-kit';
import type { ControlRegistry } from '@sequeless/ontology';

/** The name an external signal is fired by. Collisions with other transitions warn; they never block (D9). */
@Component({
  selector: 'sq-signal-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, SqField],
  template: `
    <sq-field label="Signal name" [control]="control" hint="The name another system sends to move the object.">
      <input [formControl]="control" (change)="valueChange.emit(control.value)" />
    </sq-field>
    @if (collisions().length) {
      <p class="sq-hint warn" data-warning>Also used by {{ collisions().join(', ') }} on this type.</p>
    }
  `,
  styles: `
    .warn { margin-top: 4px; color: var(--sq-warning); }
  `,
})
export class SqSignalField {
  readonly value = input('');
  readonly collisions = input<readonly string[]>([]);
  readonly registry = input<ControlRegistry>();
  readonly subjectIri = input<string>();
  readonly valueChange = output<string>();

  protected readonly control = new FormControl('', { nonNullable: true });
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    effect(() => this.control.setValue(this.value(), { emitEvent: false }));
    effect((onCleanup) => {
      const registry = this.registry();
      const subject = this.subjectIri();
      if (registry && subject) {
        registry.register(subject, this.control, this.element);
        onCleanup(() => registry.unregister(this.control));
      }
    });
    inject(DestroyRef).onDestroy(() => this.registry()?.unregister(this.control));
  }
}
