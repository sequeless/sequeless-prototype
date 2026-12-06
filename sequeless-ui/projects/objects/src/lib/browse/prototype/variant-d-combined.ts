/**
 * PROTOTYPE, throwaway. Variant D, "Basic + Advanced": the synthesis asked for after the first round.
 * One page, two ways to filter the same query: Basic is the facet rail (click, no syntax), Advanced is a
 * line in the sequeless-filter DSL with completion. Switching modes keeps the query. Around both: roomy
 * tabs from the first facet, a search box, a column picker, an explicit sort control, real pagination,
 * and a table / cards switch.
 */
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { landingCrumb, SqPrototypeCrumbs } from '@sequeless/ui-kit';
import { isRelationshipProperty, queryCapabilities } from '@sequeless/core-api';
import type { PropertyResponse, SortKey } from '@sequeless/core-api';

import { completeFilter, parseFilter, serializeFilter } from './filter-dsl';
import type { Completion } from './filter-dsl';
import { phrase, ProtoBrowseStore } from './proto-browse.store';

const SIZES = [10, 20, 50, 100, 200];
const ALL_OPS = ['eq', 'ne', 'in', 'lt', 'lte', 'gt', 'gte', 'contains', 'startswith', 'isnull', 'notnull'] as const;

/** Shared with variant E, which keeps D's results area and changes only the controls. */
export const BROWSE_D_STYLES = `
    /* Phone first; the wide layout is added at 901px. */
    :host { display: block; }
    .head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .head h2 { margin: 0; }
    .new { text-decoration: none; background: var(--mat-sys-primary); color: var(--mat-sys-on-primary) !important; padding: 8px 14px; border-radius: var(--sq-radius-pill); font-weight: 600; font-size: 13px; }
    .tabs { display: flex; gap: 6px; overflow-x: auto; padding: 14px 0 10px; }
    .tabs button { flex: none; border: 1px solid var(--sq-line); background: var(--sq-paper-0); border-radius: var(--sq-radius-pill); padding: 9px 16px; font-size: 14px; display: flex; align-items: center; gap: 8px; }
    .tabs button.on { background: var(--sq-brand-100); border-color: var(--sq-brand-600); color: var(--sq-brand-700); font-weight: 600; }
    .tabs small { background: var(--sq-paper-200); border-radius: var(--sq-radius-pill); padding: 2px 8px; font-size: 12px; font-weight: 500; color: var(--sq-ink-700); }
    .tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 6px 0 10px; }
    .search { flex: 1 1 100%; padding: 9px 12px; }
    .spacer { display: none; }
    .seg { display: inline-flex; border: 1px solid var(--sq-ink-300); border-radius: var(--sq-radius-sm); overflow: hidden; }
    .seg button { border: 0; border-radius: 0; background: var(--sq-paper-0); padding: 7px 12px; }
    .seg button.on { background: var(--sq-brand-600); color: var(--mat-sys-on-primary); }
    .sort { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--sq-ink-500); }
    .sort select { padding: 6px; }
    .sort button { width: 36px; padding: 5px 0; font-size: 16px; }
    .menu { position: relative; }
    .menu summary { list-style: none; cursor: pointer; border: 1px solid var(--sq-ink-300); border-radius: var(--sq-radius-sm); padding: 7px 12px; font-size: 13px; font-weight: 500; background: var(--sq-paper-0); }
    .menu summary::-webkit-details-marker { display: none; }
    .pop { position: absolute; z-index: 30; top: calc(100% + 4px); left: 0; min-width: 210px; background: var(--sq-paper-0); border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); box-shadow: var(--sq-shadow-2); padding: 8px; display: grid; gap: 2px; }
    .pop label { display: flex; align-items: center; gap: 8px; padding: 6px; border-radius: 6px; font-size: 14px; }
    .pop label:hover { background: var(--sq-paper-100); }
    .dsl { margin-bottom: 12px; position: relative; }
    .line { display: flex; align-items: center; gap: 8px; border: 2px solid var(--sq-brand-600); border-radius: var(--sq-radius-md); padding: 2px 10px; background: var(--sq-paper-0); }
    .line.bad { border-color: var(--sq-danger); }
    .where { font-weight: 600; color: var(--sq-brand-700); font-size: 13px; }
    .line input { flex: 1; min-width: 0; border: 0 !important; box-shadow: none !important; background: transparent; font-family: var(--sq-font-mono); padding: 9px 0; }
    .clear { border: 0 !important; background: none !important; font-size: 18px; padding: 0 6px; }
    .suggest { list-style: none; margin: 4px 0 0; padding: 4px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); box-shadow: var(--sq-shadow-2); background: var(--sq-paper-0); max-height: 44vh; overflow: auto; position: absolute; left: 0; right: 0; z-index: 25; }
    .suggest li { display: flex; justify-content: space-between; gap: 12px; padding: 9px 10px; border-radius: 6px; cursor: pointer; }
    .suggest li.active { background: var(--sq-brand-100); }
    .suggest .expect { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--sq-ink-500); padding: 4px 10px; cursor: default; }
    .suggest span { color: var(--sq-ink-500); font-size: 12px; }
    .help { font-size: 12px; color: var(--sq-ink-500); margin: 8px 2px 0; line-height: 1.9; }
    code, kbd { background: var(--sq-paper-200); padding: 1px 5px; border-radius: 4px; font-size: 12px; }
    .error { color: var(--sq-danger); background: var(--sq-danger-container); padding: 8px 12px; border-radius: var(--sq-radius-md); font-size: 13px; margin: 8px 0 0; }
    .rail-toggle { margin-bottom: 8px; }
    aside { display: none; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); padding: 4px 12px; margin-bottom: 12px; background: var(--sq-paper-0); }
    aside.open { display: block; }
    section { padding: 10px 0 12px; border-top: 1px solid var(--sq-line); }
    section:first-child { border-top: 0; }
    h4 { margin: 0 0 6px; display: flex; justify-content: space-between; font-size: 13px; }
    .bucket { display: grid; grid-template-columns: 22px 1fr 56px 28px; align-items: center; gap: 6px; font-size: 14px; padding: 5px 0; }
    .bucket.muted { color: var(--sq-ink-500); font-size: 12px; }
    .meter { height: 6px; background: var(--sq-paper-200); border-radius: 3px; overflow: hidden; }
    .meter i { display: block; height: 100%; background: var(--sq-brand-600); }
    .bucket small { text-align: right; color: var(--sq-ink-500); }
    .pair { display: flex; gap: 6px; align-items: center; }
    .pair input, aside select, aside input[type='text'] { width: 100%; min-width: 0; box-sizing: border-box; padding: 6px; }
    .link { border: 0 !important; background: none !important; color: var(--sq-brand-700) !important; font-size: 12px; padding: 0 4px; min-height: 0 !important; }
    .summary { margin: 0 0 10px; font-size: 14px; }
    .scroll { overflow-x: auto; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-0); }
    .loading { opacity: 0.55; }
    table { border-collapse: collapse; width: 100%; font-size: 14px; }
    th, td { text-align: left; padding: 11px 14px; white-space: nowrap; border-bottom: 1px solid var(--sq-line); }
    th { font-size: 12px; font-weight: 600; color: var(--sq-ink-500); background: var(--sq-paper-100); }
    th.sortable { cursor: pointer; }
    .arrow { color: var(--sq-brand-600); }
    td.num { text-align: right; font-variant-numeric: tabular-nums; }
    tbody tr { cursor: pointer; }
    tbody tr:hover { background: var(--sq-brand-50); }
    tbody tr:last-child td { border-bottom: 0; }
    .empty { text-align: center; padding: 36px 12px; color: var(--sq-ink-500); white-space: normal; }
    .cards { display: grid; grid-template-columns: 1fr; gap: 12px; }
    .card { display: block; text-decoration: none; color: inherit !important; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); padding: 14px; background: var(--sq-paper-0); }
    .card:hover { border-color: var(--sq-brand-600); }
    .state { float: right; background: var(--sq-accent-100); color: var(--sq-accent-700); border-radius: var(--sq-radius-pill); padding: 1px 8px; font-size: 11px; }
    dl { margin: 10px 0 0; display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; font-size: 13px; }
    dt { color: var(--sq-ink-500); font-size: 11px; }
    dd { margin: 0; }
    .pager { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; padding: 14px 0; font-size: 13px; color: var(--sq-ink-700); }
    .pager select { padding: 5px; margin-left: 6px; }
    .pages { display: inline-flex; align-items: center; gap: 6px; }
    .pages button { width: 38px; padding: 5px 0; font-size: 16px; }
    @media (min-width: 901px) {
      .search { flex: 0 1 280px; }
      .spacer { display: block; flex: 1; }
      .pop { left: auto; right: 0; }
      .rail-toggle { display: none; }
      .body.with-rail { display: grid; grid-template-columns: 270px minmax(0, 1fr); gap: 24px; align-items: start; }
      aside { display: block; position: sticky; top: 8px; margin: 0; }
      .cards { grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); }
      .suggest { right: auto; min-width: 440px; }
    }
`;

