/**
 * `SqFieldDate` (selector `sq-field-date`, datatype `DATE`) renders an `sq-field` labelled with `property().label`
 * around a native `<input type="date">` tagged `data-field="{{ property().name }}"`, per the dynamic-field field
 * component contract.
 *
 * The control value is always the wire value: a `YYYY-MM-DD` string built from the date's local calendar fields, or
 * `null` when cleared. The component exposes the currently-displayed date back out as a `date` signal (`Date | null`)
 * and stays in sync with external `control.setValue(...)`. `dayText` and `parseDay` convert between that Date and the
 * text of the date box.
 *
 * `SqFieldDate` never adds validators or disables the control; that is the host `sq-dynamic-field`'s job.
 */
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  input,
  inject,
  signal,
} from '@angular/core';
import type { FormControl } from '@angular/forms';
import type { AttributePropertyResponse } from '@sequeless/core-api';
import { fromWireValue, toWireValue } from '../../util/wire-value';
import { SqField } from '../../components/field';
import { dayText, parseDay } from './day-text';

@Component({
  selector: 'sq-field-date',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqField],
  template: `
    <sq-field [label]="property().label" [control]="control()">
      <input type="date" [value]="dayText()" [disabled]="control().disabled" [attr.data-field]="property().name" (input)="onDayInput($event)" />
    </sq-field>
  `,
})
export class SqFieldDate {
  readonly property = input.required<AttributePropertyResponse>();
  readonly control = input.required<FormControl<unknown>>();

  private readonly wire = signal<unknown>(null);

  readonly date = computed<Date | null>(() => {
    const v = fromWireValue('DATE', this.wire());
    return v === null ? null : (v as Date | null);
  });

  constructor() {
    let sub: { unsubscribe(): void } | null = null;

    effect(() => {
      // Track the control signal so a host-driven swap re-attaches the
      // sync, then mirror external changes onto the displayed date.
      const control = this.control();
      sub?.unsubscribe();
      this.wire.set(control.value ?? null);
      sub = control.valueChanges.subscribe((v) => {
        this.wire.set(v);
      });
    });

    inject(DestroyRef).onDestroy(() => {
      sub?.unsubscribe();
    });
  }

  /** The date as the native date box wants it: local yyyy-mm-dd, or '' for none. */
  protected readonly dayText = computed(() => dayText(this.date()));

  protected onDayInput(event: Event): void {
    this.setDate(parseDay((event.target as HTMLInputElement).value));
  }

  setDate(date: Date | null): void {
    this.control().setValue(toWireValue('DATE', date));
  }
}
