/**
 * PROTOTYPE, throwaway. Turtle editor variant B, "Plain statements": the ontology as a list of things (types
 * with their fields, states, rules), each with the statements made about it. A statement reads as a sentence
 * (plain name first, Turtle term beside it) and its value has the control that fits: a switch, a number box,
 * a dropdown of the things it can point to. No Turtle has to be typed; the Turtle for the chosen thing is one
 * tap away, so the syntax can be learned from one's own edits. On a phone it is a list, then a detail.
 */
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { OWL, RDF, RDFS, SQ, SQ_NS, XSD } from '@sequeless/rdf';
import type { Quad, Term } from '@rdfjs/types';
import { DataFactory, Writer } from 'n3';

import { map } from 'rxjs';

import { SqImportBar } from '../import-result/import-bar';
import { OntologySession } from '../session/ontology-session';
import { ProtoCardPreview, ProtoFieldSettings, ProtoHowMany } from './field-controls';
import { typeEditing } from './hints';
import type { PropertyRow } from './hints';
import { DATATYPE_NAMES, NUMERIC, PREDICATES, show, subjects, TERM_NAMES } from './turtle-helpers';
import type { Prefixes, Subject, ValueKind } from './turtle-helpers';

const { namedNode, literal, quad } = DataFactory;

const RDF_NS = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
const FIELD_KINDS = ['Attributes', 'Relationships'];
/** The statements about a field that the settings panel (the type editor's controls) already covers. */
const COVERED: ReadonlySet<string> = new Set([SQ.label, SQ.facet, SQ.searchable, SQ.indexed, SQ.hidden, SQ.readOnly, SQ.displayLabel, SQ.displayOrder]);
/** Remembers the thing last opened, so coming back from the type editor returns to it. */
const PLACE_KEY = 'sq-proto-statements-thing';

const WHAT: Record<string, string> = {
  Types: 'A type: a kind of object people create and browse.',
  Attributes: 'An attribute: a field that holds a value, such as a text or a date.',
  Relationships: 'A relationship: a field that links one object to another.',
  'State machines': 'A state machine: the states an object moves through, and the transitions between them.',
  States: 'A state: one step in a state machine.',
  'Validation shapes': 'A validation shape: extra checks on the values of a type.',
  Other: 'Something else the schema document says.',
};

interface Option {
  value: string;
  label: string;
}

interface Item {
  subject: Subject;
  child: boolean;
  tag: string;
}

interface NestedLine {
  depth: number;
  name: string;
  term: string;
  value: string;
}

interface Nested {
  summary: string;
  lines: NestedLine[];
  /** Why it is not edited in this row, and the place that edits exactly this, when there is one. */
  where: { note: string; text: string; link: string[]; query: Record<string, string> } | null;
  /** For a cardinality rule on a type: the field it is about. */
  about: string | null;
}

interface Row {
  quad: Quad;
  name: string;
  term: string;
  control: 'fixed' | 'boolean' | 'number' | 'ref' | 'text' | 'nested';
  value: string;
  secondary: string;
  options: Option[];
  nested: Nested | null;
  /** A cardinality rule on a type: the field as it applies on that type, edited in place with "How many values". */
  how: PropertyRow | null;
  /** Shown by the settings panel above, so listed apart from the other statements. */
  covered: boolean;
}

interface Choice {
  iri: string;
  name: string;
  term: string;
  help: string;
  control: 'boolean' | 'number' | 'ref' | 'text';
  options: Option[];
}

