/**
 * PROTOTYPE, throwaway. Variant C, "Filter grid": the table is the filter. Each column header carries its
 * own inline filter, headers sort (shift-click adds a second key), and the first facet becomes tabs.
 */
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { isRelationshipProperty, queryCapabilities } from '@sequeless/core-api';
import type { FilterOperator, PropertyResponse } from '@sequeless/core-api';

import { ProtoBrowseStore } from './proto-browse.store';

const COMPARE: readonly [FilterOperator, string][] = [
  ['eq', '='],
  ['gte', '≥'],
  ['lte', '≤'],
  ['gt', '>'],
  ['lt', '<'],
  ['ne', '≠'],
];

@Component({
  selector: 'sq-proto-browse-c',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <header>
      @if (tabFacet(); as facet) {
        <nav>
          <button type="button" [class.on]="!store.clauses(facet).length" (click)="store.replace(facet, ['eq', 'in'], [])">
            All
          </button>
          @for (b of store.facets()[facet] ?? []; track b.value) {
            <button type="button" [class.on]="store.value(facet, 'eq') === b.value" (click)="store.set(facet, 'eq', b.value)">
              {{ store.bucketText(facet, b.value) }} <small>{{ b.count }}</small>
            </button>
          }
        </nav>
      }
      <input type="search" placeholder="Quick search…" [value]="store.state().q ?? ''" (input)="search($any($event.target).value)" />
    </header>
    <div class="scroll">
      <table>
        <thead>
          <tr>
            @for (c of store.columns(); track c.name) {
              <th [class.sortable]="can(c)" (click)="sort(c, $event)" [title]="can(c) ? 'Click to sort, shift-click to add a second sort key' : 'Cannot sort: multi-valued or computed on read'">
                {{ c.label }}
                @if (sortBadge(c.name); as badge) {
                  <span class="badge">{{ badge }}</span>
                }
              </th>
            }
          </tr>
          <tr class="filters">
            @for (c of store.columns(); track c.name) {
              <th>
                @switch (kind(c)) {
                  @case ('choice') {
                    <select [value]="store.value(c.name, 'eq')" (change)="store.set(c.name, 'eq', $any($event.target).value)">
                      <option value="">all</option>
                      @for (o of choices(c.name); track o[0]) {
                        <option [value]="o[0]">{{ o[1] }}</option>
                      }
                    </select>
                  }
                  @case ('compare') {
                    <span class="compare">
                      <select #op (change)="compare(c.name, op.value, val.value)">
                        @for (o of ops; track o[0]) {
                          <option [value]="o[0]" [selected]="currentOp(c.name) === o[0]">{{ o[1] }}</option>
                        }
                      </select>
                      <input #val [type]="inputType(c)" [value]="store.value(c.name, currentOp(c.name))" (change)="compare(c.name, op.value, val.value)" />
                    </span>
                  }
                  @case ('text') {
                    <input type="text" placeholder="contains" [value]="store.value(c.name, 'contains')" (change)="store.set(c.name, 'contains', $any($event.target).value)" />
                  }
                  @default {
                    <span class="na" title="The API cannot filter a multi-valued or read-time computed property">—</span>
                  }
                }
              </th>
            }
          </tr>
        </thead>
        <tbody [class.loading]="store.loading()">
          @for (row of store.rows(); track row.id) {
            <tr [routerLink]="['/objects', store.typeName(), row.id]">
              @for (c of store.columns(); track c.name) {
                <td [class.num]="isNumber(c)">{{ store.cell(row, c) }}</td>
              }
            </tr>
          } @empty {
            <tr><td [attr.colspan]="store.columns().length" class="empty">No rows. Clear a column filter above.</td></tr>
          }
        </tbody>
      </table>
    </div>
    <footer>
      Showing {{ store.rows().length }} of {{ store.total() }}
      @if (store.rows().length < store.total() && store.state().size < 200) {
        <button type="button" (click)="store.update({ size: more() })">Load more</button>
      }
      @if (store.state().filters.length || store.state().sort.length) {
        <button type="button" (click)="store.update({ filters: [], sort: [], q: undefined })">Reset grid</button>
      }
      @if (store.error(); as e) {
        <span class="error" role="alert">{{ e.title }}: {{ e.detail }}</span>
      }
    </footer>
  `,
  styles: `
    :host { display: block; }
    header { display: flex; justify-content: space-between; align-items: end; border-bottom: 2px solid var(--mat-sys-outline-variant); }
    nav { display: flex; gap: 8px; }
    nav button { border: 0; background: none; padding: 14px 20px; cursor: pointer; font-size: 15px; border-bottom: 3px solid transparent; margin-bottom: -2px; border-radius: 0; display: flex; align-items: center; gap: 8px; }
    nav button.on { border-color: var(--mat-sys-primary); color: var(--mat-sys-primary); font-weight: 600; }
    nav small { background: var(--mat-sys-surface-container-high); border-radius: 999px; padding: 2px 9px; font-size: 12px; }
    header input { margin: 6px 0; padding: 6px 10px; width: 220px; }
    .scroll { overflow-x: auto; }
    table { border-collapse: collapse; width: 100%; font-size: 13px; }
    th, td { border: 1px solid var(--mat-sys-outline-variant); padding: 5px 8px; text-align: left; white-space: nowrap; }
    thead th { background: var(--mat-sys-surface-container-low); position: sticky; top: 0; }
    th.sortable { cursor: pointer; }
    .badge { background: var(--mat-sys-primary); color: var(--mat-sys-on-primary); border-radius: 4px; padding: 0 5px; font-size: 11px; margin-left: 4px; }
    .filters th { background: var(--mat-sys-surface-container-lowest); padding: 3px; font-weight: 400; }
    .filters input, .filters select { width: 100%; box-sizing: border-box; border: 1px solid transparent; background: transparent; padding: 3px; font-size: 12px; }
    .filters input:focus, .filters select:focus { border-color: var(--mat-sys-primary); outline: 0; }
    .compare { display: flex; }
    .compare select { width: 40px; flex: none; }
    .na { color: var(--mat-sys-outline); display: block; text-align: center; }
    td.num { text-align: right; font-variant-numeric: tabular-nums; }
    tbody tr { cursor: pointer; }
    tbody tr:hover { background: var(--mat-sys-surface-container-low); }
    tbody.loading { opacity: 0.5; }
    .empty { text-align: center; padding: 32px; }
    footer { display: flex; gap: 12px; align-items: center; padding: 10px 0; font-size: 13px; color: var(--mat-sys-on-surface-variant); }
    .error { color: var(--mat-sys-error); }
    @media (max-width: 900px) {
      header { flex-direction: column-reverse; align-items: stretch; }
      header input { width: auto; }
      nav { display: flex; overflow-x: auto; white-space: nowrap; }
      footer { flex-wrap: wrap; }
    }
  `,
})
export class ProtoBrowseC {
  protected readonly store = inject(ProtoBrowseStore);
  protected readonly ops = COMPARE;
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** The first facet whose values are their own filter values (a relationship facet's buckets are labels, not ids). */
  protected readonly tabFacet = computed(
    () => this.store.facetNames().find((n) => !isRelationshipProperty(this.store.property(n)!)) ?? null,
  );
  protected readonly more = computed(() => Math.min(200, this.store.state().size + 50));

  protected can(c: PropertyResponse): boolean {
    return queryCapabilities(c).sortable;
  }

  protected kind(c: PropertyResponse): 'choice' | 'compare' | 'text' | 'none' {
    if (!queryCapabilities(c).filterable) {
      return 'none';
    }
    if (isRelationshipProperty(c) || c.facet || c.datatype === 'BOOLEAN') {
      return 'choice';
    }
    return c.datatype === 'STRING' || c.datatype === 'ANY_URI' ? 'text' : 'compare';
  }

  protected choices(name: string): [string, string][] {
    const property = this.store.property(name)!;
    if (isRelationshipProperty(property)) {
      return [...(this.store.lookups()[name] ?? [])];
    }
    if (property.datatype === 'BOOLEAN') {
      return [['true', 'yes'], ['false', 'no']];
    }
    return (this.store.facets()[name] ?? []).map((b) => [b.value, `${b.value} (${b.count})`]);
  }

  protected currentOp(name: string): FilterOperator {
    return this.store.clauses(name)[0]?.op ?? 'eq';
  }

  protected compare(name: string, op: string, value: string): void {
    this.store.replace(name, COMPARE.map(([o]) => o), value === '' ? [] : [{ property: name, op: op as FilterOperator, value }]);
  }

  protected inputType(c: PropertyResponse): string {
    return isRelationshipProperty(c) ? 'text' : c.datatype === 'DATE' ? 'date' : this.isNumber(c) ? 'number' : 'text';
  }

  protected isNumber(c: PropertyResponse): boolean {
    return !isRelationshipProperty(c) && ['INTEGER', 'LONG', 'DECIMAL', 'DOUBLE'].includes(c.datatype);
  }

  protected sortBadge(name: string): string {
    const sort = this.store.state().sort;
    const index = sort.findIndex((s) => s.property === name);
    if (index < 0) {
      return '';
    }
    return (sort[index].direction === 'desc' ? '↓' : '↑') + (sort.length > 1 ? index + 1 : '');
  }

  /** asc, then desc, then off. Shift keeps the other keys, so the API's multi-key sort is reachable. */
  protected sort(c: PropertyResponse, event: MouseEvent): void {
    if (!this.can(c)) {
      return;
    }
    const sort = this.store.state().sort;
    const current = sort.find((s) => s.property === c.name);
    const others = event.shiftKey ? sort.filter((s) => s.property !== c.name) : [];
    const next = !current ? [{ property: c.name, direction: 'asc' as const }] : current.direction === 'asc' ? [{ property: c.name, direction: 'desc' as const }] : [];
    this.store.update({ sort: [...others, ...next] });
  }

  protected search(value: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.store.update({ q: value.trim() || undefined }), 250);
  }
}
