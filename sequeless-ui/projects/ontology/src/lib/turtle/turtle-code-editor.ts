/**
 * "Edit as Turtle": the whole ontology as one text document. It has an outline, snippets, completion, a change list
 * and a live parse status. Valid text goes into the session, so Undo and "Review & import" see it. Invalid text
 * changes nothing, and nothing is sent to the server while typing.
 */
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { EditorDiagnostic } from '@sequeless/core-api';
import { parseOntology } from '@sequeless/rdf';
import type { OntologyDocument } from '@sequeless/rdf';

import { issuesToDiagnostics } from '../issues/control-registry';
import { OntologySession } from '../session/ontology-session';
import { SqChangeCard } from '../shared/change-card';
import { changes, SNIPPETS, subjects } from '../shared/turtle-helpers';
import type { CodeView } from './code-view';
import { TURTLE_CODE_VIEW } from './code-view';
import { turtleWords } from './turtle-words';

const DEBOUNCE_MS = 300;

/** Why the text does not parse: the message from n3, and the line it names, when it names one. */
export interface ParseProblem {
  message: string;
  line: number | null;
}

function parseProblemOf(error: unknown): ParseProblem {
  const message = error instanceof Error ? error.message : String(error);
  const line = /line (\d+)/i.exec(message);
  return { message, line: line ? Number(line[1]) : null };
}

/** The parse problem as a diagnostic on its line, or at the top of the text when no line is known. */
function problemDiagnostic(text: string, problem: ParseProblem): EditorDiagnostic {
  if (problem.line === null) {
    return { from: 0, to: 0, message: problem.message, severity: 'error' };
  }
  const lines = text.split('\n');
  const index = Math.min(Math.max(problem.line, 1), lines.length) - 1;
  const from = lines.slice(0, index).reduce((n, line) => n + line.length + 1, 0);
  return { from, to: from + (lines[index]?.length ?? 0), message: problem.message, severity: 'error' };
}

function tryParse(text: string): OntologyDocument | null {
  try {
    return parseOntology(text);
  } catch {
    return null;
  }
}