@Component({
  selector: 'sq-proto-turtle-b',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqImportBar, RouterLink, NgTemplateOutlet, ProtoHowMany, ProtoFieldSettings, ProtoCardPreview],
  host: { '[class.detail-open]': 'current() !== null' },
  template: `
    <sq-import-bar />

    <header class="intro">
      <p>
        <strong>The whole schema, one statement at a time.</strong>
        Every type, field, state and rule is listed here, each with the statements made about it, for example
        “Person · Label · Person”.
      </p>
      <p>
        <strong>Start here:</strong> find something in the list (try “Person”), choose it, and change a value. Your changes
        stay in this browser until you press <em>Review &amp; import</em> above; <em>Undo</em> steps back through them.
      </p>
    </header>

    <div class="grid">
      <nav class="list" aria-label="Things in the schema">
        <input type="search" aria-label="Find a type, field or state" placeholder="Find a type, field or state…" [value]="find()" (input)="find.set($any($event.target).value.trim().toLowerCase())" />
        @for (group of groups(); track group.kind) {
          <h5>{{ group.kind }} <small>{{ group.count }}</small></h5>
          <ul>
            @for (item of group.items; track item.subject.term.value) {
              <li>
                <button type="button" class="item" [class.child]="item.child" [class.on]="item.subject.term.value === selected()" [attr.data-thing]="item.subject.name" (click)="open(item.subject.term.value)">
                  <span class="label">{{ item.subject.label ?? item.subject.name }}</span>
                  @if (item.tag) {
                    <span class="tag">{{ item.tag }}</span>
                  }
                  <code>{{ item.subject.name }}</code>
                </button>
              </li>
            }
          </ul>
        } @empty {
          <p class="hint">Nothing in the schema matches “{{ find() }}”.</p>
        }
      </nav>

      <main class="detail">
        @if (current(); as c) {
          <button type="button" class="back" (click)="close()">‹ All things</button>
          <h3>{{ c.label ?? c.name }} <code>{{ c.name }}</code></h3>
          <p class="hint">{{ what(c) }}</p>

          <div class="jumps">
            @if (c.kind === 'Types') {
              <a class="btn" data-action="type-editor" [routerLink]="['/ontology', local(c.term.value)]" [queryParams]="{ variant: 'A' }">Open in the type editor ›</a>
            } @else if (fieldRow(); as f) {
              <a class="btn" data-action="type-editor" [routerLink]="['/ontology', local(contextType())]" [queryParams]="{ variant: 'A', field: f.name }">Open in the type editor ›</a>
            }
          </div>

          @if (fieldRow(); as f) {
            <section class="panel" data-panel="settings">
              <h4>Settings <small>the same controls as the type editor, for this field on {{ typeLabel() }}</small></h4>
              <sq-proto-field-settings [row]="f" [edit]="edit" [position]="true" />
            </section>
          }

          @if (c.kind === 'Types') {
            <section class="panel" data-panel="fields">
              <h4>Fields <small>{{ edit.rows().length }} declared on this type; choose one to see its settings and statements</small></h4>
              <ul class="fields">
                @for (f of edit.rows(); track f.view.iri) {
                  <li>
                    <button type="button" [attr.data-field]="f.name" (click)="open(f.view.iri)">
                      <strong>{{ f.view.label ?? f.name }}</strong> <code>{{ f.name }}</code>
                      <span>{{ f.sentence }} · position {{ f.view.order ?? 'not set' }}{{ f.displayLabel ? ' · names the object' : '' }}</span>
                    </button>
                  </li>
                } @empty {
                  <li class="hint none">No field is declared on this type itself.</li>
                }
              </ul>
              @for (group of edit.inherited(); track group.type.iri) {
                <h5 class="from">From {{ group.label }} <small>inherited; they are changed on {{ group.label }}</small></h5>
                <ul class="fields inherited">
                  @for (f of group.rows; track f.view.iri) {
                    <li>
                      <button type="button" [attr.data-field]="f.name" (click)="open(f.view.iri)">
                        <strong>{{ f.view.label ?? f.name }}</strong> <code>{{ f.name }}</code>
                        <span>{{ f.sentence }} · position {{ f.view.order ?? 'not set' }}{{ f.view.hidden ? ' · hidden' : '' }}</span>
                      </button>
                    </li>
                  }
                </ul>
              }
              <details class="preview">
                <summary>Card preview <small>how one {{ c.label ?? c.name }} looks in a list of cards</small></summary>
                <sq-proto-card-preview [card]="edit.card()" />
              </details>
            </section>
          }

          <h4 class="stmts">{{ fieldRow() ? 'Other statements' : 'Statements' }} <small>{{ fieldRow() ? 'what the settings above do not cover' : 'everything the schema says about it' }}</small></h4>
          <ul class="rows">
            @for (row of plainRows(); track $index) {
              <ng-container *ngTemplateOutlet="line; context: { $implicit: row, c: c }" />
            } @empty {
              <li class="hint none">Nothing else is said about it.</li>
            }
          </ul>
          @if (coveredRows().length) {
            <details class="behind">
              <summary>The {{ coveredRows().length }} {{ coveredRows().length === 1 ? 'statement' : 'statements' }} behind the settings above</summary>
              <p class="hint">Each setting writes one of these. They are the same thing seen as statements, so changing one here changes the setting.</p>
              <ul class="rows">
                @for (row of coveredRows(); track $index) {
                  <ng-container *ngTemplateOutlet="line; context: { $implicit: row, c: c }" />
                }
              </ul>
            </details>
          }
          <p class="hint">× removes a statement. <em>Undo</em> in the bar above brings it back.</p>
          @if (undoable(); as name) {
            <p class="notice" role="status">
              Removed “{{ name }}”.
              <button type="button" class="btn" data-action="undo-remove" (click)="session.undo()">Undo</button>
            </p>
          }

          <section class="add">
            @if (adding() === '') {
              <button type="button" class="btn primary" data-action="add" (click)="startAdding()">+ Add a statement</button>
            } @else if (adding() === 'pick') {
              <h4>What do you want to say about {{ c.label ?? c.name }}?</h4>
              <ul class="choices">
                @for (choice of choices(); track choice.iri) {
                  <li>
                    <button type="button" [attr.data-choice]="choice.term" (click)="choose(choice)">
                      <b>{{ choice.name }}</b> <code>{{ choice.term }}</code>
                      <span>{{ choice.help }}</span>
                    </button>
                  </li>
                }
                <li>
                  <button type="button" data-choice="other" (click)="adding.set('other')">
                    <b>Other (advanced)</b>
                    <span>Any property, by its Turtle name, with a value you type.</span>
                  </button>
                </li>
              </ul>
              <button type="button" class="btn" (click)="stopAdding()">Cancel</button>
            } @else if (adding() === 'other') {
              <h4>Other statement (advanced)</h4>
              <div class="form">
                <label>
                  <span>Property</span>
                  <input #p type="text" list="sq-proto-predicates" autocapitalize="off" autocomplete="off" placeholder="for example sq:facet" />
                </label>
                <datalist id="sq-proto-predicates">
                  @for (o of predicateNames(); track o) {
                    <option [value]="o"></option>
                  }
                </datalist>
                <label>
                  <span>Value</span>
                  <input #v type="text" autocapitalize="off" placeholder="text, 42, true, or a name like ex:Person" (keydown.enter)="addOther(p.value, v.value)" />
                </label>
                <p class="hint">A value written as <code>prefix:name</code> is a reference; <code>true</code>, <code>false</code> and whole numbers keep their type; anything else is text.</p>
                <div class="actions">
                  <button type="button" class="btn primary" data-action="add-other" (click)="addOther(p.value, v.value)">Add statement</button>
                  <button type="button" class="btn" (click)="stopAdding()">Cancel</button>
                </div>
              </div>
            } @else if (chosen(); as choice) {
              <h4>{{ choice.name }} <code>{{ choice.term }}</code></h4>
              <p class="hint">{{ choice.help }}</p>
              <div class="form">
                @if (choice.control === 'ref') {
                  <select aria-label="Value" data-new-value (change)="draft.set($any($event.target).value)">
                    @for (o of choice.options; track o.value) {
                      <option [value]="o.value" [selected]="o.value === draft()">{{ o.label }}</option>
                    }
                  </select>
                } @else {
                  <input aria-label="Value" data-new-value [type]="choice.control === 'number' ? 'number' : 'text'" [value]="draft()" (input)="draft.set($any($event.target).value)" (keydown.enter)="addChosen(choice)" />
                }
                <div class="actions">
                  <button type="button" class="btn primary" data-action="add-chosen" (click)="addChosen(choice)">Add statement</button>
                  <button type="button" class="btn" (click)="adding.set('pick')">Back</button>
                </div>
              </div>
            }
            @if (message(); as m) {
              <p class="error" role="alert">{{ m }}</p>
            }
          </section>

          @if (turtle(); as ttl) {
            <details class="ttl">
              <summary>Show as Turtle</summary>
              <p class="hint">The same statements in Turtle, the text format the schema is stored in. It follows your edits.</p>
              <pre>{{ ttl }}</pre>
            </details>
          }
        } @else {
          <div class="empty">
            <strong>Nothing chosen yet.</strong>
            <p>Choose a type, field or state from the list to see what the schema says about it. Each line is one statement you can change, switch off or remove.</p>
            <p>Not sure where to begin? Open <em>Person</em> and change its label.</p>
          </div>
        }
      </main>
    </div>
    <ng-template #line let-row let-c="c">
              <li class="row" [attr.data-term]="row.term">
                <div class="pred"><b>{{ row.name }}</b> <code>{{ row.term }}</code></div>
                <div class="val">
                  @switch (row.control) {
                    @case ('fixed') {
                      <span>{{ row.value }}</span> <code>{{ row.secondary }}</code>
                    }
                    @case ('boolean') {
                      <label class="switch">
                        <input type="checkbox" [checked]="row.value === 'true'" (change)="setLiteral(row.quad, $any($event.target).checked ? 'true' : 'false')" />
                        <span>{{ row.value === 'true' ? 'Yes' : 'No' }}</span>
                      </label>
                    }
                    @case ('number') {
                      <input type="number" inputmode="decimal" [attr.aria-label]="row.name" [value]="row.value" (change)="setLiteral(row.quad, $any($event.target).value, $any($event.target))" />
                    }
                    @case ('ref') {
                      <select [attr.aria-label]="row.name" (change)="setReference(row.quad, $any($event.target).value)">
                        @for (o of row.options; track o.value) {
                          <option [value]="o.value" [selected]="o.value === row.quad.object.value">{{ o.label }}</option>
                        }
                      </select>
                    }
                    @case ('nested') {
                      @if (row.nested; as n) {
                        <div class="nested" [class.live]="row.how">
                          <strong>{{ row.how ? 'A rule for ' + (row.how.view.label ?? row.how.name) + ' on this type' : n.summary }}</strong>
                          @if (row.how; as r) {
                            <sq-proto-how-many [row]="r" [edit]="edit" [compact]="true" />
                            <p class="hint">
                              The same control as in the type editor: it rewrites this rule for {{ c.label ?? c.name }}. “Optional list” removes
                              the rule, because that is what a field is without one.
                            </p>
                          } @else {
                            <ul>
                              @for (line of n.lines; track $index) {
                                <li [style.padding-left.px]="line.depth * 16">
                                  <span>{{ line.name }}</span> <code>{{ line.term }}</code>
                                  @if (line.value) {
                                    <span class="nv">{{ line.value }}</span>
                                  }
                                </li>
                              }
                            </ul>
                            @if (n.where; as w) {
                              <p class="hint">
                                {{ w.note }}
                                @if (w.link.length) {
                                  <a [routerLink]="w.link" [queryParams]="w.query" data-where>{{ w.text }} ›</a>
                                }
                              </p>
                            }
                          }
                        </div>
                      }
                    }
                    @default {
                      <input type="text" [attr.aria-label]="row.name" [value]="row.value" (change)="setLiteral(row.quad, $any($event.target).value, $any($event.target))" />
                    }
                  }
                </div>
                @if (row.control !== 'fixed') {
                  <button type="button" class="del" [attr.aria-label]="'Remove the statement ' + row.name" title="Remove this statement" (click)="remove(row)">×</button>
                }
              </li>
    </ng-template>
  `,
  styles: `
    :host { display: block; }
    .intro { margin: 16px 0; padding: 12px 16px; border-radius: var(--sq-radius-md); background: var(--sq-brand-50); font-size: 13px; }
    .intro p { margin: 0; }
    .intro p + p { margin-top: 8px; }
    .grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
    code { font-family: var(--sq-font-mono); font-size: 11px; color: var(--sq-ink-500); overflow-wrap: anywhere; }
    .hint { margin: 8px 0 0; color: var(--sq-ink-500); font-size: 12px; }

    .list input { width: 100%; box-sizing: border-box; padding: 8px 12px; }
    h5 { margin: 16px 0 4px; padding: 0 12px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--sq-ink-500); }
    h5 small { font-weight: 400; }
    ul { list-style: none; margin: 0; padding: 0; }
    .item { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; width: 100%; min-height: 44px; box-sizing: border-box; padding: 8px 12px; border: 0; border-radius: var(--sq-radius-sm); background: none; color: var(--sq-ink-900); font: inherit; text-align: left; cursor: pointer; }
    .item.child { padding-left: 28px; }
    .item .label { font-weight: 600; }
    .item.child .label { font-weight: 400; }
    .item code { flex-basis: 100%; }
    .tag { font-size: 11px; color: var(--sq-ink-500); }
    .item:hover { background: var(--sq-brand-50); }
    .item.on, .item.on:hover { background: var(--sq-brand-100); color: var(--sq-brand-700); }
    .item.on code { color: var(--sq-brand-700); }

    .detail { display: none; min-width: 0; }
    :host(.detail-open) .detail { display: block; }
    :host(.detail-open) .list, :host(.detail-open) .intro { display: none; }
    .back { border: 0; background: none; color: var(--sq-brand-700); font: inherit; font-weight: 600; padding: 8px 8px 8px 0; margin-top: 8px; cursor: pointer; }
    h3 { margin: 8px 0 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; }
    h3 code { font-weight: 400; font-size: 12px; }
    /* Stays in view above the variant switcher, wherever in a long list the statement was removed. */
    .notice { position: sticky; bottom: 104px; z-index: 1; display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 12px 0 0; padding: 8px 12px; border-radius: var(--sq-radius-sm); background: var(--sq-warning-container); box-shadow: 0 2px 8px rgb(0 0 0 / 12%); font-size: 13px; }

    .rows { margin-top: 16px; border-bottom: 1px solid var(--sq-line); }
    .row { display: grid; grid-template-columns: minmax(0, 1fr) 36px; gap: 4px 8px; padding: 12px 0; border-top: 1px solid var(--sq-line); align-items: center; }
    .pred { grid-column: 1; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; font-size: 13px; }
    .val > code, .nested li code, .choices code, .add h4 code { margin-left: 8px; }
    .val { grid-column: 1; min-width: 0; }
    .del { grid-column: 2; grid-row: 1 / span 2; align-self: start; width: 36px; height: 36px; border: 0; border-radius: var(--sq-radius-sm); background: none; color: var(--sq-ink-500); font-size: 18px; cursor: pointer; }
    .del:hover { background: var(--sq-danger-container); color: var(--sq-danger); }
    .val input[type='text'], .val input[type='number'], .val select, .form input, .form select { width: 100%; box-sizing: border-box; padding: 8px 12px; }
    .val input[type='number'] { max-width: 160px; }
    .switch { display: inline-flex; align-items: center; gap: 8px; min-height: 36px; cursor: pointer; }
    .switch input { width: 20px; height: 20px; margin: 0; }
    .nested { padding: 8px 12px; border-radius: var(--sq-radius-sm); background: var(--sq-paper-100); font-size: 13px; }
    .nested li { padding-top: 4px; padding-bottom: 4px; color: var(--sq-ink-700); }
    .nested .nv { display: block; color: var(--sq-ink-900); overflow-wrap: anywhere; }

    .nested.live { background: var(--sq-brand-50); display: grid; gap: 8px; }
    .nested.live .hint { margin: 0; }
    /* Said once, on the first rule; the ones after it are the same control. */
    .row:has(.live) ~ .row .live .hint { display: none; }
    .nested a, .jumps a { color: var(--sq-brand-700); font-weight: 500; }
    .jumps { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .jumps .btn { display: inline-flex; align-items: center; text-decoration: none; font-size: 13px; }
    .panel { margin-top: 16px; padding: 16px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-0); }
    h4 { margin: 0 0 12px; font-size: 14px; }
    h4 small, .from small, .preview summary small { display: block; font-size: 12px; font-weight: 400; color: var(--sq-ink-500); }
    h4.stmts { margin: 24px 0 0; }
    h4.stmts + .rows { margin-top: 8px; }
    .fields { border: 1px solid var(--sq-line); border-radius: var(--sq-radius-sm); }
    .fields li + li { border-top: 1px solid var(--sq-line); }
    .fields button { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; width: 100%; min-height: 44px; box-sizing: border-box; padding: 8px 12px; border: 0; background: none; color: var(--sq-ink-900); font: inherit; text-align: left; cursor: pointer; }
    .fields button:hover { background: var(--sq-brand-50); }
    .fields button span { flex-basis: 100%; font-size: 12px; color: var(--sq-ink-500); }
    .fields.inherited { background: var(--sq-paper-50); }
    .from { margin: 16px 0 4px; padding: 0; text-transform: none; letter-spacing: 0; font-size: 13px; color: var(--sq-ink-900); }
    .none { padding: 12px; margin: 0; }
    .preview { margin: 16px -16px -16px; border-top: 1px solid var(--sq-line); }
    .preview summary { padding: 12px 16px; font-size: 13px; font-weight: 600; cursor: pointer; }
    .behind { margin-top: 12px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); padding: 0 12px; }
    .behind summary { padding: 12px 0; font-size: 13px; font-weight: 600; cursor: pointer; }
    .behind .hint { margin: 0 0 4px; }
    .behind .rows { margin-top: 8px; border-bottom: 0; }

    .add { margin-top: 16px; }
    .add h4 { margin: 0 0 8px; font-size: 14px; }
    .btn { min-height: 36px; padding: 8px 12px; border: 1px solid var(--sq-ink-300); border-radius: var(--sq-radius-sm); background: var(--sq-paper-0); color: var(--sq-ink-900); font: inherit; white-space: nowrap; cursor: pointer; }
    .btn.primary { border-color: var(--sq-brand-600); background: var(--sq-brand-600); color: var(--mat-sys-on-primary, #fff); font-weight: 600; }
    .choices { display: grid; gap: 8px; margin-bottom: 12px; }
    .choices button { display: block; width: 100%; padding: 8px 12px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-sm); background: var(--sq-paper-0); color: var(--sq-ink-900); font: inherit; text-align: left; cursor: pointer; }
    .choices button:hover { border-color: var(--sq-brand-600); }
    .choices span { display: block; margin-top: 4px; color: var(--sq-ink-500); font-size: 12px; }
    .form { display: grid; gap: 12px; max-width: 520px; }
    .form label { display: grid; gap: 4px; }
    .form label span { font-size: 12px; font-weight: 600; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .error { margin: 12px 0 0; color: var(--sq-danger); font-size: 13px; }

    .ttl { margin-top: 24px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); }
    .ttl summary { padding: 12px 16px; font-weight: 600; cursor: pointer; }
    .ttl .hint { margin: 0; padding: 0 16px 12px; }
    pre { margin: 0; padding: 12px 16px; border-radius: 0 0 var(--sq-radius-md) var(--sq-radius-md); background: var(--sq-code-bg); color: var(--sq-code-fg); font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
    .empty { padding: 24px; border: 1px dashed var(--sq-ink-300); border-radius: var(--sq-radius-md); color: var(--sq-ink-700); font-size: 13px; }
    .empty p { margin: 8px 0 0; }

    @media (min-width: 901px) {
      .grid { grid-template-columns: 300px minmax(0, 1fr); gap: 24px; align-items: start; }
      .list { position: sticky; top: 16px; max-height: calc(100vh - 140px); overflow-y: auto; padding-right: 12px; border-right: 1px solid var(--sq-line); }
      .detail, :host(.detail-open) .detail { display: block; max-width: 760px; }
      :host(.detail-open) .list, :host(.detail-open) .intro { display: block; }
      .back { display: none; }
      h3 { margin-top: 0; }
      .item { min-height: 36px; padding: 4px 12px; }
      .item.child { padding-left: 28px; }
      .item code { flex-basis: auto; margin-left: auto; }
      .row { grid-template-columns: 220px minmax(0, 1fr) 36px; gap: 12px; }
      .pred { display: grid; gap: 4px; }
      .val { grid-column: 2; }
      .del { grid-column: 3; grid-row: 1; align-self: center; }
    }
  `,
})
export class ProtoTurtleB {
  protected readonly session = inject(OntologySession);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly phone = matchMedia('(max-width: 900px)');
  protected readonly find = signal('');
  protected readonly selected = signal('');
  protected readonly message = signal('');
  /** '' closed, 'pick' the guided list, 'other' the two free boxes, otherwise the IRI of the chosen predicate. */
  protected readonly adding = signal('');
  /** The value being entered for the statement chosen in the guided picker. */
  protected readonly draft = signal('');
  private readonly removed = signal<{ name: string; revision: number } | null>(null);
  /** Phones: puts the list back where it was when the detail closes. */
  private restore: (() => void) | null = null;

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
  private readonly byIri = computed(() => new Map(this.all().map((s) => [s.term.value, s])));

