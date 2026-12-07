/**
 * One form field, the same on every form: the label (with a mark when a value is required), the control, the error in
 * words, and a hint.
 *   <sq-field label="Title" hint="…" [control]="control"><input [formControl]="control" /></sq-field>
 * With `control`, the required mark and the error follow the control's validators and state; `error` and `required`
 * say it by hand. `group` is for a field made of several controls (a duration, a date and a time): it is a labelled
 * group. The label is tied to the control by id, never wrapped round it, and the control gets aria-invalid and
 * aria-describedby (the error and the hint).
 */
import { afterRenderEffect, ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal } from '@angular/core';
import { Validators } from '@angular/forms';
import type { AbstractControl } from '@angular/forms';

/** The words for what is wrong with a control, or '' when nothing is or the user has not got to it yet. */
export function fieldErrorText(control: AbstractControl): string {
  const errors = control.errors;
  if (!errors) {
    return '';
  }
  if (typeof errors['server'] === 'string') {
    return errors['server'];
  }
  if (!control.touched && !control.dirty) {
    return '';
  }
  if (errors['required']) {
    return 'A value is required.';
  }
  if (errors['integer']) {
    return 'Enter a whole number.';
  }
  if (errors['url']) {
    return 'Enter a valid URI, for example https://example.org/page.';
  }
  if (errors['pattern']) {
    return 'Use letters, digits, _ and - only, starting with a letter.';
  }
  if (errors['duplicate']) {
    return 'That name is already used.';
  }
  return 'This value is not valid.';
}

let nextFieldId = 0;

@Component({
  selector: 'sq-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Not a wrapping <label>: the label points at the one control by id, so buttons beside the control
         (a chip's remove) are never what a tap on the name activates. -->
    <div
      class="sq-field"
      [class.invalid]="!!errorText()"
      [attr.role]="group() ? 'group' : null"
      [attr.aria-labelledby]="group() ? uid + '-l' : null"
      [attr.aria-describedby]="group() ? describedBy() : null"
    >
      <!-- The label is tied to the control by id after render (afterRenderEffect), which this rule cannot see. -->
      <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
      <label class="sq-field-label" [id]="uid + '-l'">
        {{ label() }}
        @if (isRequired()) {
          <i class="req" title="Required" aria-hidden="true">*</i>
        }
        @if (note()) {
          <small>{{ note() }}</small>
        }
      </label>
      <ng-content />
      @if (errorText(); as e) {
        <small class="err" role="alert" data-field-error [id]="uid + '-e'">{{ e }}</small>
      }
      @if (hint()) {
        <small [id]="uid + '-h'">{{ hint() }}</small>
      }
    </div>
  `,
  styles: `
    :host { display: block; min-width: 0; }
  `,
})
export class SqField {
  readonly label = input.required<string>();
  /** A few grey words after the label: "(optional)", "(JEXL)". */
  readonly note = input('');
  readonly hint = input('');
  /** The error, said by hand. With `control` it is worked out. */
  readonly error = input('');
  readonly required = input(false);
  readonly group = input(false);
  readonly control = input<AbstractControl | null>(null);

  protected readonly uid = 'sq-f' + ++nextFieldId;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** Bumped on every event of the control (value, status, touched), which signals cannot see. */
  private readonly tick = signal(0);

  protected readonly isRequired = computed(() => {
    this.tick();
    return this.required() || (this.control()?.hasValidator(Validators.required) ?? false);
  });
  protected readonly errorText = computed(() => {
    this.tick();
    const control = this.control();
    return this.error() || (control ? fieldErrorText(control) : '');
  });
  /** The ids of the error and the hint, for aria-describedby. */
  protected readonly describedBy = computed(() => {
    const ids = [this.errorText() ? this.uid + '-e' : '', this.hint() ? this.uid + '-h' : ''].filter(Boolean);
    return ids.length ? ids.join(' ') : null;
  });

  constructor() {
    effect((onCleanup) => {
      const control = this.control();
      if (control) {
        const sub = control.events.subscribe(() => this.tick.update((n) => n + 1));
        onCleanup(() => sub.unsubscribe());
      }
    });
    // The projected controls are the caller's elements: after each render that changes the field's state, name the
    // one control for the label and tell every control whether it is invalid and what describes it.
    afterRenderEffect(() => {
      const invalid = !!this.errorText();
      const described = this.describedBy();
      const group = this.group();
      const controls = Array.from(this.host.querySelectorAll<HTMLElement>('input, select, textarea'));
      const label = this.host.querySelector<HTMLLabelElement>('label.sq-field-label');
      const first = controls[0];
      if (!group && first) {
        first.id ||= this.uid;
        label?.setAttribute('for', first.id);
      } else {
        label?.removeAttribute('for');
      }
      for (const el of controls) {
        if (invalid) {
          el.setAttribute('aria-invalid', 'true');
        } else {
          el.removeAttribute('aria-invalid');
        }
        if (!group && described) {
          el.setAttribute('aria-describedby', described);
        } else if (!group) {
          el.removeAttribute('aria-describedby');
        }
      }
    });
  }
}