@Component({
  selector: 'sq-turtle-code-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqChangeCard],
  template: `
    <sq-change-card />
    <div class="snips">
      <span class="sq-label">Insert</span>
      @for (s of snippets; track s.label) {
        <button type="button" class="sq-pill" (click)="insert(s.text)">{{ s.label }}</button>
      }
    </div>
    <div class="grid">
      <nav aria-label="Outline">
        <input
          class="sq-input"
          type="search"
          aria-label="Find a type, field or state"
          placeholder="Find a type, field or state…"
          (input)="find.set($any($event.target).value.toLowerCase())"
        />
        @for (group of outline(); track group.kind) {
          <h5 class="sq-label">{{ group.kind }} <small>{{ group.items.length }}</small></h5>
          @for (s of group.items; track s.name) {
            <button type="button" class="link" (click)="jump(s.name)">{{ s.name }}</button>
          }
        }
      </nav>
      <div class="editor" #host></div>
      <aside>
        <h5 class="sq-label">Changed since load</h5>
        @for (line of diff().added; track $index) {
          <p class="add">+ {{ line }}</p>
        }
        @for (line of diff().removed; track $index) {
          <p class="del">− {{ line }}</p>
        }
        @if (!diff().added.length && !diff().removed.length) {
          <p class="none">Nothing yet.</p>
        }
        @if (session.lastRejection().length) {
          <h5 class="sq-label">Server rejected the last import</h5>
          @for (issue of session.lastRejection(); track $index) {
            <p class="del">{{ issue.severity }}: {{ issue.message }}</p>
            @if (issue.line; as line) {
              <button type="button" class="sq-btn" (click)="gotoLine(line, issue.column ?? 1)">Go to line {{ line }}, column {{ issue.column ?? 1 }}</button>
            }
          }
        }
        <h5 class="sq-label">Tips</h5>
        <p class="none">
          Type <code class="sq-code">sq:</code> for the Sequeless vocabulary, or your document’s own prefix for names already in
          it. <kbd>Ctrl</kbd>+<kbd>Space</kbd> opens completion. Comments and layout are not kept: the editor shows the
          document written again from its statements.
        </p>
      </aside>
    </div>
    <footer [class.bad]="problem()">
      @if (problem(); as p) {
        <span>Not valid Turtle: {{ p.message }}</span>
        @if (p.line !== null) {
          <button type="button" class="sq-btn" (click)="gotoLine(p.line)">Go to line {{ p.line }}</button>
        }
        <span>Checked in the browser first. The server checks again when you review and import.</span>
      } @else {
        <span>Valid Turtle · {{ triples() }} triples · {{ diff().added.length }} added, {{ diff().removed.length }} removed since load</span>
      }
    </footer>
  `,
  styles: `
    :host { display: block; }
    .snips { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
    .grid { display: grid; grid-template-columns: 220px minmax(0, 1fr) 280px; gap: 12px; height: 62vh; }
    nav, aside { overflow: auto; padding: 8px 12px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-0); font-size: var(--sq-text-sm); }
    nav .link { display: block; width: 100%; padding: 4px; border: 0; border-radius: var(--sq-radius-sm); background: none; color: inherit; font: 12px var(--sq-font-mono); text-align: left; cursor: pointer; overflow-wrap: anywhere; }
    nav .link:hover { background: var(--sq-brand-50); }
    h5 { margin: 12px 0 4px; }
    h5 small { font-weight: 400; }
    .editor { border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); overflow: hidden; background: var(--sq-paper-0); }
    .editor ::ng-deep .cm-editor { height: 100%; font-size: 13px; }
    aside p { margin: 4px 0; font: 12px/1.5 var(--sq-font-mono); overflow-wrap: anywhere; }
    .add { color: var(--sq-success); }
    .del { color: var(--sq-danger); }
    aside .none { color: var(--sq-ink-500); font-family: var(--sq-font-body); font-size: var(--sq-text-sm); }
    kbd { padding: 1px 4px; border-radius: 4px; background: var(--sq-paper-200); font: 12px var(--sq-font-mono); }
    footer { display: flex; align-items: center; gap: 12px; margin-top: 12px; padding: 8px 12px; border: 1px solid var(--sq-success); border-radius: var(--sq-radius-md); background: var(--sq-success-container); font-size: var(--sq-text-sm); line-height: 1.5; }
    footer.bad { border-color: var(--sq-danger); background: var(--sq-danger-container); }
    footer span { margin-right: auto; color: var(--sq-ink-700); }
    @media (max-width: 900px) {
      .grid { grid-template-columns: minmax(0, 1fr); height: auto; }
      nav { max-height: 132px; }
      .editor { height: 52vh; }
      aside { max-height: 200px; }
      .snips { overflow-x: auto; white-space: nowrap; }
      .snips > * { flex: none; }
      footer { flex-wrap: wrap; }
    }
  `,
})
export class SqTurtleCodeEditor implements AfterViewInit {
  protected readonly session = inject(OntologySession);
  private readonly openCodeView = inject(TURTLE_CODE_VIEW);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  protected readonly snippets = SNIPPETS;

  protected readonly find = signal('');
  /** The text as last checked: the text the parse problem and the server issues refer to. */
  private readonly liveText = signal('');
  private readonly parsed = signal<OntologyDocument | null>(null);
  protected readonly problem = signal<ParseProblem | null>(null);
  private readonly view = signal<CodeView | null>(null);

  private words: readonly string[] = [];
  private pending: string | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** The session revision this editor last showed or wrote; a change to any other revision came from outside. */
  private syncedRevision = -1;
  private destroyed = false;

  protected readonly triples = computed(() => this.parsed()?.baseQuads.length ?? 0);

  protected readonly outline = computed(() => {
    const doc = this.parsed();
    const all = doc ? subjects(doc.store, doc.prefixes).filter((s) => s.name.toLowerCase().includes(this.find())) : [];
    return [...new Set(all.map((s) => s.kind))].map((kind) => ({ kind, items: all.filter((s) => s.kind === kind) }));
  });

  protected readonly diff = computed(() => {
    const doc = this.parsed();
    this.session.importRevision();
    const base = this.session.baseDocument();
    return doc && base ? changes(base.baseQuads, doc.baseQuads, doc.prefixes) : { added: [], removed: [] };
  });

