/**
 * PROTOTYPE, throwaway. A browser-side stand-in for issue #287 (expand related objects and filter across
 * relationships in the API). Everything that follows a relationship in the prototype goes through this one
 * class: it resolves a path for a row, fetches and caches objects, and finds the inverse side of a relationship.
 * It only sends GET requests, to the endpoints that exist today.
 *
 * What it cannot do, and the real feature must:
 * - no sort and no filter on a joined value: the server never sees the join, so it cannot order or narrow by it;
 * - correct only within the objects fetched: it reads at most 200 objects of a target type and the first
 *   12 matches of an inverse lookup, so anything beyond that is fetched one by one or simply not seen;
 * - one request per relationship per page (the whole target type), plus one per inverse lookup, where the
 *   API would answer in the browse request itself;
 * - a multi-valued relationship cannot be filtered by the API at all, so its inverse side is found by
 *   scanning the objects already fetched.
 */
import { inject, Injectable, signal } from '@angular/core';
import { isRelationshipProperty, ObjectsClient, TypesClient } from '@sequeless/core-api';
import type {
  BusinessObjectResponse,
  PropertyResponse,
  RelationshipPropertyResponse,
  TypeDetailResponse,
  TypeSummaryResponse,
} from '@sequeless/core-api';
import { firstValueFrom } from 'rxjs';
import type { Observable } from 'rxjs';

export const JOIN_ISSUE_URL = 'https://github.com/sequeless/sequeless-prototype/issues/287';
/** How many matches an inverse lookup reads, and how many related objects one relationship shows. */
export const JOIN_CAP = 12;
/** Where browse variant F leaves its last URL per type, so the object page's "back to results" returns to the same query. */
export const RESULTS_KEY = 'sq-proto-results:';

export interface JoinStep {
  name: string;
  label: string;
  /** The type the step leads to when it is a relationship, otherwise null. */
  target: string | null;
}

/** A chain of relationships from a row, ending in a value: "Project › Owner › Email". */
export interface JoinPath {
  key: string;
  label: string;
  /** The label of the first relationship, for grouping the choices. */
  via: string;
  steps: readonly JoinStep[];
}

export interface Joined {
  state: 'ok' | 'loading' | 'empty' | 'missing';
  text: string;
}

export interface Fact {
  label: string;
  text: string;
}

export interface Matches {
  items: readonly BusinessObjectResponse[];
  total: number;
  /** False when the answer came from scanning a partly fetched type, so the total may be short. */
  exact: boolean;
}

/** One relationship around an object, in either direction. */
export interface Neighbours {
  key: string;
  label: string;
  direction: 'out' | 'in';
  /** The type of the related objects. */
  typeName: string;
  items: readonly BusinessObjectResponse[];
  /** Ids the object points to that no longer exist. */
  missing: number;
  total: number;
  exact: boolean;
  /** True when the object's own value was empty and the related objects were found from the inverse side. */
  derived: boolean;
  /** The browse filter that lists all of them, when the API has one. */
  filter: { type: string; property: string } | null;
}

interface TypeSet {
  byId: Map<string, BusinessObjectResponse>;
  complete: boolean;
}

@Injectable()
export class ProtoJoin {
  private readonly objects = inject(ObjectsClient);
  private readonly typesClient = inject(TypesClient);

  /** Requests this page made only to join: the cost the API would absorb. */
  readonly requests = signal(0);
  /** Bumped whenever a cache fills, so synchronous readers (templates, computeds) run again. */
  private readonly version = signal(0);

  private readonly details = new Map<string, TypeDetailResponse | null>();
  private readonly sets = new Map<string, TypeSet>();
  private readonly singles = new Map<string, BusinessObjectResponse | null>();
  private readonly matches = new Map<string, Matches>();
  private readonly inflight = new Map<string, Promise<unknown>>();

  // ---- asynchronous: fetch and cache -------------------------------------------------------------------

  /** A type the page has already described; saves asking again. */
  seed(type: TypeDetailResponse): void {
    this.details.set(type.name, type);
  }

  describe(name: string): Promise<TypeDetailResponse | null> {
    if (this.details.has(name)) {
      return Promise.resolve(this.details.get(name) ?? null);
    }
    return this.once(`type:${name}`, async () => {
      const type = await this.http(this.typesClient.describe(name)).catch(() => null);
      this.details.set(name, type);
      return type;
    });
  }

  listTypes(): Promise<readonly TypeSummaryResponse[]> {
    return this.once('types', () => this.http(this.typesClient.list()).catch(() => []));
  }

  /** Up to 200 objects of one type, in one request. This is the "one request per relationship per page". */
  loadAll(type: string): Promise<TypeSet> {
    return this.once(`all:${type}`, async () => {
      let set: TypeSet = { byId: new Map(), complete: false };
      try {
        const page = await this.http(this.objects.browse(type, { page: 0, size: 200, sort: [], facets: [], filters: [] }));
        set = { byId: new Map(page.items.map((o) => [o.id, o])), complete: page.totalItems <= page.items.length };
      } catch {
        // Left empty and incomplete: single objects are then fetched one by one.
      }
      this.sets.set(type, set);
      return set;
    });
  }

