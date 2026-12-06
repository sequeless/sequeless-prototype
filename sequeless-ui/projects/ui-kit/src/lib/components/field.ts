/**
 * PROTOTYPE. One form field, the same on every form: the label (with a mark when a value is required), the
 * control, the error in words, and a hint.
 *   <sq-field label="Title" hint="…" [control]="control"><input [formControl]="control" /></sq-field>
 * With `control`, the required mark and the error follow the control's validators and state; `error` and
 * `required` say it by hand. `group` is for a field made of several controls (a duration, a date and a time):
 * it is a labelled group, not a <label>.
 */
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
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

@Component({
  selector: 'sq-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  template: `
    <ng-template #head>
      <span class="sq-field-label">
        {{ label() }}
        @if (isRequired()) {
          <i class="req" title="Required" aria-hidden="true">*</i>
        }
        @if (note()) {
          <small>{{ note() }}</small>
        }
      </span>
    </ng-template>
    <ng-template #body><ng-content /></ng-template>
    <ng-template #foot>
      @if (errorText(); as e) {
        <small class="err" role="alert" data-field-error>{{ e }}</small>
      }
      @if (hint()) {
        <small>{{ hint() }}</small>
      }
    </ng-template>
    @if (group()) {
      <div class="sq-field" role="group" [attr.aria-label]="label()" [class.invalid]="!!errorText()">
        <ng-container [ngTemplateOutlet]="head" /><ng-container [ngTemplateOutlet]="body" /><ng-container [ngTemplateOutlet]="foot" />
      </div>
    } @else {
      <label class="sq-field" [class.invalid]="!!errorText()">
        <ng-container [ngTemplateOutlet]="head" /><ng-container [ngTemplateOutlet]="body" /><ng-container [ngTemplateOutlet]="foot" />
      </label>
    }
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

  constructor() {
    effect((onCleanup) => {
      const control = this.control();
      if (control) {
        const sub = control.events.subscribe(() => this.tick.update((n) => n + 1));
        onCleanup(() => sub.unsubscribe());
      }
    });
  }
}
