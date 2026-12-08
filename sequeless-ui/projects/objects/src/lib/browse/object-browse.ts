import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnDestroy,
  OnInit,
  signal,
  Type,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import {
  ApiError,
  BrowseQueryState,
  BusinessObjectResponse,
  FacetBucketResponse,
  FilterClause,
  isRelationshipProperty,
  ObjectsClient,
  problemErrors,
  PropertyResponse,
  queryCapabilities,
  TypeDetailResponse,
  TypesClient,
  type ProblemErrorItem,
} from '@sequeless/core-api';
import { scrollPageToTop, SqNotice, SqPageHeader, SqProblemBanner } from '@sequeless/ui-kit';
import { filter, firstValueFrom, map } from 'rxjs';

import { facetableProperties, visibleColumns } from './browse-columns';
import { SqBrowseFilters } from './browse-filters';
import { BrowseQueryStateService, type BrowseView } from './browse-query-state.service';
import { BrowseColumnChoice, BrowseExtraColumn, GroupHead } from './browse-slots';
import { cellText, readable } from './browse-text';
import { SqBrowseRelatedRow } from './related/browse-related-row';
import {
  canExpand,
  firstHopOf,
  isPathName,
  referenceGroupHead,
  referenceGroupKey,
  relatedPage,
} from './related/related-paths';
import { isStateProperty, STATE_PROPERTY_NAME, stateLabel, stateProperties } from './related/state-property';
import { SqWhereBar } from './where-bar';

/** Rows per page the pager offers; the API caps the size at 200. */
const PAGE_SIZES = [10, 20, 50, 100, 200] as const;
/** Grouping works over the rows loaded, so it asks for as many as one page allows. */
const GROUP_SIZE = 200;
const DEFAULT_SIZE = 20;
const FIND_DELAY_MS = 300;
/** Where a results page remembers its own URL, so the object page can link back to it. */
const RESULTS_KEY = 'sq-results:';

interface Section {
  key: string;
  group: GroupHead | null;
  rows: readonly BusinessObjectResponse[];
}

/**
 * The results page of one type: a find box and a where line, the Filters, Sort and Columns menus, quick
 * tabs, group by a facet, a table or cards view, and a pinned pager. Every value comes from the API. The related
 * displays (related columns, group by a relationship, expandable rows, the state property) are the seam members below.
 */