  /** One object, from the cache when it is there. Null when it does not exist (any more). */
  fetch(type: string, id: string): Promise<BusinessObjectResponse | null> {
    const cached = this.sets.get(type)?.byId.get(id);
    if (cached) {
      return Promise.resolve(cached);
    }
    return this.once(`one:${type}/${id}`, async () => {
      const object = await this.http(this.objects.get(type, id)).catch(() => null);
      this.singles.set(`${type}/${id}`, object);
      return object;
    });
  }

  /** The inverse side: objects of `type` whose `property` points to `id`. */
  where(type: string, property: PropertyResponse, id: string): Promise<Matches> {
    const key = `${type}.${property.name}=${id}`;
    return this.once(`where:${key}`, async () => {
      let result: Matches | null = null;
      if (property.cardinalityMax === 1) {
        try {
          const page = await this.http(
            this.objects.browse(type, { page: 0, size: JOIN_CAP, sort: [], facets: [], filters: [{ property: property.name, op: 'eq', value: id }] }),
          );
          result = { items: page.items, total: page.totalItems, exact: true };
        } catch {
          // Fall through to the scan.
        }
      }
      if (result === null) {
        // The API refuses a filter on a multi-valued relationship, so look through what was fetched.
        const set = await this.loadAll(type);
        const items = [...set.byId.values()].filter((o) => idsOf(o.properties[property.name]).includes(id));
        result = { items: items.slice(0, JOIN_CAP), total: items.length, exact: set.complete };
      }
      this.matches.set(key, result);
      return result;
    });
  }

  /** Everything one hop from an object: what it points to, then what points to it. */
  async neighbourhood(typeName: string, id: string): Promise<Neighbours[]> {
    const [type, object, all] = await Promise.all([this.describe(typeName), this.fetch(typeName, id), this.listTypes()]);
    if (!type || !object) {
      return [];
    }
    const result: Neighbours[] = [];
    /** Relationships on other types that are the same edge as one of this object's own, seen from the far end. */
    const covered = new Set<string>();
    for (const p of type.properties.filter(isRelationshipProperty).filter((r) => !r.hidden)) {
      const target = targetName(p.targetTypeIri);
      const ids = idsOf(object.properties[p.name]);
      const inverse = p.inverseIri ? ((await this.describe(target))?.properties.find((q) => q.iri === p.inverseIri) ?? null) : null;
      if (p.inverseIri) {
        covered.add(p.inverseIri);
      }
      const filter = inverse && inverse.cardinalityMax === 1 ? { type: target, property: inverse.name } : null;
      const base = { key: `out:${p.name}`, label: p.label, direction: 'out' as const, typeName: target, filter };
      if (ids.length === 0 && inverse) {
        const found = await this.where(target, inverse, id);
        result.push({ ...base, items: found.items, missing: 0, total: found.total, exact: found.exact, derived: found.total > 0 });
        continue;
      }
      await this.loadAll(target);
      const found = await Promise.all(ids.slice(0, JOIN_CAP).map((i) => this.fetch(target, i)));
      const items = found.filter((o): o is BusinessObjectResponse => o !== null);
      result.push({ ...base, items, missing: found.length - items.length, total: ids.length, exact: true, derived: false });
    }
    const names = new Set([type.name, ...type.superTypes]);
    for (const summary of all.filter((t) => !t.abstract)) {
      const other = await this.describe(summary.name);
      for (const q of (other?.properties ?? []).filter(isRelationshipProperty)) {
        if (q.hidden || covered.has(q.iri) || !names.has(targetName(q.targetTypeIri))) {
          continue;
        }
        const found = await this.where(summary.name, q, id);
        if (found.total > 0) {
          result.push({
            key: `in:${summary.name}.${q.name}`,
            label: q.label,
            direction: 'in',
            typeName: summary.name,
            items: found.items,
            missing: 0,
            total: found.total,
            exact: found.exact,
            derived: false,
            filter: q.cardinalityMax === 1 ? { type: summary.name, property: q.name } : null,
          });
        }
      }
    }
    return result;
  }

  // ---- synchronous: read what is cached, and start loading what is not -----------------------------------

  /** The described type, or undefined while it loads. */
  type(name: string): TypeDetailResponse | undefined {
    this.version();
    if (!this.details.has(name)) {
      void this.describe(name);
    }
    return this.details.get(name) ?? undefined;
  }

  peek(type: string, id: string): BusinessObjectResponse | 'loading' | 'missing' {
    this.version();
    const set = this.sets.get(type);
    const hit = set?.byId.get(id);
    if (hit) {
      return hit;
    }
    const single = this.singles.get(`${type}/${id}`);
    if (single !== undefined) {
      return single ?? 'missing';
    }
    if (!set) {
      void this.loadAll(type);
      return 'loading';
    }
    if (set.complete) {
      return 'missing';
    }
    void this.fetch(type, id);
    return 'loading';
  }

