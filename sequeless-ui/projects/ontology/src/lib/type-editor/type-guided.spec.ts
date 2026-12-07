/*
 * Contract [ONT-TYPE-GUIDED] (type-editor/type-guided.ts, SqTypeGuided): the body of the type editor. It shows the
 * type's label with its hint, a card preview, the type's own fields in position order with arrows that move them,
 * the inherited fields read-only and grouped by super-type, the lifecycle, and the ways to add a field. A field the
 * server rejected opens, and the label control is registered under the type IRI until the page is destroyed.
 */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { OntologyClient } from '@sequeless/core-api';
import type { OntologyIssue, OntologyReportResponse } from '@sequeless/core-api';
import { readClasses } from '@sequeless/rdf';
import { of } from 'rxjs';

import { ControlRegistry } from '../issues/control-registry';
import { ImportFlow } from '../import-result/import-flow';
import { OntologySession } from '../session/ontology-session';
import { SqTypeGuided } from './type-guided';

const TASK = 'http://ex.org/Task';
const PERSON = 'http://ex.org/Person';

/**
 * Work Item is abstract and holds Title; Task is a kind of Work Item with Estimate, Owner (a Person) and a derived
 * Score. Task has a two-state lifecycle. Person is a type of its own with no lifecycle.
 */
const TTL = `@prefix ex: <http://ex.org/> .
@prefix sq: <https://sequeless.dev/ns/meta#> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

ex:WorkItem a owl:Class ; sq:label "Work Item" ; sq:abstract true .
ex:Task a owl:Class ; sq:label "Task" ; rdfs:subClassOf ex:WorkItem .
ex:Person a owl:Class ; sq:label "Person" .

ex:title a owl:DatatypeProperty ; rdfs:domain ex:WorkItem ; rdfs:range xsd:string ; sq:label "Title" ; sq:displayOrder 1 .
ex:estimate a owl:DatatypeProperty ; rdfs:domain ex:Task ; rdfs:range xsd:integer ; sq:label "Estimate" ; sq:displayOrder 2 .
ex:owner a owl:ObjectProperty ; rdfs:domain ex:Task ; rdfs:range ex:Person ; sq:label "Owner" ; sq:displayOrder 3 .
ex:score a owl:DatatypeProperty ; rdfs:domain ex:Task ; rdfs:range xsd:integer ; sq:label "Score" ; sq:displayOrder 4 ;
  sq:derivedBy [ a sq:Plugin ; sq:pluginName "scorer" ] .

ex:TaskLifecycle a sq:StateMachine ; sq:appliesTo ex:Task ; sq:initialState ex:Open ; sq:state ex:Open, ex:Done .
ex:Open a sq:State ; sq:label "Open" ; sq:displayOrder 1 .
ex:Done a sq:State ; sq:label "Done" ; sq:displayOrder 2 .
`;

interface SetupOptions {
  /** What the add-property dialog answers; undefined for a cancel. */
  dialogResult?: unknown;
  /** A query string the page is opened with, for example `field=owner`. */
  query?: string;
}

/** The data the add-property dialog is opened with. */
interface OpenCall {
  data: { kind: string; typeIri: string; targets: unknown[]; existingIris: string[] };
}

async function setup(options: SetupOptions = {}, typeIri = TASK) {
  const open = vi.fn(() => ({ afterClosed: () => of(options.dialogResult) }));
  const dialog = { open };
  TestBed.configureTestingModule({
    providers: [
      provideNoopAnimations(),
      provideRouter([]),
      OntologySession,
      ControlRegistry,
      {
        provide: OntologyClient,
        useValue: { load: () => of(TTL), getWithEtag: () => of({ turtle: TTL, etag: null }) },
      },
      { provide: ImportFlow, useValue: { problems: signal(null), run: vi.fn() } },
      { provide: MatDialog, useValue: dialog },
    ],
  });
  const session = TestBed.inject(OntologySession);
  await session.load();
  if (options.query !== undefined) {
    await TestBed.inject(Router).navigateByUrl('/?' + options.query);
  }
  const registry = TestBed.inject(ControlRegistry);
  const fixture = TestBed.createComponent(SqTypeGuided);
  fixture.componentRef.setInput('typeIri', typeIri);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement, session, registry, dialog };
}

/** The configuration the add-property dialog was last opened with. */
function openedWith(dialog: { open: { mock: { calls: unknown[][] } } }): OpenCall {
  return dialog.open.mock.calls[0][1] as OpenCall;
}

