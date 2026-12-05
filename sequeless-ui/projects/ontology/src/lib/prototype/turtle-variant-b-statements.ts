/**
 * PROTOTYPE, throwaway. Turtle editor variant B, "Statement table": no Turtle syntax to type. Pick a subject
 * from a searchable list and edit its statements as rows (property, value); the Turtle for that subject is
 * shown read-only beside it, so the author learns the syntax without having to produce it.
 */
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { SQ, SQ_NS } from '@sequeless/rdf';
import type { Quad, Term } from '@rdfjs/types';
import { DataFactory, Writer } from 'n3';

import { SqImportBar } from '../import-result/import-bar';
import { OntologySession } from '../session/ontology-session';
import { show, subjects } from './turtle-helpers';
import type { Prefixes } from './turtle-helpers';

const { namedNode, literal, quad } = DataFactory;

@Component({
  selector: 'sq-proto-turtle-b',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqImportBar],
  template: `
    <sq-import-bar />
    <div class="grid">
      <nav>
        <input type="search" placeholder="Find a type, property, state…" (input)="find.set($any($event.target).value.toLowerCase())" />
        @for (group of groups(); track group.kind) {
          <h5>{{ group.kind }}</h5>
          @for (s of group.items; track s.name) {
            <button type="button" [class.on]="s.term.value === selected()" (click)="selected.set(s.term.value)">
              {{ s.name }} <small>{{ s.triples }}</small>
            </button>
          }
        }
      </nav>
      <main>
        @if (current(); as c) {
          <h3>{{ c.name }} <small>{{ c.kind }}</small></h3>
          <table>
            <thead><tr><th>Property</th><th>Value</th><th></th></tr></thead>
            <tbody>
              @for (row of rows(); track $index) {
                <tr>
                  <td><code>{{ row.predicate }}</code></td>
                  <td>
                    @if (row.nested) {
                      <span class="nested">{{ row.nested }} nested statements. Edit these in the Workbench (variant A).</span>
                    } @else {
                      <input [value]="row.object" [class.iri]="row.quad.object.termType === 'NamedNode'" (change)="edit(row.quad, $any($event.target).value)" />
                    }
                  </td>
                  <td><button type="button" title="Remove this statement" (click)="remove(row.quad)">×</button></td>
                </tr>
              }
              <tr class="new">
                <td>
                  <input #p list="sq-proto-predicates" placeholder="property, e.g. sq:facet" />
                  <datalist id="sq-proto-predicates">
                    @for (o of predicates(); track o) {
                      <option [value]="o"></option>
                    }
                  </datalist>
                </td>
                <td><input #v placeholder='value: text, 42, true, or a name like ex:Person' (keydown.enter)="add(p.value, v.value); p.value = ''; v.value = ''" /></td>
                <td><button type="button" (click)="add(p.value, v.value); p.value = ''; v.value = ''">Add</button></td>
              </tr>
            </tbody>
          </table>
          @if (message(); as m) {
            <p class="error" role="alert">{{ m }}</p>
          }
          <p class="hint">A value written as <code>prefix:name</code> or <code>&lt;iri&gt;</code> is a reference; <code>true</code>, <code>false</code> and numbers keep their type; anything else is text.</p>
        } @else {
          <p class="hint">Pick something on the left to see and edit its statements.</p>
        }
      </main>
      <aside>
        <h5>As Turtle (read-only)</h5>
        <pre>{{ turtle() }}</pre>
      </aside>
    </div>
  `,
  styles: `
    :host { display: block; }
    .grid { display: grid; grid-template-columns: 240px minmax(0, 1fr) 340px; gap: 16px; align-items: start; }
    nav { max-height: 70vh; overflow: auto; border-right: 1px solid var(--mat-sys-outline-variant); padding-right: 8px; }
    nav input { width: 100%; box-sizing: border-box; padding: 6px; }
    nav button { display: flex; justify-content: space-between; width: 100%; border: 0; background: none; text-align: left; padding: 4px 6px; border-radius: 6px; cursor: pointer; font-family: var(--sq-font-mono); font-size: 12px; }
    nav button.on { background: var(--mat-sys-primary); color: var(--mat-sys-on-primary); }
    h5 { margin: 12px 0 4px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--mat-sys-on-surface-variant); }
    h3 { margin: 0 0 8px; font-family: var(--sq-font-mono); }
    h3 small { font: 12px sans-serif; color: var(--mat-sys-on-surface-variant); }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { text-align: left; font-size: 11px; color: var(--mat-sys-on-surface-variant); padding: 4px; }
    td { border-top: 1px solid var(--mat-sys-outline-variant); padding: 3px 4px; }
    td input { width: 100%; box-sizing: border-box; border: 1px solid transparent; background: transparent; padding: 5px; font-size: 13px; }
    td input:focus, .new input { border-color: var(--mat-sys-outline); }
    td input.iri { font-family: var(--sq-font-mono); color: var(--mat-sys-primary); }
    td button { border: 0; background: none; cursor: pointer; }
    .nested, .hint { color: var(--mat-sys-on-surface-variant); font-size: 12px; }
    .error { color: var(--mat-sys-error); }
    code { background: var(--mat-sys-surface-container); padding: 1px 4px; border-radius: 4px; font-size: 12px; }
    pre { background: var(--sq-code-bg); color: var(--sq-code-fg); padding: 10px; border-radius: 8px; font-size: 11px; white-space: pre-wrap; word-break: break-word; margin: 0; max-height: 60vh; overflow: auto; }
    @media (max-width: 900px) {
      .grid { grid-template-columns: 1fr; }
      nav { max-height: 30vh; border-right: 0; border-bottom: 1px solid var(--sq-line); padding: 0 0 8px; }
      main { overflow-x: auto; }
      td code { white-space: nowrap; }
    }
  `,
})
export class ProtoTurtleB {
  protected readonly session = inject(OntologySession);
  protected readonly find = signal('');
  protected readonly selected = signal('');
  protected readonly message = signal('');

