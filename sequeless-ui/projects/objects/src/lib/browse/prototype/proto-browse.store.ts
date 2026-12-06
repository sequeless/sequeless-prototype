/**
 * PROTOTYPE, throwaway. The data every browse variant shares: the type, the URL-backed query, one page of
 * results, facet buckets, and an id-to-label lookup for relationship values. Only the rendering differs
 * per variant. Read-only: it calls GET /api/types/{type} and GET /api/objects/{type} and nothing else.
 */
import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { resolveVariant } from '@sequeless/ui-kit';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  fromQueryParamMap,
  isRelationshipProperty,
  ObjectsClient,
  queryCapabilities,
  toHttpParams,
  TypesClient,
} from '@sequeless/core-api';
import type {
  ApiError,
  BrowseQueryState,
  BusinessObjectResponse,
  FacetBucketResponse,
  FilterClause,
  FilterOperator,
  PropertyResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';
import { firstValueFrom, map } from 'rxjs';

import { facetableProperties, visibleColumns } from '../browse-columns';
import { displayLabel, ProtoJoin, targetName } from './proto-join';

export type Lookup = ReadonlyMap<string, string>;

@Injectable()
export class ProtoBrowseStore {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly objects = inject(ObjectsClient);
  private readonly types = inject(TypesClient);
  private readonly join = inject(ProtoJoin);

  readonly typeName = toSignal(this.route.paramMap.pipe(map((p) => p.get('type') ?? '')), { initialValue: '' });
  /** The `?variant=` value as written; kept in the URL as it is while the filters change. */
  private readonly variantParam = toSignal(this.route.queryParamMap.pipe(map((p) => p.get('variant'))), { initialValue: null });
  /** The variant showing: F, the winner, when the URL names none; '' for the original page. */
  readonly variant = computed(() => resolveVariant(this.variantParam(), 'F'));
  readonly state = toSignal(
    this.route.queryParamMap.pipe(
      map((params) => {
        const record: Record<string, string | readonly string[]> = {};
        for (const key of params.keys) {
          const values = params.getAll(key);
          record[key] = values.length === 1 ? values[0] : values;
        }
        return fromQueryParamMap(record);
      }),
    ),
    { requireSync: true },
  );

  readonly type = signal<TypeDetailResponse | null>(null);
  readonly rows = signal<readonly BusinessObjectResponse[]>([]);
  readonly total = signal(0);
  readonly facets = signal<Record<string, readonly FacetBucketResponse[]>>({});
  readonly error = signal<ApiError | null>(null);
  readonly loading = signal(false);
  /** The last request sent, shown under every variant so the reader sees what the API was asked. */
  readonly lastRequest = signal('');
  /** property name -> (object id -> display label), fetched from the target type. A workaround, see the gap note. */
  readonly lookups = signal<Record<string, Lookup>>({});

  readonly columns = computed(() => (this.type() ? visibleColumns(this.type()!) : []));
  readonly filterable = computed(() => this.columns().filter((p) => queryCapabilities(p).filterable));
  readonly facetNames = computed(() => (this.type() ? facetableProperties(this.type()!) : []));

  constructor() {
    effect(() => {
      const name = this.typeName();
      if (name && this.variant() !== '') {
        untracked(() => void this.loadType(name));
      }
    });
    effect(() => {
      const type = this.type();
      const state = this.state();
      if (type !== null && this.variant() !== '') {
        untracked(() => void this.load(type, state));
      }
    });
  }

  property(name: string): PropertyResponse | undefined {
    return this.type()?.properties.find((p) => p.name === name);
  }

  /** Text for one cell: arrays joined, relationship ids replaced by the target's label when it is known. */
  cell(row: BusinessObjectResponse, column: PropertyResponse): string {
    const raw = row.properties[column.name];
    const values = Array.isArray(raw) ? raw : raw === undefined || raw === null ? [] : [raw];
    const lookup = this.lookups()[column.name];
    return values.map((v) => lookup?.get(String(v)) ?? String(v)).join(', ');
  }

  /** Text for one facet bucket. A relationship facet's buckets are already display labels. */
  bucketText(property: string, value: string): string {
    const p = this.property(property);
    return p && isRelationshipProperty(p) ? value : readable(value);
  }

  label(property: string, id: string): string {
    return this.lookups()[property]?.get(id) ?? id;
  }

  idFor(property: string, label: string): string {
    for (const [id, l] of this.lookups()[property] ?? []) {
      if (l.toLowerCase() === label.toLowerCase()) {
        return id;
      }
    }
    return label;
  }

  clauses(property: string): readonly FilterClause[] {
    return this.state().filters.filter((c) => c.property === property);
  }

  value(property: string, op: FilterOperator): string {
    const value = this.clauses(property).find((c) => c.op === op)?.value;
    return Array.isArray(value) ? value.join(',') : ((value as string | undefined) ?? '');
  }

  /** Replaces every clause on `property` whose operator is in `ops` with `next`. */
  replace(property: string, ops: readonly FilterOperator[], next: readonly FilterClause[]): void {
    const kept = this.state().filters.filter((c) => !(c.property === property && ops.includes(c.op)));
    this.update({ filters: [...kept, ...next] });
  }

  /** One clause for one (property, operator); an empty value removes it. */
  set(property: string, op: FilterOperator, value: string): void {
    this.replace(property, [op], value === '' ? [] : [{ property, op, value }]);
  }

  update(patch: Partial<BrowseQueryState>): void {
    const next: BrowseQueryState = { ...this.state(), ...patch };
    if (('filters' in patch || 'sort' in patch || 'q' in patch) && !('page' in patch)) {
      next.page = 0;
    }
    const http = toHttpParams({ ...next, facets: [] });
    const raw = this.variantParam();
    const params: Record<string, string | string[]> = raw ? { variant: raw } : {};
    for (const key of http.keys()) {
      const values = http.getAll(key) ?? [];
      params[key] = values.length === 1 ? values[0] : values;
    }
    if (next.page === 0) {
      delete params['page'];
    }
    if (next.size === 20) {
      delete params['size'];
    }
    void this.router.navigate([], { relativeTo: this.route, queryParams: params, replaceUrl: true });
  }

  private async loadType(name: string): Promise<void> {
    const type = await firstValueFrom(this.types.describe(name));
    this.join.seed(type);
    // The API returns relationship values as bare ids and facet buckets as bare labels, so the prototype
    // reads up to 200 objects of each target type to translate between the two.
    const lookups: Record<string, Lookup> = {};
    await Promise.all(
      type.properties.filter(isRelationshipProperty).map(async (p) => {
        // The objects come through the join helper, so the related-objects variant reuses the same request.
        const set = await this.join.loadAll(targetName(p.targetTypeIri));
        lookups[p.name] = new Map([...set.byId.values()].map((o) => [o.id, displayLabel(o)]));
      }),
    );
    this.lookups.set(lookups);
    this.type.set(type);
  }

  private async load(type: TypeDetailResponse, state: BrowseQueryState): Promise<void> {
    const query = { ...state, facets: facetableProperties(type) };
    this.lastRequest.set(`GET /api/objects/${type.name}?${decodeURIComponent(toHttpParams(query).toString())}`);
    this.loading.set(true);
    try {
      const result = await firstValueFrom(this.objects.browse(type.name, query));
      this.rows.set(result.items);
      this.total.set(result.totalItems);
      this.facets.set(result.facets);
      this.error.set(null);
    } catch (error) {
      this.error.set(error as ApiError);
    } finally {
      this.loading.set(false);
    }
  }
}

// These are values of a plain property, not lifecycle states; state itself cannot be filtered (issue #271).
/** "in-progress" -> "In progress", "on_hold" -> "On hold". Display only: filters keep the raw value. */
export function readable(value: string): string {
  if (!/^[A-Za-z]+([-_][A-Za-z0-9]+)*$/.test(value)) {
    return value;
  }
  const words = value.replace(/[-_]/g, ' ');
  return words[0].toUpperCase() + words.slice(1);
}

const SYMBOLS: Partial<Record<FilterOperator, string>> = {
  eq: 'is',
  ne: 'is not',
  in: 'is any of',
  lt: '<',
  lte: '≤',
  gt: '>',
  gte: '≥',
  contains: 'contains',
  startswith: 'starts with',
  isnull: 'is empty',
  notnull: 'has a value',
};

/** A filter clause as a short phrase a non-developer can read. */
export function phrase(store: ProtoBrowseStore, clause: FilterClause): string {
  const label = store.property(clause.property)?.label ?? clause.property;
  const values = (Array.isArray(clause.value) ? clause.value : clause.value === undefined ? [] : [clause.value as string])
    .map((v) => store.label(clause.property, v))
    .join(' or ');
  return `${label} ${SYMBOLS[clause.op] ?? clause.op} ${values}`.trim();
}
