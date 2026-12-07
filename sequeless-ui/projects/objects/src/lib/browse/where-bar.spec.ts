/*
 * Contract [OBJ-WHERE] (browse/where-bar.ts, `SqWhereBar`): the where line asks the API to complete the text after a
 * pause; Tab or Enter picks the active suggestion; the text is applied only when the API says it parses, or when it
 * is empty.
 */
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import type { FilterCompletionResponse } from '@sequeless/core-api';
import { ObjectsClient } from '@sequeless/core-api';
import { provideUiKit } from '@sequeless/ui-kit';
import { of } from 'rxjs';

import { SqWhereBar } from './where-bar';

const PAUSE_MS = 280;

function answer(overrides: Partial<FilterCompletionResponse> = {}): FilterCompletionResponse {
  return { complete: false, replaceFrom: 0, replaceTo: 0, suggestions: [], error: null, ...overrides };
}

function setup(completion: FilterCompletionResponse = answer()) {
  const objects = { filterCompletion: vi.fn(() => of(completion)) };
  TestBed.configureTestingModule({
    providers: [provideUiKit(), provideNoopAnimations(), { provide: ObjectsClient, useValue: objects }],
  });
  const fixture = TestBed.createComponent(SqWhereBar);
  fixture.componentRef.setInput('type', 'Project');
  fixture.detectChanges();
  const applied: string[] = [];
  fixture.componentInstance.applied.subscribe((text) => applied.push(text));
  const box = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[data-where]')!;
  return { fixture, box, objects, applied };
}

function type(box: HTMLInputElement, text: string): void {
  box.value = text;
  box.dispatchEvent(new Event('input'));
}

describe('SqWhereBar', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('asks filterCompletion with the text and the cursor after a pause', async () => {
    const { box, objects } = setup();
    box.focus();

    type(box, 'status is');
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

    expect(objects.filterCompletion).toHaveBeenCalledWith('Project', {
      expression: 'status is',
      cursor: 9,
      limit: 20,
    });
  });

  it('Tab picks the active suggestion in place of the text it replaces', async () => {
    const { fixture, box } = setup(
      answer({
        replaceFrom: 0,
        replaceTo: 3,
        suggestions: [{ kind: 'field', text: 'status', insert: 'status', detail: null }],
      }),
    );
    box.focus();
    type(box, 'sta');
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    fixture.detectChanges();

    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }));
    fixture.detectChanges();

    expect(box.value).toBe('status');
  });

  it('applies the text only when the answer has no error and parses', async () => {
    const { box, applied } = setup(answer({ complete: true, error: null }));
    type(box, "status is 'open'");
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

    expect(applied).toEqual(["status is 'open'"]);
  });

  it('does not apply text that the API reports as an error', async () => {
    const { box, applied } = setup(
      answer({ complete: false, error: { message: 'Unknown field', offset: 0, line: 1, column: 1, length: 3 } }),
    );
    type(box, 'nope is');
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

    expect(applied).toEqual([]);
  });

  it('clearing the field applies an empty filter, which removes it from the URL', async () => {
    const { fixture, box, applied } = setup();
    fixture.componentRef.setInput('value', 'x');
    fixture.detectChanges();
    box.focus();
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button.clear')!.click();
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

    expect(box.value).toBe('');
    expect(applied.at(-1)).toBe('');
  });
});
