/*
 * Contract [ONT-LAND] (type-list/type-list.ts, SqOntologyTypeList): the overview of /ontology. Types come from the
 * ontology session, placed depth first under their direct super-types; each card shows what it is a kind of, its
 * field and state counts, its object count (asked once per concrete type, again after each import) and named ways
 * into the editor, the rules and the objects. The two whole-schema cards link to the statements and to Edit as
 * Turtle. The page scrolls to the top when it is created.
 */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { ObjectsClient, OntologyClient } from '@sequeless/core-api';
import type { ApiError, OntologyImportResponse, QueryResultResponse } from '@sequeless/core-api';
import { map, NEVER, Observable, of, throwError } from 'rxjs';

import { ImportFlow } from '../import-result/import-flow';
import { OntologySession } from '../session/ontology-session';
import { SqOntologyTypeList } from './type-list';

/**
 * Work Item is abstract. Task is a kind of Work Item; Subtask is a kind of Task and of Work Item, which only
 * Task shows. Project is a type of its own. Task has a two-state machine.
 */
const TTL = `@prefix ex: <http://ex.org/> .
@prefix sq: <https://sequeless.org/ns/meta#> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

ex:WorkItem a owl:Class ; sq:label "Work Item" ; sq:abstract true .
ex:Task a owl:Class ; sq:label "Task" ; rdfs:subClassOf ex:WorkItem .
ex:Subtask a owl:Class ; sq:label "Subtask" ; rdfs:subClassOf ex:Task, ex:WorkItem .
ex:Project a owl:Class ; sq:label "Project" .

ex:title a owl:DatatypeProperty ; rdfs:domain ex:WorkItem ; rdfs:range xsd:string ; sq:label "Title" ; sq:displayOrder 1 .
ex:estimate a owl:DatatypeProperty ; rdfs:domain ex:Task ; rdfs:range xsd:integer ; sq:label "Estimate" ; sq:displayOrder 2 .
ex:code a owl:DatatypeProperty ; rdfs:domain ex:Project ; rdfs:range xsd:string ; sq:label "Code" ; sq:displayOrder 3 .

ex:TaskLifecycle a sq:StateMachine ; sq:appliesTo ex:Task ; sq:initialState ex:Open ; sq:state ex:Open, ex:Done .
ex:Open a sq:State ; sq:label "Open" ; sq:displayOrder 1 .
ex:Done a sq:State ; sq:label "Done" ; sq:displayOrder 2 .
`;