  protected readonly groups = computed(() => {
    this.session.revision();
    const store = this.store();
    const all = this.all();
    const find = this.find();
    const hit = (s: Subject) => !find || (s.label ?? '').toLowerCase().includes(find) || s.name.toLowerCase().includes(find);
    const domain = new Map((store?.match(null, namedNode(RDFS.domain), null) ?? []).map((q) => [q.subject.value, q.object.value]));
    const types = all.filter((s) => s.kind === 'Types');
    const typeIris = new Set(types.map((t) => t.term.value));
    const nested = (s: Subject) => FIELD_KINDS.includes(s.kind) && typeIris.has(domain.get(s.term.value) ?? '');

    const items: Item[] = [];
    let count = 0;
    for (const type of types) {
      const fields = all.filter((s) => nested(s) && domain.get(s.term.value) === type.term.value);
      const shown = hit(type) ? fields : fields.filter(hit);
      if (hit(type) || shown.length) {
        count++;
        items.push({ subject: type, child: false, tag: '' });
        items.push(...shown.map((subject) => ({ subject, child: true, tag: subject.kind === 'Attributes' ? 'attribute' : 'relationship' })));
      }
    }
    const rest = ['Attributes', 'Relationships', 'State machines', 'States', 'Validation shapes', 'Other'].map((kind) => {
      const own = all.filter((s) => s.kind === kind && !nested(s) && hit(s));
      return { kind: FIELD_KINDS.includes(kind) ? `${kind} without a type` : kind, count: own.length, items: own.map((subject) => ({ subject, child: false, tag: '' })) };
    });
    return [{ kind: 'Types, with their fields', count, items }, ...rest].filter((g) => g.items.length);
  });

