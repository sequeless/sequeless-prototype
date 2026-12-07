/**
 * The statements editor: the ontology as a list of things (types with their fields, states, rules), each with the
 * statements made about it. A statement reads as a sentence, with the Turtle term beside it, and its value has the
 * control that fits. It changes what exists; a new type, field, state or transition is made in "Edit as Turtle".
 * On a phone it is a list, then a detail.
 */
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { RDF, RDFS, SQ, SQ_NS, XSD } from '@sequeless/rdf';
import type { RdfStore } from '@sequeless/rdf';
import type { Quad } from '@rdfjs/types';
import { SqField, SqNotice } from '@sequeless/ui-kit';
import { DataFactory, Writer } from 'n3';
import type { NamedNode, Quad_Object } from 'n3';
import { map } from 'rxjs';

import { OntologySession } from '../session/ontology-session';
import { SqChangeCard } from '../shared/change-card';
import { SqCardPreview, SqFieldSettings, SqHowMany } from '../shared/field-controls';
import { typeEditing } from '../shared/hints';
import type { PropertyRow } from '../shared/hints';
import { DATATYPE_NAMES, NUMERIC, PREDICATES, show, subjects } from '../shared/turtle-helpers';
import type { Prefixes, Subject, ValueKind } from '../shared/turtle-helpers';
import { blankClosure, describeNested, nameOf, parseValue, referenceName, resolveName } from './statement-rows';
import type { Naming, Nested } from './statement-rows';

const { namedNode, literal, quad } = DataFactory;

const FIELD_KINDS = ['Attributes', 'Relationships'];
/** The statements about a field that the settings card already covers. They are listed apart. */
const COVERED: ReadonlySet<string> = new Set([
  SQ.label,
  SQ.facet,
  SQ.searchable,
  SQ.indexed,
  SQ.hidden,
  SQ.readOnly,
  SQ.displayLabel,
  SQ.displayOrder,
]);
/** Remembers the thing last opened, so the browser's Back button returns to it. */
const PLACE_KEY = 'sq-statements-thing';
const PHONE_QUERY = '(max-width: 900px)';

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

