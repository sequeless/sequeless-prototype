import { Component, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import type { PageEvent } from '@angular/material/paginator';
import type { Sort } from '@angular/material/sort';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  ApiError,
  BrowseQueryState,
  BusinessObjectResponse,
  FacetBucketResponse,
  FilterClause,
  ObjectsClient,
  queryCapabilities,
  TypeDetailResponse,
  TypesClient,
} from '@sequeless/core-api';
import { landingCrumb, SqPageHeader, SqProblemBanner } from '@sequeless/ui-kit';
import { firstValueFrom, map } from 'rxjs';

import { facetableProperties, PAGE_SIZE_OPTIONS, visibleColumns } from './browse-columns';
import { BrowseQueryStateService } from './browse-query-state.service';
import { SqFilterPanel } from './filter-panel';
import { FilterErrors, mapViolationsToFilters } from './violation-mapping';

/**
 * Generic table of one object type. Columns, facets, operators and paging all derive from
 * TypeDetailResponse; there is no per-type code. Every change to the query goes through the URL via
 * BrowseQueryStateService.
 */
@Component({
  selector: 'sq-object-browse',
  imports: [RouterLink, SqPageHeader, SqProblemBanner, SqFilterPanel],
  providers: [BrowseQueryStateService],
  template: `
    <sq-page-header [title]="type()?.label ?? typeName()" [crumbs]="crumbs()">
      <a sqActions class="sq-btn primary" [routerLink]="['/objects', typeName(), 'new']">+ New</a>
    </sq-page-header>
    @if (error(); as error) {
      <sq-problem-banner [problems]="error" />
    }

    <form class="sq-field-row search" role="search" (submit)="submitSearch($event, search.value)">
      <input #search class="sq-input" type="search" aria-label="Search" placeholder="Search…" data-search [value]="query.state().q ?? ''" />
      <button type="submit" class="sq-btn" data-search-submit>Search</button>
    </form>

    @if (type(); as type) {
      <sq-filter-panel
        [type]="type"
        [filters]="query.state().filters"
        [facets]="facets()"
        [errors]="filterErrors()"
        (filtersChange)="onFiltersChange($event)"
      />
    } @else if (!error()) {
      <p class="sq-hint">Loading…</p>
    }

    <div class="sq-table-wrap">
      <table class="sq-table pick">
        <thead>
          <tr>
            @for (column of columns(); track column.name) {
              <th [attr.aria-sort]="sortOf(column.name) === 'asc' ? 'ascending' : sortOf(column.name) === 'desc' ? 'descending' : null">
                @if (isSortable(column.name)) {
                  <button type="button" class="sort" [attr.data-sort]="column.name" (click)="toggleSort(column.name)">
                    {{ column.label }} <i aria-hidden="true">{{ sortOf(column.name) === 'asc' ? '↑' : sortOf(column.name) === 'desc' ? '↓' : '' }}</i>
                  </button>
                } @else {
                  {{ column.label }}
                }
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.id) {
            <tr [routerLink]="['/objects', typeName(), row.id]" [attr.data-row]="row.id">
              @for (column of columns(); track column.name) {
                <td>{{ row.properties[column.name] }}</td>
              }
            </tr>
          } @empty {
            <tr><td class="sq-empty" [attr.colspan]="columns().length || 1">Nothing matches.</td></tr>
          }
        </tbody>
      </table>
    </div>
    <footer class="sq-pager pager">
      <label>
        Rows per page
        <select aria-label="Rows per page" (change)="setSize(+$any($event.target).value)">
          @for (n of pageSizes; track n) {
            <option [value]="n" [selected]="n === query.state().size">{{ n }}</option>
          }
        </select>
      </label>
      <span>{{ rangeText() }}</span>
      <span class="pages">
        <button type="button" class="sq-btn icon" aria-label="Previous page" [disabled]="query.state().page === 0" (click)="goPage(query.state().page - 1)">‹</button>
        <button type="button" class="sq-btn icon" aria-label="Next page" [disabled]="(query.state().page + 1) * query.state().size >= total()" (click)="goPage(query.state().page + 1)">›</button>
      </span>
    </footer>
  `,
  styles: `
    :host { display: block; padding-bottom: 48px; }
    .search { max-width: 560px; margin-bottom: 12px; }
    .sort { display: inline-flex; gap: 4px; min-height: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; letter-spacing: inherit; text-transform: inherit; cursor: pointer; }
    .sort:hover { background: none; color: var(--sq-brand-700); }
    .sort i { font-style: normal; }
    .pager { margin-top: 12px; }
  `,
})
export class SqObjectBrowse implements OnInit {
  protected readonly query = inject(BrowseQueryStateService);
  private readonly route = inject(ActivatedRoute);
  private readonly objects = inject(ObjectsClient);
  private readonly types = inject(TypesClient);

