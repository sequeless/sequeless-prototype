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

import { SqChangeCard } from './change-card';
import { ProtoCardPreview, ProtoFieldSettings } from './field-controls';
import { HINTS, typeEditing } from './hints';

@Component({
  selector: 'sq-proto-type-a',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqChangeCard, RouterLink, ProtoFieldSettings, ProtoCardPreview],
  template: `
    <sq-change-card />

    @if (edit.cls(); as c) {
      <section>
        <h2 class="sq-h2">Type</h2>
        <label class="sq-field">
          <span>Label</span>
          <input [value]="c.label ?? ''" (change)="edit.relabel(c.iri, $any($event.target).value)" />
          <small>{{ hints['typeLabel'].what }} {{ hints['typeLabel'].effect }}</small>
        </label>
        <p class="sq-hint facts">
          API name <code class="sq-code">{{ edit.localName(c.iri) }}</code> · IRI <code class="sq-code">{{ c.iri }}</code> ·
          {{ c.abstract ? 'Abstract: no objects of this type can be created, only of its sub-types.' : 'Concrete: objects can be created.' }}
          <em>The name, abstract flag and super-types are not on this page: change them as statements.</em>
        </p>
        <a class="sq-link" data-statements [routerLink]="['/ontology/raw']" [queryParams]="{ thing: c.iri }">See all statements about {{ c.label ?? edit.localName(c.iri) }} ›</a>
      </section>

      <div class="columns">
        <details class="sq-card sq-more preview" open>
          <summary>Card preview <small>how one {{ c.label ?? edit.localName(c.iri) }} looks in a list of cards</small></summary>
          @if (edit.card(); as card) {
            <sq-proto-card-preview [card]="card" />
          }
        </details>

        <div class="lists">
          <section>
            <h2 class="sq-h2">Fields <small>{{ edit.rows().length }} declared on this type</small></h2>
            <p class="sq-hint facts"><b>{{ hints['order'].title }}.</b> Use ↑ and ↓ to move a field. {{ hints['order'].what }} {{ hints['order'].effect }}</p>
            @for (row of edit.rows(); track row.view.iri; let i = $index; let last = $last) {
              <details class="prop" [attr.data-prop]="row.name" [attr.open]="row.view.iri === focus() || row.name === focus() ? '' : null">
                <summary>
                  <span class="who">
                    <strong>{{ row.view.label ?? row.name }}</strong>
                    <code class="sq-code bare">{{ row.name }}</code>
                    <span class="sentence">{{ row.sentence }} · position {{ row.view.order ?? 'not set' }}{{ row.displayLabel ? ' · names the object' : '' }}</span>
                  </span>
                  <button type="button" class="sq-btn icon" data-move="up" [disabled]="i === 0" [attr.aria-label]="'Move ' + (row.view.label ?? row.name) + ' up'" (click)="$event.preventDefault(); edit.move(row, -1)">↑</button>
                  <button type="button" class="sq-btn icon" data-move="down" [disabled]="last" [attr.aria-label]="'Move ' + (row.view.label ?? row.name) + ' down'" (click)="$event.preventDefault(); edit.move(row, 1)">↓</button>
                </summary>
                <div class="body">
                  <sq-proto-field-settings [row]="row" [edit]="edit" />
                  <a class="sq-link jump" data-statements [routerLink]="['/ontology/raw']" [queryParams]="{ thing: row.view.iri }">See all statements about {{ row.view.label ?? row.name }} ›</a>
                </div>
              </details>
            }
          </section>

          @for (group of edit.inherited(); track group.type.iri) {
            <section class="inherited">
              <h2 class="sq-h2">From {{ group.label }} <small>{{ group.rows.length }} inherited, read-only here</small></h2>
              <p class="sq-hint facts">
                Every {{ c.label ?? edit.localName(c.iri) }} also has these fields, because it is a kind of {{ group.label }}. They are on the card above at their own positions.
                <a class="sq-link" [routerLink]="['/ontology', group.name]">Edit them on {{ group.label }}</a>
              </p>
              <ul>
                @for (row of group.rows; track row.view.iri) {
                  <li>
                    <strong>{{ row.view.label ?? row.name }}</strong>
                    <code class="sq-code bare">{{ row.name }}</code>
                    <span class="sentence">{{ row.sentence }} · position {{ row.view.order ?? 'not set' }}{{ row.view.hidden ? ' · hidden' : '' }}{{ row.displayLabel ? ' · names the object' : '' }}</span>
                    <a class="sq-link" [routerLink]="['/ontology/raw']" [queryParams]="{ thing: row.view.iri }">See all statements ›</a>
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
    /* Phone first; the wide layout is added at 901px. The look of the parts is the shared component set. */
    :host { display: block; max-width: 1180px; }
    section { margin-bottom: 24px; }
    section > .sq-h2:first-child { margin-top: 0; }
    .sq-field { margin-bottom: 12px; }
    .facts { margin-bottom: 12px; }
    .facts em { display: block; font-style: normal; }
    .columns { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
    .preview sq-proto-card-preview { display: block; margin: 0 -16px; }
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
      .sq-field { max-width: 520px; }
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