  protected readonly current = computed(() => this.byIri().get(this.selected()) ?? null);

  /** The type the type editor's controls work on: the chosen type, or the type the chosen field belongs to. */
  protected readonly contextType = computed(() => {
    const c = this.current();
    const store = this.store();
    if (!c || !store) {
      return '';
    }
    if (c.kind === 'Types') {
      return c.term.value;
    }
    const domain = FIELD_KINDS.includes(c.kind) ? store.match(c.term, namedNode(RDFS.domain), null)[0]?.object.value : undefined;
    return domain && this.byIri().get(domain)?.kind === 'Types' ? domain : '';
  });
  /** The type editor's own view-model and edits, on that type: one implementation, one OntologySession. */
  protected readonly edit = typeEditing(() => this.contextType());
  protected readonly typeLabel = computed(() => this.byIri().get(this.contextType())?.label ?? this.local(this.contextType()));
  /** The chosen field as the type editor sees it, when it belongs to a type. */
  protected readonly fieldRow = computed(() => {
    const c = this.current();
    return c && FIELD_KINDS.includes(c.kind) ? (this.edit.rows().find((r) => r.view.iri === c.term.value) ?? null) : null;
  });
  protected readonly plainRows = computed(() => this.rows().filter((r) => !r.covered));
  protected readonly coveredRows = computed(() => this.rows().filter((r) => r.covered));
  private readonly asked = toSignal(inject(ActivatedRoute).queryParamMap.pipe(map((p) => p.get('thing') ?? '')), { initialValue: '' });

