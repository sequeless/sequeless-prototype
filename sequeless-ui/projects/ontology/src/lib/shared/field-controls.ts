/**
 * The controls the type editor and the Turtle statements editor share, so a setting has one implementation and one
 * wording wherever it is shown:
 *  - SqHowMany: the "How many values" control (cardinality of a field on a type);
 *  - SqFieldSettings: everything the type editor offers for one field;
 *  - SqCardPreview: the sample card of a type.
 * They hold no ontology state: they read a row from `typeEditing` (hints.ts) and write through it, so every editor
 * changes the same OntologySession by the same path.
 */
import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { SqField } from '@sequeless/ui-kit';

import { ControlRegistry } from '../issues/control-registry';
import { CARDINALITY_PRESETS, DATATYPE_HELP, FLAGS, HINTS } from './hints';
import type { CardPreview, PropertyRow, typeEditing } from './hints';

export type TypeEditing = ReturnType<typeof typeEditing>;

/** The cardinality of one field on one type: the presets, a custom range, and the list warning. */
@Component({
  selector: 'sq-how-many',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqField],
  template: `
    @let r = row();
    <sq-field
      [label]="hints['cardinality'].title"
      [note]="'(cardinality, now ' + r.range + ')'"
      [hint]="compact() ? '' : explanation"
    >
      @if (r.functional) {
        <small>One value at most: this field is declared single-valued on the field itself (<code class="sq-code">owl:FunctionalProperty</code>), which the type cannot widen. Whether it is required can still be set.</small>
      }
      <select data-cardinality (change)="pick($any($event.target).value)">
        @for (p of presets; track p.key) {
          <option [value]="p.key" [selected]="choice() === p.key" [disabled]="r.functional && p.max !== 1">{{ p.label }}</option>
        }
        <option value="custom" [selected]="choice() === 'custom'">Custom…</option>
      </select>
      @if (r.cardinality.max !== 1) {
        <small class="warn">Right now this field is a list: it cannot be filtered, sorted or used as a facet.</small>
      }
    </sq-field>
    @if (choice() === 'custom') {
      <sq-field [group]="true" label="Minimum and maximum" [error]="problem() ?? ''">
        <div class="range">
          <sq-field label="Minimum">
            <input #min type="number" inputmode="numeric" min="0" data-min [value]="r.cardinality.min" (change)="custom(min.value, max.value)" />
          </sq-field>
          <sq-field label="Maximum" note="(empty: no limit)">
            <input #max type="number" inputmode="numeric" min="1" data-max [value]="r.cardinality.max ?? ''" (change)="custom(min.value, max.value)" />
          </sq-field>
        </div>
      </sq-field>
    }
  `,
  styles: `
    :host { display: block; }
    .warn { color: var(--sq-warning); }
    .range { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; align-items: end; }
    @media (min-width: 901px) {
      :host > sq-field { max-width: 520px; }
    }
  `,
})
export class SqHowMany {
  /** The field as it applies on the type being edited. */
  readonly row = input.required<PropertyRow>();
  /** Writes the cardinality for that type and field: `typeEditing().setCardinality`. */
  readonly edit = input.required<TypeEditing>();
  /** Leaves out the general explanation, where the surrounding page already gives it. */
  readonly compact = input(false);

  protected readonly hints = HINTS;
  protected readonly presets = CARDINALITY_PRESETS;
  protected readonly explanation = `${HINTS['cardinality'].what} ${HINTS['cardinality'].effect}`;
  /** On Custom although the range may match one of the common cases. */
  private readonly customised = signal(false);
  protected readonly problem = signal<string | null>(null);

  protected readonly choice = computed(() => {
    const c = this.row().cardinality;
    const preset = CARDINALITY_PRESETS.find((p) => p.min === c.min && p.max === c.max);
    return preset && !this.customised() ? preset.key : 'custom';
  });

  protected pick(key: string): void {
    const preset = CARDINALITY_PRESETS.find((p) => p.key === key);
    this.problem.set(null);
    this.customised.set(!preset);
    if (preset) {
      this.edit().setCardinality(this.row(), { min: preset.min, max: preset.max });
    }
  }

  protected custom(minText: string, maxText: string): void {
    const min = minText.trim() === '' ? 0 : Number(minText);
    const max = maxText.trim() === '' ? null : Number(maxText);
    const whole = (n: number) => Number.isInteger(n) && n >= 0;
    const text = !whole(min) || (max !== null && !whole(max))
      ? 'Minimum and maximum must be whole numbers, 0 or more.'
      : max !== null && max < Math.max(min, 1)
        ? `The maximum must be at least ${Math.max(min, 1)}: the minimum, and at least one value.`
        : this.row().functional && max !== 1
          ? 'This field is single-valued by its own declaration, so the maximum stays 1.'
          : null;
    this.problem.set(text);
    if (!text) {
      this.edit().setCardinality(this.row(), { min, max });
    }
  }
}

/**
 * Everything the type editor offers for one field. The label is a FormControl registered with the ControlRegistry
 * under the field's IRI (when a registry is provided), so a server error for that IRI shows on the label.
 */
