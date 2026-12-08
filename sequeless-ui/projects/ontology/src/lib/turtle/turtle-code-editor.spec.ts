/*
 * Contract (turtle-code-editor.ts): SqTurtleCodeEditor shows the session's Turtle in a code view. Valid text is applied
 * to the session 300 ms after the last edit. Invalid text changes nothing and shows as a diagnostic with a line.
 * A positioned server issue marks the text only while the text equals the text the server checked.
 * Undo, Redo and other session changes replace the text, but the editor's own applied edit does not. Pending text is
 * flushed on destroy. The code view is a fake here, because CodeMirror never mounts in unit tests.
 */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { OntologyClient } from '@sequeless/core-api';
import type { EditorDiagnostic, OntologyIssue } from '@sequeless/core-api';
import { parseOntology, readClasses } from '@sequeless/rdf';
import { of } from 'rxjs';

import { ImportFlow } from '../import-result/import-flow';
import { OntologySession } from '../session/ontology-session';
import { EX, FIXTURE_TTL, TASK } from '../testing/fixture';
import type { CodeView, CodeViewOptions } from './code-view';
import { TURTLE_CODE_VIEW } from './code-view';
import { SqTurtleCodeEditor } from './turtle-code-editor';

/** A code view that records what the editor does to it. Edits reach the editor through `onChange`, as in CodeMirror. */
class FakeCodeView implements CodeView {
  value: string;
  setValueCalls: string[] = [];
  inserted: string[] = [];
  lines: number[] = [];
  columns: (number | undefined)[] = [];
  diagnostics: readonly EditorDiagnostic[] = [];
  disposed = false;

  constructor(private readonly options: CodeViewOptions) {
    this.value = options.initialValue;
  }

  getValue(): string {
    return this.value;
  }

  setValue(text: string): void {
    this.value = text;
    this.setValueCalls.push(text);
  }

  insertAtCursor(text: string): void {
    this.inserted.push(text);
    this.type(this.value + text);
  }

  gotoLine(line: number, column?: number): void {
    this.lines.push(line);
    this.columns.push(column);
  }

  setDiagnostics(diagnostics: readonly EditorDiagnostic[]): void {
    this.diagnostics = diagnostics;
  }

  dispose(): void {
    this.disposed = true;
  }

  type(text: string): void {
    this.value = text;
    this.options.onChange(text);
  }
}

const flush = async (ms = 0) => {
  await vi.advanceTimersByTimeAsync(ms);
};

/** A server issue at line 2, column 3 of the fixture: it names no subject, so only its position marks the text. */
const POSITIONED: OntologyIssue = { severity: 'error', subjectIri: null, message: 'Unexpected token', line: 2, column: 3 };

const offsetOfLine = (text: string, line: number) =>
  text.split('\n').slice(0, line - 1).reduce((offset, row) => offset + row.length + 1, 0);

const labelOf = (session: OntologySession, iri: string) =>
  readClasses(session.store()!).find((c) => c.iri === iri)?.label;

const buttonNamed = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);

const buttonStarting = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent?.trim().startsWith(text));

async function setup(text = FIXTURE_TTL) {
  const views: FakeCodeView[] = [];
  const optionsSeen: CodeViewOptions[] = [];
  TestBed.configureTestingModule({
    providers: [
      provideNoopAnimations(),
      provideRouter([]),
      OntologySession,
      {
        provide: OntologyClient,
        useValue: { load: () => of(text), getWithEtag: () => of({ turtle: text, etag: null }) },
      },
      {
        provide: TURTLE_CODE_VIEW,
        useValue: (_host: HTMLElement, options: CodeViewOptions) => {
          optionsSeen.push(options);
          const view = new FakeCodeView(options);
          views.push(view);
          return Promise.resolve(view);
        },
      },
      { provide: ImportFlow, useValue: { problems: signal(null), run: vi.fn() } },
    ],
  });
  const session = TestBed.inject(OntologySession);
  const fixture = TestBed.createComponent(SqTurtleCodeEditor);
  fixture.detectChanges();
  await flush(10);
  fixture.detectChanges();
  await flush(10);
  fixture.detectChanges();
  if (views.length !== 1) {
    throw new Error('the code view did not mount');
  }
  return { fixture, session, view: views[0], optionsSeen };
}

