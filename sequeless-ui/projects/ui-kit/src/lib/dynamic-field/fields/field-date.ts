/**
 * `SqFieldDate` (selector `sq-field-date`, datatype `DATE`) renders a
 * `mat-form-field` with `<mat-label>` bound to `property().label`, a native
 * `<input matInput [matDatepicker]="picker">` tagged with
 * `data-field="{{ property().name }}"`, a `mat-datepicker-toggle`, and a
 * `mat-datepicker`, per the dynamic-field field component contract.
 *
 * The control value is always the wire value — a `YYYY-MM-DD` string built from
 * the date's local calendar fields, or `null` when cleared. The component
 * exposes the currently-displayed date back out as a `date` signal
 * (`Date | null`) and stays in sync with external `control.setValue(...)`.
 *
 * `SqFieldDate` provides `provideNativeDateAdapter()` itself so no date
 * adapter needs wiring by the host, and never adds validators or disables the
 * control; that is the host `sq-dynamic-field`'s job.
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

/** A Date as local yyyy-mm-dd, the value of a native date box; '' for none or an invalid date. */
export function dayText(date: Date | null): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return '';
  }
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${String(date.getFullYear()).padStart(4, '0')}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The value of a native date box as a local Date at midnight; null when it is empty or half typed. */
export function parseDay(text: string): Date | null {
  const m = /^(\d{4,})-(\d{2})-(\d{2})$/.exec(text);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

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
