/**
 * PROTOTYPE, throwaway. Variant E, "One bar": variant D with the controls folded into a single row.
 * The search box and the filter line sit side by side as one field ("find … where …"), and Filters, Sort,
 * Columns and the view switch are compact buttons at its end. Basic is no longer a mode: the Filters button
 * opens the same point-and-click controls in a panel, and whatever is picked there is written into the
 * filter line, so the two always agree. Results, tabs and paging are D's.
 */
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SqPrototypeCrumbs } from '@sequeless/ui-kit';

import { BROWSE_D_STYLES, ProtoBrowseD } from './variant-d-combined';

/** Shared with variant F, which keeps E's bar and changes the results. */
export const BROWSE_E_STYLES = `
    /* Phone first: the two halves of the field stack, the buttons share one row. */
    .onebar { position: relative; display: grid; gap: 8px; margin: 12px 0 8px; }
    .combo { display: grid; border: 2px solid var(--sq-brand-600); border-radius: var(--sq-radius-md); background: var(--sq-paper-0); overflow: hidden; }
    .combo.bad { border-color: var(--sq-danger); }
    .combo label { display: flex; align-items: center; gap: 8px; padding: 0 12px; min-width: 0; }
    .combo .cond { border-top: 1px solid var(--sq-line); }
    .combo span { font-weight: 600; font-size: 12px; color: var(--sq-brand-700); }
    .combo input { flex: 1; min-width: 0; border: 0 !important; box-shadow: none !important; background: transparent; padding: 10px 0; }
    .combo .cond input { font-family: var(--sq-font-mono); }
    /* On phones the popovers hang from the whole row, not from one narrow button, so none is cut off at the screen edge. */
    .acts { position: relative; display: flex; gap: 8px; align-items: center; }
    .acts .menu { position: static; flex: 1; }
    .acts .menu summary { text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .acts .seg button { padding: 7px 11px; font-size: 15px; }
    .pop { left: 0; right: auto; max-height: 60vh; overflow: auto; }
    .pop.rail { width: min(320px, 88vw); padding: 4px 12px; display: block; }
    .acts .menu:nth-of-type(n + 2) .pop { left: auto; right: 0; }
    .suggest { top: 100%; }
    .strip { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 16px; margin-bottom: 8px; }
    .strip .tabs { padding: 4px 0; flex: 1 1 100%; }
    .found { font-size: 14px; white-space: nowrap; }
    /* Pinned: sticks to the bottom of the scrolling mat-sidenav-content while the results pass under it, and
       comes to rest in its own place after the last row. Below the popovers (30) and the suggestions (25). */
    .pager { position: sticky; bottom: 0; z-index: 20; flex-wrap: nowrap; margin-top: 12px; padding: 8px 0; background: var(--sq-paper-50); border-top: 1px solid var(--sq-line); box-shadow: 0 -6px 12px -8px rgb(from var(--sq-ink-900) r g b / 0.25); }
    .pager .wide { display: none; }
    .pager select { margin-left: 0; }
    @media (min-width: 901px) {
      .onebar { grid-template-columns: minmax(0, 1fr) auto; align-items: stretch; }
      .combo { grid-template-columns: minmax(180px, 1fr) minmax(0, 2.4fr); }
      .combo .cond { border-top: 0; border-left: 1px solid var(--sq-line); }
      .acts .menu { position: relative; flex: none; }
      .acts .menu summary { padding: 10px 14px; }
      .acts .seg button { padding: 10px 12px; }
      .strip .tabs { flex: 1 1 auto; }
      .suggest { left: 0; right: auto; min-width: 440px; }
      .pager { padding: 10px 0; }
      .pager .wide { display: revert; }
      .pager select { margin-left: 6px; }
    }
`;

