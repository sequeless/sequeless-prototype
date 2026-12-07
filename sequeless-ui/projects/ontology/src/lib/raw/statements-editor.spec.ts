/*
 * Contract (statements-editor.ts): SqStatementsEditor lists every type, field, state and rule with its statements and
 * edits them in place. It changes what exists and never creates a type or a field. Its links to the type editor and
 * to Edit as Turtle carry the query parameters of the statements contract. The session is real; the client is a stub.
 */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { OntologyClient } from '@sequeless/core-api';
import { OWL, RDF, RDFS, SQ, XSD } from '@sequeless/rdf';
import type { RdfStore } from '@sequeless/rdf';
import type { Quad } from '@rdfjs/types';
import { DataFactory } from 'n3';
import { of } from 'rxjs';

import { ImportFlow } from '../import-result/import-flow';
import { OntologySession } from '../session/ontology-session';
import { EX, FIXTURE_TTL, TASK, TITLE } from '../testing/fixture';
import { SqStatementsEditor } from './statements-editor';

const { namedNode } = DataFactory;

/** The shared fixture, plus a second type and a few statements the controls below edit. */
const TURTLE = `${FIXTURE_TTL}
ex:Other a owl:Class ; sq:label "Other" .
ex:Task sq:abstract false ; sq:displayOrder 5 .
`;

const flush = async (ms = 0) => {
  await vi.advanceTimersByTimeAsync(ms);
};

function providers(text: string) {
  return [
    provideNoopAnimations(),
    OntologySession,
    { provide: OntologyClient, useValue: { load: () => of(text), getWithEtag: () => of({ turtle: text, etag: null }) } },
    { provide: ImportFlow, useValue: { problems: signal(null), run: vi.fn() } },
  ];
}

async function setup(text = TURTLE) {
  TestBed.configureTestingModule({ providers: [...providers(text), provideRouter([])] });
  const session = TestBed.inject(OntologySession);
  const fixture = TestBed.createComponent(SqStatementsEditor);
  fixture.detectChanges();
  await flush(10);
  fixture.detectChanges();
  return { fixture, session, el: fixture.nativeElement as HTMLElement };
}

/** Chooses a thing from the list by its Turtle name, as a person does. */
function choose(fixture: { detectChanges(): void }, el: HTMLElement, name: string): void {
  el.querySelector<HTMLButtonElement>(`button[data-thing="${name}"]`)?.click();
  fixture.detectChanges();
}

const thingNames = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('button[data-thing]')].map((b) => b.dataset['thing']);

const storeOf = (session: OntologySession): RdfStore => session.store()!;

/** The datatype IRI of a literal object, or an empty string for any other term. */
const datatypeOf = (object: Quad['object']): string => (object.termType === 'Literal' ? object.datatype.value : '');