interface Row {
  quad: Quad;
  name: string;
  term: string;
  control: 'fixed' | 'boolean' | 'number' | 'ref' | 'text' | 'nested';
  value: string;
  secondary: string;
  options: Option[];
  nested: Nested | null;
  /** A cardinality rule on a type: the field as it applies on that type, edited with "How many values". */
  how: PropertyRow | null;
  /** Shown by the settings card, so listed apart from the other statements. */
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
  selector: 'sq-statements-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqChangeCard, SqField, SqNotice, RouterLink, NgTemplateOutlet, SqHowMany, SqFieldSettings, SqCardPreview],
  host: { '[class.detail-open]': 'current() !== null' },
  template: `
    <sq-change-card />

    <sq-notice class="intro" kind="info" title="Start here." summary="Find something in the list, choose it, and change a value.">
      Every type, field, state and rule is listed, each with the statements made about it.
      Your changes stay in this browser until you press “Review &amp; import”; “Undo” steps back through them.
    </sq-notice>

    <div class="grid">
      <nav class="list" aria-label="Things in the schema">
        <input
          class="sq-input"
          type="search"
          aria-label="Find a type, field or state"
          placeholder="Find a type, field or state…"
          [value]="find()"
          (input)="find.set($any($event.target).value.trim().toLowerCase())"
        />
        @for (group of groups(); track group.kind) {
          <h5 class="sq-label">{{ group.kind }} <small>{{ group.count }}</small></h5>
          <ul>
            @for (item of group.items; track item.subject.term.value) {
              <li>
                <button
                  type="button"
                  class="item"
                  [class.child]="item.child"
                  [class.on]="item.subject.term.value === selected()"
                  [attr.data-thing]="item.subject.name"
                  (click)="open(item.subject.term.value)"
                >
                  <span class="label">{{ item.subject.label ?? item.subject.name }}</span>
                  @if (item.tag) {
                    <span class="tag">{{ item.tag }}</span>
                  }
                  <code class="sq-code bare">{{ item.subject.name }}</code>
                </button>
              </li>
            }
          </ul>
        } @empty {
          <p class="sq-hint none">Nothing in the schema matches “{{ find() }}”.</p>
        }
      </nav>

      <main class="detail">
        @if (current(); as c) {
          <button type="button" class="sq-back back" (click)="close()">‹ All things</button>
          <h2 class="sq-h2 thing">{{ c.label ?? c.name }} <code class="sq-code bare">{{ c.name }}</code></h2>
          <p class="sq-hint">{{ what(c) }}</p>

          <div class="jumps">
            @if (c.kind === 'Types') {
              <a class="sq-btn" data-action="type-editor" [routerLink]="['/ontology', local(c.term.value)]">Open in the type editor ›</a>
            } @else if (fieldRow(); as f) {
              <a class="sq-btn" data-action="type-editor" [routerLink]="['/ontology', local(contextType())]" [queryParams]="{ field: f.name }">
                Open in the type editor ›
              </a>
            }
          </div>

          @if (fieldRow(); as f) {
            <section class="sq-card panel" data-panel="settings">
              <h3 class="sq-h3">Settings <small>the same controls as the type editor, for this field on {{ typeLabel() }}</small></h3>
              <sq-field-settings [row]="f" [edit]="edit" [position]="true" />
            </section>
          }

          @if (c.kind === 'Types') {
            <section class="sq-card panel" data-panel="fields">
              <h3 class="sq-h3">
                Fields <small>{{ edit.rows().length }} declared on this type; choose one to see its settings and statements</small>
              </h3>
              <ul class="sq-list fields">
                @for (f of edit.rows(); track f.view.iri) {
                  <li>
                    <button type="button" [attr.data-field]="f.name" (click)="open(f.view.iri)">
                      <strong>{{ f.view.label ?? f.name }}</strong> <code class="sq-code bare">{{ f.name }}</code>
                      <span>{{ f.sentence }} · position {{ f.view.order ?? 'not set' }}{{ f.displayLabel ? ' · names the object' : '' }}</span>
                    </button>
                  </li>
                } @empty {
                  <li class="sq-hint none">No field is declared on this type itself.</li>
                }
              </ul>
              @for (group of edit.inherited(); track group.type.iri) {
                <h4 class="sq-label from">From {{ group.label }}, inherited; changed on {{ group.label }}</h4>
                <ul class="sq-list quiet fields">
                  @for (f of group.rows; track f.view.iri) {
                    <li>
                      <button type="button" [attr.data-field]="f.name" (click)="open(f.view.iri)">
                        <strong>{{ f.view.label ?? f.name }}</strong> <code class="sq-code bare">{{ f.name }}</code>
                        <span>{{ f.sentence }} · position {{ f.view.order ?? 'not set' }}{{ f.view.hidden ? ' · hidden' : '' }}</span>
                      </button>
                    </li>
                  }
                </ul>
              }
              <details class="preview">
                <summary>Card preview <small>how one {{ c.label ?? c.name }} looks in a list of cards</small></summary>
                <sq-card-preview [card]="edit.card()" />
              </details>
            </section>
          }

          <h3 class="sq-h3 stmts">
            {{ fieldRow() ? 'Other statements' : 'Statements' }}
            <small>{{ fieldRow() ? 'what the settings above do not cover' : 'everything the schema says about it' }}</small>
          </h3>
          <ul class="rows">
            @for (row of plainRows(); track $index) {
              <ng-container *ngTemplateOutlet="line; context: { $implicit: row, c: c }" />
            } @empty {
              <li class="sq-hint none">Nothing else is said about it.</li>
            }
          </ul>
          @if (coveredRows().length) {
            <details class="sq-card sq-more behind">
              <summary>The {{ coveredRows().length }} {{ coveredRows().length === 1 ? 'statement' : 'statements' }} behind the settings above</summary>
              <p class="sq-hint">Each setting writes one of these. They are the same thing seen as statements, so changing one here changes the setting.</p>
              <ul class="rows">
                @for (row of coveredRows(); track $index) {
                  <ng-container *ngTemplateOutlet="line; context: { $implicit: row, c: c }" />
                }
              </ul>
            </details>
          }
          <p class="sq-hint after">× removes a statement. “Undo” in the change card brings it back.</p>
          @if (undoable(); as name) {
            <sq-notice class="removed" kind="attention">
              Removed “{{ name }}”.
              <button sqNoticeActions type="button" class="sq-btn" data-action="undo-remove" (click)="session.undo()">Undo</button>
            </sq-notice>
          }

          <section class="add">
            @if (adding() === '') {
              <button type="button" class="sq-btn primary" data-action="add" (click)="startAdding()">+ Add a statement</button>
            } @else if (adding() === 'pick') {
              <h3 class="sq-h3">What do you want to say about {{ c.label ?? c.name }}?</h3>
              <ul class="sq-list choices">
                @for (choice of choices(); track choice.iri) {
                  <li>
                    <button type="button" [attr.data-choice]="choice.term" (click)="choose(choice)">
                      <b>{{ choice.name }}</b> <code class="sq-code bare">{{ choice.term }}</code>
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
              <button type="button" class="sq-btn" (click)="stopAdding()">Cancel</button>
            } @else if (adding() === 'other') {
              <h3 class="sq-h3">Other statement (advanced)</h3>
              <div class="form">
                <sq-field label="Property" hint="The Turtle name of the property, such as sq:facet. Suggestions appear as you type.">
                  <input #p type="text" list="sq-statement-predicates" autocapitalize="off" autocomplete="off" placeholder="for example sq:facet" />
                </sq-field>
                <datalist id="sq-statement-predicates">
                  @for (o of predicateNames(); track o) {
                    <option [value]="o"></option>
                  }
                </datalist>
                <sq-field label="Value">
                  <input #v type="text" autocapitalize="off" placeholder="text, 42, true, or a prefixed name" (keydown.enter)="addOther(p.value, v.value)" />
                </sq-field>
                <p class="sq-hint">
                  A value written as <code class="sq-code">prefix:name</code> is a reference; <code class="sq-code">true</code>,
                  <code class="sq-code">false</code> and whole numbers keep their type; anything else is text.
                </p>
                <div class="sq-actions">
                  <button type="button" class="sq-btn primary" data-action="add-other" (click)="addOther(p.value, v.value)">Add statement</button>
                  <button type="button" class="sq-btn" (click)="stopAdding()">Cancel</button>
                </div>
              </div>
            } @else if (chosen(); as choice) {
              <h3 class="sq-h3">{{ choice.name }} <code class="sq-code bare">{{ choice.term }}</code></h3>
              <p class="sq-hint">{{ choice.help }}</p>
              <div class="form">
                @if (choice.control === 'ref') {
                  <select class="sq-input" aria-label="Value" data-new-value (change)="draft.set($any($event.target).value)">
                    @for (o of choice.options; track o.value) {
                      <option [value]="o.value" [selected]="o.value === draft()">{{ o.label }}</option>
                    }
                  </select>
                } @else {
                  <input
                    class="sq-input"
                    aria-label="Value"
                    data-new-value
                    [type]="choice.control === 'number' ? 'number' : 'text'"
                    [value]="draft()"
                    (input)="draft.set($any($event.target).value)"
                    (keydown.enter)="addChosen(choice)"
                  />
                }
                <div class="sq-actions">
                  <button type="button" class="sq-btn primary" data-action="add-chosen" (click)="addChosen(choice)">Add statement</button>
                  <button type="button" class="sq-btn" (click)="adding.set('pick')">Back</button>
                </div>
              </div>
            }
            @if (message(); as m) {
              <sq-notice kind="error">{{ m }}</sq-notice>
            }
          </section>

          @if (turtle(); as ttl) {
            <details class="sq-card sq-more ttl">
              <summary>Show as Turtle</summary>
              <p class="sq-hint">The same statements in Turtle, the text format the schema is stored in. It follows your edits.</p>
              <pre class="sq-pre">{{ ttl }}</pre>
            </details>
          }
        } @else {
          <div class="sq-empty">
            <strong>Nothing chosen yet.</strong>
            <p>Choose a type, field or state from the list to see what the schema says about it. Each line is one statement you can change, switch off or remove.</p>
            <p>Not sure where to begin? Open any type and change its label.</p>
          </div>
        }
      </main>
    </div>

    <ng-template #line let-row let-c="c">
      <li class="row" [attr.data-term]="row.term">
        <div class="pred"><b>{{ row.name }}</b> <code class="sq-code bare">{{ row.term }}</code></div>
        <div class="val">
          @switch (row.control) {
            @case ('fixed') {
              <span>{{ row.value }}</span> <code class="sq-code bare">{{ row.secondary }}</code>
            }
            @case ('boolean') {
              <label class="sq-check switch">
                <input type="checkbox" [checked]="row.value === 'true'" (change)="setLiteral(row.quad, $any($event.target).checked ? 'true' : 'false')" />
                <span>{{ row.value === 'true' ? 'Yes' : 'No' }}</span>
              </label>
            }
            @case ('number') {
              <input
                class="sq-input"
                type="number"
                inputmode="decimal"
                [attr.aria-label]="row.name"
                [value]="row.value"
                (change)="setLiteral(row.quad, $any($event.target).value, $any($event.target))"
              />
            }
            @case ('ref') {
              <select class="sq-input" [attr.aria-label]="row.name" (change)="setReference(row.quad, $any($event.target).value)">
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
                    <sq-how-many [row]="r" [edit]="edit" [compact]="true" />
                    <p class="sq-hint">
                      The same control as in the type editor: it rewrites this rule for {{ c.label ?? c.name }}. “Optional list” removes
                      the rule, because that is what a field is without one.
                    </p>
                  } @else {
                    <ul>
                      @for (line of n.lines; track $index) {
                        <li [style.padding-left.px]="line.depth * 16">
                          <span>{{ line.name }}</span> <code class="sq-code bare">{{ line.term }}</code>
                          @if (line.value) {
                            <span class="nv">{{ line.value }}</span>
                          }
                        </li>
                      }
                    </ul>
                    @if (n.where; as w) {
                      <p class="sq-hint">
                        {{ w.note }}
                        @if (w.link.length) {
                          <a class="sq-link" [routerLink]="w.link" [queryParams]="w.query" data-where>{{ w.text }} ›</a>
                        }
                      </p>
                    }
                  }
                </div>
              }
            }
            @default {
              <input class="sq-input" type="text" [attr.aria-label]="row.name" [value]="row.value" (change)="setLiteral(row.quad, $any($event.target).value, $any($event.target))" />
            }
          }
        </div>
        @if (row.control !== 'fixed') {
          <button type="button" class="sq-btn quiet danger icon del" [attr.aria-label]="'Remove the statement ' + row.name" title="Remove this statement" (click)="remove(row)">×</button>
        }
      </li>
    </ng-template>
  `,
  styles: `
    /* Phone first: a list, then a detail; side by side from 901px. */
    :host { display: block; }
    .grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
    .none { padding: 12px; }

    .list h5 { margin: 16px 0 4px; padding: 0 12px; }
    .list h5 small { font-weight: 400; }
    ul { list-style: none; margin: 0; padding: 0; }
    .item { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; width: 100%; min-height: 44px; box-sizing: border-box; padding: 8px 12px; border: 0; border-radius: var(--sq-radius-sm); background: none; color: var(--sq-ink-900); font: inherit; text-align: left; cursor: pointer; }
    .item.child { padding-left: 28px; }
    .item .label { font-weight: 600; }
    .item.child .label { font-weight: 400; }
    .item code { flex-basis: 100%; }
    .tag { font-size: var(--sq-text-xs); color: var(--sq-ink-500); }
    .item:hover { background: var(--sq-brand-50); }
    .item.on, .item.on:hover { background: var(--sq-brand-100); color: var(--sq-brand-700); }
    .item.on code { color: var(--sq-brand-700); }

    .detail { display: none; min-width: 0; }
    :host(.detail-open) .detail { display: block; }
    :host(.detail-open) .list, :host(.detail-open) .intro { display: none; }
    .thing { margin: 0 0 4px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; }
    .jumps { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .panel { margin-top: 16px; }
    .from { margin: 16px 0 4px; }
    .preview { margin: 16px -16px -16px; border-top: 1px solid var(--sq-line); }
    .preview summary { padding: 12px 16px; font-size: var(--sq-text-sm); font-weight: 600; cursor: pointer; }
    .preview summary small { display: block; font-weight: 400; color: var(--sq-ink-500); }
    .preview[open] { padding-bottom: 16px; }
    .stmts { margin: 24px 0 0; }
    .after { margin-top: 8px; }
    /* Stays in view wherever in a long list the statement was removed. */
    .removed { position: sticky; bottom: 16px; z-index: 1; margin-top: 12px; box-shadow: var(--sq-shadow-2); }

    .rows { margin-top: 8px; border-bottom: 1px solid var(--sq-line); }
    .row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 8px; padding: 12px 0; border-top: 1px solid var(--sq-line); align-items: center; }
    .pred { grid-column: 1; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; font-size: var(--sq-text-sm); }
    .val { grid-column: 1; min-width: 0; }
    .val > code { margin-left: 8px; }
    .del { grid-column: 2; grid-row: 1 / span 2; align-self: start; font-size: 18px; }
    .val input[type='number'] { max-width: 160px; }
    .switch { display: inline-grid; align-items: center; min-height: 40px; }
    .nested { padding: 8px 12px; border-radius: var(--sq-radius-sm); background: var(--sq-paper-100); font-size: var(--sq-text-sm); }
    .nested li { padding-top: 4px; padding-bottom: 4px; color: var(--sq-ink-700); }
    .nested li code { margin-left: 8px; }
    .nested .nv { display: block; color: var(--sq-ink-900); overflow-wrap: anywhere; }
    .nested .sq-hint { margin-top: 8px; }
    .nested.live { background: var(--sq-brand-50); display: grid; gap: 8px; }
    .nested.live .sq-hint { margin: 0; }
    .behind { margin-top: 12px; }
    .behind .rows { border-bottom: 0; }

    .add { margin-top: 16px; }
    .choices { margin-bottom: 12px; }
    .choices button { display: block; }
    .choices button span { display: block; margin-top: 4px; }
    .form { display: grid; gap: 12px; max-width: 520px; }
    .add sq-notice { margin: 12px 0 0; }
    .ttl { margin-top: 24px; }
    .ttl .sq-hint { margin-bottom: 12px; }

    @media (min-width: 901px) {
      .grid { grid-template-columns: 300px minmax(0, 1fr); gap: 24px; align-items: start; }
      .list { position: sticky; top: 16px; max-height: calc(100vh - 140px); overflow-y: auto; padding-right: 12px; border-right: 1px solid var(--sq-line); }
      .detail, :host(.detail-open) .detail { display: block; max-width: 760px; }
      :host(.detail-open) .list { display: block; }
      :host(.detail-open) .intro { display: flex; }
      .back { display: none; }
      .item { min-height: 36px; padding: 4px 12px; }
      .item.child { padding-left: 28px; }
      .item code { flex-basis: auto; margin-left: auto; }
      .row { grid-template-columns: 220px minmax(0, 1fr) auto; gap: 12px; }
      .pred { display: grid; gap: 4px; }
      .val { grid-column: 2; }
      .del { grid-column: 3; grid-row: 1; align-self: center; }
    }
  `,
})
export class SqStatementsEditor {
  protected readonly session = inject(OntologySession);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Null where the browser has no matchMedia (jsdom); then the view is never a phone. */
  private readonly phone = document.defaultView?.matchMedia?.(PHONE_QUERY);
  protected readonly find = signal('');
  protected readonly selected = signal('');
  protected readonly message = signal('');
  /** '' closed, 'pick' the guided list, 'other' the two free boxes, otherwise the IRI of the chosen predicate. */
  protected readonly adding = signal('');
  /** The value being entered for the statement chosen in the guided picker. */
  protected readonly draft = signal('');
  private readonly removed = signal<{ name: string; revision: number } | null>(null);
  /** On a phone: puts the list back where it was when the detail closes. */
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
  private readonly naming = computed<Naming>(() => ({
    prefixes: this.prefixes(),
    labelOf: (iri) => this.byIri().get(iri)?.label ?? undefined,
  }));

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
      return {
        kind: FIELD_KINDS.includes(kind) ? `${kind} without a type` : kind,
        count: own.length,
        items: own.map((subject) => ({ subject, child: false, tag: '' })),
      };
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
  /** The type editor's own view model and edits, on that type: one implementation, one OntologySession. */
  protected readonly edit = typeEditing(() => this.contextType());
  protected readonly typeLabel = computed(() => this.byIri().get(this.contextType())?.label ?? this.local(this.contextType()));
  /** The chosen field as the type editor sees it, when it belongs to a type. */
  protected readonly fieldRow = computed(() => {
    const c = this.current();
    return c && FIELD_KINDS.includes(c.kind) ? (this.edit.rows().find((r) => r.view.iri === c.term.value) ?? null) : null;
  });
  protected readonly rows = computed<Row[]>(() => {
    this.session.revision();
    const store = this.store();
    const subject = this.current();
    if (!store || !subject) {
      return [];
    }
    const rows = store.match(subject.term, null, null).map((q) => this.row(q, subject, store));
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
        row.nested.where = {
          note: 'The other half of the rule about this field: it is set by the “How many values” control above.',
          text: '',
          link: [],
          query: {},
        };
      }
    }
    return rows;
  });
  protected readonly plainRows = computed(() => this.rows().filter((r) => !r.covered));
  protected readonly coveredRows = computed(() => this.rows().filter((r) => r.covered));
  private readonly asked = toSignal(inject(ActivatedRoute).queryParamMap.pipe(map((p) => p.get('thing') ?? '')), { initialValue: '' });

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
        return {
          iri,
          name: info.name,
          term: show(namedNode(iri), this.prefixes()),
          help: info.help,
          control,
          options: control === 'ref' ? this.options(info.value, subject) : [],
        };
      });
  });
  protected readonly chosen = computed(() => this.choices().find((c) => c.iri === this.adding()) ?? null);

  /** The Turtle names the advanced box suggests: every sq: term, and the predicates this thing already has. */
  protected readonly predicateNames = computed(() => [
    ...new Set([
      ...Object.values(SQ).map((iri) => 'sq:' + iri.slice(SQ_NS.length)),
      ...this.rows().map((r) => r.term),
      'rdfs:domain',
      'rdfs:range',
      'rdfs:subClassOf',
    ]),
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
    const own = store.match(subject, null, null);
    const writer = new Writer({ prefixes: this.prefixes() });
    writer.addQuads([...own, ...own.flatMap((q) => blankClosure(store, q.object))]);
    let out = '';
    writer.end((_error, result) => (out = result ?? ''));
    return out.replace(/^@prefix[^\n]*\n/gm, '').trim();
  });

  constructor() {
    void this.session.ensureLoaded();
    // `?thing=` (a link from the type editor) selects a thing once the schema is loaded, and again when it changes.
    // The thing last opened here is only restored for the browser's Back button, not for a fresh visit.
    let cameBack = inject(Router).getCurrentNavigation()?.trigger === 'popstate';
    let placedFor: string | null = null;
    effect(() => {
      const asked = this.asked();
      const all = this.all();
      if (all.length === 0 || asked === placedFor) {
        return;
      }
      placedFor = asked;
      const wanted = asked || (cameBack ? (sessionStorage.getItem(PLACE_KEY) ?? '') : '');
      cameBack = false;
      const hit = wanted ? all.find((s) => s.term.value === wanted || s.name === wanted) : undefined;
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
    if (!this.isPhone() || wasOpen) {
      return;
    }
    let el = this.host.nativeElement.parentElement;
    while (el && !/auto|scroll/.test(getComputedStyle(el).overflowY)) {
      el = el.parentElement;
    }
    const scroller: Element = el ?? document.scrollingElement ?? document.documentElement;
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

  private isPhone(): boolean {
    return this.phone?.matches ?? false;
  }

  private dismiss(): void {
    if (!this.selected() || !this.isPhone()) {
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
      this.addStatement(namedNode(choice.iri), literal('true', namedNode(XSD.boolean)));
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
    const object =
      choice.control === 'ref' ? namedNode(value) : choice.control === 'number' ? literal(value, namedNode(XSD.integer)) : literal(value);
    this.addStatement(namedNode(choice.iri), object);
  }

  protected addOther(predicate: string, value: string): void {
    const name = predicate.trim();
    if (name === '') {
      this.message.set('The Property box is empty. Type a property name, for example sq:facet.');
      return;
    }
    if (value.trim() === '') {
      this.message.set('The Value box is empty. Type a value, for example true, 42 or a prefixed name.');
      return;
    }
    const p = name === 'a' ? namedNode(RDF.type) : resolveName(name, this.prefixes());
    if (!p) {
      this.message.set(
        `“${name}” is not a property name this schema knows. Write it as prefix:name; the prefixes are ${Object.keys(this.prefixes()).join(', ')}.`,
      );
      return;
    }
    const parsed = parseValue(value.trim(), this.prefixes());
    if (parsed.ok) {
      this.addStatement(p, parsed.term);
    } else {
      this.message.set(parsed.message);
    }
  }

  /** Changes a literal value, keeping its datatype and language. An emptied box is put back: × is the way to remove. */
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
    const object = old.object.language ? literal(value, old.object.language) : literal(value, old.object.datatype);
    this.session.apply({ removed: [old], added: [quad(old.subject, old.predicate, object)] });
  }

  protected setReference(old: Quad, iri: string): void {
    if (iri && iri !== old.object.value) {
      this.session.apply({ removed: [old], added: [quad(old.subject, old.predicate, namedNode(iri))] });
    }
  }

  protected remove(row: Row): void {
    const store = this.store();
    this.message.set('');
    this.session.apply({ removed: [row.quad, ...(store ? blankClosure(store, row.quad.object) : [])], added: [] });
    this.removed.set({ name: row.name, revision: this.session.revision() });
  }

  private addStatement(predicate: NamedNode, object: Quad_Object): void {
    const subject = this.current()?.term;
    if (subject?.termType === 'NamedNode') {
      this.session.apply({ removed: [], added: [quad(subject, predicate, object)] });
      this.stopAdding();
    }
  }

  private row(q: Quad, subject: Subject, store: RdfStore): Row {
    const info = PREDICATES[q.predicate.value];
    const term = show(q.predicate, this.prefixes());
    const base = {
      quad: q,
      name: info?.name ?? term,
      term,
      value: q.object.value,
      secondary: '',
      options: [] as Option[],
      nested: null as Nested | null,
      how: null as PropertyRow | null,
      covered: false,
    };
    if (q.object.termType === 'BlankNode') {
      return { ...base, control: 'nested', nested: describeNested(store, q.object, subject, this.naming()) };
    }
    if (q.predicate.value === RDF.type) {
      return { ...base, control: 'fixed', value: nameOf(q.object, this.naming()), secondary: show(q.object, this.prefixes()) };
    }
    if (q.object.termType === 'Literal') {
      const datatype = q.object.datatype.value;
      return { ...base, control: datatype === XSD.boolean ? 'boolean' : NUMERIC.test(datatype) ? 'number' : 'text' };
    }
    const options = this.options(info?.value ?? 'thing', subject);
    if (!options.some((o) => o.value === q.object.value)) {
      options.unshift({ value: q.object.value, label: referenceName(q.object, this.naming()) });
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
      .map((s) => ({ value: s.term.value, label: referenceName(s.term, this.naming()) }));
  }
}
