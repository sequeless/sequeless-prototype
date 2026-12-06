/**
 * PROTOTYPE, throwaway. Type editor variant A, "Inline guidance": every control carries its own hint, and each
 * field reads back as a plain sentence with the consequences of its current settings. Cardinality is one
 * "How many values" control, fields are reordered with arrows, and a sample card shows the effect of both;
 * inherited fields are listed read-only, because they are on the card too.
 */
import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SqImportBar } from '../import-result/import-bar';
import { CARDINALITY_PRESETS, DATATYPE_HELP, FLAGS, HINTS, typeEditing } from './hints';
import type { PropertyRow } from './hints';

@Component({
  selector: 'sq-proto-type-a',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqImportBar, RouterLink],
  template: `
    <div class="notice">
      <strong>{{ edit.session.dirty() ? 'You have changes that are not imported yet.' : 'No pending changes.' }}</strong>
      {{ hints['import'].what }} {{ hints['import'].effect }}
      <sq-import-bar />
    </div>

    @if (edit.cls(); as c) {
      <section>
        <h3>Type</h3>
        <label class="field">
          <span>Label</span>
          <input [value]="c.label ?? ''" (change)="edit.relabel(c.iri, $any($event.target).value)" />
          <small>{{ hints['typeLabel'].what }} {{ hints['typeLabel'].effect }}</small>
        </label>
        <p class="facts">
          API name <code>{{ edit.localName(c.iri) }}</code> · IRI <code>{{ c.iri }}</code> ·
          {{ c.abstract ? 'Abstract: no objects of this type can be created, only of its sub-types.' : 'Concrete: objects can be created.' }}
          <em>The name, abstract flag and super-types can only be changed in the Turtle tab today.</em>
        </p>
      </section>

      <div class="columns">
        <details class="preview" open>
          <summary>Card preview <small>how one {{ c.label ?? edit.localName(c.iri) }} looks in a list of cards</small></summary>
          @if (edit.card(); as card) {
            <div class="card" data-preview>
              <strong>{{ card.title?.sample ?? 'No visible field' }}</strong>
              <dl>
                @for (line of card.lines; track line.iri) {
                  <div><dt>{{ line.label }}</dt><dd>{{ line.sample }}</dd></div>
                }
              </dl>
            </div>
            <p class="facts">
              @if (card.title; as t) {
                The heading is <b>{{ t.label }}</b>, the first visible field; the others follow in field order. Values are examples.
              }
              @if (card.hidden.length) {
                Hidden, so not on the card: {{ card.hidden.join(', ') }}.
              }
              @if (card.nameField) {
                Where another object links to one of these, it is shown by its <b>{{ card.nameField }}</b>.
              } @else {
                No field is marked as the object’s name, so links to one of these show an internal id.
              }
              @if (card.nameClash) {
                <i>More than one field is marked as the name; the first in field order wins.</i>
              }
            </p>
          }
        </details>

        <div class="lists">
          <section>
            <h3>Fields <small>({{ edit.rows().length }} declared on this type)</small></h3>
            <p class="facts"><b>{{ hints['order'].title }}.</b> Use ↑ and ↓ to move a field. {{ hints['order'].what }} {{ hints['order'].effect }}</p>
            @for (row of edit.rows(); track row.view.iri; let i = $index; let last = $last) {
              <details class="prop" [attr.data-prop]="row.name">
                <summary>
                  <span class="who">
                    <strong>{{ row.view.label ?? row.name }}</strong>
                    <code>{{ row.name }}</code>
                    <span class="sentence">{{ row.sentence }} · position {{ row.view.order ?? 'not set' }}{{ row.displayLabel ? ' · names the object' : '' }}</span>
                  </span>
                  <button type="button" class="move" data-move="up" [disabled]="i === 0" [attr.aria-label]="'Move ' + (row.view.label ?? row.name) + ' up'" (click)="$event.preventDefault(); edit.move(row, -1)">↑</button>
                  <button type="button" class="move" data-move="down" [disabled]="last" [attr.aria-label]="'Move ' + (row.view.label ?? row.name) + ' down'" (click)="$event.preventDefault(); edit.move(row, 1)">↓</button>
                </summary>
                <div class="body">
                  <label class="field">
                    <span>Label</span>
                    <input [value]="row.view.label ?? ''" (change)="edit.relabel(row.view.iri, $any($event.target).value)" />
                    <small>{{ hints['label'].what }}</small>
                  </label>
                  <p class="facts">
                    @if (row.view.kind === 'attribute') {
                      Datatype <code>{{ row.view.datatype }}</code> — {{ datatypes[row.view.datatype] }}
                    } @else {
                      Links to <code>{{ edit.localName(row.view.targetTypeIri) }}</code>.
                    }
                    <em>Fixed after creation: changing it would invalidate stored values.</em>
                  </p>

                  <div class="field">
                    <span>{{ hints['cardinality'].title }} <small>(cardinality, now {{ row.range }})</small></span>
                    @if (row.functional) {
                      <small>One value at most: this field is declared single-valued on the field itself (<code>owl:FunctionalProperty</code>), which the type cannot widen. Whether it is required can still be set.</small>
                    }
                    <select data-cardinality [attr.aria-label]="hints['cardinality'].title" (change)="pick(row, $any($event.target).value)">
                      @for (p of presets; track p.key) {
                        <option [value]="p.key" [selected]="choice(row) === p.key" [disabled]="row.functional && p.max !== 1">{{ p.label }}</option>
                      }
                      <option value="custom" [selected]="choice(row) === 'custom'">Custom…</option>
                    </select>
                    @if (choice(row) === 'custom') {
                      <div class="range">
                        <label>
                          <span>Minimum</span>
                          <input #min type="number" inputmode="numeric" min="0" data-min [value]="row.cardinality.min" (change)="custom(row, min.value, max.value)" />
                        </label>
                        <label>
                          <span>Maximum <small>(empty: no limit)</small></span>
                          <input #max type="number" inputmode="numeric" min="1" data-max [value]="row.cardinality.max ?? ''" (change)="custom(row, min.value, max.value)" />
                        </label>
                      </div>
                      @if (problem()?.iri === row.view.iri) {
                        <i role="alert">{{ problem()?.text }}</i>
                      }
                    }
                    <small>{{ hints['cardinality'].what }} {{ hints['cardinality'].effect }}</small>
                    @if (row.cardinality.max !== 1) {
                      <small class="warn">Right now this field is a list: it cannot be filtered, sorted or used as a facet.</small>
                    }
                  </div>

                  @if (row.view.kind === 'attribute') {
                    <label class="toggle">
                      <input type="checkbox" data-name [checked]="row.displayLabel" (change)="edit.setDisplayLabel(row, $any($event.target).checked)" />
                      <span><b>{{ hints['displayLabel'].title }}</b> {{ hints['displayLabel'].what }} {{ hints['displayLabel'].effect }}</span>
                    </label>
                  }
                  @for (flag of flags; track flag) {
                    <label class="toggle">
                      <input type="checkbox" [attr.data-flag]="flag" [checked]="row.view[flag]" [disabled]="flag === 'readOnly' && row.view.derivation !== null" (change)="edit.setFlag(row, flag, $any($event.target).checked)" />
                      <span>
                        <b>{{ hints[flag].title }}</b> {{ hints[flag].what }} {{ hints[flag].effect }}
                        @if (flag === 'facet' && row.cardinality.max !== 1) {
                          <i>Has no effect while the field is a list.</i>
                        }
                      </span>
                    </label>
                  }
                  <aside>
                    <h5>What people will see</h5>
                    <ul>
                      @for (line of row.consequences; track line) {
                        <li>{{ line }}</li>
                      }
                    </ul>
                  </aside>
                </div>
              </details>
            }
          </section>

          @for (group of edit.inherited(); track group.type.iri) {
            <section class="inherited">
              <h3>From {{ group.label }} <small>({{ group.rows.length }} inherited, read-only here)</small></h3>
              <p class="facts">
                Every {{ c.label ?? edit.localName(c.iri) }} also has these fields, because it is a kind of {{ group.label }}. They are on the card above at their own positions.
                <a [routerLink]="['/ontology', group.name]" queryParamsHandling="preserve">Edit them on {{ group.label }}</a>
              </p>
              <ul>
                @for (row of group.rows; track row.view.iri) {
                  <li>
                    <strong>{{ row.view.label ?? row.name }}</strong>
                    <code>{{ row.name }}</code>
                    <span class="sentence">{{ row.sentence }} · position {{ row.view.order ?? 'not set' }}{{ row.view.hidden ? ' · hidden' : '' }}{{ row.displayLabel ? ' · names the object' : '' }}</span>
                  </li>
                }
              </ul>
            </section>
          }
        </div>
      </div>
    }
  `,
  styles: `
    :host { display: block; max-width: 1180px; }
    .notice { background: var(--sq-warning-container); border-radius: var(--sq-radius-md); padding: 12px 16px; margin-bottom: 16px; font-size: 13px; }
    .notice strong { display: block; }
    section { margin-bottom: 24px; }
    h3 { margin: 0 0 8px; }
    h3 small, summary small { font-weight: 400; font-size: 12px; color: var(--sq-ink-500); }
    .field { display: grid; gap: 4px; margin-bottom: 12px; }
    .field > span, .range span { font-size: 12px; font-weight: 600; }
    .field input, .field select { width: 100%; box-sizing: border-box; padding: 8px 12px; font-size: 14px; }
    small, .facts { color: var(--sq-ink-500); font-size: 12px; }
    .facts { margin: 0 0 12px; }
    .facts em, .facts i { display: block; }
    .facts b { color: var(--sq-ink-900); }
    i { color: var(--sq-danger); font-size: 12px; }
    .warn { color: var(--sq-warning); }
    code { background: var(--sq-paper-100); padding: 1px 4px; border-radius: 4px; font-size: 12px; overflow-wrap: anywhere; }

    .columns { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
    .preview { border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-50); }
    .preview > summary { padding: 12px 16px; font-weight: 600; cursor: pointer; }
    .preview > summary small { display: block; }
    .preview .facts { margin: 12px 16px; }
    .card { margin: 0 16px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); padding: 12px; background: var(--sq-paper-0); }
    dl { margin: 8px 0 0; display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; font-size: 13px; }
    dt { color: var(--sq-ink-500); font-size: 11px; }
    dd { margin: 0; overflow-wrap: anywhere; }

    .prop { border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); margin-bottom: 8px; background: var(--sq-paper-0); }
    .prop[open] { border-color: var(--sq-brand-600); }
    .prop > summary { display: grid; grid-template-columns: minmax(0, 1fr) 36px 36px; gap: 8px; align-items: center; padding: 8px 8px 8px 12px; cursor: pointer; list-style: none; }
    .prop > summary::-webkit-details-marker { display: none; }
    .who { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; }
    .sentence { flex-basis: 100%; color: var(--sq-ink-500); font-size: 12px; }
    .move { width: 36px; height: 36px; padding: 0; border: 1px solid var(--sq-ink-300); border-radius: var(--sq-radius-sm); background: var(--sq-paper-0); color: var(--sq-brand-700); font-size: 16px; cursor: pointer; }
    .move:disabled { color: var(--sq-ink-300); border-color: var(--sq-line); cursor: default; }
    .body { padding: 4px 12px 12px; }
    .range { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; align-items: end; }
    .range label { display: grid; gap: 4px; }
    .toggle { display: grid; grid-template-columns: 20px 1fr; gap: 8px; padding: 8px 0; font-size: 13px; border-top: 1px dashed var(--sq-line); }
    .toggle b { display: block; color: var(--sq-ink-900); }
    .toggle span { color: var(--sq-ink-500); }
    .toggle i { display: block; }
    aside { margin-top: 12px; background: var(--sq-paper-100); border-radius: var(--sq-radius-sm); padding: 12px; font-size: 12px; }
    aside h5 { margin: 0 0 8px; }
    ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 4px; }
    .inherited ul { gap: 0; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-50); }
    .inherited li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; padding: 8px 12px; }
    .inherited li + li { border-top: 1px solid var(--sq-line); }

    @media (min-width: 901px) {
      .columns { grid-template-columns: minmax(0, 1fr) 320px; gap: 24px; align-items: start; }
      .preview { order: 2; position: sticky; top: 16px; }
      .field { max-width: 520px; }
      .body { padding: 4px 16px 16px; }
    }
  `,
})
export class ProtoTypeA {
  readonly typeIri = input.required<string>();
  protected readonly edit = typeEditing(() => this.typeIri());
  protected readonly hints = HINTS;
  protected readonly datatypes = DATATYPE_HELP;
  protected readonly flags = FLAGS;
  protected readonly presets = CARDINALITY_PRESETS;
  /** Fields whose "How many values" is on Custom although their range may match one of the common cases. */
  private readonly customised = signal<ReadonlySet<string>>(new Set());
  protected readonly problem = signal<{ iri: string; text: string } | null>(null);

