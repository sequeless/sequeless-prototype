/**
 * PROTOTYPE, throwaway. Turtle editor variant A, "Workbench": the whole document in a code editor, with an
 * outline to jump around, completion for prefixes and vocabulary, snippets, a live parse status, and the
 * list of triples changed since load. All of it runs in the browser; the server is not called while typing.
 */
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { parseOntology, SQ, SQ_NS } from '@sequeless/rdf';
import type { OntologyDocument } from '@sequeless/rdf';

import { SqChangeCard } from './change-card';
import { OntologySession } from '../session/ontology-session';
import { changes, SNIPPETS, subjects } from './turtle-helpers';

interface View {
  state: { doc: { toString(): string; length: number; line(n: number): { from: number; to: number } } ; selection: { main: { head: number } } };
  dispatch(spec: unknown): void;
  focus(): void;
  destroy(): void;
}

const COMMON = ['owl:Class', 'owl:DatatypeProperty', 'owl:ObjectProperty', 'owl:Restriction', 'owl:onProperty', 'owl:minCardinality', 'owl:maxCardinality', 'rdfs:domain', 'rdfs:range', 'rdfs:subClassOf', 'rdfs:label', 'xsd:string', 'xsd:integer', 'xsd:decimal', 'xsd:boolean', 'xsd:date', 'xsd:dateTime', 'xsd:duration', 'sh:NodeShape', 'sh:targetClass', 'sh:property', 'sh:path', 'sh:minInclusive', 'sh:maxInclusive', 'sh:pattern'];