@Component({
  selector: 'sq-object-browse',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgComponentOutlet, RouterLink, SqBrowseFilters, SqNotice, SqPageHeader, SqProblemBanner, SqWhereBar],
  providers: [BrowseQueryStateService],
  template: `
    <sq-page-header [title]="typeLabel()" [crumbs]="crumbs()">
      <a sqActions class="sq-btn primary" [routerLink]="['/objects', typeName(), 'new']">+ New</a>
    </sq-page-header>

    <div class="onebar">
      <div class="combo" [class.bad]="filterErrors().length > 0 || where.invalid()">
        <label class="find">
          <span>find</span>
          <input
            type="search"
            data-search
            placeholder="any text"
            [value]="query.state().q ?? ''"
            (input)="search($any($event.target).value)"
          />
        </label>
        <sq-where-bar
          #where
          [type]="typeName()"
          [value]="query.state().filter ?? ''"
          [errors]="filterErrors()"
          (applied)="onWhere($event)"
        />
      </div>
      <div class="acts">
        <sq-browse-filters
          [type]="typeName()"
          [properties]="filterProperties()"
          [facets]="facets()"
          [filters]="query.state().filters"
          (filtersChange)="onFilters($event)"
        />

        <details class="sq-menu end">
          <summary>{{ sortLabel() }}</summary>
          <div class="sq-pop">
            <label><input type="radio" name="sort" [checked]="!sort()" (change)="sortBy('')" /> Relevance</label>
            @for (p of sortable(); track p.name) {
              <label>
                <input type="radio" name="sort" [checked]="sort()?.property === p.name" (change)="sortBy(p.name)" />
                {{ p.label }}
              </label>
            }
            <button type="button" class="sq-btn" [disabled]="!sort()" (click)="flip()">
              {{ sort()?.direction === 'desc' ? 'Descending ↓' : 'Ascending ↑' }} (tap to flip)
            </button>
          </div>
        </details>

        <details class="sq-menu end">
          <summary>Columns</summary>
          <div class="sq-pop">
            @for (c of visible(); track c.name) {
              <label>
                <input type="checkbox" [checked]="isShown(c.name)" (change)="toggleColumn(c.name)" /> {{ c.label }}
              </label>
            }
            @for (choice of extraColumnChoices(); track choice.key; let i = $index, first = $first) {
              @if (first || extraColumnChoices()[i - 1]?.group !== choice.group) {
                <p class="rel-head">{{ choice.group }}</p>
              }
              <label>
                <input
                  type="checkbox"
                  [checked]="choice.checked"
                  [disabled]="choice.disabled"
                  [title]="choice.reason ?? ''"
                  (change)="toggleExtra(choice.key)"
                />
                {{ choice.label }}
              </label>
            }
            <button type="button" class="sq-btn" (click)="resetColumns()">Reset</button>
          </div>
        </details>

        <div class="sq-seg" role="group" aria-label="View">
          <button type="button" aria-label="Table view" [class.on]="view() === 'table'" (click)="setView('table')">☰</button>
          <button type="button" aria-label="Card view" [class.on]="view() === 'cards'" (click)="setView('cards')">▦</button>
        </div>
      </div>
    </div>
    @for (notice of where.notices(); track $index) {
      <sq-notice kind="error" [attr.data-where-error]="notice.parse ? '' : null">{{ notice.message }}</sq-notice>
    }

    <div class="strip">
      @if (tabFacet(); as facet) {
        <nav class="sq-pills" aria-label="Quick filter">
          <button type="button" class="sq-pill" [class.on]="!clausesOf(facet).length" (click)="setTab(facet, null)">All</button>
          @for (b of facets()[facet] ?? []; track b.value) {
            <button
              type="button"
              class="sq-pill"
              [class.on]="valueOf(facet) === b.value"
              (click)="setTab(facet, b.value)"
            >
              {{ b.label ?? readable(b.value) }} <small class="sq-badge">{{ b.count }}</small>
            </button>
          }
        </nav>
      }
      <label class="groupby">
        Group by
        <select class="sq-input" aria-label="Group by" (change)="setGroup($any($event.target).value)">
          <option value="" [selected]="!groupBy()">None</option>
          @for (p of groupOptions(); track p.name) {
            <option [value]="p.name" [selected]="groupBy() === p.name">{{ p.label }}</option>
          }
        </select>
      </label>
      <span class="found">
        <strong>{{ total() }}</strong> found
        @if (query.state().filters.length || query.state().q || query.state().filter) {
          <button type="button" class="sq-btn quiet sm" (click)="clearAll()">clear all</button>
        }
      </span>
    </div>

    @if (groupBy() && total() > rows().length) {
      <sq-notice kind="attention">
        Grouped over the {{ rows().length }} loaded of {{ total() }}: the groups and their counts leave out the rest.
      </sq-notice>
    }
    @if (error(); as problem) {
      <sq-problem-banner [problems]="problem" />
    }

    @if (view() === 'table') {
      <div class="sq-table-wrap" [class.loading]="loading()">
        <table class="sq-table pick">
          <thead>
            <tr>
              @if (expandable()) {
                <th class="x"><span class="sr">Related</span></th>
              }
              @for (c of shown(); track c.name) {
                <th [class.sortable]="isSortable(c)" [attr.aria-sort]="ariaSort(c.name)" (click)="headerSort(c)">
                  {{ c.label }} <span class="arrow">{{ arrow(c.name) }}</span>
                </th>
              }
              @for (extra of extraColumns(); track extra.key) {
                <th [title]="extra.title">{{ extra.label }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (s of sections(); track s.key) {
              @if (s.group; as g) {
                <tr class="grp" (click)="toggleGroup(s.key)">
                  <td [attr.colspan]="span()">
                    <button type="button" class="tw" [attr.aria-expanded]="!collapsed().has(s.key)">
                      {{ collapsed().has(s.key) ? '▸' : '▾' }}
                    </button>
                    <strong [class.quiet]="g.quiet">{{ g.title }}</strong>
                    @for (f of g.facts; track f.label) {
                      <span class="gfact"><i>{{ f.label }}</i> {{ f.text }}</span>
                    }
                    <small class="sq-badge count">{{ s.rows.length }}</small>
                    @if (g.link; as l) {
                      <a class="sq-link open" [routerLink]="l" (click)="$event.stopPropagation()">open →</a>
                    }
                  </td>
                </tr>
              }
              @if (!collapsed().has(s.key)) {
                @for (row of s.rows; track row.id) {
                  <tr [routerLink]="['/objects', typeName(), row.id]">
                    @if (expandable()) {
                      <td class="x">
                        <button
                          type="button"
                          class="tw"
                          [attr.aria-expanded]="expanded().has(row.id)"
                          aria-label="Show related objects"
                          (click)="$event.stopPropagation(); toggleRow(row.id)"
                        >{{ expanded().has(row.id) ? '▾' : '▸' }}</button>
                      </td>
                    }
                    @for (c of shown(); track c.name) {
                      <td [class.num]="isNumber(c)">{{ cell(row, c) }}</td>
                    }
                    @for (extra of extraColumns(); track extra.key) {
                      <td>{{ extra.text(row) }}</td>
                    }
                  </tr>
                  @if (expanded().has(row.id) && rowDetail(); as detail) {
                    <tr class="exp">
                      <td [attr.colspan]="span()">
                        <ng-container *ngComponentOutlet="detail; inputs: { row: row, typeName: typeName() }" />
                      </td>
                    </tr>
                  }
                }
              }
            } @empty {
              <tr><td class="sq-empty" [attr.colspan]="span()">Nothing matches. Remove a condition to widen the search.</td></tr>
            }
          </tbody>
        </table>
      </div>
    } @else {
      <div [class.loading]="loading()">
        @for (s of sections(); track s.key) {
          @if (s.group; as g) {
            <div class="ghead">
              <button type="button" [attr.aria-expanded]="!collapsed().has(s.key)" (click)="toggleGroup(s.key)">
                <span class="tw">{{ collapsed().has(s.key) ? '▸' : '▾' }}</span>
                <strong [class.quiet]="g.quiet">{{ g.title }}</strong>
                <small class="sq-badge count">{{ s.rows.length }}</small>
              </button>
              @if (g.link; as l) {
                <a class="sq-link open" [routerLink]="l">open →</a>
              }
            </div>
          }
          @if (!collapsed().has(s.key)) {
            <div class="cards" [class.grouped]="s.group">
              @for (row of s.rows; track row.id) {
                <div class="sq-card card">
                  <a class="ctitle" [routerLink]="['/objects', typeName(), row.id]">
                    <strong>{{ cell(row, shown()[0]) || row.id }}</strong>
                  </a>
                  @if (row.state) {
                    <span class="sq-badge state">{{ row.state }}</span>
                  }
                  <dl class="sq-kv">
                    @for (c of shown().slice(1); track c.name) {
                      @if (cell(row, c); as v) {
                        <div><dt>{{ c.label }}</dt><dd>{{ v }}</dd></div>
                      }
                    }
                    @for (extra of extraColumns(); track extra.key) {
                      <div><dt>{{ extra.label }}</dt><dd>{{ extra.text(row) }}</dd></div>
                    }
                  </dl>
                  @if (expandable()) {
                    <button
                      type="button"
                      class="sq-btn block relbtn"
                      [attr.aria-expanded]="expanded().has(row.id)"
                      (click)="toggleRow(row.id)"
                    >{{ expanded().has(row.id) ? '▾ Hide related' : '▸ Related objects' }}</button>
                  }
                  @if (expanded().has(row.id) && rowDetail(); as detail) {
                    <ng-container *ngComponentOutlet="detail; inputs: { row: row, typeName: typeName() }" />
                  }
                </div>
              }
            </div>
          }
        } @empty {
          <p class="sq-empty">Nothing matches. Remove a condition to widen the search.</p>
        }
      </div>
    }

    <footer class="sq-pager pager">
      <label>
        <span class="wide">Rows per page</span>
        <select aria-label="Rows per page" (change)="setSize(+$any($event.target).value)">
          @for (s of pageSizes; track s) {
            <option [value]="s" [selected]="s === query.state().size">{{ s }}</option>
          }
        </select>
      </label>
      <span>{{ from() }}–{{ to() }} of {{ total() }}</span>
      <span class="pages">
        <button type="button" class="sq-btn icon wide" [disabled]="page() === 0" aria-label="First page" (click)="go(0)">«</button>
        <button type="button" class="sq-btn icon" [disabled]="page() === 0" aria-label="Previous page" (click)="go(page() - 1)">‹</button>
        <span class="wide">Page {{ page() + 1 }} of {{ pages() }}</span>
        <button type="button" class="sq-btn icon" [disabled]="page() >= pages() - 1" aria-label="Next page" (click)="go(page() + 1)">›</button>
        <button type="button" class="sq-btn icon wide" [disabled]="page() >= pages() - 1" aria-label="Last page" (click)="go(pages() - 1)">»</button>
      </span>
    </footer>
  `,
  styles: `
    /* Phone first; the wide layout is added at 901px. The look of the parts (header, menus, pills, table, cards,
       badges, notices, pager) is the shared component set; what is here is this page's own layout. */
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .loading { opacity: 0.55; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }

    /* The one bar: find and where, as two halves of one field. The where half and its suggestions are in where-bar. */
    .onebar { position: relative; display: grid; gap: 8px; margin: 0 0 8px; }
    .combo { display: grid; border: 2px solid var(--sq-brand-600); border-radius: var(--sq-radius-md); background: var(--sq-paper-0); overflow: hidden; }
    /* Keyboard focus shows on the box, since the inputs have no outline of their own. */
    .combo:focus-within { box-shadow: var(--sq-focus-ring); }
    .combo.bad { border-color: var(--sq-danger); }
    .combo label { display: flex; align-items: center; gap: 8px; padding: 0 12px; min-width: 0; }
    .combo label:focus-within { background: var(--sq-brand-50); }
    .combo span { font-weight: 600; font-size: var(--sq-text-sm); color: var(--sq-brand-700); }
    .combo input { flex: 1; min-width: 0; min-height: 40px; border: 0 !important; box-shadow: none !important; background: transparent; padding: 0; }
    /* On phones the popovers hang from the whole row, not from one narrow button, so none is cut off at the screen edge. */
    .acts { position: relative; display: flex; gap: 8px; align-items: center; }
    .acts .sq-menu { position: static; flex: 1; min-width: 0; }
    .acts .sq-menu > summary { display: block; padding: 0 8px; line-height: 38px; text-align: center; overflow: hidden; text-overflow: ellipsis; }
    .acts .end .sq-pop { left: auto; right: 0; }
    .acts .sq-pop { max-height: 60vh; overflow: auto; }
    .rel-head { margin: 8px 0 0; padding: 8px 8px 0; border-top: 1px solid var(--sq-line); font-size: var(--sq-text-sm); font-weight: 600; }

    .strip { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin-bottom: 12px; }
    .groupby { display: inline-flex; align-items: center; gap: 8px; min-width: 0; font-size: var(--sq-text-sm); color: var(--sq-ink-700); white-space: nowrap; }
    .groupby select { width: auto; max-width: 180px; }
    .found { margin-left: auto; font-size: var(--sq-text-md); white-space: nowrap; }

    /* Table: sortable heads, the twisty column, group rows and the row opened in place. */
    th.sortable { cursor: pointer; }
    .arrow { color: var(--sq-brand-600); }
    .tw { border: 0 !important; background: none !important; min-height: 0 !important; padding: 4px 8px; font-size: var(--sq-text-md); color: var(--sq-brand-700); }
    .sq-table th.x, .sq-table td.x { width: 32px; padding: 4px 0 4px 8px; }
    tr.grp td { background: var(--sq-paper-100); padding: 8px 12px 8px 4px; white-space: normal; }
    .sq-table.pick tr.grp:hover { background: none; }
    .gfact { display: inline-block; margin-left: 12px; font-size: var(--sq-text-sm); color: var(--sq-ink-700); }
    .gfact i { font-style: normal; font-size: var(--sq-text-xs); color: var(--sq-ink-500); }
    .count { margin-left: 12px; }
    .open { margin-left: 12px; white-space: nowrap; }
    .sq-table.pick tr.exp, .sq-table.pick tr.exp:hover { background: var(--sq-paper-50); cursor: default; }
    tr.exp td { white-space: normal; padding: 12px 16px 16px 48px; }

    /* Cards, and the heading of a group of them. */
    .cards { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
    .cards.grouped { margin-bottom: 16px; }
    .card { overflow-wrap: anywhere; }
    .card .sq-badge.state { float: right; }
    .card dl { margin-top: 12px; }
    .ctitle { color: inherit; text-decoration: none; }
    .relbtn { margin-top: 12px; justify-content: flex-start; color: var(--sq-brand-700); }
    .ghead { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 12px 0 8px; padding: 4px 12px 4px 0; background: var(--sq-paper-100); border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); }
    .ghead button { display: flex; align-items: center; gap: 8px; background: none; border: 0; cursor: pointer; }
    .ghead .count, .ghead .open { margin-left: 0; flex: none; }

    /* Pinned: sticks to the bottom of the scrolling page while the results pass under it, and comes to rest in its
       own place after the last row. Below the popovers and the suggestions. */
    .pager { position: sticky; bottom: 0; z-index: 20; flex-wrap: nowrap; margin-top: 12px; padding: 8px 0; background: var(--sq-paper-50); border-top: 1px solid var(--sq-line); box-shadow: 0 -6px 12px -8px rgb(from var(--sq-ink-900) r g b / 0.25); }
    .pager .wide { display: none; }
    .pages { display: inline-flex; align-items: center; gap: 4px; }

    @media (min-width: 901px) {
      .onebar { grid-template-columns: minmax(0, 1fr) auto; align-items: stretch; }
      .combo { grid-template-columns: minmax(180px, 1fr) minmax(0, 2.4fr); }
      .acts .sq-menu { position: relative; flex: none; }
      .acts .sq-menu > summary { padding: 0 16px; line-height: 34px; }
      .cards { grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); }
      .pager .wide { display: revert; }
      .pager .sq-btn.wide { display: inline-flex; }
    }
  `,
})
export class SqObjectBrowse implements OnInit, OnDestroy {
  protected readonly query = inject(BrowseQueryStateService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly objects = inject(ObjectsClient);
  private readonly types = inject(TypesClient);

  private readonly params = toSignal(this.route.paramMap.pipe(map((p) => p.get('type') ?? '')), {
    requireSync: true,
  });
  protected readonly typeName = this.params;
  protected readonly pageSizes = PAGE_SIZES;
  protected readonly readable = readable;

  readonly type = signal<TypeDetailResponse | null>(null);
  protected readonly typeLabel = computed(() => this.type()?.label ?? this.typeName());
  protected readonly crumbs = computed(() => [
    { label: 'Objects', link: ['/objects'] },
    { label: this.typeLabel() },
  ]);
  readonly rows = signal<readonly BusinessObjectResponse[]>([]);
  readonly total = signal(0);
  readonly facets = signal<Record<string, readonly FacetBucketResponse[]>>({});
  readonly loading = signal(false);
  readonly error = signal<ApiError | null>(null);
  /** Problems the last browse reported for the filter; the notices under the bar show each one. */
  readonly filterErrors = signal<readonly ProblemErrorItem[]>([]);

  protected readonly view = computed<BrowseView>(() => this.query.layout().view);
  protected readonly visible = computed(() => {
    const type = this.type();
    return type ? visibleColumns(type) : [];
  });
  /** The shown columns: the chosen names in `cols`, or every visible one except `description`. */
  protected readonly shown = computed(() => {
    const cols = this.query.layout().cols;
    if (cols === null) {
      return this.visible().filter((c) => c.name !== 'description');
    }
    return this.visible().filter((c) => cols.includes(c.name));
  });
  protected isShown(name: string): boolean {
    return this.shown().some((c) => c.name === name);
  }
  /** Every property the page knows: the type's own and the pseudo properties of the seam. */
  protected readonly allProperties = computed<readonly PropertyResponse[]>(() => [
    ...(this.type()?.properties ?? []),
    ...this.extraProperties(),
  ]);
  protected readonly facetNames = computed(() => {
    const type = this.type();
    const extra = this.extraProperties().filter((p) => p.facet).map((p) => p.name);
    return type ? [...facetableProperties(type), ...extra] : [];
  });
  protected readonly filterProperties = computed<readonly PropertyResponse[]>(() => this.allProperties());
  /** The state when the type has a state machine; else the first facet that is not a relationship. */
  protected readonly tabFacet = computed(() => {
    if (this.type()?.stateMachine) {
      return STATE_PROPERTY_NAME;
    }
    const facet = this.facetNames().find((name) => {
      const property = this.allProperties().find((p) => p.name === name);
      return property !== undefined && !isRelationshipProperty(property);
    });
    return facet ?? null;
  });
  protected readonly groupOptions = computed<PropertyResponse[]>(() => {
    const facet = this.tabFacet();
    return this.allProperties().filter(
      (p) =>
        (p.name === facet && !isRelationshipProperty(p)) ||
        (isRelationshipProperty(p) && !p.hidden && p.cardinalityMax === 1),
    );
  });

  protected readonly sort = computed(() => this.query.state().sort[0]);
  protected readonly sortLabel = computed(() => {
    const sort = this.sort();
    if (!sort) {
      return 'Sort';
    }
    const label = this.allProperties().find((p) => p.name === sort.property)?.label ?? sort.property;
    return (sort.direction === 'desc' ? '↓ ' : '↑ ') + label;
  });
  protected readonly sortable = computed(() => [
    ...this.shown().filter((c) => this.isSortable(c)),
    ...this.extraProperties().filter((p) => this.isSortable(p)),
  ]);
  protected readonly page = computed(() => this.query.state().page);
  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.query.state().size)));
  protected readonly from = computed(() => (this.total() === 0 ? 0 : this.page() * this.query.state().size + 1));
  protected readonly to = computed(() => this.page() * this.query.state().size + this.rows().length);

  protected readonly groupBy = computed(() => this.query.layout().group);
  protected readonly collapsed = signal<ReadonlySet<string>>(new Set());
  private sizeBeforeGrouping: number | null = null;
  protected readonly sections = computed<Section[]>(() => {
    const rows = this.rows();
    const property = this.allProperties().find((p) => p.name === this.groupBy());
    if (!property) {
      return rows.length ? [{ key: '', group: null, rows }] : [];
    }
    const byKey = new Map<string, BusinessObjectResponse[]>();
    for (const row of rows) {
      const key = this.groupKey(row, property);
      byKey.set(key, [...(byKey.get(key) ?? []), row]);
    }
    return [...byKey]
      .map(([key, members]) => ({
        key: key || '(none)',
        group: this.groupHead(property, key, members),
        rows: members,
      }))
      .sort((a, b) => Number(a.group?.quiet) - Number(b.group?.quiet) || (a.group?.title ?? '').localeCompare(b.group?.title ?? ''));
  });

  // Seam for U-RES-2. Each member reads the related page, the state property or the row component.
  // The related page is created here, in a field initializer, because it creates a resource for the target types.
  /** Columns after the normal ones: the State column and the chosen related paths. Rendered, not sortable. */
  protected readonly extraColumns = computed<readonly BrowseExtraColumn[]>(
    relatedPage(this.type, this.query.layout, this.types).columns,
  );
  /** Entries of the Columns menu that are not normal columns: the related paths of the type. */
  protected readonly extraColumnChoices = computed<readonly BrowseColumnChoice[]>(
    relatedPage(this.type, this.query.layout, this.types).choices,
  );
  /** Relationship names to expand, sent as `expand`: the group, then the chosen paths, at most three. */
  protected readonly expandNames = computed<readonly string[]>(
    relatedPage(this.type, this.query.layout, this.types).expandNames,
  );
  /** Pseudo properties that join the Filters menu, the Sort menu, the facets and the tab choices. */
  protected readonly extraProperties = computed<readonly PropertyResponse[]>(() => stateProperties(this.type()));
  /** The component shown under an expanded row, with the row and the type name as inputs. */
  protected readonly rowDetail = computed<Type<unknown> | null>(() => SqBrowseRelatedRow);
  /** Whether rows can be expanded: when true the table shows a toggle cell and the cards a toggle button. */
  protected readonly expandable = computed(() => true);
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());

  private findTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    scrollPageToTop();
    // Reload whenever the type or the URL-backed browse state changes; facets need the type first.
    effect(() => {
      const type = this.type();
      const state = this.query.state();
      const expand = this.expandNames();
      if (type !== null) {
        untracked(() => void this.load(state, expand));
      }
    });
    // The object page links back here: remember this results page's own URL under its type.
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        map((event) => event.urlAfterRedirects),
        takeUntilDestroyed(),
      )
      .subscribe((url) => {
        if (url.split('?')[0] === `/objects/${this.typeName()}`) {
          sessionStorage.setItem(RESULTS_KEY + this.typeName(), url);
        }
      });
  }

  ngOnInit(): void {
    void firstValueFrom(this.types.describe(this.typeName())).then((type) => this.type.set(type));
  }

  ngOnDestroy(): void {
    clearTimeout(this.findTimer);
  }

  protected cell(row: BusinessObjectResponse, column: PropertyResponse | undefined): string {
    return column ? cellText(row, column) : '';
  }

  protected isSortable(column: PropertyResponse): boolean {
    return !isRelationshipProperty(column) && (column.sortable ?? queryCapabilities(column).sortable);
  }

  protected isNumber(column: PropertyResponse): boolean {
    return !isRelationshipProperty(column) && ['INTEGER', 'LONG', 'DECIMAL', 'DOUBLE'].includes(column.datatype);
  }

  protected clausesOf(name: string): readonly FilterClause[] {
    return this.query.state().filters.filter((c) => c.property === name);
  }

  protected valueOf(name: string): string {
    const value = this.clausesOf(name).find((c) => c.op === 'eq')?.value;
    return typeof value === 'string' ? value : '';
  }

  // Find, where, filters
  /** The find box: after a pause in typing, `q` is set; typed text replaces the history entry. */
  protected search(value: string): void {
    clearTimeout(this.findTimer);
    this.findTimer = setTimeout(
      () => void this.query.update({ q: value.trim() || undefined }, { replace: true }),
      FIND_DELAY_MS,
    );
  }

  protected onWhere(text: string): void {
    void this.query.update({ filter: text === '' ? undefined : text }, { replace: true });
  }

  protected onFilters(filters: readonly FilterClause[]): void {
    void this.query.update({ filters: [...filters] });
  }

  protected clearAll(): void {
    void this.query.update({ filters: [], q: undefined, filter: undefined });
  }

  /** Sets the quick tab's facet to one value, or clears it for All. */
  protected setTab(name: string, value: string | null): void {
    const others = this.query.state().filters.filter((c) => c.property !== name);
    void this.query.update({
      filters: value === null ? others : [...others, { property: name, op: 'eq', value }],
    });
  }

  // Sort, columns, view, paging, grouping
  protected sortBy(name: string): void {
    void this.query.update({ sort: name ? [{ property: name, direction: this.sort()?.direction ?? 'asc' }] : [] });
  }

  protected flip(): void {
    const sort = this.sort();
    if (sort) {
      void this.query.update({
        sort: [{ property: sort.property, direction: sort.direction === 'asc' ? 'desc' : 'asc' }],
      });
    }
  }

  protected headerSort(column: PropertyResponse): void {
    if (!this.isSortable(column)) {
      return;
    }
    const sort = this.sort();
    const next =
      sort?.property !== column.name
        ? [{ property: column.name, direction: 'asc' as const }]
        : sort.direction === 'asc'
          ? [{ property: column.name, direction: 'desc' as const }]
          : [];
    void this.query.update({ sort: next });
  }

  protected arrow(name: string): string {
    const sort = this.sort();
    return sort?.property === name ? (sort.direction === 'desc' ? '↓' : '↑') : '';
  }

  protected ariaSort(name: string): string | null {
    const sort = this.sort();
    return sort?.property === name ? (sort.direction === 'desc' ? 'descending' : 'ascending') : null;
  }

  protected toggleColumn(name: string): void {
    const names = this.shown().map((c) => c.name);
    const next = names.includes(name) ? names.filter((n) => n !== name) : [...names, name];
    // Names the page does not show as columns (a path or a seam column) stay in the URL as they were.
    const kept = (this.query.layout().cols ?? []).filter((n) => !this.visible().some((c) => c.name === n));
    void this.query.update({ cols: [...next, ...kept] });
  }

  protected resetColumns(): void {
    void this.query.update({ cols: null });
  }

  /** Adds or removes one related path column. A path through a fourth relationship is refused. */
  protected toggleExtra(key: string): void {
    const base = this.query.layout().cols ?? this.shown().map((c) => c.name);
    const chosen = base.includes(key);
    const first = firstHopOf(key);
    if (!chosen && first !== null && !canExpand(this.expandNames(), first)) {
      return;
    }
    void this.query.update({ cols: chosen ? base.filter((name) => name !== key) : [...base, key] });
  }

  protected setView(view: BrowseView): void {
    void this.query.update({ view });
  }

  protected go(page: number): void {
    void this.query.update({ page });
  }

  protected setSize(size: number): void {
    void this.query.update({ size, page: 0 });
  }

  /**
   * Grouping runs over the rows loaded, so it asks for as many as the API gives in one page; leaving the grouping
   * restores the size the page had before.
   */
  protected setGroup(name: string): void {
    this.collapsed.set(new Set());
    const size = this.query.state().size;
    if (name && size < GROUP_SIZE) {
      this.sizeBeforeGrouping = size;
      void this.query.update({ group: name, size: GROUP_SIZE, page: 0 });
    } else if (!name) {
      // A deep link that opened with 200 rows and a group has no remembered size: fall back to the default.
      const restored = this.sizeBeforeGrouping ?? (size === GROUP_SIZE ? DEFAULT_SIZE : size);
      this.sizeBeforeGrouping = null;
      void this.query.update({ group: name, size: restored, page: 0 });
    } else {
      void this.query.update({ group: name });
    }
  }

  protected toggleGroup(key: string): void {
    this.collapsed.update((set) => flip(set, key));
  }

  protected toggleRow(id: string): void {
    this.expanded.update((set) => flip(set, id));
  }

  // Group keys and headings: each property kind has its own key and heading.
  /**
   * The key of a row's group: the referenceId of a relationship, the state of a state row, else the first value of
   * the attribute.
   */
  protected groupKey(row: BusinessObjectResponse, property: PropertyResponse): string {
    if (isRelationshipProperty(property)) {
      return referenceGroupKey(row, property.name);
    }
    if (isStateProperty(property)) {
      return row.state ?? '';
    }
    const value = row.properties[property.name];
    const first = Array.isArray(value) ? value[0] : value;
    return first === null || first === undefined ? '' : String(first);
  }

  /** The heading of a group. */
  protected groupHead(property: PropertyResponse, key: string, rows: readonly BusinessObjectResponse[]): GroupHead {
    if (key === '') {
      return { title: `No ${property.label}`, facts: [], link: null, quiet: true };
    }
    if (isStateProperty(property)) {
      return { title: stateLabel(this.type()?.stateMachine, key), facts: [], link: null, quiet: false };
    }
    if (!isRelationshipProperty(property)) {
      return { title: readable(key), facts: [], link: null, quiet: false };
    }
    const targets = relatedPage(this.type, this.query.layout, this.types).targets();
    return referenceGroupHead(property, key, rows, targets.get(property.targetTypeIri));
  }

  /** Called when the API rejects expanded relationships: unchecks the last related path. The error still shows. */
  protected onExpandRejected(error: ApiError): void {
    void error;
    const cols = this.query.layout().cols ?? [];
    const last = cols.filter(isPathName).at(-1);
    if (last !== undefined) {
      void this.query.update({ cols: cols.filter((name) => name !== last) });
    }
  }

  protected span(): number {
    return (this.expandable() ? 1 : 0) + this.shown().length + this.extraColumns().length;
  }

  // Loading
  /**
   * Overlapping loads are not cancelled: a slow earlier response can land after a later one, so the page may show an
   * earlier query for a moment. Accepted for U-RES-1; cancellation is a follow-up.
   */
  private async load(state: BrowseQueryState, expand: readonly string[]): Promise<void> {
    this.loading.set(true);
    const request = this.query.withFacets(
      { ...state, expand: expand.length > 0 ? [...expand] : undefined },
      this.facetNames(),
    );
    try {
      const result = await firstValueFrom(this.objects.browse(this.typeName(), request));
      this.rows.set(result.items);
      this.total.set(result.totalItems);
      this.facets.set(result.facets);
      this.error.set(null);
      this.filterErrors.set([]);
    } catch (err) {
      const error = err as ApiError;
      if (error.slug === 'invalid-filter') {
        // Keep the last good rows; the where line shows each message.
        this.filterErrors.set(problemErrors(error));
        this.error.set(null);
      } else {
        this.error.set(error);
        this.filterErrors.set([]);
        if (expand.length > 0 && error.slug === 'invalid-query') {
          this.onExpandRejected(error);
        }
      }
    } finally {
      this.loading.set(false);
    }
  }
}

function flip(set: ReadonlySet<string>, key: string): ReadonlySet<string> {
  const next = new Set(set);
  if (!next.delete(key)) {
    next.add(key);
  }
  return next;
}