@Component({
  selector: 'sq-field-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, SqField, SqHowMany],
  template: `
    @let r = row();
    @let e = edit();
    <sq-field label="Label" [hint]="hints['label'].what" [control]="labelControl">
      <input data-label [formControl]="labelControl" (change)="e.relabel(r.view.iri, labelControl.value)" />
    </sq-field>
    <p class="sq-hint facts">
      @if (r.view.kind === 'attribute') {
        Datatype <code class="sq-code">{{ r.view.datatype }}</code> — {{ datatypes[r.view.datatype] }}
      } @else {
        Links to <code class="sq-code">{{ e.localName(r.view.targetTypeIri) }}</code>.
      }
      <em>Fixed after creation: changing it would invalidate stored values.</em>
    </p>

    <sq-how-many class="gap" [row]="r" [edit]="e" />

    @if (position()) {
      <sq-field class="gap" [group]="true" [label]="hints['order'].title" [note]="positionNote()" [hint]="hints['order'].what + ' ' + hints['order'].effect">
        <div class="sq-actions">
          <button type="button" class="sq-btn" data-move="up" [disabled]="place().index <= 0" (click)="e.move(r, -1)">↑ Earlier</button>
          <button type="button" class="sq-btn" data-move="down" [disabled]="place().index < 0 || place().index >= place().count - 1" (click)="e.move(r, 1)">↓ Later</button>
        </div>
      </sq-field>
    }

    @if (r.view.kind === 'attribute') {
      <label class="sq-check toggle">
        <input type="checkbox" data-name [checked]="r.displayLabel" (change)="e.setDisplayLabel(r, $any($event.target).checked)" />
        <span><b>{{ hints['displayLabel'].title }}</b> {{ hints['displayLabel'].what }} {{ hints['displayLabel'].effect }}</span>
      </label>
    }
    @for (flag of flags; track flag) {
      <label class="sq-check toggle">
        <input type="checkbox" [attr.data-flag]="flag" [checked]="r.view[flag]" [disabled]="flag === 'readOnly' && r.view.derivation !== null" (change)="e.setFlag(r, flag, $any($event.target).checked)" />
        <span>
          <b>{{ hints[flag].title }}</b> {{ hints[flag].what }} {{ hints[flag].effect }}
          @if (flag === 'facet' && r.cardinality.max !== 1) {
            <i>Has no effect while the field is a list.</i>
          }
        </span>
      </label>
    }
    <aside>
      <h5 class="sq-label">What people will see</h5>
      <ul>
        @for (line of r.consequences; track line) {
          <li>{{ line }}</li>
        }
      </ul>
    </aside>
  `,
  styles: `
    :host { display: block; }
    .gap { margin-bottom: 12px; }
    .facts { margin-bottom: 12px; }
    .facts em { display: block; font-style: normal; }
    i { display: block; font-style: normal; color: var(--sq-danger); }
    .toggle { padding: 8px 0; border-top: 1px solid var(--sq-line); }
    aside { margin-top: 12px; padding: 12px; border-radius: var(--sq-radius-md); background: var(--sq-paper-100); font-size: var(--sq-text-sm); line-height: 1.5; color: var(--sq-ink-700); }
    aside h5 { margin: 0 0 4px; }
    ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 4px; }
    @media (min-width: 901px) {
      sq-field { max-width: 520px; }
    }
  `,
})
export class SqFieldSettings {
  readonly row = input.required<PropertyRow>();
  /** The editing of the type the field is declared on. */
  readonly edit = input.required<TypeEditing>();
  /** Shows the position with earlier / later buttons, where the page has no list to reorder in. */
  readonly position = input(false);

  protected readonly hints = HINTS;
  protected readonly datatypes = DATATYPE_HELP;
  protected readonly flags = FLAGS;
  protected readonly labelControl = new FormControl('', { nonNullable: true });
  private readonly registry = inject(ControlRegistry, { optional: true });
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly place = computed(() => {
    const rows = this.edit().rows();
    return { index: rows.findIndex((r) => r.view.iri === this.row().view.iri), count: rows.length };
  });
  protected readonly positionNote = computed(
    () => `(now ${this.row().view.order ?? 'not set'}, ${this.place().index + 1} of ${this.place().count} on this type)`,
  );

  constructor() {
    // The label shows the field's current label; a new row after an edit, or another field, resets it. The value is
    // only written when it differs, so a server error on the label is kept while the label stays the same.
    effect(() => {
      const label = this.row().view.label ?? '';
      if (this.labelControl.value !== label) {
        this.labelControl.setValue(label);
      }
    });
    // A server error for this field's IRI is routed to the label control (see the ImportFlow). The element is the
    // nearest <details> so that reveal() scrolls to a visible summary when the field is folded.
    effect((onCleanup) => {
      const registry = this.registry;
      if (!registry) {
        return;
      }
      const control = this.labelControl;
      registry.register(this.row().view.iri, control, this.host.closest('details') ?? this.host);
      onCleanup(() => registry.unregister(control));
    });
  }
}

/** The sample card of a type, the way the browse page draws one, with what the settings do to it in words. */
@Component({
  selector: 'sq-card-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let c = card();
    <div class="sq-card card" data-preview>
      <strong>{{ c.title?.sample ?? 'No visible field' }}</strong>
      <dl class="sq-kv">
        @for (line of c.lines; track line.iri) {
          <div><dt>{{ line.label }}</dt><dd>{{ line.sample }}</dd></div>
        }
      </dl>
    </div>
    <p class="sq-hint facts">
      @if (c.title; as t) {
        The heading is <b>{{ t.label }}</b>, the first visible field; the others follow in field order. Values are examples.
      }
      @if (c.hidden.length) {
        Hidden, so not on the card: {{ c.hidden.join(', ') }}.
      }
      @if (c.nameField) {
        Where another object links to one of these, it is shown by its <b>{{ c.nameField }}</b>.
      } @else {
        No field is marked as the object’s name, so links to one of these show an internal id.
      }
      @if (c.nameClash) {
        <i>More than one field is marked as the name; the first in field order wins.</i>
      }
    </p>
  `,
  styles: `
    :host { display: block; }
    .card { margin: 0 16px; }
    .card dl { margin-top: 8px; }
    .facts { margin: 12px 16px 0; }
    .facts i { display: block; font-style: normal; color: var(--sq-danger); }
  `,
})
export class SqCardPreview {
  readonly card = input.required<CardPreview>();
}
