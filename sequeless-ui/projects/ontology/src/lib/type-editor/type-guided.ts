import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  addAttributeProperty,
  addRelationshipProperty,
  readClasses,
  readProperties,
  readStateMachine,
} from '@sequeless/rdf';
import type { AttributePropertySpec, RelationshipPropertySpec } from '@sequeless/rdf';
import { SqField } from '@sequeless/ui-kit';
import { firstValueFrom, map } from 'rxjs';

import { ControlRegistry } from '../issues/control-registry';
import { OntologySession } from '../session/ontology-session';
import { SqChangeCard } from '../shared/change-card';
import { SqCardPreview, SqFieldSettings } from '../shared/field-controls';
import { HINTS, typeEditing } from '../shared/hints';
import type { PropertyRow } from '../shared/hints';
import { openAddProperty } from './add-property-dialog';

/** Scrolls an element to the top of the view, where the browser supports it (jsdom does not). */
function scrollIntoView(element: Element | null): void {
  if (element && typeof element.scrollIntoView === 'function') {
    element.scrollIntoView({ block: 'start' });
  }
}

/**
 * The body of the type editor (variant A, inline guidance): the type's label, a card preview, its own fields
 * with their settings and order arrows, the fields it inherits (read-only, with a link to each super-type), the
 * lifecycle, and the ways to add a field. Every control carries its own sentence from `HINTS`. Types, rules and
 * new types are not edited here: they go through "Edit as Turtle".
 */
