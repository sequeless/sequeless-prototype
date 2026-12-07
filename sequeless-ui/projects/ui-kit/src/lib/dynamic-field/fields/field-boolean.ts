/**
 * `SqFieldBoolean` (selector `sq-field-boolean`, datatype `BOOLEAN`) renders a checkbox inside a `label.sq-check`,
 * with `property().label` as its text and `data-field="{{ property().name }}"` on the checkbox, per the
 * dynamic-field field component contract. Unlike the other field components it has no `sq-field` wrapper: the
 * checkbox's own label carries the name.
 *
 * The control's value is always the wire value, exactly what `toWireValue('BOOLEAN', raw)` from
 * `../../util/wire-value` returns: a genuine `boolean`, or `null` when the control is seeded empty. The checkbox
 * writes real booleans on interaction, so the sequence null/false -> true -> false stays boolean, never the strings
 * `'true'`/`'false'`.
 *
 * `SqFieldBoolean` never adds validators or disables the control; that is the host `sq-dynamic-field`'s job. A
 * mandatory boolean keeps the `Validators.required` the host gave it. When the host disables the control, the
 * checkbox inherits the disabled state via the `[formControl]` binding.
 */
import {
  ChangeDetectionStrategy,
  Component,
  input,
} from '@angular/core';
import type { FormControl } from '@angular/forms';
import { ReactiveFormsModule } from '@angular/forms';
import type { AttributePropertyResponse } from '@sequeless/core-api';

@Component({
  selector: 'sq-field-boolean',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  template: `
    <label class="sq-check">
      <input type="checkbox" [formControl]="control()" [attr.data-field]="property().name" />
      <span><b>{{ property().label }}</b></span>
    </label>
  `,
})
export class SqFieldBoolean {
  readonly property = input.required<AttributePropertyResponse>();
  readonly control = input.required<FormControl<unknown>>();
}
