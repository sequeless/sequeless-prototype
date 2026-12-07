/**
 * The code view behind "Edit as Turtle": the few members the editor needs from a text editor, and the factory that
 * mounts CodeMirror. CodeMirror is imported with dynamic import() only when a view is mounted, so it stays out of
 * the eager bundle. Specs replace the factory with a fake; no unit test mounts the real editor.
 */
import { InjectionToken } from '@angular/core';
import type { EditorDiagnostic } from '@sequeless/core-api';

export interface CodeView {
  getValue(): string;
  /** Replaces the whole text without reporting it through `onChange`. */
  setValue(text: string): void;
  /** Inserts at the cursor and reports the new text through `onChange`, as typing does. */
  insertAtCursor(text: string): void;
  /** Moves the cursor to a line (1-based), clamped to the document. */
  gotoLine(line: number, column?: number): void;
  setDiagnostics(diagnostics: readonly EditorDiagnostic[]): void;
  dispose(): void;
}

export interface CodeViewOptions {
  readonly initialValue: string;
  /** The words completion offers. Read each time completion opens, so new subject names appear at once. */
  words(): readonly string[];
  /** Receives the whole text after each edit made in the view. */
  onChange(text: string): void;
}

export type CodeViewFactory = (host: HTMLElement, options: CodeViewOptions) => Promise<CodeView>;

/** Structural view of a CodeMirror completion context, enough for the Turtle word list. */
interface CompletionContextLike {
  matchBefore(expression: RegExp): { from: number; text: string } | null;
  explicit: boolean;
}

/** Mounts CodeMirror with the Turtle mode, word completion and lint diagnostics. */
export async function mountCodeMirror(host: HTMLElement, options: CodeViewOptions): Promise<CodeView> {
  const [{ EditorView, basicSetup }, { StreamLanguage }, { turtle }, { autocompletion }, lint] = await Promise.all([
    import('codemirror'),
    import('@codemirror/language'),
    import('@codemirror/legacy-modes/mode/turtle'),
    import('@codemirror/autocomplete'),
    import('@codemirror/lint'),
  ]);

  const complete = (context: CompletionContextLike) => {
    const word = context.matchBefore(/[\w-]*:?[\w-]*/);
    if (!word || (word.text === '' && !context.explicit)) {
      return null;
    }
    return {
      from: word.from,
      options: options.words().map((label) => ({ label, type: label.startsWith('sq:') ? 'keyword' : 'variable' })),
    };
  };

  let settingValue = false;
  const view = new EditorView({
    parent: host,
    doc: options.initialValue,
    extensions: [
      basicSetup,
      StreamLanguage.define(turtle),
      autocompletion({ override: [complete] }),
      lint.lintGutter(),
      EditorView.updateListener.of((update: { docChanged: boolean; state: { doc: { toString(): string } } }) => {
        if (update.docChanged && !settingValue) {
          options.onChange(update.state.doc.toString());
        }
      }),
    ],
  });

  const lineOf = (line: number) => view.state.doc.line(Math.min(Math.max(line, 1), view.state.doc.lines));
  const clamp = (position: number) => Math.min(Math.max(position, 0), view.state.doc.length);

  return {
    getValue: () => view.state.doc.toString(),
    setValue(text) {
      if (view.state.doc.toString() === text) {
        return;
      }
      settingValue = true;
      try {
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
      } finally {
        settingValue = false;
      }
    },
    insertAtCursor(text) {
      const at = view.state.selection.main.head;
      view.dispatch({ changes: { from: at, insert: text }, selection: { anchor: at + text.length } });
      view.focus();
    },
    gotoLine(line, column = 1) {
      const target = lineOf(line);
      const at = target.from + Math.min(Math.max(column - 1, 0), target.length);
      view.dispatch({ selection: { anchor: at }, scrollIntoView: true });
      view.focus();
    },
    setDiagnostics(diagnostics) {
      view.dispatch(
        lint.setDiagnostics(
          view.state,
          diagnostics.map((d) => ({ from: clamp(d.from), to: clamp(d.to), message: d.message, severity: d.severity })),
        ),
      );
    },
    dispose: () => view.destroy(),
  };
}

/** The mounted view comes from here. Specs override it with a fake. */
export const TURTLE_CODE_VIEW = new InjectionToken<CodeViewFactory>('TURTLE_CODE_VIEW', {
  providedIn: 'root',
  factory: () => mountCodeMirror,
});
