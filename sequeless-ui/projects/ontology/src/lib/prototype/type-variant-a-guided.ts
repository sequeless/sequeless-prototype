/**
 * PROTOTYPE, throwaway. Type editor variant A, "Inline guidance": every control carries its own hint, and each
 * field reads back as a plain sentence with the consequences of its current settings. Cardinality is one
 * "How many values" control, fields are reordered with arrows, and a sample card shows the effect of both;
 * inherited fields are listed read-only, because they are on the card too.
 */
import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';

import { SqImportBar } from '../import-result/import-bar';
import { ProtoCardPreview, ProtoFieldSettings } from './field-controls';
import { HINTS, typeEditing } from './hints';

@Component({
  selector: 'sq-proto-type-a',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqImportBar, RouterLink, ProtoFieldSettings, ProtoCardPreview],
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
          <em>The name, abstract flag and super-types are not on this page: change them as statements.</em>
        </p>
        <a class="jump" data-statements [routerLink]="['/ontology/raw']" [queryParams]="{ variant: 'B', thing: c.iri }">See all statements about {{ c.label ?? edit.localName(c.iri) }} ›</a>
      </section>

      <div class="columns">
        <details class="preview" open>
          <summary>Card preview <small>how one {{ c.label ?? edit.localName(c.iri) }} looks in a list of cards</small></summary>
          @if (edit.card(); as card) {
            <sq-proto-card-preview [card]="card" />
          }
        </details>

        <div class="lists">
          <section>
            <h3>Fields <small>({{ edit.rows().length }} declared on this type)</small></h3>
            <p class="facts"><b>{{ hints['order'].title }}.</b> Use ↑ and ↓ to move a field. {{ hints['order'].what }} {{ hints['order'].effect }}</p>
            @for (row of edit.rows(); track row.view.iri; let i = $index; let last = $last) {
              <details class="prop" [attr.data-prop]="row.name" [attr.open]="row.view.iri === focus() || row.name === focus() ? '' : null">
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
                  <sq-proto-field-settings [row]="row" [edit]="edit" />
                  <a class="jump" data-statements [routerLink]="['/ontology/raw']" [queryParams]="{ variant: 'B', thing: row.view.iri }">See all statements about {{ row.view.label ?? row.name }} ›</a>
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
                    <a class="jump" [routerLink]="['/ontology/raw']" [queryParams]="{ variant: 'B', thing: row.view.iri }">See all statements ›</a>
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

    .prop { border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); margin-bottom: 8px; background: var(--sq-paper-0); }
    .prop[open] { border-color: var(--sq-brand-600); }
    .prop > summary { display: grid; grid-template-columns: minmax(0, 1fr) 36px 36px; gap: 8px; align-items: center; padding: 8px 8px 8px 12px; cursor: pointer; list-style: none; }
    .prop > summary::-webkit-details-marker { display: none; }
    .who { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; }
    .sentence { flex-basis: 100%; color: var(--sq-ink-500); font-size: 12px; }
    .move { width: 36px; height: 36px; padding: 0; border: 1px solid var(--sq-ink-300); border-radius: var(--sq-radius-sm); background: var(--sq-paper-0); color: var(--sq-brand-700); font-size: 16px; cursor: pointer; }
    .move:disabled { color: var(--sq-ink-300); border-color: var(--sq-line); cursor: default; }
    .body { padding: 4px 12px 12px; }
    .jump { display: inline-block; margin-top: 12px; font-size: 13px; font-weight: 500; color: var(--sq-brand-700); text-decoration: none; }
    .inherited .jump { margin: 0; flex-basis: 100%; font-size: 12px; }
    section > .jump { margin: 0; }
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
  /** `?field=` opens that field: the statements editor links here with it. */
  protected readonly focus = toSignal(inject(ActivatedRoute).queryParamMap.pipe(map((p) => p.get('field') ?? '')), { initialValue: '' });

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef);
    afterNextRender(() => setTimeout(() => host.nativeElement.querySelector('details.prop[open]')?.scrollIntoView({ block: 'start' }), 300));
  }
}