describe('SqTurtleCodeEditor', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('mounts with the current text', async () => {
    const { view } = await setup();

    expect(view.value).toContain('Task');
    expect(view.value).toContain('sq:label');
  });

  it('typing valid Turtle applies it to the session after the debounce', async () => {
    const { view, session } = await setup();

    view.type(view.value.replace('"Task"', '"Ticket"'));
    await flush(299);
    expect(session.revision()).toBe(0);
    await flush(2);

    expect(labelOf(session, TASK)).toBe('Ticket');
    expect(session.revision()).toBe(1);
  });

  it('invalid Turtle leaves the session alone and shows the message and Go to line', async () => {
    const { fixture, view, session } = await setup();

    view.type('@prefix ex: <http://ex.org/> .\nex:A ex:p\n');
    await flush(400);
    fixture.detectChanges();

    expect(session.revision()).toBe(0);
    expect(view.diagnostics).toHaveLength(1);
    expect(view.diagnostics[0].severity).toBe('error');
    const footer = fixture.nativeElement.querySelector('footer') as HTMLElement;
    expect(footer.textContent).toContain('Not valid Turtle');
    const goTo = buttonStarting(footer, 'Go to line');
    expect(goTo).toBeDefined();
    goTo!.click();
    expect(view.lines).toHaveLength(1);
  });

  it('undo in the change card replaces the editor text', async () => {
    const { fixture, view, session } = await setup();
    view.type(view.value.replace('"Task"', '"Ticket"'));
    await flush(400);

    session.undo();
    fixture.detectChanges();
    await flush(10);
    fixture.detectChanges();

    expect(view.value).toContain('"Task"');
    expect(view.setValueCalls.at(-1)).toContain('"Task"');
  });

  it('its own flush does not reset the editor', async () => {
    const { fixture, view } = await setup();
    view.setValueCalls.length = 0;
    view.type(view.value.replace('"Task"', '"Ticket"'));

    await flush(400);
    fixture.detectChanges();
    await flush(10);
    fixture.detectChanges();

    expect(view.setValueCalls).toEqual([]);
  });

  it('pending text is flushed on destroy', async () => {
    const { fixture, view, session } = await setup();
    view.type(view.value.replace('"Task"', '"Ticket"'));

    fixture.destroy();

    expect(labelOf(session, TASK)).toBe('Ticket');
    expect(view.disposed).toBe(true);
  });

  it('a snippet is inserted at the cursor', async () => {
    const { fixture, view, session } = await setup();
    const type = buttonNamed(fixture.nativeElement, 'Type');

    type!.click();
    await flush(400);

    expect(view.inserted[0]).toContain('owl:Class');
    expect(labelOf(session, `${EX}NewType`)).toBe('New type');
  });

  it('the outline groups subjects and a click goes to the line', async () => {
    const { fixture, view } = await setup();
    const headings = [...fixture.nativeElement.querySelectorAll('nav h5')].map((h: HTMLElement) => h.textContent?.trim() ?? '');
    const task = buttonNamed(fixture.nativeElement.querySelector('nav') as HTMLElement, 'ex:Task');

    task!.click();

    expect(headings.some((h) => h.startsWith('Types'))).toBe(true);
    expect(headings.some((h) => h.startsWith('Attributes'))).toBe(true);
    const line = FIXTURE_TTL.split('\n').findIndex((l) => l.startsWith('ex:Task ')) + 1;
    expect(view.lines).toEqual([line]);
  });

  it('the change list shows added and removed lines', async () => {
    const { fixture, view } = await setup();
    view.type(view.value.replace('"Task"', '"Ticket"'));
    await flush(400);
    fixture.detectChanges();

    const added = [...fixture.nativeElement.querySelectorAll('aside p.add')].map((p: HTMLElement) => p.textContent ?? '');
    const removed = [...fixture.nativeElement.querySelectorAll('aside p.del')].map((p: HTMLElement) => p.textContent ?? '');
    expect(added.some((t) => t.includes('sq:label "Ticket"'))).toBe(true);
    expect(removed.some((t) => t.includes('sq:label "Task"'))).toBe(true);
  });

  it('the footer counts triples', async () => {
    const { fixture } = await setup();
    const triples = parseOntology(FIXTURE_TTL).baseQuads.length;

    const footer = (fixture.nativeElement.querySelector('footer') as HTMLElement).textContent ?? '';

    expect(footer).toContain('Valid Turtle');
    expect(footer).toContain(`${triples} triples`);
    expect(footer).toContain('0 added, 0 removed since load');
  });

  it('a new type pasted as Turtle appears in the session classes', async () => {
    const { view, session } = await setup();

    view.type(`${FIXTURE_TTL}\nex:Ticket a owl:Class ; sq:label "Ticket" .\n`);
    await flush(400);

    expect(labelOf(session, `${EX}Ticket`)).toBe('Ticket');
  });

  it('a server rejection shows as a diagnostic and in the list', async () => {
    const { fixture, view, session } = await setup();

    session.setRejection({ consistent: false, issues: [{ severity: 'error', subjectIri: TASK, message: 'cyclic' }] });
    fixture.detectChanges();
    await flush(10);
    fixture.detectChanges();

    expect(view.diagnostics.map((d) => d.message)).toContain('cyclic');
    expect(fixture.nativeElement.textContent).toContain('Server rejected the last import');
  });

  it('completion words follow the subjects of the document', async () => {
    const { optionsSeen } = await setup();

    const words = optionsSeen[0].words();

    expect(words).toContain('ex:Task');
    expect(words).toContain('sq:label');
  });

  it('marks a positioned server issue while the text equals the sent text', async () => {
    const { fixture, view, session } = await setup();
    await session.prepareImport();

    session.setRejection({ consistent: false, issues: [POSITIONED] });
    fixture.detectChanges();
    await flush(10);
    fixture.detectChanges();

    const marked = view.diagnostics.find((d) => d.message === 'Unexpected token');
    expect(marked?.from).toBe(offsetOfLine(view.value, 2) + 2);
  });

  it('shows the sent text when it differs, once', async () => {
    const { fixture, view, session } = await setup();
    const sent = await session.currentText();
    await session.prepareImport();
    view.type(view.value.replace('"Task"', '"Ticket"'));

    session.setRejection({ consistent: false, issues: [POSITIONED] });
    fixture.detectChanges();
    await flush(10);
    fixture.detectChanges();
    fixture.detectChanges();

    expect(view.setValueCalls).toEqual([sent]);
    expect(view.value).toBe(sent);
    expect(view.lines.at(-1)).toBe(2);
    expect(view.columns.at(-1)).toBe(3);
  });

  it('stops marking after an edit', async () => {
    const { fixture, view, session } = await setup();
    await session.prepareImport();
    session.setRejection({ consistent: false, issues: [POSITIONED] });
    fixture.detectChanges();
    await flush(10);
    fixture.detectChanges();
    expect(view.diagnostics.some((d) => d.message === 'Unexpected token')).toBe(true);

    view.type(view.value.replace('"Task"', '"Ticket"'));
    fixture.detectChanges();
    await flush(10);
    fixture.detectChanges();

    expect(view.diagnostics.some((d) => d.message === 'Unexpected token')).toBe(false);
  });

  it('the Go to button moves the cursor', async () => {
    const { fixture, view, session } = await setup();
    await session.prepareImport();
    session.setRejection({ consistent: false, issues: [POSITIONED] });
    fixture.detectChanges();
    await flush(10);
    fixture.detectChanges();

    buttonNamed(fixture.nativeElement.querySelector('aside') as HTMLElement, 'Go to line 2, column 3')!.click();

    expect(view.lines.at(-1)).toBe(2);
    expect(view.columns.at(-1)).toBe(3);
  });

  it('the footer says the server checks again', async () => {
    const { fixture, view } = await setup();
    view.type('@prefix ex: <http://ex.org/> .\nex:A ex:p\n');
    await flush(400);
    fixture.detectChanges();

    const footer = fixture.nativeElement.querySelector('footer') as HTMLElement;
    expect(footer.textContent).toContain(
      'Checked in the browser first. The server checks again when you review and import.',
    );
  });
});
