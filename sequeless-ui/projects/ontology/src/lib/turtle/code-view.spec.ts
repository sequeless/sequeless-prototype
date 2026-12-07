/*
 * Contract (code-view.ts): TURTLE_CODE_VIEW resolves to a CodeViewFactory. The factory receives the initial text, a
 * words callback that completion reads when it opens, and a change callback. The default factory is only a function
 * here: no unit test mounts CodeMirror.
 */
import { TestBed } from '@angular/core/testing';
import type { EditorDiagnostic } from '@sequeless/core-api';

import { CodeView, CodeViewFactory, CodeViewOptions, TURTLE_CODE_VIEW } from './code-view';

/** Records what the editor asks of it, so a spec can read the calls back. */
class RecordingCodeView implements CodeView {
  value: string;
  inserted: string[] = [];
  lines: number[] = [];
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
  }

  insertAtCursor(text: string): void {
    this.inserted.push(text);
    this.value += text;
    this.options.onChange(this.value);
  }

  gotoLine(line: number): void {
    this.lines.push(line);
  }

  setDiagnostics(diagnostics: readonly EditorDiagnostic[]): void {
    this.diagnostics = diagnostics;
  }

  dispose(): void {
    this.disposed = true;
  }
}

describe('code view contract', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('the default factory is a function that the token provides', () => {
    TestBed.configureTestingModule({});
    const factory: CodeViewFactory = TestBed.inject(TURTLE_CODE_VIEW);
    expect(typeof factory).toBe('function');
  });

  it('a factory receives the initial text, the words and the change callback', async () => {
    const changes: string[] = [];
    const received: CodeViewOptions[] = [];
    const factory: CodeViewFactory = async (_host, options) => {
      received.push(options);
      return new RecordingCodeView(options);
    };
    const view = await factory(document.createElement('div'), {
      initialValue: '@prefix ex: <http://ex.org/> .',
      words: () => ['sq:label'],
      onChange: (text) => changes.push(text),
    });

    expect(view.getValue()).toBe('@prefix ex: <http://ex.org/> .');
    expect(received[0].words()).toEqual(['sq:label']);
    view.insertAtCursor(' ex:Task');
    expect(changes).toEqual(['@prefix ex: <http://ex.org/> . ex:Task']);
  });

  it('a view records going to a line, diagnostics and disposal', async () => {
    const factory: CodeViewFactory = async (_host, options) => new RecordingCodeView(options);
    const view = (await factory(document.createElement('div'), {
      initialValue: '',
      words: () => [],
      onChange: () => undefined,
    })) as RecordingCodeView;

    view.gotoLine(3);
    view.setDiagnostics([{ from: 0, to: 4, message: 'bad', severity: 'error' }]);
    view.dispose();

    expect(view.lines).toEqual([3]);
    expect(view.diagnostics[0].message).toBe('bad');
    expect(view.disposed).toBe(true);
  });
});