/** The local names of the type's own field rows, in the order they are shown. */
function fieldOrder(host: HTMLElement): (string | null)[] {
  return [...host.querySelectorAll('details.prop')].map((el) => el.getAttribute('data-prop'));
}

function field(host: HTMLElement, name: string): HTMLDetailsElement {
  const found = host.querySelector<HTMLDetailsElement>(`details.prop[data-prop="${name}"]`);
  if (!found) {
    throw new Error(`no field ${name}`);
  }
  return found;
}

describe('SqTypeGuided', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('shows the change card, the type facts and the label', async () => {
    const { host } = await setup();

    expect(host.querySelector('sq-change-card')).not.toBeNull();
    expect(host.querySelector('.facts')?.textContent).toContain('API name');
    expect(host.querySelector('.facts')?.textContent).toContain('Concrete');
    expect(host.querySelector<HTMLInputElement>('sq-field input')?.value).toBe('Task');
  });

  it('relabels the type on change and ignores an empty label', async () => {
    const { host, session, fixture } = await setup();
    const input = host.querySelector<HTMLInputElement>('sq-field input')!;

    input.value = 'Work';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(readClasses(session.store()!).find((c) => c.iri === TASK)?.label).toBe('Work');

    input.value = '   ';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(readClasses(session.store()!).find((c) => c.iri === TASK)?.label).toBe('Work');
    expect(input.value).toBe('Work');
  });

  it('lists own fields in position order with a sentence', async () => {
    const { host } = await setup();

    expect(fieldOrder(host)).toEqual(['estimate', 'owner', 'score']);
    expect(field(host, 'estimate').querySelector('.sentence')?.textContent).toContain('position 2');
  });

  it('arrows move own fields and are disabled at the ends', async () => {
    const { host, fixture } = await setup();

    expect(field(host, 'estimate').querySelector<HTMLButtonElement>('[data-move="up"]')?.disabled).toBe(true);
    expect(field(host, 'score').querySelector<HTMLButtonElement>('[data-move="down"]')?.disabled).toBe(true);

    field(host, 'estimate').querySelector<HTMLButtonElement>('[data-move="down"]')!.click();
    fixture.detectChanges();

    expect(fieldOrder(host)).toEqual(['owner', 'estimate', 'score']);
  });

  it('an arrow press does not toggle the details', async () => {
    const { host, fixture } = await setup();
    const arrow = field(host, 'owner').querySelector<HTMLButtonElement>('[data-move="up"]')!;

    const press = new MouseEvent('click', { bubbles: true, cancelable: true });
    arrow.dispatchEvent(press);
    fixture.detectChanges();

    expect(press.defaultPrevented).toBe(true);
    expect(field(host, 'owner').hasAttribute('open')).toBe(false);
  });

  it('the card preview follows a move', async () => {
    const { host, fixture } = await setup();
    const before = host.querySelector('sq-card-preview')?.textContent ?? '';
    expect(before.indexOf('Estimate')).toBeLessThan(before.indexOf('Owner'));

    field(host, 'estimate').querySelector<HTMLButtonElement>('[data-move="down"]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const after = host.querySelector('sq-card-preview')?.textContent ?? '';
    expect(after.indexOf('Owner')).toBeLessThan(after.indexOf('Estimate'));
  });

  it('inherited fields are read-only, grouped by super-type, with a link to it', async () => {
    const { host } = await setup();
    const group = host.querySelector('section.inherited');

    expect(group?.querySelector('h2')?.textContent).toContain('From Work Item');
    expect(group?.querySelector('li strong')?.textContent).toContain('Title');
    expect(group?.querySelector('a[href="/ontology/WorkItem"]')).not.toBeNull();
    expect(group?.querySelector('input')).toBeNull();
    const inheritedThing = group?.querySelector('a[href*="thing="]')?.getAttribute('href') ?? '';
    expect(decodeURIComponent(inheritedThing.split('thing=')[1])).toBe('http://ex.org/title');
  });

  it('statements links carry thing for the type and for a field', async () => {
    const { host } = await setup();

    const hrefs = [...host.querySelectorAll('[data-statements]')].map((a) => a.getAttribute('href'));
    const things = hrefs.filter((h) => h?.startsWith('/ontology/raw?thing=')).map((h) => decodeURIComponent(h?.split('thing=')[1] ?? ''));
    expect(things).toContain(TASK);
    expect(things.length).toBeGreaterThan(1);
  });

  it('add attribute opens the dialog, applies the field and opens it', async () => {
    const attribute = {
      iri: 'http://ex.org/nickname',
      domainIri: TASK,
      datatype: 'STRING',
      label: 'Nickname',
    };
    const { host, dialog, session, fixture } = await setup({ dialogResult: attribute });

    host.querySelector<HTMLButtonElement>('[data-action="add-attribute"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const { data } = openedWith(dialog);
    expect(data.kind).toBe('attribute');
    expect(data.typeIri).toBe(TASK);
    expect(data.targets.length).toBe(3);
    expect(data.existingIris).toContain('http://ex.org/estimate');
    expect(session.canUndo()).toBe(true);
    expect(field(host, 'nickname').hasAttribute('open')).toBe(true);
  });

  it('add relationship offers every class as target', async () => {
    const { host, dialog, fixture } = await setup({ dialogResult: undefined });

    host.querySelector<HTMLButtonElement>('[data-action="add-relationship"]')!.click();
    await fixture.whenStable();

    const { data } = openedWith(dialog);
    expect(data.kind).toBe('relationship');
    expect(data.targets.length).toBe(3);
  });

  it('cancelling the dialog changes nothing', async () => {
    const { host, session, fixture } = await setup({ dialogResult: undefined });

    host.querySelector<HTMLButtonElement>('[data-action="add-attribute"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(session.canUndo()).toBe(false);
    expect(fieldOrder(host)).toEqual(['estimate', 'owner', 'score']);
  });

  it('a derived field shows the Turtle note and its read-only flag is locked', async () => {
    const { host } = await setup();

    const note = field(host, 'score').querySelector('[data-action="edit-derivation"]');
    expect(note).not.toBeNull();
    expect(note?.getAttribute('href')).toBe('/ontology/raw?view=code');
    expect(field(host, 'score').querySelector<HTMLInputElement>('[data-flag="readOnly"]')?.disabled).toBe(true);
  });

  it('field parameter opens a field by its IRI', async () => {
    const { host } = await setup({ query: 'field=' + encodeURIComponent('http://ex.org/owner') });

    expect(field(host, 'owner').hasAttribute('open')).toBe(true);
  });

  it('field parameter opens a field by its local name', async () => {
    const { host } = await setup({ query: 'field=owner' });

    expect(field(host, 'owner').hasAttribute('open')).toBe(true);
    expect(field(host, 'estimate').hasAttribute('open')).toBe(false);
  });

  it('a server issue on the type shows at the type label', async () => {
    const { host, session, registry, fixture } = await setup();
    const report: OntologyReportResponse = {
      consistent: false,
      issues: [{ severity: 'error', subjectIri: TASK, message: 'Type must have a name', code: null, line: null, column: null }],
    };
    session.setRejection(report);
    registry.routeIssues(report.issues);
    fixture.detectChanges();

    expect(host.querySelector('sq-field [data-field-error]')?.textContent).toContain('Type must have a name');
  });

  it('the lifecycle section links to the automation page, or says there is none', async () => {
    const withLifecycle = await setup();
    expect(withLifecycle.host.querySelector('[data-action="open-lifecycle"]')?.getAttribute('href')).toBe(
      '/automation/Task',
    );
    expect(withLifecycle.host.querySelector('.lifecycle')?.textContent).toContain('2 states');
    TestBed.resetTestingModule();

    const without = await setup({}, PERSON);
    expect(without.host.querySelector('[data-action="open-lifecycle"]')).toBeNull();
    expect(without.host.querySelector('.lifecycle')?.textContent).toContain('no state machine');
  });

  it('a server issue on a field opens it and shows the message; an unmatched issue is not claimed', async () => {
    const { host, session, registry, fixture } = await setup();
    const issue: OntologyIssue = {
      severity: 'error',
      subjectIri: 'http://ex.org/owner',
      message: 'Owner must be a Person',
      code: null,
      line: null,
      column: null,
    };
    const report: OntologyReportResponse = { consistent: false, issues: [issue] };
    session.setRejection(report);
    registry.routeIssues(report.issues);
    fixture.detectChanges();

    expect(field(host, 'owner').hasAttribute('open')).toBe(true);
    expect(field(host, 'owner').textContent).toContain('Owner must be a Person');
    const stray: OntologyIssue = { ...issue, subjectIri: 'http://ex.org/nothing' };
    expect(registry.routeIssues([stray]).unmatched).toEqual([stray]);
  });

  it('the label control is registered under the type IRI until the page is destroyed', async () => {
    const { registry, fixture } = await setup();
    const issue: OntologyIssue = { severity: 'error', subjectIri: TASK, message: 'x', code: null, line: null, column: null };

    expect(registry.routeIssues([issue]).unmatched).toEqual([]);
    fixture.destroy();
    expect(registry.routeIssues([issue]).unmatched).toEqual([issue]);
  });
});