  protected readonly rows = computed<Row[]>(() => {
    this.session.revision();
    const store = this.store();
    const subject = this.current();
    if (!store || !subject) {
      return [];
    }
    const rows = store.match(subject.term, null, null).map((q) => this.row(q, subject));
    const settings = this.fieldRow() !== null;
    // One "How many values" control per field: a second rule about the same field points to the first.
    const fields = subject.kind === 'Types' ? [...this.edit.rows(), ...this.edit.inherited().flatMap((g) => g.rows)] : [];
    const done = new Set<string>();
    for (const row of rows) {
      row.covered = settings && COVERED.has(row.quad.predicate.value);
      const about = row.nested?.about;
      if (!about || !row.nested) {
        continue;
      }
      const field = fields.find((f) => f.view.iri === about) ?? null;
      if (field && !done.has(about)) {
        done.add(about);
        row.how = field;
      } else if (field) {
        row.nested.where = { note: 'The other half of the rule about this field: it is set by the “How many values” control above.', text: '', link: [], query: {} };
      }
    }
    return rows;
  });

  /** The statements the guided picker offers for this kind of thing, without those already made. */
  protected readonly choices = computed<Choice[]>(() => {
    const subject = this.current();
    if (!subject) {
      return [];
    }
    const present = new Set(this.rows().map((r) => r.quad.predicate.value));
    return Object.entries(PREDICATES)
      .filter(([iri, info]) => info.on.includes(subject.kind) && (info.many || !present.has(iri)))
      .map(([iri, info]) => {
        const control = this.controlFor(info.value);
        return { iri, name: info.name, term: show(namedNode(iri), this.prefixes()), help: info.help, control, options: control === 'ref' ? this.options(info.value, subject) : [] };
      });
  });
  protected readonly chosen = computed(() => this.choices().find((c) => c.iri === this.adding()) ?? null);

