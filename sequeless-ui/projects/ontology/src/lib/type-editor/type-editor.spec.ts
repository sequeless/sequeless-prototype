/*
 * Contract [ONT-TYPE-EDITOR] (type-editor/type-editor.ts, SqTypeEditor): the page for one type. It resolves the type
 * from the ontology session (a name, a full IRI, or a type that exists only as an unsaved edit), shows its header
 * and crumbs, and renders the guided body. It makes no types request, shows the load error, and clears the control
 * registry when the type changes and when it is destroyed.
 */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { OntologyClient, TypesClient } from '@sequeless/core-api';
import { map, NEVER, Observable, of, throwError } from 'rxjs';

import { ImportFlow } from '../import-result/import-flow';
import { ControlRegistry } from '../issues/control-registry';
import { ontologyRoutes } from '../ontology.routes';
import { OntologySession } from '../session/ontology-session';
import { FIXTURE_TTL } from '../testing/fixture';
import { SqTypeEditor } from './type-editor';

const FAILURE = {
  status: 500,
  kind: 'problem',
  title: 'Load failed',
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

async function setup(load: () => Observable<string> = () => of(FIXTURE_TTL)) {
  const types = { list: vi.fn(() => of([])) };
  TestBed.configureTestingModule({
    providers: [
      provideNoopAnimations(),
      provideRouter([]),
      OntologySession,
      ControlRegistry,
      {
        provide: OntologyClient,
        // The session reads the text through getWithEtag (U-ONT-SAVE), so that call follows the same load override.
        useValue: {
          load: vi.fn(load),
          getWithEtag: () => load().pipe(map((turtle) => ({ turtle, etag: null }))),
        },
      },
      { provide: TypesClient, useValue: types },
      { provide: ImportFlow, useValue: { problems: signal(null), run: vi.fn() } },
      { provide: MatDialog, useValue: { open: vi.fn() } },
    ],
  });
  const fixture = TestBed.createComponent(SqTypeEditor);
  fixture.componentRef.setInput('type', 'Task');
  fixture.detectChanges();
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement, types };
}

describe('SqTypeEditor', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('resolves a name, a full IRI and an unsaved type from the session', async () => {
    const { fixture, host } = await setup();
    expect(host.querySelector('sq-type-guided')).not.toBeNull();

    fixture.componentRef.setInput('type', 'http://ex.org/Task');
    fixture.detectChanges();
    expect(host.querySelector('sq-type-guided')).not.toBeNull();

    TestBed.inject(OntologySession).applyText(FIXTURE_TTL + '\nex:Draft a owl:Class ; sq:label "Draft" .\n');
    fixture.componentRef.setInput('type', 'Draft');
    fixture.detectChanges();
    expect(host.querySelector('sq-type-guided')).not.toBeNull();
    expect(host.querySelector('sq-page-header')?.textContent).toContain('Draft');
  });

  it('reports an unknown type', async () => {
    const { fixture, host } = await setup();

    fixture.componentRef.setInput('type', 'Nothing');
    fixture.detectChanges();

    expect(host.textContent).toContain('Unknown type "Nothing".');
    expect(host.querySelector('sq-type-guided')).toBeNull();
  });

  it('shows the page header with the type label and crumbs back to the ontology', async () => {
    const { host } = await setup();

    expect(host.querySelector('sq-page-header')?.textContent).toContain('Task');
    expect(host.querySelector('a[href="/ontology"]')?.textContent).toContain('Ontology');
  });

  it('shows the load error banner when the ontology cannot be read', async () => {
    const { host } = await setup(() => throwError(() => FAILURE));

    expect(host.querySelector('sq-problem-banner')).not.toBeNull();
    expect(host.querySelector('sq-type-guided')).toBeNull();
  });

  it('does not call TypesClient', async () => {
    const { types } = await setup();

    expect(types.list).not.toHaveBeenCalled();
  });

  it('clears the control registry on type change and on destroy', async () => {
    const { fixture } = await setup();
    const registry = TestBed.inject(ControlRegistry);
    const clear = vi.spyOn(registry, 'clear');

    fixture.componentRef.setInput('type', 'Project');
    fixture.detectChanges();
    expect(clear).toHaveBeenCalled();

    clear.mockClear();
    fixture.destroy();
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it('shows the loading text until the ontology is read', async () => {
    const { host } = await setup(() => NEVER);

    expect(host.textContent).toContain('Loading the ontology…');
  });

  it('?field= opens a field by its local name, from the route', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(ontologyRoutes),
        provideNoopAnimations(),
        {
          provide: OntologyClient,
          useValue: { load: () => of(FIXTURE_TTL), getWithEtag: () => of({ turtle: FIXTURE_TTL, etag: null }) },
        },
        { provide: TypesClient, useValue: { list: () => of([]) } },
        { provide: MatDialog, useValue: { open: vi.fn() } },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/Task?field=title', SqTypeEditor);
    await harness.fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    harness.detectChanges();

    expect(harness.routeNativeElement?.querySelector('details.prop[data-prop="title"]')?.hasAttribute('open')).toBe(true);
  });
});