const OBJECT_COUNTS: Record<string, number> = { Project: 3, Task: 0, Subtask: 0 };
const IMPORT: OntologyImportResponse = { accepted: true, typeCount: 4, consistent: true, issues: [] };
const FAILURE: ApiError = {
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

function page(totalItems: number): QueryResultResponse {
  return { items: [], page: 0, size: 1, totalItems, totalPages: totalItems, facets: {} };
}

interface Overrides {
  load?: () => Observable<string>;
  browse?: (type: string) => Observable<QueryResultResponse>;
}

async function setup(overrides: Overrides = {}) {
  // The session reads the text through getWithEtag (U-ONT-SAVE), so that call follows the same load override.
  const loadText = overrides.load ?? (() => of(TTL));
  const browse =vi.fn(overrides.browse ?? ((type: string) => of(page(OBJECT_COUNTS[type] ?? 0))));
  TestBed.configureTestingModule({
    providers: [
      provideNoopAnimations(),
      provideRouter([]),
      OntologySession,
      {
        provide: OntologyClient,
        useValue: {
          load: vi.fn(loadText),
          getWithEtag: () => loadText().pipe(map((turtle) => ({ turtle, etag: null }))),
        },
      },
      { provide: ObjectsClient, useValue: { browse } },
      { provide: ImportFlow, useValue: { problems: signal(null), run: vi.fn() } },
    ],
  });
  const fixture = TestBed.createComponent(SqOntologyTypeList);
  fixture.detectChanges();
  await fixture.whenStable();
  // The object counts land after a macrotask; the page reads them on the next pass.
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
  return {
    fixture,
    host: fixture.nativeElement as HTMLElement,
    session: TestBed.inject(OntologySession),
    browse,
  };
}

/** The card of one type: the sq-landing-card element that carries its name. */
function card(host: HTMLElement, name: string): HTMLElement {
  const found = host.querySelector<HTMLElement>(`[data-type="${name}"]`);
  if (!found) {
    throw new Error(`no card for ${name}`);
  }
  return found;
}

/** The text of the stat with this label on a card, for example "2 1 own, 1 inherited". */
function stat(root: HTMLElement, label: string): string | undefined {
  const term = [...root.querySelectorAll('dt')].find((dt) => dt.textContent?.trim() === label);
  return term?.nextElementSibling?.textContent?.trim();
}

describe('SqOntologyTypeList', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('shows the header, the change card and the section titles', async () => {
    const { host } = await setup();

    expect(host.querySelector('sq-page-header')?.textContent).toContain('Ontology');
    expect(host.querySelector('sq-change-card')).not.toBeNull();
    const titles = [...host.querySelectorAll('h2')].map((h) => h.textContent?.trim());
    expect(titles).toEqual(['Types', 'The whole schema']);
  });

  it('places a sub-type under its super-type and indents it by depth', async () => {
    const { host } = await setup();

    const order = [...host.querySelectorAll('[data-type]')].map((el) => el.getAttribute('data-type'));
    expect(order).toEqual(['Project', 'WorkItem', 'Task', 'Subtask']);
    expect(card(host, 'Task').closest('.node')?.classList).toContain('nested');
    expect((card(host, 'Subtask').closest('.node') as HTMLElement).style.getPropertyValue('--depth')).toBe('2');
    expect(card(host, 'WorkItem').closest('.node')?.classList).not.toContain('nested');
  });

  it("shows only the direct super-type in 'A kind of'", async () => {
    const { host } = await setup();

    expect(card(host, 'Subtask').textContent).toMatch(/A kind of\s+Task\./);
    expect(card(host, 'Subtask').textContent).not.toContain('Work Item');
  });

  it('counts own and inherited fields', async () => {
    const { host } = await setup();

    expect(stat(card(host, 'Task'), 'Fields')).toMatch(/^2\s+1 own, 1 inherited$/);
    expect(stat(card(host, 'Project'), 'Fields')).toMatch(/^1\s+all its own$/);
  });

  it("shows the state count or 'none'", async () => {
    const { host } = await setup();

    expect(stat(card(host, 'Task'), 'State machine')).toMatch(/^2\s+states$/);
    expect(stat(card(host, 'Project'), 'State machine')).toBe('none');
  });

  it('an abstract type has a badge, no Objects stat and no Rules or Objects way', async () => {
    const { host } = await setup();
    const workItem = card(host, 'WorkItem');

    expect(workItem.querySelector('.sq-badge')?.textContent).toContain('abstract');
    expect(workItem.textContent).toMatch(/objects are created from the 2 types under it/);
    expect(stat(workItem, 'Objects')).toBeUndefined();
    expect(workItem.querySelector('[data-way="rules"]')).toBeNull();
    expect(workItem.querySelector('[data-way="objects"]')).toBeNull();
  });

  it('asks for the object count once per concrete type and shows not available when the request fails', async () => {
    const { host, browse } = await setup({
      browse: (type) => (type === 'Task' ? throwError(() => FAILURE) : of(page(OBJECT_COUNTS[type] ?? 0))),
    });

    expect(browse.mock.calls.map(([type]) => type).sort()).toEqual(['Project', 'Subtask', 'Task']);
    expect(stat(card(host, 'Project'), 'Objects')).toBe('3');
    expect(stat(card(host, 'Task'), 'Objects')).toBe('not available');
  });

  it('asks again after the import revision changes', async () => {
    const { fixture, session, browse } = await setup();
    expect(browse).toHaveBeenCalledTimes(3);

    session.importSucceeded(IMPORT);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(browse).toHaveBeenCalledTimes(6);
  });

  it('links each way to the editor, the automation page and the objects page', async () => {
    const { host } = await setup();
    const project = card(host, 'Project');

    expect(project.querySelector('[data-way="fields"]')?.getAttribute('href')).toBe('/ontology/Project');
    expect(project.querySelector('[data-way="rules"]')?.getAttribute('href')).toBe('/automation/Project');
    expect(project.querySelector('[data-way="objects"]')?.getAttribute('href')).toBe('/objects/Project');
  });

  it('the statements card links to /ontology/raw and the turtle card adds view=code', async () => {
    const { host } = await setup();

    expect(host.querySelector('[data-way="statements"]')?.getAttribute('href')).toBe('/ontology/raw');
    expect(host.querySelector('[data-way="turtle"]')?.getAttribute('href')).toBe('/ontology/raw?view=code');
  });

  it('says it is loading, and says it could not read the ontology when the session has an error', async () => {
    const loading = await setup({ load: () => NEVER });
    expect(loading.host.textContent).toContain('Loading the ontology…');

    TestBed.resetTestingModule();
    const failed = await setup({ load: () => throwError(() => FAILURE) });
    expect(failed.host.textContent).toContain('The ontology could not be read.');
  });

  it('scrolls to top on creation', async () => {
    const content = document.createElement('mat-sidenav-content');
    const scrollTo = vi.fn();
    Object.assign(content, { scrollTo });
    document.body.append(content);
    try {
      await setup();
      expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
    } finally {
      content.remove();
    }
  });
});
