/**
 * Contract under test (components/field.ts): `SqField` (selector `sq-field`) is the one form field. Its label is tied to
 * the first control in the host by id and never wraps it; the control gets aria-invalid while an error shows and
 * aria-describedby for the error and the hint; a server error shows at once, every other error after the control is
 * touched or dirty; `fieldErrorText` gives the exact words the other forms rely on.
 */
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { fieldErrorText, SqField } from './field';

@Component({
  imports: [SqField, ReactiveFormsModule],
  template: `
    <sq-field label="Title" [hint]="hint" [group]="group" [control]="control">
      <input [formControl]="control" />
      <button type="button" class="chip">Remove</button>
    </sq-field>
  `,
})
class Host {
  control = new FormControl<string | null>(null, [Validators.required]);
  hint = '';
  group = false;
}

describe('SqField', () => {
  let fixture: ComponentFixture<Host>;
  let element: HTMLElement;

  function build(group = false): void {
    TestBed.configureTestingModule({ imports: [Host] });
    fixture = TestBed.createComponent(Host);
    element = fixture.nativeElement;
    fixture.componentInstance.group = group;
    fixture.detectChanges();
  }

  function input(): HTMLInputElement {
    return element.querySelector('input')!;
  }

  function label(): HTMLLabelElement {
    return element.querySelector('label.sq-field-label')!;
  }

  it('shows the label with a required mark for a required control', () => {
    build();

    expect(label().textContent).toContain('Title');
    expect(label().querySelector('.req')).not.toBeNull();
  });

  it('ties the label to the control by id', () => {
    build();

    expect(input().id).not.toBe('');
    expect(label().getAttribute('for')).toBe(input().id);
  });

  it('does not wrap a button in the label', () => {
    build();

    expect(label().contains(element.querySelector('button'))).toBe(false);
  });

  it('sets aria-invalid when an error shows', () => {
    build();
    input().dispatchEvent(new Event('input'));
    fixture.componentInstance.control.markAsTouched();
    fixture.detectChanges();

    expect(input().getAttribute('aria-invalid')).toBe('true');
  });

  it('links the error and the hint with aria-describedby', () => {
    build();
    fixture.componentInstance.hint = 'Use the full title';
    fixture.componentInstance.control.markAsTouched();
    fixture.detectChanges();

    const error = element.querySelector('[data-field-error]')!;
    const hint = element.querySelector('small:not([role])') as HTMLElement;
    const describedBy = input().getAttribute('aria-describedby')!.split(' ');
    expect(describedBy).toContain(error.id);
    expect(describedBy).toContain(hint.id);
  });

  it('a server error shows before the control is touched', () => {
    build();
    fixture.componentInstance.control.setErrors({ server: 'The title is taken.' });
    fixture.detectChanges();

    expect(element.querySelector('[data-field-error]')?.textContent).toContain('The title is taken.');
  });

  it("a touched required control shows 'A value is required.'", () => {
    build();
    fixture.componentInstance.control.markAsTouched();
    fixture.detectChanges();

    expect(element.querySelector('[data-field-error]')?.textContent).toContain('A value is required.');
  });

  it('a group field has role group and no label for', () => {
    build(true);

    expect(element.querySelector('.sq-field')?.getAttribute('role')).toBe('group');
    expect(label().hasAttribute('for')).toBe(false);
  });
});

describe('fieldErrorText', () => {
  it('pins the exact words for each validator', () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ required: true }, 'A value is required.'],
      [{ integer: true }, 'Enter a whole number.'],
      [{ url: true }, 'Enter a valid URI, for example https://example.org/page.'],
      [{ pattern: true }, 'Use letters, digits, _ and - only, starting with a letter.'],
      [{ duplicate: true }, 'That name is already used.'],
      [{ somethingElse: true }, 'This value is not valid.'],
    ];
    for (const [errors, text] of cases) {
      const control = new FormControl('x');
      control.setErrors(errors);
      control.markAsTouched();
      expect(fieldErrorText(control)).toBe(text);
    }
  });

  it('a server string wins over the touched state', () => {
    const control = new FormControl('x');
    control.setErrors({ server: 'Taken', required: true });

    expect(fieldErrorText(control)).toBe('Taken');
  });

  it('an untouched control gives an empty string', () => {
    const control = new FormControl<string | null>(null, [Validators.required]);

    expect(fieldErrorText(control)).toBe('');
  });
});
