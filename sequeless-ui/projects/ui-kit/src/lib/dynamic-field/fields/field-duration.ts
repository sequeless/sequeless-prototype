/**
 * `SqFieldDuration` (selector `sq-field-duration`, datatype `DURATION`) renders an `sq-field` group labelled with
 * `property().label`, containing a `<sq-duration-field [formControl]="control()">` tagged
 * `data-field="{{ property().name }}"` (from `../../duration-field/duration-field`), per the dynamic-field field
 * component contract. A duration is several number boxes, so the field is a labelled group, not a single control.
 *
 * `SqDurationField` is itself a full `ControlValueAccessor`, so binding it directly via `[formControl]` is sufficient
 * for the control's value to always be the wire value, exactly what `toWireValue('DURATION', raw)` from
 * `../../util/wire-value` returns: an ISO-8601 `PnDTnHnMn.nS` string (or `null`). There is no extra combination logic
 * in `SqFieldDuration` itself.
 *
 * `SqFieldDuration` never adds validators or disables the control; that is the host `sq-dynamic-field`'s job.
 */
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { type FormControl, ReactiveFormsModule } from '@angular/forms';
import type { AttributePropertyResponse } from '@sequeless/core-api';
import { SqDurationField } from '../../duration-field/duration-field';
import { SqField } from '../../components/field';

@Component({
  selector: 'sq-field-duration',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, SqDurationField, SqField],
  template: `
    <sq-field [label]="property().label" [control]="control()" [group]="true">
      <sq-duration-field [formControl]="control()" [attr.data-field]="property().name" />
    </sq-field>
  `,
})
export class SqFieldDuration {
  readonly property = input.required<AttributePropertyResponse>();
  readonly control = input.required<FormControl<unknown>>();
}
