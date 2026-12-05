/**
 * PROTOTYPE, throwaway. Variant B, "Facet rail": no query language at all. Every filterable property gets
 * the control that suits its datatype in a left rail, results update as you click, and the active query is
 * read back as a sentence.
 */
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { isRelationshipProperty } from '@sequeless/core-api';
import type { PropertyResponse } from '@sequeless/core-api';

import { phrase, ProtoBrowseStore } from './proto-browse.store';

type Control = 'buckets' | 'range' | 'date' | 'boolean' | 'pick' | 'text';

@Component({
  selector: 'sq-proto-browse-b',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <button type="button" class="filters-toggle" (click)="showFilters.set(!showFilters())">
      {{ showFilters() ? 'Hide filters' : 'Filters' }}{{ store.state().filters.length ? ' (' + store.state().filters.length + ')' : '' }}
    </button>
    <aside [class.open]="showFilters()">
      <input
        class="search"
        type="search"
        placeholder="Search {{ store.typeName() }} text…"
        [value]="store.state().q ?? ''"
        (input)="search($any($event.target).value)"
      />
      <p class="hint">Searches: {{ searchable() || 'no property is marked searchable' }}</p>
      @for (s of sections(); track s.property.name) {
        <section>
          <h4>
            {{ s.property.label }}
            @if (store.clauses(s.property.name).length) {
              <button type="button" class="link" (click)="store.replace(s.property.name, all, [])">clear</button>
            }
          </h4>
          @switch (s.control) {
            @case ('buckets') {
              @for (b of buckets(s.property.name); track b.value) {
                <label class="bucket">
                  <input type="checkbox" [checked]="b.on" (change)="toggle(s.property.name, b.id)" />
                  <span>{{ store.bucketText(s.property.name, b.value) }}</span>
                  <span class="meter"><i [style.width.%]="b.share"></i></span>
                  <small>{{ b.count }}</small>
                </label>
              }
              <label class="bucket muted">
                <input type="checkbox" [checked]="isEmpty(s.property.name)" (change)="toggleEmpty(s.property.name)" />
                <span>none set</span>
              </label>
            }
            @case ('range') {
              <div class="pair">
                <input type="number" placeholder="min" [value]="store.value(s.property.name, 'gte')" (change)="store.set(s.property.name, 'gte', $any($event.target).value)" />
                <span>to</span>
                <input type="number" placeholder="max" [value]="store.value(s.property.name, 'lte')" (change)="store.set(s.property.name, 'lte', $any($event.target).value)" />
              </div>
            }
            @case ('date') {
              <div class="pair">
                <input type="date" [value]="store.value(s.property.name, 'gte')" (change)="store.set(s.property.name, 'gte', $any($event.target).value)" />
                <span>to</span>
                <input type="date" [value]="store.value(s.property.name, 'lte')" (change)="store.set(s.property.name, 'lte', $any($event.target).value)" />
              </div>
            }
            @case ('boolean') {
              <select [value]="store.value(s.property.name, 'eq')" (change)="store.set(s.property.name, 'eq', $any($event.target).value)">
                <option value="">Either</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </select>
            }
            @case ('pick') {
              <select [value]="isEmpty(s.property.name) ? '∅' : store.value(s.property.name, 'eq')" (change)="pick(s.property.name, $any($event.target).value)">
                <option value="">Any {{ s.property.label }}</option>
                <option value="∅">— none set —</option>
                @for (o of options(s.property.name); track o[0]) {
                  <option [value]="o[0]">{{ o[1] }}</option>
                }
              </select>
            }
            @case ('text') {
              <input type="text" placeholder="contains…" [value]="store.value(s.property.name, 'contains')" (change)="store.set(s.property.name, 'contains', $any($event.target).value)" />
            }
          }
        </section>
      }
      @if (hidden().length) {
        <p class="hint">Not filterable (multi-valued or computed on read): {{ hidden() }}</p>
      }
    </aside>
    <main>
      <p class="sentence">
        <strong>{{ store.total() }}</strong> {{ store.typeName() }} objects{{ sentence() }}
        @if (store.state().filters.length || store.state().q) {
          <button type="button" class="link" (click)="store.update({ filters: [], q: undefined })">clear all</button>
        }
      </p>
      <div class="toolbar">
        <label>Sort by
          <select [value]="sortKey()" (change)="sort($any($event.target).value)">
            <option value="">Relevance</option>
            @for (p of store.filterable(); track p.name) {
              <option [value]="p.name">{{ p.label }} ↑</option>
              <option [value]="'-' + p.name">{{ p.label }} ↓</option>
            }
          </select>
        </label>
        <span class="pager">
          <button type="button" [disabled]="store.state().page === 0" (click)="store.update({ page: store.state().page - 1 })">‹</button>
          {{ store.state().page * store.state().size + 1 }}–{{ store.state().page * store.state().size + store.rows().length }}
          <button type="button" [disabled]="(store.state().page + 1) * store.state().size >= store.total()" (click)="store.update({ page: store.state().page + 1 })">›</button>
        </span>
      </div>
      @if (store.error(); as e) {
        <p class="error" role="alert">{{ e.title }}: {{ e.detail }}</p>
      }
      <div class="cards" [class.loading]="store.loading()">
        @for (row of store.rows(); track row.id) {
          <a class="card" [routerLink]="['/objects', store.typeName(), row.id]">
            <strong>{{ store.cell(row, title()) || row.id }}</strong>
            @if (row.state) {
              <span class="state">{{ row.state }}</span>
            }
            <dl>
              @for (c of rest(); track c.name) {
                @if (store.cell(row, c); as v) {
                  <div><dt>{{ c.label }}</dt><dd>{{ v }}</dd></div>
                }
              }
            </dl>
          </a>
        } @empty {
          <p class="empty">Nothing matches. Untick a box or clear a range to widen the search.</p>
        }
      </div>
    </main>
  `,
  styles: `
    .filters-toggle { display: none; margin-bottom: 8px; }
    :host { display: grid; grid-template-columns: 280px 1fr; gap: 24px; align-items: start; }
    aside { position: sticky; top: 0; border-right: 1px solid var(--mat-sys-outline-variant); padding-right: 16px; }
    .search { width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--mat-sys-outline); font-size: 14px; }
    .hint { color: var(--mat-sys-on-surface-variant); font-size: 11px; margin: 4px 0 12px; }
    section { border-top: 1px solid var(--mat-sys-outline-variant); padding: 8px 0 12px; }
    h4 { margin: 0 0 6px; display: flex; justify-content: space-between; font-size: 13px; }
    .bucket { display: grid; grid-template-columns: 18px 1fr 60px 24px; align-items: center; gap: 6px; font-size: 13px; padding: 2px 0; cursor: pointer; }
    .bucket.muted { color: var(--mat-sys-on-surface-variant); }
    .meter { height: 6px; background: var(--mat-sys-surface-container); border-radius: 3px; overflow: hidden; }
    .meter i { display: block; height: 100%; background: var(--mat-sys-primary); }
    small { text-align: right; color: var(--mat-sys-on-surface-variant); }
    .pair { display: flex; gap: 6px; align-items: center; }
    .pair input { width: 100%; min-width: 0; }
    select, aside input[type='text'] { width: 100%; box-sizing: border-box; padding: 4px; }
    .link { border: 0; background: none; color: var(--mat-sys-primary); cursor: pointer; font-size: 12px; padding: 0 4px; }
    .sentence { font-size: 16px; margin: 0 0 8px; }
    .toolbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; font-size: 13px; }
    .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
    .cards.loading { opacity: 0.5; }
    .card { display: block; text-decoration: none; color: inherit; border: 1px solid var(--mat-sys-outline-variant); border-radius: 10px; padding: 12px; }
    .card:hover { border-color: var(--mat-sys-primary); }
    .state { float: right; background: var(--mat-sys-tertiary-container); border-radius: 999px; padding: 1px 8px; font-size: 11px; }
    dl { margin: 8px 0 0; font-size: 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; }
    dt { color: var(--mat-sys-on-surface-variant); font-size: 11px; }
    dd { margin: 0; }
    .error { color: var(--mat-sys-error); }
    .empty { color: var(--mat-sys-on-surface-variant); padding: 32px; }
    @media (max-width: 900px) {
      :host { display: block; }
      aside { position: static; border-right: 0; padding-right: 0; display: none; border-bottom: 1px solid var(--mat-sys-outline-variant); margin-bottom: 12px; padding-bottom: 8px; }
      aside.open { display: block; }
      .filters-toggle { display: inline-flex !important; }
      .bucket { padding: 6px 0; }
      .cards { grid-template-columns: 1fr; }
      .toolbar { flex-wrap: wrap; gap: 8px; }
    }
  `,
})
export class ProtoBrowseB {
  protected readonly store = inject(ProtoBrowseStore);
  protected readonly all = ['eq', 'ne', 'in', 'lt', 'lte', 'gt', 'gte', 'contains', 'startswith', 'isnull', 'notnull'] as const;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Phones only: the rail is folded away behind a button until asked for. */
  protected readonly showFilters = signal(false);

  protected readonly sections = computed(() =>
    this.store.filterable().map((property) => ({ property, control: this.controlFor(property) })),
  );
  protected readonly searchable = computed(() =>
    this.store.columns().filter((p) => p.searchable).map((p) => p.label).join(', '),
  );
  protected readonly hidden = computed(() => {
    const ok = new Set(this.store.filterable().map((p) => p.name));
    return this.store.columns().filter((p) => !ok.has(p.name)).map((p) => p.label).join(', ');
  });
  protected readonly title = computed(
    () => this.store.columns().find((p) => p.name === 'title' || p.name === 'name') ?? this.store.columns()[0],
  );
  protected readonly rest = computed(() => this.store.columns().filter((p) => p !== this.title() && p.name !== 'description'));
  protected readonly sortKey = computed(() => {
    const s = this.store.state().sort[0];
    return s ? (s.direction === 'desc' ? '-' : '') + s.property : '';
  });
  protected readonly sentence = computed(() => {
    const state = this.store.state();
    const parts = [...(state.q ? [`matching “${state.q}”`] : []), ...state.filters.map((c) => phrase(this.store, c))];
    return parts.length ? ' where ' + parts.join(' and ') : '';
  });

  protected buckets(name: string) {
    const selected = new Set(this.store.clauses(name).flatMap((c) => (c.op === 'eq' || c.op === 'in' ? [c.value].flat() : [])));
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

  protected isEmpty(name: string): boolean {
    return this.store.clauses(name).some((c) => c.op === 'isnull');
  }

  /** Several ticked buckets on one property mean "any of", sent as one `in` clause. */
  protected toggle(name: string, id: string): void {
    const now = new Set(this.store.clauses(name).flatMap((c) => (c.op === 'eq' || c.op === 'in' ? [c.value].flat() : [])) as string[]);
    if (!now.delete(id)) {
      now.add(id);
    }
    const values = [...now];
    this.store.replace(name, ['eq', 'in', 'isnull'], values.length === 0 ? [] : values.length === 1 ? [{ property: name, op: 'eq', value: values[0] }] : [{ property: name, op: 'in', value: values }]);
  }

  protected toggleEmpty(name: string): void {
    this.store.replace(name, ['eq', 'in', 'isnull'], this.isEmpty(name) ? [] : [{ property: name, op: 'isnull' }]);
  }

  protected pick(name: string, value: string): void {
    this.store.replace(name, ['eq', 'in', 'isnull'], value === '' ? [] : value === '∅' ? [{ property: name, op: 'isnull' }] : [{ property: name, op: 'eq', value }]);
  }

  protected search(value: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.store.update({ q: value.trim() || undefined }), 250);
  }

  protected sort(key: string): void {
    this.store.update({ sort: key === '' ? [] : [key.startsWith('-') ? { property: key.slice(1), direction: 'desc' } : { property: key, direction: 'asc' }] });
  }

  private controlFor(p: PropertyResponse): Control {
    if (p.facet) {
      return 'buckets';
    }
    if (isRelationshipProperty(p)) {
      return 'pick';
    }
    switch (p.datatype) {
      case 'INTEGER':
      case 'LONG':
      case 'DECIMAL':
      case 'DOUBLE':
        return 'range';
      case 'DATE':
      case 'DATE_TIME':
        return 'date';
      case 'BOOLEAN':
        return 'boolean';
      default:
        return 'text';
    }
  }
}