@Component({
  selector: 'sq-proto-browse-d',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SqPrototypeCrumbs],
  template: `
    <sq-proto-crumbs [crumbs]="crumbs()" />
    <header class="head">
      <h2>{{ store.type()?.label ?? store.typeName() }}</h2>
      <a class="new" [routerLink]="['/objects', store.typeName(), 'new']">+ New</a>
    </header>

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

    <div class="tools">
      <input class="search" type="search" placeholder="Search text…" [value]="store.state().q ?? ''" (input)="search($any($event.target).value)" />
      <div class="seg" role="group" aria-label="Filter mode">
        <button type="button" [class.on]="mode() === 'basic'" (click)="setMode('basic')">Basic</button>
        <button type="button" [class.on]="mode() === 'advanced'" (click)="setMode('advanced')">Advanced</button>
      </div>
      <span class="spacer"></span>
      <label class="sort">
        Sort
        <select (change)="sortBy($any($event.target).value)">
          <option value="" [selected]="!sort()">Relevance</option>
          @for (p of sortable(); track p.name) {
            <option [value]="p.name" [selected]="sort()?.property === p.name">{{ p.label }}</option>
          }
        </select>
        <button type="button" [disabled]="!sort()" [attr.aria-label]="sort()?.direction === 'desc' ? 'Descending' : 'Ascending'" (click)="flip()">
          {{ sort()?.direction === 'desc' ? '↓' : '↑' }}
        </button>
      </label>
      <details class="menu">
        <summary>Columns <small>{{ shown().length }}/{{ store.columns().length }}</small></summary>
        <div class="pop">
          @for (c of store.columns(); track c.name) {
            <label><input type="checkbox" [checked]="!hidden().has(c.name)" (change)="toggleColumn(c.name)" /> {{ c.label }}</label>
          }
          <button type="button" (click)="hidden.set(initialHidden())">Reset</button>
        </div>
      </details>
      <div class="seg" role="group" aria-label="View">
        <button type="button" [class.on]="view() === 'table'" (click)="view.set('table')">Table</button>
        <button type="button" [class.on]="view() === 'cards'" (click)="view.set('cards')">Cards</button>
      </div>
    </div>

    @if (mode() === 'advanced') {
      <div class="dsl">
        <div class="line" [class.bad]="errors().length">
          <span class="where">where</span>
          <input
            #box
            spellcheck="false"
            autocapitalize="off"
            autocomplete="off"
            placeholder="status is in ['open', 'blocked'] and priority >= 3"
            [value]="text()"
            (input)="typed(box.value)"
            (keydown)="key($event, box)"
            (focus)="focused.set(true)"
            (blur)="focused.set(false)"
          />
          @if (text()) {
            <button type="button" class="clear" aria-label="Clear the filter" (click)="typed(''); box.value = ''; box.focus()">×</button>
          }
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
        @if (!(focused() && completion().options.length)) {
          @for (e of errors(); track e) {
            <p class="error" role="alert">{{ e }}</p>
          }
        }
        <p class="help">
          Written as <b>field operator value</b>, joined with <code>and</code>. Operators: <code>is</code> <code>is not</code>
          <code>is in [a, b]</code> <code>&gt;</code> <code>&gt;=</code> <code>&lt;</code> <code>&lt;=</code> <code>contains</code>
          <code>starts with</code> <code>exists</code> <code>does not exist</code>. <kbd>Tab</kbd> or <kbd>Enter</kbd> takes a suggestion.
        </p>
      </div>
    }

    <div class="body" [class.with-rail]="mode() === 'basic'">
      @if (mode() === 'basic') {
        <button type="button" class="rail-toggle" (click)="railOpen.set(!railOpen())">
          {{ railOpen() ? 'Hide filters' : 'Filters' }}{{ store.state().filters.length ? ' (' + store.state().filters.length + ')' : '' }}
        </button>
        <aside [class.open]="railOpen()">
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
              <label class="bucket muted">
                <input type="checkbox" [checked]="store.value(p.name, 'isnull') !== '' || isEmpty(p.name)" (change)="toggleEmpty(p.name)" />
                <span>is empty</span>
              </label>
            </section>
          }
        </aside>
      }

      <main>
        <p class="summary">
          <strong>{{ store.total() }}</strong> found{{ sentence() }}
          @if (store.state().filters.length || store.state().q) {
            <button type="button" class="link" (click)="clearAll()">clear all</button>
          }
        </p>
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
                  <tr><td class="empty" [attr.colspan]="shown().length">Nothing matches. Remove a filter to widen the search.</td></tr>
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
              <p class="empty">Nothing matches. Remove a filter to widen the search.</p>
            }
          </div>
        }

        <footer class="pager">
          <label>
            Rows per page
            <select (change)="store.update({ size: +$any($event.target).value, page: 0 })">
              @for (s of sizes; track s) {
                <option [value]="s" [selected]="s === store.state().size">{{ s }}</option>
              }
            </select>
          </label>
          <span>{{ from() }}–{{ to() }} of {{ store.total() }}</span>
          <span class="pages">
            <button type="button" [disabled]="page() === 0" aria-label="First page" (click)="go(0)">«</button>
            <button type="button" [disabled]="page() === 0" aria-label="Previous page" (click)="go(page() - 1)">‹</button>
            <span>Page {{ page() + 1 }} of {{ pages() }}</span>
            <button type="button" [disabled]="page() >= pages() - 1" aria-label="Next page" (click)="go(page() + 1)">›</button>
            <button type="button" [disabled]="page() >= pages() - 1" aria-label="Last page" (click)="go(pages() - 1)">»</button>
          </span>
        </footer>
      </main>
    </div>
  `,
  styles: BROWSE_D_STYLES,
})
export class ProtoBrowseD {
  protected readonly store = inject(ProtoBrowseStore);
  /** Objects › Task: the way back to the list of types. */
  protected readonly crumbs = computed(() => [landingCrumb('objects'), { label: this.store.type()?.label ?? this.store.typeName() }]);
  protected readonly all = ALL_OPS;
  protected readonly sizes = SIZES;