@Component({
  selector: 'sq-proto-turtle-a',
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
      <nav>
        <input class="sq-input" type="search" placeholder="Find a type, property, state…" (input)="find.set($any($event.target).value.toLowerCase())" />
        @for (group of outline(); track group.kind) {
          <h5 class="sq-label">{{ group.kind }} <small>{{ group.items.length }}</small></h5>
          @for (s of group.items; track s.name) {
            <a href="#" (click)="$event.preventDefault(); jump(s.name)">{{ s.name }}</a>
          }
        }
      </nav>
      <div class="editor" #host></div>
      <aside>
        <h5 class="sq-label">Changed since load</h5>
        @for (line of diff().added; track line) {
          <p class="add">+ {{ line }}</p>
        }
        @for (line of diff().removed; track line) {
          <p class="del">− {{ line }}</p>
        }
        @if (!diff().added.length && !diff().removed.length) {
          <p class="none">Nothing yet.</p>
        }
        @if (session.lastRejection().length) {
          <h5 class="sq-label">Server rejected the last import</h5>
          @for (issue of session.lastRejection(); track $index) {
            <p class="del">{{ issue.severity }}: {{ issue.message }}</p>
          }
        }
        <h5 class="sq-label">Tips</h5>
        <p class="none">Type <code class="sq-code">sq:</code> for the Sequeless vocabulary, or <code class="sq-code">ex:</code> for names already in this document. <kbd>Ctrl</kbd>+<kbd>Space</kbd> opens completion. Comments and layout are not kept: the editor shows the document re-written from its triples.</p>
      </aside>
    </div>
    <footer [class.bad]="problem()">
      @if (problem(); as p) {
        ✗ {{ p.message }}
        @if (p.line) {
          <button type="button" class="sq-btn" (click)="gotoLine(p.line)">Go to line {{ p.line }}</button>
        }
        <span>Checked in the browser only. The server has no validate-only call, and its own parse errors carry no line number.</span>
      } @else {
        ✓ Valid Turtle · {{ triples() }} triples · {{ diff().added.length }} added, {{ diff().removed.length }} removed since load
      }
    </footer>
  `,
  styles: `
    :host { display: block; }
    .snips { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
    .grid { display: grid; grid-template-columns: 220px minmax(0, 1fr) 280px; gap: 12px; height: 62vh; }
    nav, aside { overflow: auto; padding: 8px 12px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-0); font-size: var(--sq-text-sm); }
    nav a { display: block; padding: 4px; border-radius: var(--sq-radius-sm); color: inherit; text-decoration: none; font: 12px var(--sq-font-mono); }
    nav a:hover { background: var(--sq-brand-50); }
    h5 { margin: 12px 0 4px; }
    h5 small { font-weight: 400; }
    .editor { border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); overflow: hidden; background: var(--sq-paper-0); }
    .editor ::ng-deep .cm-editor { height: 100%; font-size: 13px; }
    aside p { margin: 4px 0; font: 12px/1.5 var(--sq-font-mono); overflow-wrap: anywhere; }
    .add { color: var(--sq-success); }
    .del { color: var(--sq-danger); }
    aside .none { color: var(--sq-ink-500); font-family: var(--sq-font-body); font-size: var(--sq-text-sm); }
    kbd { padding: 1px 4px; border-radius: 4px; background: var(--sq-paper-200); font: 12px var(--sq-font-mono); }
    /* The parse status: a notice in all but name, kept as a footer because it is live. */
    footer { display: flex; align-items: center; gap: 12px; margin-top: 12px; padding: 8px 12px; border: 1px solid var(--sq-success); border-radius: var(--sq-radius-md); background: var(--sq-success-container); font-size: var(--sq-text-sm); line-height: 1.5; }
    footer.bad { border-color: var(--sq-danger); background: var(--sq-danger-container); }
    footer span { margin-left: auto; color: var(--sq-ink-700); }
    @media (max-width: 900px) {
      .grid { grid-template-columns: minmax(0, 1fr); height: auto; }
      nav { max-height: 132px; }
      .editor { height: 52vh; }
      aside { max-height: 200px; }
      .snips { overflow-x: auto; white-space: nowrap; }
      .snips > * { flex: none; }
      footer { flex-wrap: wrap; }
      footer span { margin-left: 0; }
    }
  `,
})
export class ProtoTurtleA {
  protected readonly session = inject(OntologySession);
  protected readonly snippets = SNIPPETS;
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');

  protected readonly find = signal('');
  protected readonly problem = signal<{ message: string; line: number | null } | null>(null);
  private readonly parsed = signal<OntologyDocument | null>(null);
  private view: View | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private words: string[] = [];

  protected readonly triples = computed(() => this.parsed()?.baseQuads.length ?? 0);
  protected readonly outline = computed(() => {
    const doc = this.parsed();
    const all = doc ? subjects(doc.store, doc.prefixes).filter((s) => s.name.toLowerCase().includes(this.find())) : [];
    return [...new Set(all.map((s) => s.kind))].map((kind) => ({ kind, items: all.filter((s) => s.kind === kind) }));
  });
  protected readonly diff = computed(() => {
    const doc = this.parsed();
    const base = this.session.baseDocument();
    return doc && base ? changes(base.baseQuads, doc.baseQuads, doc.prefixes) : { added: [], removed: [] };
  });

  constructor() {
    let mounted = false;
    effect(() => {
      if (this.session.store() && !mounted) {
        mounted = true;
        void this.session.currentText().then((text) => this.mount(text));
      }
    });
    void this.session.ensureLoaded();
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      this.view?.destroy();
    });
  }

  private async mount(text: string): Promise<void> {
    const [{ EditorView, basicSetup }, { StreamLanguage }, { turtle }, { autocompletion }] = await Promise.all([
      import('codemirror'),
      import('@codemirror/language'),
      import('@codemirror/legacy-modes/mode/turtle'),
      import('@codemirror/autocomplete'),
    ]);
    const complete = (context: { matchBefore(re: RegExp): { from: number; text: string } | null; explicit: boolean }) => {
      const word = context.matchBefore(/[\w-]*:?[\w-]*/);
      if (!word || (word.text === '' && !context.explicit)) {
        return null;
      }
      return { from: word.from, options: this.words.map((label) => ({ label, type: label.startsWith('sq:') ? 'keyword' : 'variable' })) };
    };
    this.view = new EditorView({
      parent: this.host().nativeElement,
      doc: text,
      extensions: [
        basicSetup,
        StreamLanguage.define(turtle),
        autocompletion({ override: [complete as never] }),
        EditorView.updateListener.of((u: { docChanged: boolean }) => u.docChanged && this.changed()),
      ],
    }) as unknown as View;
    this.check(text);
  }

  private changed(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.check(this.view!.state.doc.toString()), 300);
  }

  /** Parses in the browser; valid text goes into the session, so Undo and "Review & import" see it. */
  private check(text: string): void {
    try {
      const doc = parseOntology(text);
      this.parsed.set(doc);
      this.problem.set(null);
      this.words = [...new Set([...Object.keys(SQ).map((k) => 'sq:' + SQ[k as keyof typeof SQ].slice(SQ_NS.length)), ...COMMON, ...subjects(doc.store, doc.prefixes).map((s) => s.name)])];
      this.session.applyText(text);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const line = /line (\d+)/i.exec(message);
      this.problem.set({ message, line: line ? Number(line[1]) : null });
    }
  }

  protected insert(text: string): void {
    const at = this.view!.state.selection.main.head;
    this.view!.dispatch({ changes: { from: at, insert: text }, selection: { anchor: at + text.length } });
    this.view!.focus();
  }

  protected jump(name: string): void {
    const lines = this.view!.state.doc.toString().split('\n');
    const index = lines.findIndex((l) => l.startsWith(name + ' ') || l.trim() === name);
    if (index >= 0) {
      this.gotoLine(index + 1);
    }
  }

  protected gotoLine(n: number): void {
    const line = this.view!.state.doc.line(n);
    this.view!.dispatch({ selection: { anchor: line.from, head: line.to }, scrollIntoView: true });
    this.view!.focus();
  }
}
