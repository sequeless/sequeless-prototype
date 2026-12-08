/**
 * Contract (runs/guard-check.ts): the condition is checked 400 ms after typing stops. Empty and over-long text make no
 * call. The newest answer is shown, with line, column, unknown properties, or a note that the check could not run.
 */
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { TypesClient } from '@sequeless/core-api';
import type { ApiError, ExpressionValidationResponse } from '@sequeless/core-api';
import type { Observable } from 'rxjs';
import { of, Subject, throwError } from 'rxjs';
import type { Mock } from 'vitest';

import { SqGuardCheck } from './guard-check';

const DEBOUNCE_MS = 400;
const LONG_TEXT = 'x'.repeat(2001);
const TOO_LONG_NOTE = 'The condition is longer than 2000 characters, so it is not checked here.';

type Validate = (type: string, expression: string) => Observable<ExpressionValidationResponse>;

const VALID: ExpressionValidationResponse = { valid: true, diagnostics: [], unknownProperties: [] };

const DIAGNOSED: ExpressionValidationResponse = {
  valid: false,
  diagnostics: [
    { severity: 'ERROR', message: 'Unexpected token', line: 2, column: 5, length: 1 },
    { severity: 'WARNING', message: 'Always true', line: null, column: 9, length: null },
  ],
  unknownProperties: [],
};

let validate: Mock<Validate>;

function apiError(): ApiError {
  return {
    status: 500,
    kind: 'unknown',
    title: 'Server error',
    detail: null,
    slug: null,
    violations: [],
    issues: [],
    expectedVersion: null,
    transitionName: null,
    typeIri: null,
    signalName: null,
    raw: null,
  };
}

function mount(expression = ''): ComponentFixture<SqGuardCheck> {
  const fixture = TestBed.createComponent(SqGuardCheck);
  fixture.componentRef.setInput('expression', expression);
  fixture.componentRef.setInput('typeName', 'Task');
  fixture.detectChanges();
  return fixture;
}

function typeText(fixture: ComponentFixture<SqGuardCheck>, text: string): void {
  fixture.componentRef.setInput('expression', text);
  fixture.detectChanges();
}

function waitForDebounce(fixture: ComponentFixture<SqGuardCheck>): void {
  vi.advanceTimersByTime(DEBOUNCE_MS);
  fixture.detectChanges();
}

function shownText(fixture: ComponentFixture<SqGuardCheck>): string {
  return fixture.nativeElement.textContent ?? '';
}

beforeEach(() => {
  vi.useFakeTimers();
  validate = vi.fn<Validate>(() => of(VALID));
  TestBed.configureTestingModule({
    imports: [SqGuardCheck],
    providers: [{ provide: TypesClient, useValue: { validateExpression: validate } }],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

it('empty text makes no call', () => {
  const fixture = mount('   ');
  waitForDebounce(fixture);

  expect(validate).not.toHaveBeenCalled();
  expect(shownText(fixture).trim()).toBe('');
});

it('over-long text sends nothing and says so', () => {
  const fixture = mount(LONG_TEXT);
  waitForDebounce(fixture);

  expect(validate).not.toHaveBeenCalled();
  expect(shownText(fixture)).toContain(TOO_LONG_NOTE);
});

it('waits 400 ms after typing stops', () => {
  const fixture = mount('');
  typeText(fixture, 'a');
  vi.advanceTimersByTime(300);
  typeText(fixture, 'ab');
  vi.advanceTimersByTime(300);
  expect(validate).not.toHaveBeenCalled();

  vi.advanceTimersByTime(100);
  expect(validate).toHaveBeenCalledTimes(1);
  expect(validate).toHaveBeenCalledWith('Task', 'ab');
});

it('valid result', () => {
  const fixture = mount('status = "Done"');
  waitForDebounce(fixture);

  expect(shownText(fixture)).toContain('The condition is valid.');
});

it('diagnostics show line and column', () => {
  validate.mockReturnValue(of(DIAGNOSED));
  const fixture = mount('status =');
  waitForDebounce(fixture);

  const text = shownText(fixture);
  expect(text).toContain('Error');
  expect(text).toContain('Line 2, column 5: Unexpected token');
  expect(text).toContain('Warning');
  expect(text).toContain('Always true');
  expect(text).not.toContain('column 9');
  expect(text).not.toContain('The condition is valid.');
});

it('unknown properties warning', () => {
  validate.mockReturnValue(of({ valid: false, diagnostics: [], unknownProperties: ['rating', 'owner'] }));
  const fixture = mount('rating > 3');
  waitForDebounce(fixture);

  expect(shownText(fixture)).toContain('Unknown properties: rating, owner.');
});

it('a stale answer is ignored', () => {
  const first = new Subject<ExpressionValidationResponse>();
  const second = new Subject<ExpressionValidationResponse>();
  validate.mockReturnValueOnce(first).mockReturnValueOnce(second);
  const fixture = mount('status =');
  waitForDebounce(fixture);
  typeText(fixture, 'status = "Done"');
  waitForDebounce(fixture);

  second.next(VALID);
  fixture.detectChanges();
  first.next(DIAGNOSED);
  fixture.detectChanges();

  expect(shownText(fixture)).toContain('The condition is valid.');
  expect(shownText(fixture)).not.toContain('Unexpected token');
});

it('a failed call shows "The check could not run."', () => {
  validate.mockReturnValue(throwError(() => apiError()));
  const fixture = mount('status = "Done"');
  waitForDebounce(fixture);

  expect(shownText(fixture)).toContain('The check could not run.');

  validate.mockReturnValue(of(VALID));
  typeText(fixture, 'status = "Open"');
  waitForDebounce(fixture);

  expect(validate).toHaveBeenCalledTimes(2);
  expect(shownText(fixture)).toContain('The condition is valid.');
});

it('a pending check is dropped when the component is destroyed', () => {
  const fixture = mount('status = "Done"');
  fixture.destroy();
  vi.advanceTimersByTime(DEBOUNCE_MS);

  expect(validate).not.toHaveBeenCalled();
});
