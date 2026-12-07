import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  FormArray,
  FormControl,
  ReactiveFormsModule,
  Validators,
  type AbstractControl,
} from '@angular/forms';
import { NgComponentOutlet } from '@angular/common';
import { FIELD_RENDERERS, type PropertyResponse } from '@sequeless/core-api';

import { DEFAULT_FIELD_RENDERERS } from './default-field-renderers';
import { fieldErrorText } from '../components/field';
import { validatorsFor } from '../util/validators';

@Component({
  selector: 'sq-dynamic-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, NgComponentOutlet],
  template: `
    @if (!property().hidden) {
      @if (items(); as list) {
        <!-- A list of values: the label once, a row per value with its remove button, then Add. -->
        <div class="sq-field" role="group" [class.invalid]="!!arrayError()" [attr.aria-label]="property().label">
          <span class="sq-field-label">
            {{ property().label }}
            @if (property().cardinalityMin >= 1) {
              <i class="req" title="Required" aria-hidden="true">*</i>
            }
            <small>{{ list.length === 0 ? 'no values yet' : list.length === 1 ? '1 value' : list.length + ' values' }}</small>
          </span>
          <div class="sq-multi">
            @for (c of list; track c) {
              <div class="item" [attr.data-index]="$index">
                <ng-container *ngComponentOutlet="renderer(); inputs: { property: property(), control: c }" />
                <button type="button" class="sq-btn icon" data-action="remove" [attr.aria-label]="'Remove value ' + ($index + 1)" [disabled]="control().disabled" (click)="removeAt($index)">×</button>
              </div>
            }
            <button type="button" class="sq-btn" data-action="add" [disabled]="control().disabled" (click)="add()">+ Add a value</button>
          </div>
          @if (arrayError(); as e) {
            <small class="err" role="alert" data-field-error>{{ e }}</small>
          }
        </div>
      } @else {
        <ng-container *ngComponentOutlet="renderer(); inputs: { property: property(), control: control() }" />
      }

      @if (property().readOnly && property().derivation) {
        <p class="sq-hint" data-hint="derivation">Worked out by the server: {{ property().derivation!.summary }}</p>
      }
    }
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .sq-hint { margin-top: 4px; }
  `,
})
export class SqDynamicField {
  readonly property = input.required<PropertyResponse>();
  readonly control = input.required<AbstractControl>();

  readonly renderers = {
    ...DEFAULT_FIELD_RENDERERS,
    ...(inject(FIELD_RENDERERS, { optional: true }) ?? {}),
  };

  readonly renderer = computed(() => {
    const p = this.property();
    const key = p.kind === 'attribute' ? p.datatype : 'RELATIONSHIP';
    return this.renderers[key] ?? null;
  });

  /**
   * Bumped on every `add()` / `removeAt()` so the `items` recomputes. The
   * `FormArray` reference is stable across `push`/`removeAt` mutations, so a signal
   * keyed only on `control()` never invalidates; reading this version forces a recompute.
   */
  readonly version = signal(0);

  readonly items = computed<AbstractControl[] | null>(() => {
    // Read the version so the computed re-runs whenever the array is mutated in place.
    this.version();
    const control = this.control();
    return control instanceof FormArray ? [...control.controls] : null;
  });

  /** Bumped on every event of the control, so an error set on the list itself (a server violation) shows. */
  private readonly tick = signal(0);
  protected readonly arrayError = computed(() => {
    this.tick();
    const control = this.control();
    return control instanceof FormArray ? fieldErrorText(control) : '';
  });

  constructor() {
    effect((onCleanup) => {
      const sub = this.control().events.subscribe(() => this.tick.update((n) => n + 1));
      onCleanup(() => sub.unsubscribe());
    });
    effect(() => {
      if (this.property().readOnly && this.control().enabled) {
        this.control().disable();
      }
    });
  }

  add(): void {
    const control = this.control();
    if (!(control instanceof FormArray)) {
      return;
    }
    // Item validators without the cardinality `required` check: reuse
    // `validatorsFor` and drop `Validators.required`.
    const itemValidators = validatorsFor(this.property()).filter(
      (v) => v !== Validators.required,
    );
    control.push(new FormControl(null, { validators: itemValidators }));
    // Bump the version so the `items` computed re-runs and the new item renders.
    this.version.update((v) => v + 1);
  }

  removeAt(index: number): void {
    const control = this.control();
    if (control instanceof FormArray) {
      control.removeAt(index);
      // Bump the version so the `items` computed re-runs and the removed item unrenders.
      this.version.update((v) => v + 1);
    }
  }
}
