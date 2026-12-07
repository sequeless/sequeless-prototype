/*
 * Contract (raw-turtle-page.ts): SqRawTurtlePage shows the statements editor by default and the code editor for
 * view=code. A segmented control links the two views and marks the current one. The header title and the crumbs
 * follow the view. The code view is a fake; CodeMirror never mounts in unit tests.
 */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { OntologyClient } from '@sequeless/core-api';
import { of } from 'rxjs';

import { ImportFlow } from '../import-result/import-flow';
import { OntologySession } from '../session/ontology-session';
import { FIXTURE_TTL } from '../testing/fixture';
import type { CodeView, CodeViewOptions } from '../turtle/code-view';
import { TURTLE_CODE_VIEW } from '../turtle/code-view';
import { SqRawTurtlePage } from './raw-turtle-page';

/** A code view that does nothing but hold its text. */
class BlankCodeView implements CodeView {
  constructor(private value: string) {}
  getValue(): string {
    return this.value;
  }
  setValue(text: string): void {
    this.value = text;
  }
  insertAtCursor(text: string): void {
    this.value += text;
  }
  gotoLine(): void {
    return;
  }
  setDiagnostics(): void {
    return;
  }
  dispose(): void {
    return;
  }
}

const flush = async (ms = 0) => {
  await vi.advanceTimersByTimeAsync(ms);
};

async function navigate(url: string) {
  TestBed.configureTestingModule({
    providers: [
      provideNoopAnimations(),
      provideRouter([{ path: 'ontology/raw', component: SqRawTurtlePage }]),
      OntologySession,
      { provide: OntologyClient, useValue: { load: () => of(FIXTURE_TTL), getWithEtag: () => of({ turtle: FIXTURE_TTL, etag: null }) } },
      { provide: ImportFlow, useValue: { problems: signal(null), run: vi.fn() } },
      { provide: TURTLE_CODE_VIEW, useValue: (_host: HTMLElement, options: CodeViewOptions) => Promise.resolve(new BlankCodeView(options.initialValue)) },
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, SqRawTurtlePage);
  await flush(10);
  harness.fixture.detectChanges();
  return harness.fixture.nativeElement as HTMLElement;
}

describe('SqRawTurtlePage', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('shows the statements editor by default', async () => {
    const el = await navigate('/ontology/raw');

    expect(el.querySelector('sq-statements-editor')).not.toBeNull();
    expect(el.querySelector('sq-turtle-code-editor')).toBeNull();
  });

  it('shows the code editor for view=code', async () => {
    const el = await navigate('/ontology/raw?view=code');

    expect(el.querySelector('sq-turtle-code-editor')).not.toBeNull();
    expect(el.querySelector('sq-statements-editor')).toBeNull();
  });

  it('the segmented control links to both views and marks the current one', async () => {
    const el = await navigate('/ontology/raw?view=code');
    const statements = el.querySelector<HTMLAnchorElement>('a[data-view="statements"]')!;
    const turtle = el.querySelector<HTMLAnchorElement>('a[data-view="turtle"]')!;

    expect(statements.getAttribute('href')).toBe('/ontology/raw');
    expect(turtle.getAttribute('href')).toBe('/ontology/raw?view=code');
    expect(turtle.classList.contains('on')).toBe(true);
    expect(statements.classList.contains('on')).toBe(false);
  });

  it('crumbs and titles follow the view', async () => {
    const statementsPage = await navigate('/ontology/raw');
    expect(statementsPage.querySelector('h1')?.textContent).toContain('All statements');
    expect(statementsPage.querySelector('nav[aria-label="Breadcrumb"]')?.textContent).toContain('Ontology');
    expect(statementsPage.querySelector('nav[aria-label="Breadcrumb"] .current')?.textContent).toContain('All statements');
    TestBed.resetTestingModule();

    const codePage = await navigate('/ontology/raw?view=code');
    expect(codePage.querySelector('h1')?.textContent).toContain('Edit as Turtle');
    expect(codePage.querySelector('nav[aria-label="Breadcrumb"] .current')?.textContent).toContain('Edit as Turtle');
  });
});