  protected choice(row: PropertyRow): string {
    const preset = CARDINALITY_PRESETS.find((p) => p.min === row.cardinality.min && p.max === row.cardinality.max);
    return preset && !this.customised().has(row.view.iri) ? preset.key : 'custom';
  }

  protected pick(row: PropertyRow, key: string): void {
    const preset = CARDINALITY_PRESETS.find((p) => p.key === key);
    const next = new Set(this.customised());
    if (preset) {
      next.delete(row.view.iri);
      this.edit.setCardinality(row, { min: preset.min, max: preset.max });
    } else {
      next.add(row.view.iri);
    }
    this.problem.set(null);
    this.customised.set(next);
  }

  protected custom(row: PropertyRow, minText: string, maxText: string): void {
    const min = minText.trim() === '' ? 0 : Number(minText);
    const max = maxText.trim() === '' ? null : Number(maxText);
    const whole = (n: number) => Number.isInteger(n) && n >= 0;
    const text = !whole(min) || (max !== null && !whole(max))
      ? 'Minimum and maximum must be whole numbers, 0 or more.'
      : max !== null && max < Math.max(min, 1)
        ? `The maximum must be at least ${Math.max(min, 1)}: the minimum, and at least one value.`
        : row.functional && max !== 1
          ? 'This field is single-valued by its own declaration, so the maximum stays 1.'
          : null;
    this.problem.set(text ? { iri: row.view.iri, text } : null);
    if (!text) {
      this.edit.setCardinality(row, { min, max });
    }
  }
}