  /**
   * The parse problem and the server's last rejection. A positioned issue marks only while the text is the one the
   * server checked, because its line and column count that text.
   */
  protected readonly diagnostics = computed<EditorDiagnostic[]>(() => {
    const problem = this.problem();
    const text = this.liveText();
    const sameText = text === this.session.rejectedText();
    const issues = this.session.lastRejection().filter((issue) => issue.line == null || sameText);
    return [...(problem ? [problemDiagnostic(text, problem)] : []), ...issuesToDiagnostics(text, issues)];
  });

  constructor() {
    effect(() => {
      this.view()?.setDiagnostics(this.diagnostics());
    });

    effect(() => {
      const sent = this.session.rejectedText();
      if (sent !== null) {
        untracked(() => this.showSentText(sent));
      }
    });

    effect(() => {
      const revision = this.session.revision();
      if (!this.view() || revision === this.syncedRevision) {
        return;
      }
      untracked(() => {
        void this.session.currentText().then((text) => this.replaceText(text, revision));
      });
    });

    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      clearTimeout(this.timer);
      this.flush();
      this.view()?.dispose();
    });
  }

  ngAfterViewInit(): void {
    void this.mount();
  }

  protected insert(text: string): void {
    this.view()?.insertAtCursor(text);
  }

  protected jump(name: string): void {
    const lines = (this.view()?.getValue() ?? '').split('\n');
    const index = lines.findIndex((line) => line.startsWith(name + ' ') || line.trim() === name);
    if (index >= 0) {
      this.gotoLine(index + 1);
    }
  }

  protected gotoLine(line: number, column = 1): void {
    this.view()?.gotoLine(line, column);
  }

  private async mount(): Promise<void> {
    await this.session.ensureLoaded();
    const text = await this.session.currentText();
    const revision = this.session.revision();
    const view = await this.openCodeView(this.host().nativeElement, {
      initialValue: text,
      words: () => this.words,
      onChange: (value) => this.edited(value),
    });
    if (this.destroyed) {
      view.dispose();
      return;
    }
    this.syncedRevision = revision;
    this.liveText.set(text);
    this.showDocument(tryParse(text));
    this.view.set(view);
  }

  private edited(text: string): void {
    this.liveText.set(text);
    this.pending = text;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), DEBOUNCE_MS);
  }

  /** Parses the pending text and, when it is valid, applies it to the session. */
  private flush(): void {
    const text = this.pending;
    this.pending = null;
    if (text === null) {
      return;
    }
    this.liveText.set(text);
    try {
      this.showDocument(parseOntology(text));
      this.problem.set(null);
    } catch (error) {
      this.problem.set(parseProblemOf(error));
      return;
    }
    this.session.applyText(text);
    this.syncedRevision = this.session.revision();
  }

  /**
   * The server rejected the text the session sent. When the editor shows other text, it shows the sent text once and
   * moves to the first positioned issue. Setting the text reports no edit, so the session stays as it is.
   */
  private showSentText(sent: string): void {
    const view = this.view();
    if (!view || this.liveText() === sent) {
      return;
    }
    clearTimeout(this.timer);
    this.pending = null;
    this.liveText.set(sent);
    this.problem.set(null);
    this.showDocument(tryParse(sent));
    view.setValue(sent);
    const first = this.session.positioned()[0];
    if (first?.line != null) {
      view.gotoLine(first.line, first.column ?? 1);
    }
  }

  /** The session changed outside this editor: the editor shows the session's text, and a pending edit is dropped. */
  private replaceText(text: string, revision: number): void {
    if (this.session.revision() !== revision) {
      return;
    }
    clearTimeout(this.timer);
    this.pending = null;
    this.syncedRevision = revision;
    this.liveText.set(text);
    this.problem.set(null);
    this.showDocument(tryParse(text));
    this.view()?.setValue(text);
  }

  private showDocument(doc: OntologyDocument | null): void {
    if (!doc) {
      return;
    }
    this.parsed.set(doc);
    this.words = turtleWords(subjects(doc.store, doc.prefixes).map((s) => s.name));
  }
}