@Component({
  selector: 'sq-type-guided',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, SqField, SqCardPreview, SqFieldSettings, SqChangeCard],
  template: `
    <sq-change-card />

    @if (edit.cls(); as c) {
      <section>
        <h2 class="sq-h2">Type</h2>
        <div #labelField>
          <sq-field label="Label" [hint]="typeLabelHint" [control]="labelControl">
            <input [formControl]="labelControl" (change)="relabel(c.iri)" />
          </sq-field>
        </div>
        <p class="sq-hint facts">
          API name <code class="sq-code">{{ edit.localName(c.iri) }}</code> · IRI <code class="sq-code">{{ c.iri }}</code> ·
          {{ c.abstract ? 'Abstract: no objects of this type can be created, only of its sub-types.' : 'Concrete: objects can be created.' }}
          <em>The name, abstract flag and super-types are not on this page: change them as statements.</em>
        </p>
        <a class="sq-link" data-statements [routerLink]="['/ontology/raw']" [queryParams]="{ thing: c.iri }">
          See all statements about {{ c.label ?? edit.localName(c.iri) }} ›
        </a>
      </section>

      <div class="columns">
        <details class="sq-card sq-more preview" open>
          <summary>
            Card preview <small>how one {{ c.label ?? edit.localName(c.iri) }} looks in a list of cards</small>
          </summary>
          @if (edit.card(); as card) {
            <sq-card-preview [card]="card" />
          }
        </details>

        <div class="lists">
          <section>
            <h2 class="sq-h2">Fields <small>{{ edit.rows().length }} declared on this type</small></h2>
            <p class="sq-hint facts">
              <b>{{ hints['order'].title }}.</b> Use ↑ and ↓ to move a field. {{ hints['order'].what }} {{ hints['order'].effect }}
            </p>
            <div class="sq-actions">
              <button type="button" class="sq-btn" data-action="add-attribute" (click)="add('attribute')">Add attribute</button>
              <button type="button" class="sq-btn" data-action="add-relationship" (click)="add('relationship')">Add relationship</button>
            </div>
            <p class="sq-hint facts">
              To add a type or change a rule, use
              <a class="sq-link" data-action="edit-turtle" [routerLink]="['/ontology/raw']" [queryParams]="{ view: 'code' }">Edit as Turtle ›</a>
            </p>

            @for (row of edit.rows(); track row.view.iri; let i = $index; let last = $last) {
              <details class="prop" [attr.data-prop]="row.name" [attr.open]="isOpen(row) ? '' : null">
                <summary>
                  <span class="who">
                    <strong>{{ row.view.label ?? row.name }}</strong>
                    <code class="sq-code bare">{{ row.name }}</code>
                    <span class="sentence">
                      {{ row.sentence }} · position {{ row.view.order ?? 'not set' }}{{ row.displayLabel ? ' · names the object' : '' }}
                    </span>
                  </span>
                  <button
                    type="button"
                    class="sq-btn icon"
                    data-move="up"
                    [disabled]="i === 0"
                    [attr.aria-label]="'Move ' + (row.view.label ?? row.name) + ' up'"
                    (click)="$event.preventDefault(); edit.move(row, -1)"
                  >↑</button>
                  <button
                    type="button"
                    class="sq-btn icon"
                    data-move="down"
                    [disabled]="last"
                    [attr.aria-label]="'Move ' + (row.view.label ?? row.name) + ' down'"
                    (click)="$event.preventDefault(); edit.move(row, 1)"
                  >↓</button>
                </summary>
                <div class="body">
                  @if (row.view.derivation) {
                    <p class="sq-hint">
                      Computed by a rule (rollup or plugin). Rules are edited as Turtle.
                      <a class="sq-link" data-action="edit-derivation" [routerLink]="['/ontology/raw']" [queryParams]="{ view: 'code' }">Edit the rule as Turtle ›</a>
                    </p>
                  }
                  <sq-field-settings [row]="row" [edit]="edit" />
                  <a class="sq-link jump" data-statements [routerLink]="['/ontology/raw']" [queryParams]="{ thing: row.view.iri }">
                    See all statements about {{ row.view.label ?? row.name }} ›
                  </a>
                </div>
              </details>
            }
          </section>

          @for (group of edit.inherited(); track group.type.iri) {
            <section class="inherited">
              <h2 class="sq-h2">From {{ group.label }} <small>{{ group.rows.length }} inherited, read-only here</small></h2>
              <p class="sq-hint facts">
                Every {{ c.label ?? edit.localName(c.iri) }} also has these fields, because it is a kind of {{ group.label }}.
                They are on the card above at their own positions.
                <a class="sq-link" [routerLink]="['/ontology', group.name]">Edit them on {{ group.label }}</a>
              </p>
              <ul>
                @for (row of group.rows; track row.view.iri) {
                  <li>
                    <strong>{{ row.view.label ?? row.name }}</strong>
                    <code class="sq-code bare">{{ row.name }}</code>
                    <span class="sentence">
                      {{ row.sentence }} · position {{ row.view.order ?? 'not set' }}{{ row.view.hidden ? ' · hidden' : '' }}{{ row.displayLabel ? ' · names the object' : '' }}
                    </span>
                    <a class="sq-link" [routerLink]="['/ontology/raw']" [queryParams]="{ thing: row.view.iri }">See all statements ›</a>
                  </li>
                }
              </ul>
            </section>
          }

          <section class="lifecycle">
            <h2 class="sq-h2">Lifecycle</h2>
            @if (lifecycle(); as machine) {
              <p class="sq-hint facts">{{ machine.states.length }} states and {{ machine.transitions.length }} transitions.</p>
              <a class="sq-btn" data-action="open-lifecycle" [routerLink]="['/automation', name()]">
                Edit the lifecycle in the automation editor ›
              </a>
            } @else {
              <p class="sq-hint facts">This type has no state machine.</p>
              <a class="sq-link" [routerLink]="['/ontology/raw']" [queryParams]="{ view: 'code' }">Add one as Turtle ›</a>
            }
          </section>
        </div>
      </div>
    }
  `,
  styles: `
    /* Phone first; the wide layout is added at 901px. The look of the parts is the shared component set. */
    :host { display: block; max-width: 1180px; }
    section { margin-bottom: 24px; }
    section > .sq-h2:first-child { margin-top: 0; }
    sq-field { display: block; margin-bottom: 12px; }
    .facts { margin-bottom: 12px; }
    .facts em { display: block; font-style: normal; }
    .columns { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
    .preview { margin-bottom: 16px; }
    .preview sq-card-preview { display: block; margin: 0 -16px; }
    /* One field: a card that opens in place, with its move buttons always in reach. */
    .prop { border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); margin-bottom: 8px; background: var(--sq-paper-0); }
    .prop[open] { border-color: var(--sq-brand-600); }
    .prop > summary { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px; align-items: center; padding: 8px 8px 8px 16px; cursor: pointer; list-style: none; }
    .prop > summary::-webkit-details-marker { display: none; }
    .who { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; }
    .sentence { flex-basis: 100%; color: var(--sq-ink-500); font-size: var(--sq-text-sm); line-height: 1.5; }
    .body { padding: 4px 16px 16px; }
    .jump { display: inline-block; margin-top: 12px; }
    ul { margin: 0; padding: 0; list-style: none; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-50); }
    .inherited li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; padding: 8px 16px; }
    .inherited li + li { border-top: 1px solid var(--sq-line); }
    .inherited li .sq-link { flex-basis: 100%; }
    @media (min-width: 901px) {
      .columns { grid-template-columns: minmax(0, 1fr) 320px; gap: 24px; align-items: start; }
      .preview { order: 2; position: sticky; top: 16px; }
      sq-field { max-width: 520px; }
    }
  `,
})
export class SqTypeGuided {
  readonly typeIri = input.required<string>();