  private readonly store = computed(() => {
    this.session.revision();
    return this.session.store();
  });
  private readonly prefixes = computed<Prefixes>(() => (this.store() ? (this.session.baseDocument()?.prefixes ?? {}) : {}));
  private readonly all = computed(() => {
    this.session.revision();
    const store = this.store();
    return store ? subjects(store, this.prefixes()) : [];
  });

  protected readonly groups = computed(() => {
    const all = this.all().filter((s) => s.name.toLowerCase().includes(this.find()));
    return [...new Set(all.map((s) => s.kind))].map((kind) => ({ kind, items: all.filter((s) => s.kind === kind) }));
  });
  protected readonly current = computed(() => this.all().find((s) => s.term.value === this.selected()) ?? null);
  protected readonly rows = computed(() => {
    this.session.revision();
    const store = this.store();
    const subject = this.current()?.term;
    if (!store || !subject) {
      return [];
    }
    return store.match(subject, null, null).map((q) => ({
      quad: q,
      predicate: show(q.predicate, this.prefixes()),
      object: q.object.termType === 'Literal' ? q.object.value : show(q.object, this.prefixes()),
      nested: q.object.termType === 'BlankNode' ? this.closure(q.object).length : 0,
    }));
  });
  protected readonly predicates = computed(() => [
    ...new Set([...Object.values(SQ).map((iri) => 'sq:' + iri.slice(SQ_NS.length)), ...this.rows().map((r) => r.predicate), 'rdfs:domain', 'rdfs:range', 'rdfs:subClassOf', 'a']),
  ]);
  protected readonly turtle = computed(() => {
    this.session.revision();
    const store = this.store();
    const subject = this.current()?.term;
    if (!store || !subject) {
      return '';
    }
    const writer = new Writer({ prefixes: this.prefixes() });
    writer.addQuads([...store.match(subject, null, null), ...store.match(subject, null, null).flatMap((q) => this.closure(q.object))] as never);
    let out = '';
    writer.end((_e, result: string) => (out = result));
    return out.replace(/^@prefix[^\n]*\n/gm, '').trim();
  });

  constructor() {
    void this.session.ensureLoaded();
  }

  protected edit(old: Quad, text: string): void {
    const object = this.parse(text, old.object);
    if (object) {
      this.session.apply({ removed: [old], added: [quad(old.subject as never, old.predicate as never, object as never)] });
    }
  }

  protected remove(q: Quad): void {
    this.session.apply({ removed: [q, ...this.closure(q.object)], added: [] });
  }

  protected add(predicate: string, value: string): void {
    const subject = this.current()?.term;
    const p = predicate.trim() === 'a' ? namedNode('http://www.w3.org/1999/02/22-rdf-syntax-ns#type') : this.resolve(predicate.trim());
    const object = this.parse(value, null);
    if (!subject || !p || !object) {
      this.message.set(p ? this.message() : `"${predicate}" is not a known prefix:name.`);
      return;
    }
    this.session.apply({ removed: [], added: [quad(subject as never, p, object as never)] });
  }

  private resolve(name: string): ReturnType<typeof namedNode> | null {
    const iri = /^<(.+)>$/.exec(name);
    if (iri) {
      return namedNode(iri[1]);
    }
    const [prefix, local] = name.split(':');
    const base = this.prefixes()[prefix];
    return base !== undefined && local !== undefined ? namedNode(base + local) : null;
  }

  /** Keeps the old value's kind where it can: a reference stays a reference, a typed literal keeps its datatype. */
  private parse(text: string, old: Term | null): Term | null {
    const value = text.trim();
    this.message.set('');
    if (value === '') {
      this.message.set('A value is needed. Use × to remove the statement.');
      return null;
    }
    if (old?.termType === 'NamedNode' || /^<.+>$/.test(value) || /^[A-Za-z][\w-]*:[\w-]+$/.test(value)) {
      const node = this.resolve(value);
      if (!node) {
        this.message.set(`"${value}" is not a known prefix:name. Known prefixes: ${Object.keys(this.prefixes()).join(', ')}.`);
      }
      return node;
    }
    if (old?.termType === 'Literal') {
      return literal(value, old.datatype as never);
    }
    const xsd = 'http://www.w3.org/2001/XMLSchema#';
    if (value === 'true' || value === 'false') {
      return literal(value, namedNode(xsd + 'boolean'));
    }
    if (/^-?\d+$/.test(value)) {
      return literal(value, namedNode(xsd + 'integer'));
    }
    return literal(value);
  }

  private closure(node: Term, seen = new Set<string>()): Quad[] {
    const store = this.store();
    if (!store || node.termType !== 'BlankNode' || seen.has(node.value)) {
      return [];
    }
    seen.add(node.value);
    const own = store.match(node, null, null);
    return [...own, ...own.flatMap((q) => this.closure(q.object, seen))];
  }
}