  protected readonly predicateNames = computed(() => [
    ...new Set([...Object.values(SQ).map((iri) => 'sq:' + iri.slice(SQ_NS.length)), ...this.rows().map((r) => r.term), 'rdfs:domain', 'rdfs:range', 'rdfs:subClassOf']),
  ]);

  /** The name of the statement just removed, for as long as Undo would bring exactly that back. */
  protected readonly undoable = computed(() => {
    const removed = this.removed();
    return removed && removed.revision === this.session.revision() && this.session.canUndo() ? removed.name : null;
  });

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
    // `?thing=` (a link from the type editor) or the thing last opened here is chosen once the schema is loaded.
    // The remembered place is only for coming back with the browser's Back button, not for a fresh visit.
    const cameBack = inject(Router).getCurrentNavigation()?.trigger === 'popstate';
    let placed = false;
    effect(() => {
      const wanted = this.asked() || (placed || !cameBack ? '' : (sessionStorage.getItem(PLACE_KEY) ?? ''));
      if (this.all().length === 0) {
        return;
      }
      placed = true;
      const hit = wanted ? this.all().find((s) => s.term.value === wanted || s.name === wanted) : undefined;
      if (hit) {
        untracked(() => this.selected.set(hit.term.value));
      }
    });
    effect(() => {
      if (this.all().length) {
        sessionStorage.setItem(PLACE_KEY, this.selected());
      }
    });
    // The browser's Back button returns from the detail to the list.
    const back = () => this.dismiss();
    addEventListener('popstate', back);
    inject(DestroyRef).onDestroy(() => removeEventListener('popstate', back));
  }

  protected local(iri: string): string {
    return iri.slice(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1);
  }

  protected what(subject: Subject): string {
    return `${WHAT[subject.kind] ?? ''} ${subject.triples} statement${subject.triples === 1 ? '' : 's'} about it, listed below.`;
  }

  /** Chooses a thing. On a phone the detail replaces the list, with a history entry so Back returns to it. */
  protected open(iri: string): void {
    this.stopAdding();
    this.removed.set(null);
    const wasOpen = this.current() !== null;
    this.selected.set(iri);
    if (!this.phone.matches || wasOpen) {
      return;
    }
    let el = this.host.nativeElement.parentElement;
    while (el && !/auto|scroll/.test(getComputedStyle(el).overflowY)) {
      el = el.parentElement;
    }
    const scroller = el ?? document.scrollingElement ?? document.documentElement;
    const top = scroller.scrollTop;
    this.restore = () => (scroller.scrollTop = top);
    history.pushState({ ...history.state, sqDetail: true }, '');
    setTimeout(() => {
      scroller.scrollTop = 0;
      this.host.nativeElement.querySelector<HTMLElement>('.back')?.focus({ preventScroll: true });
    });
  }

  protected close(): void {
    if (history.state?.sqDetail) {
      history.back();
    } else {
      this.dismiss();
    }
  }

  private dismiss(): void {
    if (!this.selected() || !this.phone.matches) {
      return;
    }
    this.selected.set('');
    this.stopAdding();
    const restore = this.restore;
    this.restore = null;
    setTimeout(() => restore?.());
  }

  protected startAdding(): void {
    this.message.set('');
    this.adding.set('pick');
  }

  protected stopAdding(): void {
    this.message.set('');
    this.adding.set('');
  }

  /** A yes/no statement needs no second step: it is added as "Yes" and shows up as a switch. */
  protected choose(choice: Choice): void {
    this.message.set('');
    if (choice.control === 'boolean') {
      this.addQuad(namedNode(choice.iri), literal('true', namedNode(XSD.boolean)));
    } else {
      this.draft.set(choice.options[0]?.value ?? '');
      this.adding.set(choice.iri);
    }
  }

  protected addChosen(choice: Choice): void {
    const value = this.draft().trim();
    if (value === '') {
      this.message.set(`${choice.control === 'ref' ? 'Choose' : 'Type'} a value for “${choice.name}”.`);
      return;
    }
    if (choice.control === 'number' && !/^-?\d+$/.test(value)) {
      this.message.set(`“${choice.name}” needs a whole number.`);
      return;
    }
    const object = choice.control === 'ref' ? namedNode(value) : choice.control === 'number' ? literal(value, namedNode(XSD.integer)) : literal(value);
    this.addQuad(namedNode(choice.iri), object);
  }

  protected addOther(predicate: string, value: string): void {
    const name = predicate.trim();
    if (name === '') {
      this.message.set('The Property box is empty. Type a property name, for example sq:facet.');
      return;
    }
    if (value.trim() === '') {
      this.message.set('The Value box is empty. Type a value, for example true, 42 or ex:Person.');
      return;
    }
    const p = name === 'a' ? namedNode(RDF.type) : this.resolve(name);
    if (!p) {
      this.message.set(`“${name}” is not a property name this schema knows. Write it as prefix:name; the prefixes are ${Object.keys(this.prefixes()).join(', ')}.`);
      return;
    }
    const object = this.parse(value.trim());
    if (object) {
      this.addQuad(p, object);
    }
  }

  private addQuad(predicate: ReturnType<typeof namedNode>, object: Term): void {
    const subject = this.current()?.term;
    if (subject) {
      this.session.apply({ removed: [], added: [quad(subject as never, predicate, object as never)] });
      this.stopAdding();
    }
  }

  /** Changes a literal value, keeping its datatype. An emptied box is put back: × is the way to remove. */
  protected setLiteral(old: Quad, text: string, box?: HTMLInputElement): void {
    const value = text.trim();
    if (old.object.termType !== 'Literal' || value === old.object.value) {
      return;
    }
    if (value === '') {
      this.message.set('A statement needs a value, so the old one was put back. Use × to remove the statement instead.');
      if (box) {
        box.value = old.object.value;
      }
      return;
    }
    this.message.set('');
    const object = old.object.language ? literal(value, old.object.language) : literal(value, old.object.datatype as never);
    this.session.apply({ removed: [old], added: [quad(old.subject as never, old.predicate as never, object)] });
  }

  protected setReference(old: Quad, iri: string): void {
    if (iri && iri !== old.object.value) {
      this.session.apply({ removed: [old], added: [quad(old.subject as never, old.predicate as never, namedNode(iri))] });
    }
  }

  protected remove(row: Row): void {
    this.message.set('');
    this.session.apply({ removed: [row.quad, ...this.closure(row.quad.object)], added: [] });
    this.removed.set({ name: row.name, revision: this.session.revision() });
  }

  private row(q: Quad, subject: Subject): Row {
    const info = PREDICATES[q.predicate.value];
    const term = show(q.predicate, this.prefixes());
    const base = { quad: q, name: info?.name ?? term, term, value: q.object.value, secondary: '', options: [] as Option[], nested: null as Nested | null, how: null as PropertyRow | null, covered: false };
    if (q.object.termType === 'BlankNode') {
      return { ...base, control: 'nested', nested: this.nested(q.object, subject) };
    }
    if (q.predicate.value === RDF.type) {
      return { ...base, control: 'fixed', value: this.nameOf(q.object), secondary: show(q.object, this.prefixes()) };
    }
    if (q.object.termType === 'Literal') {
      const datatype = q.object.datatype.value;
      return { ...base, control: datatype === XSD.boolean ? 'boolean' : NUMERIC.test(datatype) ? 'number' : 'text' };
    }
    const options = this.options(info?.value ?? 'thing', subject);
    if (!options.some((o) => o.value === q.object.value)) {
      options.unshift({ value: q.object.value, label: this.reference(q.object) });
    }
    return { ...base, control: 'ref', options };
  }

  private controlFor(kind: ValueKind): Choice['control'] {
    return kind === 'boolean' ? 'boolean' : kind === 'integer' ? 'number' : kind === 'text' ? 'text' : 'ref';
  }

  /** The things a reference of this kind can point to, by their human names. */
  private options(kind: ValueKind, subject: Subject): Option[] {
    if (kind === 'range' && subject.kind !== 'Relationships') {
      return DATATYPE_NAMES.map(([value, label]) => ({ value, label: `${label} (${show(namedNode(value), this.prefixes())})` }));
    }
    const kinds = kind === 'range' || kind === 'type' ? ['Types'] : kind === 'state' ? ['States'] : kind === 'property' ? FIELD_KINDS : null;
    return this.all()
      .filter((s) => s.term.value !== subject.term.value && (!kinds || kinds.includes(s.kind)))
      .map((s) => ({ value: s.term.value, label: this.reference(s.term) }));
  }

  /** "Person (ex:Person)": the label where the thing has one, the Turtle name always. */
  private reference(term: Term): string {
    const name = show(term, this.prefixes());
    const label = TERM_NAMES[term.value] ?? DATATYPE_NAMES.find(([iri]) => iri === term.value)?.[1] ?? this.byIri().get(term.value)?.label;
    return label ? `${label} (${name})` : name;
  }

  private nameOf(term: Term): string {
    return TERM_NAMES[term.value] ?? this.byIri().get(term.value)?.label ?? show(term, this.prefixes());
  }

  private text(term: Term): string {
    if (term.termType === 'Literal') {
      return term.datatype.value === XSD.boolean ? (term.value === 'true' ? 'Yes' : 'No') : term.value;
    }
    return term.termType === 'BlankNode' ? '' : this.reference(term);
  }

  /** A value that is itself a small group of statements (a rule, a transition, a list), spelled out. */
  private nested(node: Term, subject: Subject): Nested {
    const store = this.store()!;
    const isA = (iri: string) => store.match(node, namedNode(RDF.type), namedNode(iri)).length > 0;
    const local = (iri: string) => iri.slice(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1);
    const turtle = { text: 'Edit as Turtle', link: ['/ontology/raw'], query: { variant: 'A' } };
    let where: Nested['where'] = { note: 'A group of statements with no name of its own. This page lists it but has no form for it; it is changed as text.', ...turtle };
    let about: string | null = null;
    if (isA(OWL.Restriction)) {
      about = subject.kind === 'Types' ? (store.match(node, namedNode(OWL.onProperty), null)[0]?.object.value ?? null) : null;
      where = { note: 'A rule about how many values a field takes. The field it names is not one this type has, so there is no control for it here; it is changed as text.', ...turtle };
    } else if (isA(SQ.Transition)) {
      const type = store.match(subject.term, namedNode(SQ.appliesTo), null)[0]?.object.value;
      const name = store.match(node, namedNode(SQ.name), null)[0]?.object.value;
      where = type
        ? {
            note: 'A transition, with its trigger, condition and actions, is edited in the rules editor. That editor reads the imported schema, so import pending changes first.',
            text: `Open “${name ?? 'this transition'}” in the rules editor`,
            link: ['/automation', local(type)],
            query: name ? { variant: 'B', transition: name } : { variant: 'B' },
          }
        : { note: 'A transition of a state machine that is not tied to a type yet. Add “Applies to type” first; then it opens in the rules editor.', text: '', link: [], query: {} };
    } else if (store.match(null, namedNode('http://www.w3.org/ns/shacl#property'), node).length) {
      where = { note: 'A validation rule for one field (a SHACL property shape). There is no form for validation rules yet; it is changed as text.', ...turtle };
    } else if (store.match(null, namedNode(SQ.derivedBy), node).length) {
      where = { note: 'The rule that computes this field. There is no form for computed fields yet; it is changed as text.', ...turtle };
    }
    return { summary: this.summary(node), lines: this.lines(node, 0, new Set()), where, about };
  }

  private summary(node: Term): string {
    const store = this.store()!;
    const one = (iri: string) => store.match(node, namedNode(iri), null)[0]?.object ?? null;
    const items = this.listItems(node);
    if (items) {
      return `A list of ${items.length} item${items.length === 1 ? '' : 's'}`;
    }
    const type = one(RDF.type);
    if (type?.value === OWL.Restriction) {
      const field = one(OWL.onProperty);
      const name = field ? this.nameOf(field) : 'a field';
      const values = (n: string) => `${n} value${n === '1' ? '' : 's'}`;
      const parts = [
        one(OWL.cardinality) && `Exactly ${values(one(OWL.cardinality)!.value)}`,
        one(OWL.minCardinality) && `At least ${values(one(OWL.minCardinality)!.value)}`,
        one(OWL.maxCardinality) && `At most ${values(one(OWL.maxCardinality)!.value)}`,
      ].filter(Boolean);
      return parts.length ? `${parts.join(' and ').replace(/ and A/g, ' and a')} for ${name}` : `A rule about ${name}`;
    }
    if (type?.value === SQ.Transition) {
      const from = one(SQ.from);
      const to = one(SQ.to);
      return `Transition “${one(SQ.name)?.value ?? '?'}”: ${from ? this.nameOf(from) : '?'} → ${to ? this.nameOf(to) : '?'}`;
    }
    const count = store.match(node, null, null).length;
    return type ? this.nameOf(type) : `${count} nested statement${count === 1 ? '' : 's'}`;
  }

  private lines(node: Term, depth: number, seen: Set<string>): NestedLine[] {
    const store = this.store()!;
    if (seen.has(node.value)) {
      return [];
    }
    seen.add(node.value);
    const child = (name: string, term: string, object: Term): NestedLine[] => [
      { depth, name, term, value: object.termType === 'BlankNode' ? this.summary(object) : this.text(object) },
      ...(object.termType === 'BlankNode' ? this.lines(object, depth + 1, seen) : []),
    ];
    const items = this.listItems(node);
    if (items) {
      return items.flatMap((item, i) => child(`Item ${i + 1}`, '', item));
    }
    return store.match(node, null, null).flatMap((q) => child(PREDICATES[q.predicate.value]?.name ?? show(q.predicate, this.prefixes()), show(q.predicate, this.prefixes()), q.object));
  }

  /** The members of an RDF list (Turtle's round brackets), or null when the node is not one. */
  private listItems(node: Term): Term[] | null {
    const store = this.store()!;
    const items: Term[] = [];
    let at: Term | undefined = node;
    while (at && at.value !== RDF_NS + 'nil' && items.length < 200) {
      const first = store.match(at, namedNode(RDF_NS + 'first'), null)[0];
      if (!first) {
        return null;
      }
      items.push(first.object);
      at = store.match(at, namedNode(RDF_NS + 'rest'), null)[0]?.object;
    }
    return items;
  }

  private resolve(name: string): ReturnType<typeof namedNode> | null {
    const iri = /^<(.+)>$/.exec(name);
    if (iri) {
      return namedNode(iri[1]);
    }
    const [prefix, local] = name.split(':');
    const base = this.prefixes()[prefix];
    return base !== undefined && local ? namedNode(base + local) : null;
  }

  /** A typed value for the advanced boxes: a reference, a boolean, a whole number, or text. */
  private parse(value: string): Term | null {
    if (/^<.+>$/.test(value) || /^[A-Za-z][\w-]*:[\w-]+$/.test(value)) {
      const node = this.resolve(value);
      if (!node) {
        this.message.set(`“${value}” looks like a reference, but its prefix is not one this schema knows (${Object.keys(this.prefixes()).join(', ')}).`);
      }
      return node;
    }
    if (value === 'true' || value === 'false') {
      return literal(value, namedNode(XSD.boolean));
    }
    return /^-?\d+$/.test(value) ? literal(value, namedNode(XSD.integer)) : literal(value);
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
