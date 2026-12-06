import { ChangeDetectionStrategy, Component, computed, inject, input, output, resource } from '@angular/core';
import { TypesClient } from '@sequeless/core-api';
import type { ApiError } from '@sequeless/core-api';
import { SqField, SqProblemBanner } from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

import { relationshipWatchOptions } from './trigger-form';

/** Which of the type's own relationships an on-change transition watches. */
@Component({
  selector: 'sq-on-change-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqField, SqProblemBanner],
  template: `
    @if (error(); as error) {
      <sq-problem-banner [problems]="error" />
    }
    <sq-field label="Watch" [group]="true" hint="Leave all unticked to fire when the object itself changes.">
      @for (option of options(); track option.iri) {
        <label class="sq-check">
          <input type="checkbox" [checked]="value().includes(option.iri)" [attr.data-watch]="option.iri" (change)="toggle(option.iri, $any($event.target).checked)" />
          <span>{{ option.label }}</span>
        </label>
      } @empty {
        <span class="sq-hint">This type has no relationships to watch.</span>
      }
    </sq-field>
  `,
})
export class SqOnChangeField {
  readonly typeIri = input.required<string>();
  /** The watched property IRIs. */
  readonly value = input<readonly string[]>([]);
  readonly valueChange = output<string[]>();

  /** Ticks or unticks one relationship and emits the whole list, as the multi-select did. */
  protected toggle(iri: string, on: boolean): void {
    const rest = this.value().filter((v) => v !== iri);
    this.valueChange.emit(on ? [...rest, iri] : rest);
  }

  private readonly types = inject(TypesClient);
  private readonly type = resource({
    params: () => this.typeIri(),
    loader: ({ params }) => firstValueFrom(this.types.describe(params)),
  });

  protected readonly options = computed(() => {
    const type = this.type.hasValue() ? this.type.value() : undefined;
    return type ? relationshipWatchOptions(type) : [];
  });
  protected readonly error = computed(() => {
    const failure = this.type.error() as (Error & { cause?: unknown }) | undefined;
    return failure ? ((failure.cause ?? failure) as ApiError) : null;
  });
}