@Component({
  selector: 'sq-proto-browse-e',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SqPrototypeCrumbs],
  template: `
    <sq-proto-crumbs [crumbs]="crumbs()" />
    <header class="head">
      <h2>{{ store.type()?.label ?? store.typeName() }}</h2>
      <a class="new" [routerLink]="['/objects', store.typeName(), 'new']">+ New</a>
    </header>

    <div class="onebar">
      <div class="combo" [class.bad]="errors().length && !(focused() && completion().options.length)">
        <label class="find">
          <span>find</span>
          <input type="search" placeholder="any text" [value]="store.state().q ?? ''" (input)="search($any($event.target).value)" />
        </label>
        <label class="cond">
          <span>where</span>
          <input
            #box
            spellcheck="false"
            autocapitalize="off"
            autocomplete="off"
            placeholder="status is 'open' and priority >= 3"
            [value]="text()"
            (input)="typed(box.value)"
            (keydown)="key($event, box)"
            (focus)="focused.set(true)"
            (blur)="focused.set(false)"
          />
          @if (text()) {
            <button type="button" class="clear" aria-label="Clear the filter" (click)="typed(''); box.value = ''; box.focus()">×</button>
          }
        </label>
      </div>
      <div class="acts">
        <details class="menu" name="sq-proto-e">
          <summary>Filters{{ store.state().filters.length ? ' · ' + store.state().filters.length : '' }}</summary>
          <div class="pop rail">
            @for (p of store.filterable(); track p.name) {
              <section>
                <h4>
                  {{ p.label }}
                  @if (store.clauses(p.name).length) {
                    <button type="button" class="link" (click)="store.replace(p.name, all, [])">clear</button>
                  }
                </h4>
                @switch (control(p)) {
                  @case ('buckets') {
                    @for (b of buckets(p.name); track b.value) {
                      <label class="bucket">
                        <input type="checkbox" [checked]="b.on" (change)="toggle(p.name, b.id)" />
                        <span>{{ store.bucketText(p.name, b.value) }}</span><span class="meter"><i [style.width.%]="b.share"></i></span><small>{{ b.count }}</small>
                      </label>
                    }
                  }
                  @case ('pick') {
                    <select (change)="store.replace(p.name, all, $any($event.target).value ? [{ property: p.name, op: 'eq', value: $any($event.target).value }] : [])">
                      <option value="">Any</option>
                      @for (o of options(p.name); track o[0]) {
                        <option [value]="o[0]" [selected]="store.value(p.name, 'eq') === o[0]">{{ o[1] }}</option>
                      }
                    </select>
                  }
                  @case ('range') {
                    <div class="pair">
                      <input [type]="rangeType(p)" placeholder="from" [value]="store.value(p.name, 'gte')" (change)="store.set(p.name, 'gte', $any($event.target).value)" />
                      <span>to</span>
                      <input [type]="rangeType(p)" placeholder="to" [value]="store.value(p.name, 'lte')" (change)="store.set(p.name, 'lte', $any($event.target).value)" />
                    </div>
                  }
                  @case ('boolean') {
                    <select (change)="store.set(p.name, 'eq', $any($event.target).value)">
                      <option value="">Either</option>
                      <option value="true" [selected]="store.value(p.name, 'eq') === 'true'">Yes</option>
                      <option value="false" [selected]="store.value(p.name, 'eq') === 'false'">No</option>
                    </select>
                  }
                  @default {
                    <input type="text" placeholder="contains…" [value]="store.value(p.name, 'contains')" (change)="store.set(p.name, 'contains', $any($event.target).value)" />
                  }
                }
              </section>
            }
          </div>
        </details>
        <details class="menu" name="sq-proto-e">
          <summary>{{ sort() ? (sort()!.direction === 'desc' ? '↓ ' : '↑ ') + (store.property(sort()!.property)?.label ?? sort()!.property) : 'Sort' }}</summary>
          <div class="pop">
            <label><input type="radio" name="sq-e-sort" [checked]="!sort()" (change)="sortBy('')" /> Relevance</label>
            @for (p of sortable(); track p.name) {
              <label><input type="radio" name="sq-e-sort" [checked]="sort()?.property === p.name" (change)="sortBy(p.name)" /> {{ p.label }}</label>
            }
            <button type="button" [disabled]="!sort()" (click)="flip()">{{ sort()?.direction === 'desc' ? 'Descending ↓' : 'Ascending ↑' }} (tap to flip)</button>
          </div>
        </details>
        <details class="menu" name="sq-proto-e">
          <summary>Columns</summary>
          <div class="pop">
            @for (c of store.columns(); track c.name) {
              <label><input type="checkbox" [checked]="!hidden().has(c.name)" (change)="toggleColumn(c.name)" /> {{ c.label }}</label>
            }
            <button type="button" (click)="hidden.set(initialHidden())">Reset</button>
          </div>
        </details>
        <div class="seg" role="group" aria-label="View">
          <button type="button" title="Table" aria-label="Table view" [class.on]="view() === 'table'" (click)="view.set('table')">☰</button>
          <button type="button" title="Cards" aria-label="Card view" [class.on]="view() === 'cards'" (click)="view.set('cards')">▦</button>
        </div>
      </div>
      @if (focused() && completion().options.length) {
        <ul class="suggest">
          <li class="expect">{{ expecting() }}</li>
          @for (o of completion().options; track o.label; let i = $index) {
            <li [class.active]="i === active()" (mousedown)="$event.preventDefault(); pick(i, box)">
              <code>{{ o.label }}</code><span>{{ o.hint }}</span>
            </li>
          }
        </ul>
      }
    </div>
    @if (!(focused() && completion().options.length)) {
      @for (e of errors(); track e) {
        <p class="error" role="alert">{{ e }}</p>
      }
    }

    <div class="strip">
      @if (tabFacet(); as facet) {
        <nav class="tabs" aria-label="Quick filter">
          <button type="button" [class.on]="!store.clauses(facet).length" (click)="store.replace(facet, all, [])">All</button>
          @for (b of store.facets()[facet] ?? []; track b.value) {
            <button type="button" [class.on]="store.value(facet, 'eq') === b.value" (click)="store.replace(facet, all, [{ property: facet, op: 'eq', value: b.value }])">
              {{ store.bucketText(facet, b.value) }} <small>{{ b.count }}</small>
            </button>
          }
        </nav>
      }
      <span class="found">
        <strong>{{ store.total() }}</strong> found
        @if (store.state().filters.length || store.state().q) {
          <button type="button" class="link" (click)="clearAll()">clear all</button>
        }
      </span>
    </div>

    @if (store.error(); as e) {
      <p class="error" role="alert">
        {{ e.title }}:
        @for (v of e.violations; track $index) {
          {{ v.message }}.
        } @empty {
          {{ e.detail }}
        }
      </p>
    }

    @if (view() === 'table') {
      <div class="scroll" [class.loading]="store.loading()">
        <table>
          <thead>
            <tr>
              @for (c of shown(); track c.name) {
                <th [class.sortable]="can(c)" [attr.aria-sort]="ariaSort(c.name)" (click)="headerSort(c)">
                  {{ c.label }} <span class="arrow">{{ arrow(c.name) }}</span>
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of store.rows(); track row.id) {
              <tr [routerLink]="['/objects', store.typeName(), row.id]">
                @for (c of shown(); track c.name) {
                  <td [class.num]="isNumber(c)">{{ store.cell(row, c) }}</td>
                }
              </tr>
            } @empty {
              <tr><td class="empty" [attr.colspan]="shown().length">Nothing matches. Remove a condition to widen the search.</td></tr>
            }
          </tbody>
        </table>
      </div>
    } @else {
      <div class="cards" [class.loading]="store.loading()">
        @for (row of store.rows(); track row.id) {
          <a class="card" [routerLink]="['/objects', store.typeName(), row.id]">
            <strong>{{ store.cell(row, shown()[0]) || row.id }}</strong>
            @if (row.state) {
              <span class="state">{{ row.state }}</span>
            }
            <dl>
              @for (c of shown().slice(1); track c.name) {
                @if (store.cell(row, c); as v) {
                  <div><dt>{{ c.label }}</dt><dd>{{ v }}</dd></div>
                }
              }
            </dl>
          </a>
        } @empty {
          <p class="empty">Nothing matches. Remove a condition to widen the search.</p>
        }
      </div>
    }

    <footer class="pager">
      <label>
        <span class="wide">Rows per page</span>
        <select aria-label="Rows per page" (change)="store.update({ size: +$any($event.target).value, page: 0 })">
          @for (s of sizes; track s) {
            <option [value]="s" [selected]="s === store.state().size">{{ s }}</option>
          }
        </select>
      </label>
      <span>{{ from() }}–{{ to() }} of {{ store.total() }}</span>
      <span class="pages">
        <button type="button" class="wide" [disabled]="page() === 0" aria-label="First page" (click)="go(0)">«</button>
        <button type="button" [disabled]="page() === 0" aria-label="Previous page" (click)="go(page() - 1)">‹</button>
        <span class="wide">Page {{ page() + 1 }} of {{ pages() }}</span>
        <button type="button" [disabled]="page() >= pages() - 1" aria-label="Next page" (click)="go(page() + 1)">›</button>
        <button type="button" class="wide" [disabled]="page() >= pages() - 1" aria-label="Last page" (click)="go(pages() - 1)">»</button>
      </span>
    </footer>
  `,
  styles: [BROWSE_D_STYLES, BROWSE_E_STYLES],
})
export class ProtoBrowseE extends ProtoBrowseD {}