  private readonly params = toSignal(this.route.paramMap.pipe(map((p) => p.get('type') ?? '')), {
    requireSync: true,
  });
  protected readonly typeName = this.params;
  protected readonly pageSizes = PAGE_SIZE_OPTIONS;

  readonly type = signal<TypeDetailResponse | null>(null);
  readonly rows = signal<readonly BusinessObjectResponse[]>([]);
  readonly total = signal(0);
  readonly facets = signal<Record<string, readonly FacetBucketResponse[]>>({});
  readonly error = signal<ApiError | null>(null);
  readonly filterErrors = signal<FilterErrors>({ byIndex: new Map(), unmatched: [] });

  readonly columns = computed(() => {
    const type = this.type();
    return type ? visibleColumns(type) : [];
  });
  readonly columnNames = computed(() => this.columns().map((c) => c.name));
  readonly facetNames = computed(() => {
    const type = this.type();
    return type ? facetableProperties(type) : [];
  });
  readonly activeSort = computed(() => this.query.state().sort[0]?.property ?? '');
  protected readonly crumbs = computed(() => [landingCrumb('objects'), { label: this.type()?.label ?? this.typeName() }]);
  protected readonly rangeText = computed(() => {
    const { page, size } = this.query.state();
    const total = this.total();
    return total === 0 ? '0 of 0' : `${page * size + 1}–${Math.min(total, (page + 1) * size)} of ${total}`;
  });
  constructor() {
    // Reload whenever the type or the URL-backed browse state changes; facets need the type first.
    effect(() => {
      const type = this.type();
      const state = this.query.state();
      if (type !== null) {
        untracked(() => void this.load(state));
      }
    });
  }

  async ngOnInit(): Promise<void> {
    const type = await firstValueFrom(this.types.describe(this.typeName()));
    this.type.set(type);
  }

  isSortable(name: string): boolean {
    const property = this.type()?.properties.find((p) => p.name === name);
    return property !== undefined && queryCapabilities(property).sortable;
  }

  onFiltersChange(filters: readonly FilterClause[]): void {
    void this.query.update({ filters });
  }

  /** An empty term yields q undefined, which removes q from the URL; a new term resets the page. */
  submitSearch(event: Event, term: string): void {
    event.preventDefault();
    const trimmed = term.trim();
    void this.query.update({ q: trimmed === '' ? undefined : trimmed });
  }

  onPage(event: PageEvent): void {
    void this.query.update({ page: event.pageIndex, size: event.pageSize });
  }

  /** The direction this column is sorted in, or '' when it is not the sorted one. */
  protected sortOf(name: string): string {
    const first = this.query.state().sort[0];
    return first?.property === name ? first.direction : '';
  }

  /** A header click: ascending, then descending, then unsorted, as the Material sort header went. */
  protected toggleSort(name: string): void {
    const now = this.sortOf(name);
    this.onSort({ active: name, direction: now === '' ? 'asc' : now === 'asc' ? 'desc' : '' });
  }

  protected goPage(page: number): void {
    void this.query.update({ page, size: this.query.state().size });
  }

  protected setSize(size: number): void {
    void this.query.update({ page: 0, size });
  }

  onSort(sort: Sort): void {
    const sorted = sort.direction === '' ? [] : [{ property: sort.active, direction: sort.direction }];
    void this.query.update({ sort: sorted });
  }

  private async load(state: BrowseQueryState): Promise<void> {
    try {
      const result = await firstValueFrom(
        this.objects.browse(this.typeName(), this.query.withFacets(state, this.facetNames())),
      );
      this.rows.set(result.items);
      this.total.set(result.totalItems);
      this.facets.set(result.facets);
      this.error.set(null);
      this.filterErrors.set({ byIndex: new Map(), unmatched: [] });
    } catch (err) {
      const error = err as ApiError;
      this.error.set(error);
      this.filterErrors.set(mapViolationsToFilters(state.filters, error));
    }
  }
}