describe('SqStatementsEditor', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
    sessionStorage.clear();
  });

  it('groups types with their fields and the rest by kind', async () => {
    const { el } = await setup();
    const headings = [...el.querySelectorAll('nav h5')].map((h) => h.textContent?.trim() ?? '');

    expect(headings.some((h) => h.startsWith('Types, with their fields'))).toBe(true);
    expect(headings.some((h) => h.startsWith('State machines'))).toBe(true);
    expect(headings.some((h) => h.startsWith('States'))).toBe(true);
    expect(el.querySelector('button[data-thing="ex:title"]')?.classList.contains('child')).toBe(true);
    expect(el.querySelector('button[data-thing="ex:TaskLifecycle"]')).not.toBeNull();
  });

  it('search filters by label and name', async () => {
    const { fixture, el } = await setup();
    const search = el.querySelector<HTMLInputElement>('nav input[type="search"]')!;

    search.value = 'score';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(thingNames(el)).toContain('ex:score');
    expect(thingNames(el)).not.toContain('ex:title');

    search.value = 'open';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(thingNames(el)).toContain('ex:Open');

    search.value = 'zzzz';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.textContent).toContain('Nothing in the schema matches “zzzz”.');
  });

  it('thing parameter selects by IRI', async () => {
    TestBed.configureTestingModule({
      providers: [...providers(TURTLE), provideRouter([{ path: 'raw', component: SqStatementsEditor }])],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/raw?thing=${encodeURIComponent(TITLE)}`, SqStatementsEditor);
    await flush(10);
    harness.fixture.detectChanges();

    expect(harness.fixture.nativeElement.querySelector('.thing')?.textContent).toContain('Title');
  });

  it('thing parameter selects by Turtle name', async () => {
    TestBed.configureTestingModule({
      providers: [...providers(TURTLE), provideRouter([{ path: 'raw', component: SqStatementsEditor }])],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/raw?thing=ex%3Atitle', SqStatementsEditor);
    await flush(10);
    harness.fixture.detectChanges();

    expect(harness.fixture.nativeElement.querySelector('.thing')?.textContent).toContain('Title');
  });

  it('a type offers the type editor and a field offers it with field=<name>', async () => {
    const { fixture, el } = await setup();

    choose(fixture, el, 'ex:Task');
    expect(el.querySelector('a[data-action="type-editor"]')?.getAttribute('href')).toBe('/ontology/Task');
    el.querySelector<HTMLButtonElement>('button[data-field="title"]')?.click();
    fixture.detectChanges();
    expect(el.querySelector('.thing')?.textContent).toContain('Title');
    expect(el.querySelector('a[data-action="type-editor"]')?.getAttribute('href')).toBe('/ontology/Task?field=title');
  });

  it('a field shows the shared settings card', async () => {
    const { fixture, el } = await setup();

    choose(fixture, el, 'ex:title');

    expect(el.querySelector('[data-panel="settings"] input[data-label]')).not.toBeNull();
  });

  it('a boolean statement toggles and writes true or false with its datatype', async () => {
    const { fixture, el, session } = await setup();
    choose(fixture, el, 'ex:Task');
    const box = el.querySelector<HTMLInputElement>('li[data-term="sq:abstract"] input[type="checkbox"]')!;

    box.checked = true;
    box.dispatchEvent(new Event('change'));

    const object = storeOf(session).match(namedNode(TASK), namedNode(SQ.abstract), null)[0].object;
    expect(object.value).toBe('true');
    expect(datatypeOf(object)).toBe(XSD.boolean);
  });

  it('a number edit keeps its datatype', async () => {
    const { fixture, el, session } = await setup();
    choose(fixture, el, 'ex:Task');
    const box = el.querySelector<HTMLInputElement>('li[data-term="sq:displayOrder"] input[type="number"]')!;

    box.value = '7';
    box.dispatchEvent(new Event('change'));

    const object = storeOf(session).match(namedNode(TASK), namedNode(SQ.displayOrder), null)[0].object;
    expect(object.value).toBe('7');
    expect(datatypeOf(object)).toBe(XSD.integer);
  });

  it('an emptied text box is put back with a message', async () => {
    const { fixture, el, session } = await setup();
    choose(fixture, el, 'ex:Task');
    const box = el.querySelector<HTMLInputElement>('li[data-term="sq:label"] input[type="text"]')!;

    box.value = '';
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(box.value).toBe('Task');
    expect(storeOf(session).match(namedNode(TASK), namedNode(SQ.label), null)[0].object.value).toBe('Task');
    expect(el.querySelector('section.add sq-notice')?.textContent).toContain('A statement needs a value');
  });

  it('a reference dropdown replaces the object', async () => {
    const { fixture, el, session } = await setup();
    choose(fixture, el, 'ex:title');
    const select = el.querySelector<HTMLSelectElement>('li[data-term="rdfs:domain"] select')!;

    select.value = `${EX}Other`;
    select.dispatchEvent(new Event('change'));

    expect(storeOf(session).match(namedNode(TITLE), namedNode(RDFS.domain), null)[0].object.value).toBe(`${EX}Other`);
  });

  it('remove deletes the statement and its blank nodes, and the Undo notice restores it', async () => {
    const { fixture, el, session } = await setup();
    choose(fixture, el, 'ex:Task');
    el.querySelector<HTMLButtonElement>('li[data-term="rdfs:subClassOf"] button.del')!.click();
    fixture.detectChanges();

    expect(storeOf(session).match(namedNode(TASK), namedNode(RDFS.subClassOf), null)).toHaveLength(0);
    expect(storeOf(session).match(null, namedNode(RDF.type), namedNode(OWL.Restriction))).toHaveLength(0);
    expect(el.querySelector('.removed')?.textContent).toContain('Removed “Is a kind of”');

    el.querySelector<HTMLButtonElement>('button[data-action="undo-remove"]')!.click();
    fixture.detectChanges();

    expect(storeOf(session).match(namedNode(TASK), namedNode(RDFS.subClassOf), null)).toHaveLength(1);
    expect(storeOf(session).match(null, namedNode(RDF.type), namedNode(OWL.Restriction))).toHaveLength(1);
  });

  it('statements covered by settings are listed apart', async () => {
    const { fixture, el } = await setup();

    choose(fixture, el, 'ex:title');

    expect(el.querySelector('details.behind summary')?.textContent).toContain('The 2 statements behind the settings above');
    const labelRows = [...el.querySelectorAll('li[data-term="sq:label"]')];
    expect(labelRows.length).toBeGreaterThan(0);
    expect(labelRows.every((li) => li.closest('details.behind') !== null)).toBe(true);
  });

  it('a cardinality rule uses how-many and writes through the session', async () => {
    const { fixture, el, session } = await setup();
    choose(fixture, el, 'ex:Task');
    const select = el.querySelector<HTMLSelectElement>('.nested.live select[data-cardinality]');
    const before = session.revision();

    expect(select).not.toBeNull();
    select!.value = '1..1';
    select!.dispatchEvent(new Event('change'));

    expect(session.revision()).toBeGreaterThan(before);
  });

  it('the add list offers only fitting, absent or repeatable predicates', async () => {
    const { fixture, el } = await setup();
    choose(fixture, el, 'ex:Task');
    el.querySelector<HTMLButtonElement>('button[data-action="add"]')!.click();
    fixture.detectChanges();

    const offered = [...el.querySelectorAll<HTMLElement>('[data-choice]')].map((b) => b.dataset['choice']);
    expect(offered).toContain('sq:hidden');
    expect(offered).toContain('rdfs:subClassOf');
    expect(offered).not.toContain('sq:label');
    expect(offered).not.toContain('sq:abstract');
    expect(offered).not.toContain('sq:displayOrder');
  });

  it('a Yes/No predicate is added at once', async () => {
    const { fixture, el, session } = await setup();
    choose(fixture, el, 'ex:Task');
    el.querySelector<HTMLButtonElement>('button[data-action="add"]')!.click();
    fixture.detectChanges();

    el.querySelector<HTMLButtonElement>('button[data-choice="sq:hidden"]')!.click();
    fixture.detectChanges();

    const added = storeOf(session).match(namedNode(TASK), namedNode(SQ.hidden), null);
    expect(added).toHaveLength(1);
    expect(added[0].object.value).toBe('true');
    expect(datatypeOf(added[0].object)).toBe(XSD.boolean);
  });

  it('Other advanced resolves prefix:name and rejects an unknown prefix with a message', async () => {
    const { fixture, el, session } = await setup();
    choose(fixture, el, 'ex:Task');
    const openOther = () => {
      fixture.detectChanges();
      el.querySelector<HTMLButtonElement>('button[data-action="add"]')!.click();
      fixture.detectChanges();
      el.querySelector<HTMLButtonElement>('button[data-choice="other"]')!.click();
      fixture.detectChanges();
    };
    const property = () => el.querySelector<HTMLInputElement>('input[list="sq-statement-predicates"]')!;
    const value = () => el.querySelector<HTMLInputElement>('input[placeholder^="text, 42"]')!;

    openOther();
    property().value = 'sq:facet';
    value().value = 'ex:Other';
    el.querySelector<HTMLButtonElement>('button[data-action="add-other"]')!.click();

    expect(storeOf(session).match(namedNode(TASK), namedNode(SQ.facet), null)[0].object.value).toBe(`${EX}Other`);

    openOther();
    property().value = 'nope:x';
    value().value = 'y';
    el.querySelector<HTMLButtonElement>('button[data-action="add-other"]')!.click();
    fixture.detectChanges();

    expect(el.querySelector('section.add sq-notice')?.textContent).toContain('is not a property name this schema knows');
  });

  it('no action creates a type or a field', async () => {
    const { fixture, el } = await setup();
    choose(fixture, el, 'ex:Task');
    el.querySelector<HTMLButtonElement>('button[data-action="add"]')!.click();
    fixture.detectChanges();

    const labels = [...el.querySelectorAll('button')].map((b) => b.textContent?.trim() ?? '');
    expect(labels.filter((t) => /new (type|field|state|transition)|create/i.test(t))).toEqual([]);
  });

  it('show as Turtle includes nested nodes', async () => {
    const { fixture, el } = await setup();

    choose(fixture, el, 'ex:Task');

    const ttl = el.querySelector('details.ttl pre')?.textContent ?? '';
    expect(ttl).toContain('owl:onProperty');
    expect(ttl).toContain('owl:minCardinality');
  });

  it('links to Edit as Turtle carry view=code', async () => {
    const { fixture, el } = await setup();

    choose(fixture, el, 'ex:score');

    expect(el.querySelector('a[data-where]')?.getAttribute('href')).toBe('/ontology/raw?view=code');
  });

  it('no matchMedia means not a phone', async () => {
    const { fixture, el } = await setup();

    choose(fixture, el, 'ex:Task');

    expect(el.querySelector('.thing')?.textContent).toContain('Task');
    expect(history.state?.sqDetail).toBeUndefined();
  });
});