  protected readonly edit = typeEditing(() => this.typeIri());
  protected readonly hints = HINTS;
  protected readonly typeLabelHint = `${HINTS['typeLabel'].what} ${HINTS['typeLabel'].effect}`;
  protected readonly labelControl = new FormControl('', { nonNullable: true });

  private readonly session = inject(OntologySession);
  private readonly registry = inject(ControlRegistry);
  private readonly dialog = inject(MatDialog);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** The label's field: what `reveal` scrolls to for a server issue on the type. */
  private readonly labelField = viewChild<ElementRef<HTMLElement>>('labelField');

  /** `?field=` opens that field: the statements editor links here with its local name. */
  private readonly focus = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((p) => p.get('field') ?? '')),
    { initialValue: '' },
  );
  /** A field the page has just added, opened until the user closes it. */
  private readonly added = signal<string | null>(null);
  /** The subjects the server rejected the last import for: their fields open, so the message is in view. */
  private readonly rejected = computed(() => new Set(this.session.lastRejection().map((issue) => issue.subjectIri)));

  protected readonly name = computed(() => this.edit.localName(this.typeIri()));
  protected readonly lifecycle = computed(() => {
    this.session.revision();
    const store = this.session.store();
    return store ? readStateMachine(store, this.typeIri()) : null;
  });

  constructor() {
    // The label mirrors the store; an empty edit is reset to the stored label on change.
    effect(() => {
      const label = this.edit.cls()?.label ?? '';
      untracked(() => {
        if (this.labelControl.value !== label) {
          this.labelControl.setValue(label, { emitEvent: false });
        }
      });
    });
    // The label control is what a server issue on this type is shown at. It is registered with the label's field,
    // so a reveal scrolls to the label; until the field is rendered, the body stands in for it.
    effect((onCleanup) => {
      const control = this.labelControl;
      const element = this.labelField()?.nativeElement ?? this.host;
      this.registry.register(this.typeIri(), control, element);
      onCleanup(() => this.registry.unregister(control));
    });
    afterNextRender(() => setTimeout(() => scrollIntoView(this.host.querySelector('details.prop[open]')), 300));
  }

  protected isOpen(row: PropertyRow): boolean {
    return (
      row.view.iri === this.added() ||
      row.view.iri === this.focus() ||
      row.name === this.focus() ||
      this.rejected().has(row.view.iri)
    );
  }

  protected relabel(iri: string): void {
    const label = this.labelControl.value.trim();
    if (label) {
      this.edit.relabel(iri, label);
    } else {
      this.labelControl.setValue(this.edit.cls()?.label ?? '', { emitEvent: false });
    }
  }

  protected async add(kind: 'attribute' | 'relationship'): Promise<void> {
    const store = this.session.store();
    if (!store) {
      return;
    }
    const result = await firstValueFrom(
      openAddProperty(this.dialog, {
        kind,
        typeIri: this.typeIri(),
        targets: readClasses(store).map((c) => ({ iri: c.iri, label: c.label ?? c.iri })),
        existingIris: readProperties(store).map((p) => p.iri),
      }),
    );
    if (!result) {
      return;
    }
    this.session.apply(
      kind === 'attribute'
        ? addAttributeProperty(store, result as AttributePropertySpec)
        : addRelationshipProperty(store, result as RelationshipPropertySpec),
    );
    this.added.set(result.iri);
    setTimeout(() => scrollIntoView(this.host.querySelector(`details[data-prop="${this.edit.localName(result.iri)}"]`)), 300);
  }
}