  protected readonly mode = signal<'basic' | 'advanced'>('basic');
  protected readonly view = signal<'table' | 'cards'>(matchMedia('(max-width: 900px)').matches ? 'cards' : 'table');
  protected readonly railOpen = signal(false);
  protected readonly text = signal('');
  protected readonly errors = signal<string[]>([]);
  protected readonly focused = signal(false);
  protected readonly active = signal(0);
  /** Hidden column names. Kept in memory only: the API has nowhere to save a view. */
  protected readonly hidden = signal<ReadonlySet<string>>(new Set());
  private timer: ReturnType<typeof setTimeout> | undefined;
  private columnsSeeded = false;

  protected readonly shown = computed(() => this.store.columns().filter((c) => !this.hidden().has(c.name)));
  protected readonly sortable = computed(() => this.store.columns().filter((c) => queryCapabilities(c).sortable));
  protected readonly sort = computed<SortKey | undefined>(() => this.store.state().sort[0]);
  protected readonly tabFacet = computed(() => this.store.facetNames().find((n) => !isRelationshipProperty(this.store.property(n)!)) ?? null);
  protected readonly page = computed(() => this.store.state().page);
  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.store.total() / this.store.state().size)));
  protected readonly from = computed(() => (this.store.total() === 0 ? 0 : this.page() * this.store.state().size + 1));
  protected readonly to = computed(() => this.page() * this.store.state().size + this.store.rows().length);
  protected readonly sentence = computed(() => {
    const state = this.store.state();
    const parts = [...(state.q ? [`matching “${state.q}”`] : []), ...state.filters.map((c) => phrase(this.store, c))];
    return parts.length ? ' where ' + parts.join(' and ') : '';
  });
  protected readonly completion = computed<Completion>(() =>
    completeFilter(this.text(), this.store.filterable(), (name) => [
      ...(this.store.facets()[name] ?? []).map((b) => ({ value: b.value, hint: `${b.count} match` })),
      ...(this.store.facets()[name] ? [] : [...(this.store.lookups()[name]?.values() ?? [])].map((value) => ({ value, hint: '' }))),
    ]),
  );
  protected readonly expecting = computed(() => ({ field: 'Pick a field', operator: 'Pick an operator', value: 'Pick or type a value', and: 'Add another condition' })[this.completion().expecting]);

  constructor() {
    // Long text columns start hidden so the table fits; the picker brings them back.
    effect(() => {
      if (this.store.type() && !this.columnsSeeded) {
        this.columnsSeeded = true;
        this.hidden.set(this.initialHidden());
      }
    });
    // Filters changed elsewhere (tabs, the rail, the URL): keep the Advanced line in step unless it is being typed in.
    effect(() => {
      const filters = this.store.state().filters;
      if (this.store.type() && !this.focused()) {
        this.text.set(serializeFilter(filters, (n) => this.store.property(n), (p, id) => this.store.label(p, id)));
        this.errors.set([]);
      }
    });
  }

  protected initialHidden(): ReadonlySet<string> {
    return new Set(this.store.columns().filter((c) => c.name === 'description').map((c) => c.name));
  }

  protected setMode(mode: 'basic' | 'advanced'): void {
    this.mode.set(mode);
  }

  protected toggleColumn(name: string): void {
    const next = new Set(this.hidden());
    if (!next.delete(name)) {
      next.add(name);
    }
    this.hidden.set(next);
  }

  // Advanced line
  protected typed(value: string): void {
    this.text.set(value);
    this.active.set(0);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      const parsed = parseFilter(value, (n) => this.store.property(n), (p, label) => this.store.idFor(p, label));
      this.errors.set(parsed.errors);
      if (parsed.errors.length === 0) {
        this.store.update({ filters: parsed.filters });
      }
    }, 350);
  }

  protected key(event: KeyboardEvent, box: HTMLInputElement): void {
    const count = this.completion().options.length;
    if (!count) {
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.active.update((i) => (i + (event.key === 'ArrowDown' ? 1 : -1) + count) % count);
    } else if (event.key === 'Tab' || event.key === 'Enter') {
      event.preventDefault();
      this.pick(this.active(), box);
    }
  }

  protected pick(index: number, box: HTMLInputElement): void {
    const c = this.completion();
    const next = this.text().slice(0, c.from) + c.options[index].insert;
    box.value = next;
    this.typed(next);
    box.focus();
  }

  // Basic rail
  protected control(p: PropertyResponse): 'buckets' | 'pick' | 'range' | 'boolean' | 'text' {
    if (p.facet) {
      return 'buckets';
    }
    if (isRelationshipProperty(p)) {
      return 'pick';
    }
    if (['INTEGER', 'LONG', 'DECIMAL', 'DOUBLE', 'DATE', 'DATE_TIME'].includes(p.datatype)) {
      return 'range';
    }
    return p.datatype === 'BOOLEAN' ? 'boolean' : 'text';
  }

  protected rangeType(p: PropertyResponse): string {
    return !isRelationshipProperty(p) && p.datatype === 'DATE' ? 'date' : !isRelationshipProperty(p) && p.datatype === 'DATE_TIME' ? 'datetime-local' : 'number';
  }

  private selected(name: string): string[] {
    return this.store.clauses(name).flatMap((c) => (c.op === 'eq' || c.op === 'in' ? [c.value].flat() : [])) as string[];
  }

  protected buckets(name: string) {
    const selected = new Set(this.selected(name));
    const list = this.store.facets()[name] ?? [];
    const max = Math.max(1, ...list.map((b) => b.count));
    return list.map((b) => {
      const id = this.store.idFor(name, b.value);
      return { ...b, id, on: selected.has(id), share: (b.count / max) * 100 };
    });
  }

  protected options(name: string): [string, string][] {
    return [...(this.store.lookups()[name] ?? [])];
  }

  protected toggle(name: string, id: string): void {
    const now = new Set(this.selected(name));
    if (!now.delete(id)) {
      now.add(id);
    }
    const values = [...now];
    this.store.replace(name, this.all, values.length === 0 ? [] : values.length === 1 ? [{ property: name, op: 'eq', value: values[0] }] : [{ property: name, op: 'in', value: values }]);
  }

  protected isEmpty(name: string): boolean {
    return this.store.clauses(name).some((c) => c.op === 'isnull');
  }

  protected toggleEmpty(name: string): void {
    this.store.replace(name, this.all, this.isEmpty(name) ? [] : [{ property: name, op: 'isnull' }]);
  }

  // Search, sort, paging
  protected search(value: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.store.update({ q: value.trim() || undefined }), 300);
  }

  protected clearAll(): void {
    this.store.update({ filters: [], q: undefined });
  }

  protected sortBy(name: string): void {
    this.store.update({ sort: name ? [{ property: name, direction: this.sort()?.direction ?? 'asc' }] : [] });
  }

  protected flip(): void {
    const s = this.sort();
    if (s) {
      this.store.update({ sort: [{ property: s.property, direction: s.direction === 'asc' ? 'desc' : 'asc' }] });
    }
  }

  protected can(c: PropertyResponse): boolean {
    return queryCapabilities(c).sortable;
  }

  protected headerSort(c: PropertyResponse): void {
    if (!this.can(c)) {
      return;
    }
    const s = this.sort();
    this.store.update({ sort: s?.property !== c.name ? [{ property: c.name, direction: 'asc' }] : s.direction === 'asc' ? [{ property: c.name, direction: 'desc' }] : [] });
  }

  protected arrow(name: string): string {
    const s = this.sort();
    return s?.property === name ? (s.direction === 'desc' ? '↓' : '↑') : '';
  }

  protected ariaSort(name: string): string | null {
    const s = this.sort();
    return s?.property === name ? (s.direction === 'desc' ? 'descending' : 'ascending') : null;
  }

  protected isNumber(c: PropertyResponse): boolean {
    return !isRelationshipProperty(c) && ['INTEGER', 'LONG', 'DECIMAL', 'DOUBLE'].includes(c.datatype);
  }

  protected go(page: number): void {
    this.store.update({ page });
  }
}