  peekWhere(type: string, property: PropertyResponse, id: string): Matches | 'loading' {
    this.version();
    const hit = this.matches.get(`${type}.${property.name}=${id}`);
    if (!hit) {
      void this.where(type, property, id);
    }
    return hit ?? 'loading';
  }

  /** Paths from a type through one or two single-valued relationships to a value. */
  paths(typeName: string): JoinPath[] {
    const root = this.type(typeName);
    const result: JoinPath[] = [];
    const add = (steps: JoinStep[]) => result.push({ key: steps.map((s) => s.name).join('.'), label: steps.map((s) => s.label).join(' › '), via: steps[0].label, steps });
    for (const first of singleRelationships(root)) {
      const a = step(first);
      for (const p of visible(this.type(a.target!))) {
        if (!isRelationshipProperty(p)) {
          add([a, step(p)]);
        } else if (p.cardinalityMax === 1) {
          const b = step(p);
          add([a, b]);
          for (const q of visible(this.type(b.target!)).filter((x) => !isRelationshipProperty(x))) {
            add([a, b, step(q)]);
          }
        }
      }
    }
    return result;
  }

  /** The value at the end of a path, for one row. */
  resolve(row: BusinessObjectResponse, path: JoinPath): Joined {
    let current = row;
    for (const [i, s] of path.steps.entries()) {
      const raw = current.properties[s.name];
      if (s.target === null) {
        const text = textOf(raw);
        return text === '' ? { state: 'empty', text: '—' } : { state: 'ok', text };
      }
      const id = idsOf(raw)[0];
      if (id === undefined) {
        return { state: 'empty', text: '—' };
      }
      const next = this.peek(s.target, id);
      if (next === 'loading') {
        return { state: 'loading', text: '…' };
      }
      if (next === 'missing') {
        return { state: 'missing', text: 'no longer exists' };
      }
      if (i === path.steps.length - 1) {
        return { state: 'ok', text: displayLabel(next) };
      }
      current = next;
    }
    return { state: 'empty', text: '—' };
  }

  /** A few of an object's own fields, to say what it is next to its label. */
  facts(object: BusinessObjectResponse, max = 3): Fact[] {
    const type = this.type(object.type);
    const facts: Fact[] = object.state ? [{ label: 'State', text: object.state }] : [];
    const title = displayLabel(object);
    const candidates = visible(type).filter((p) => p.name !== 'description' && p.cardinalityMax === 1 || p.name === 'email');
    // Relationships and facets first: they say the most in the fewest words.
    const ranked = [...candidates.filter(isRelationshipProperty), ...candidates.filter((p) => !isRelationshipProperty(p) && p.facet), ...candidates.filter((p) => !isRelationshipProperty(p) && !p.facet)];
    for (const p of ranked) {
      if (facts.length >= max) {
        break;
      }
      const raw = object.properties[p.name];
      let text = '';
      if (isRelationshipProperty(p)) {
        const id = idsOf(raw)[0];
        const target = id === undefined ? null : this.peek(targetName(p.targetTypeIri), id);
        text = target === null ? '' : target === 'loading' ? '…' : target === 'missing' ? 'no longer exists' : displayLabel(target);
      } else {
        text = textOf(raw);
      }
      if (text !== '' && text !== title) {
        facts.push({ label: p.label, text });
      }
    }
    return facts;
  }

  // ---- internals --------------------------------------------------------------------------------------

  /** Runs `work` once per key and remembers the answer. */
  private once<T>(key: string, work: () => Promise<T>): Promise<T> {
    let promise = this.inflight.get(key) as Promise<T> | undefined;
    if (!promise) {
      promise = work().finally(() => this.version.update((v) => v + 1));
      this.inflight.set(key, promise);
    }
    return promise;
  }

  private async http<T>(request: Observable<T>): Promise<T> {
    // Deferred: a template may have started this, and a signal must not change while it renders.
    await null;
    this.requests.update((n) => n + 1);
    return firstValueFrom(request);
  }
}

export function targetName(iri: string): string {
  return iri.slice(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1);
}

export function idsOf(raw: unknown): string[] {
  return (Array.isArray(raw) ? raw : raw === undefined || raw === null || raw === '' ? [] : [raw]).map(String);
}

export function textOf(raw: unknown): string {
  return idsOf(raw).join(', ');
}

export function displayLabel(object: BusinessObjectResponse): string {
  for (const key of ['name', 'title', 'label']) {
    const value = object.properties[key];
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === 'string' && first !== '') {
      return first;
    }
  }
  return object.id;
}

function visible(type: TypeDetailResponse | undefined): PropertyResponse[] {
  return (type?.properties ?? []).filter((p) => !p.hidden);
}

function singleRelationships(type: TypeDetailResponse | undefined): RelationshipPropertyResponse[] {
  return visible(type).filter(isRelationshipProperty).filter((p) => p.cardinalityMax === 1);
}

function step(p: PropertyResponse): JoinStep {
  return { name: p.name, label: p.label, target: isRelationshipProperty(p) ? targetName(p.targetTypeIri) : null };
}
