/**
 * PROTOTYPE, throwaway. The controls the type editor (variant A) and the statements editor (Turtle variant B)
 * share, so a setting has one implementation and one wording wherever it is shown:
 *  - ProtoHowMany: the "How many values" control (cardinality of a field on a type);
 *  - ProtoFieldSettings: everything the type editor offers for one field;
 *  - ProtoCardPreview: the sample card of a type.
 * They hold no ontology state: they read a row from `typeEditing` (hints.ts) and write through it, so both
 * editors change the same OntologySession by the same path.
 */
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { CARDINALITY_PRESETS, DATATYPE_HELP, FLAGS, HINTS } from './hints';
import type { CardPreview, PropertyRow, typeEditing } from './hints';

export type TypeEditing = ReturnType<typeof typeEditing>;

@Component({
  selector: 'sq-proto-how-many',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = row();
    <div class="field">
      <span>{{ hints['cardinality'].title }} <small>(cardinality, now {{ r.range }})</small></span>
      @if (r.functional) {
        <small>One value at most: this field is declared single-valued on the field itself (<code>owl:FunctionalProperty</code>), which the type cannot widen. Whether it is required can still be set.</small>
      }
      <select data-cardinality [attr.aria-label]="hints['cardinality'].title" (change)="pick($any($event.target).value)">
        @for (p of presets; track p.key) {
          <option [value]="p.key" [selected]="choice() === p.key" [disabled]="r.functional && p.max !== 1">{{ p.label }}</option>
        }
        <option value="custom" [selected]="choice() === 'custom'">Custom…</option>
      </select>
      @if (choice() === 'custom') {
        <div class="range">
          <label>
            <span>Minimum</span>
            <input #min type="number" inputmode="numeric" min="0" data-min [value]="r.cardinality.min" (change)="custom(min.value, max.value)" />
          </label>
          <label>
            <span>Maximum <small>(empty: no limit)</small></span>
            <input #max type="number" inputmode="numeric" min="1" data-max [value]="r.cardinality.max ?? ''" (change)="custom(min.value, max.value)" />
          </label>
        </div>
        @if (problem(); as text) {
          <i role="alert">{{ text }}</i>
        }
      }
      @if (!compact()) {
        <small>{{ hints['cardinality'].what }} {{ hints['cardinality'].effect }}</small>
      }
      @if (r.cardinality.max !== 1) {
        <small class="warn">Right now this field is a list: it cannot be filtered, sorted or used as a facet.</small>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .field { display: grid; gap: 4px; }
    .field > span, .range span { font-size: 12px; font-weight: 600; }
    select, input { width: 100%; box-sizing: border-box; padding: 8px 12px; font-size: 14px; }
    small { color: var(--sq-ink-500); font-size: 12px; font-weight: 400; }
    .warn { color: var(--sq-warning); }
    i { color: var(--sq-danger); font-size: 12px; }
    code { background: var(--sq-paper-100); padding: 1px 4px; border-radius: 4px; font-size: 12px; }
    .range { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; align-items: end; }
    .range label { display: grid; gap: 4px; }
    @media (min-width: 901px) {
      .field { max-width: 520px; }
    }
  `,
})
export class ProtoHowMany {
  /** The field as it applies on the type being edited. */
  readonly row = input.required<PropertyRow>();
  /** Writes the cardinality for that type and field: `typeEditing().setCardinality`. */
  readonly edit = input.required<TypeEditing>();
  /** Leaves out the general explanation, where the surrounding page already gives it. */
  readonly compact = input(false);

  protected readonly hints = HINTS;
  protected readonly presets = CARDINALITY_PRESETS;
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

@Component({
  selector: 'sq-proto-field-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProtoHowMany],
  template: `
    @let r = row();
    @let e = edit();
    <label class="field">
      <span>Label</span>
      <input data-label [value]="r.view.label ?? ''" (change)="e.relabel(r.view.iri, $any($event.target).value)" />
      <small>{{ hints['label'].what }}</small>
    </label>
    <p class="facts">
      @if (r.view.kind === 'attribute') {
        Datatype <code>{{ r.view.datatype }}</code> — {{ datatypes[r.view.datatype] }}
      } @else {
        Links to <code>{{ e.localName(r.view.targetTypeIri) }}</code>.
      }
      <em>Fixed after creation: changing it would invalidate stored values.</em>
    </p>

    <sq-proto-how-many class="gap" [row]="r" [edit]="e" />

    @if (position()) {
      <div class="field gap">
        <span>{{ hints['order'].title }} <small>(now {{ r.view.order ?? 'not set' }}, {{ place().index + 1 }} of {{ place().count }} on this type)</small></span>
        <div class="moves">
          <button type="button" data-move="up" [disabled]="place().index <= 0" (click)="e.move(r, -1)">↑ Earlier</button>
          <button type="button" data-move="down" [disabled]="place().index < 0 || place().index >= place().count - 1" (click)="e.move(r, 1)">↓ Later</button>
        </div>
        <small>{{ hints['order'].what }} {{ hints['order'].effect }}</small>
      </div>
    }

    @if (r.view.kind === 'attribute') {
      <label class="toggle">
        <input type="checkbox" data-name [checked]="r.displayLabel" (change)="e.setDisplayLabel(r, $any($event.target).checked)" />
        <span><b>{{ hints['displayLabel'].title }}</b> {{ hints['displayLabel'].what }} {{ hints['displayLabel'].effect }}</span>
      </label>
    }
    @for (flag of flags; track flag) {
      <label class="toggle">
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
      <h5>What people will see</h5>
      <ul>
        @for (line of r.consequences; track line) {
          <li>{{ line }}</li>
        }
      </ul>
    </aside>
  `,
  styles: `
    :host { display: block; }
    .field { display: grid; gap: 4px; margin-bottom: 12px; }
    .field > span { font-size: 12px; font-weight: 600; }
    .field input { width: 100%; box-sizing: border-box; padding: 8px 12px; font-size: 14px; }
    .gap { margin-bottom: 12px; }
    small, .facts { color: var(--sq-ink-500); font-size: 12px; font-weight: 400; }
    .facts { margin: 0 0 12px; }
    .facts em { display: block; }
    i { display: block; color: var(--sq-danger); font-size: 12px; }
    code { background: var(--sq-paper-100); padding: 1px 4px; border-radius: 4px; font-size: 12px; overflow-wrap: anywhere; }
    .moves { display: flex; gap: 8px; }
    .moves button { min-height: 36px; padding: 0 12px; border: 1px solid var(--sq-ink-300); border-radius: var(--sq-radius-sm); background: var(--sq-paper-0); color: var(--sq-brand-700); font: inherit; font-size: 13px; cursor: pointer; }
    .moves button:disabled { color: var(--sq-ink-300); border-color: var(--sq-line); cursor: default; }
    .toggle { display: grid; grid-template-columns: 20px 1fr; gap: 8px; padding: 8px 0; font-size: 13px; border-top: 1px dashed var(--sq-line); }
    .toggle b { display: block; color: var(--sq-ink-900); }
    .toggle span { color: var(--sq-ink-500); }
    aside { margin-top: 12px; background: var(--sq-paper-100); border-radius: var(--sq-radius-sm); padding: 12px; font-size: 12px; }
    aside h5 { margin: 0 0 8px; }
    ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 4px; }
    @media (min-width: 901px) {
      .field { max-width: 520px; }
    }
  `,
})
export class ProtoFieldSettings {
  readonly row = input.required<PropertyRow>();
  /** The editing of the type the field is declared on. */
  readonly edit = input.required<TypeEditing>();
  /** Shows the position with earlier / later buttons, where the page has no list to reorder in. */
  readonly position = input(false);

  protected readonly hints = HINTS;
  protected readonly datatypes = DATATYPE_HELP;
  protected readonly flags = FLAGS;
  protected readonly place = computed(() => {
    const rows = this.edit().rows();
    return { index: rows.findIndex((r) => r.view.iri === this.row().view.iri), count: rows.length };
  });
}

@Component({
  selector: 'sq-proto-card-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let c = card();
    <div class="card" data-preview>
      <strong>{{ c.title?.sample ?? 'No visible field' }}</strong>
      <dl>
        @for (line of c.lines; track line.iri) {
          <div><dt>{{ line.label }}</dt><dd>{{ line.sample }}</dd></div>
        }
      </dl>
    </div>
    <p class="facts">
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
    .card { margin: 0 16px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); padding: 12px; background: var(--sq-paper-0); }
    dl { margin: 8px 0 0; display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; font-size: 13px; }
    dt { color: var(--sq-ink-500); font-size: 11px; }
    dd { margin: 0; overflow-wrap: anywhere; }
    .facts { margin: 12px 16px; color: var(--sq-ink-500); font-size: 12px; }
    .facts b { color: var(--sq-ink-900); }
    .facts i { display: block; color: var(--sq-danger); }
  `,
})
export class ProtoCardPreview {
  readonly card = input.required<CardPreview>();
}
