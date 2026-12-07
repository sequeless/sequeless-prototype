import { computed, resource, type Signal } from '@angular/core';
import {
  asReference,
  isRelationshipProperty,
  referenceId,
  referenceLabel,
  type BusinessObjectResponse,
  type PropertyResponse,
  type RelatedObjectResponse,
  type RelationshipPropertyResponse,
  type TypeDetailResponse,
  type TypesClient,
} from '@sequeless/core-api';
import { firstValueFrom } from 'rxjs';

import type { BrowseExtraColumn, BrowseColumnChoice, GroupHead } from '../browse-slots';
import { cellText } from '../browse-text';
import type { BrowseLayout } from '../browse-query-state.service';
import { stateColumns } from './state-property';

/** The most relationship names one request may expand (decision 25). */
export const MAX_EXPANDED = 3;

const EMPTY = '–';
const NO_LONGER_EXISTS = 'no longer exists';
const NOT_SORTABLE = 'Related values cannot be sorted';
const LIMIT_REASON = 'At most three relationships can be expanded. Clear one related column first.';

/** A column of a related value: one single-valued relationship, then a property of its target. */
export interface RelatedPath {
  /** The dotted name in the URL, for example `owner.email`. */
  name: string;
  /** The column heading, for example "Owner › Email". */
  label: string;
  first: RelationshipPropertyResponse;
  second: PropertyResponse;
}

/** One field of a related object, as the group heading shows it. */
export interface Fact {
  label: string;
  text: string;
}

/** The target types of the page, by IRI. */
export type TargetTypes = ReadonlyMap<string, TypeDetailResponse>;

/** What the results page needs from the related displays. */
export interface RelatedPage {
  /** The descriptors of the first-hop target types; empty until they load. */
  readonly targets: Signal<TargetTypes>;
  /** The relationship names sent as `expand`: the group first, then the paths, at most three. */
  readonly expandNames: Signal<readonly string[]>;
  /** The related and state columns, in the order the URL names the related ones. */
  readonly columns: Signal<readonly BrowseExtraColumn[]>;
  /** The Columns menu entries for related paths. */
  readonly choices: Signal<readonly BrowseColumnChoice[]>;
}

const NO_TARGETS: TargetTypes = new Map();
const pages = new WeakMap<object, RelatedPage>();
let warnedWithoutRelated = false;

/** The single-valued, visible relationships of a type: the only first hops a path may start with. */
export function firstHops(type: TypeDetailResponse): RelationshipPropertyResponse[] {
  return type.properties.filter(
    (p): p is RelationshipPropertyResponse => isRelationshipProperty(p) && !p.hidden && p.cardinalityMax === 1,
  );
}

/** Every path from the type: a first hop, then a visible attribute or a single-valued relationship of the target. */
export function relatedPaths(type: TypeDetailResponse | null, targets: TargetTypes): RelatedPath[] {
  if (!type) {
    return [];
  }
  return firstHops(type).flatMap((first) => {
    const target = targets.get(first.targetTypeIri);
    if (!target) {
      return [];
    }
    return target.properties
      .filter((p) => !p.hidden && (!isRelationshipProperty(p) || p.cardinalityMax === 1))
      .map((second) => ({ name: `${first.name}.${second.name}`, label: `${first.label} › ${second.label}`, first, second }));
  });
}

/** The first relationship name of a dotted path name, or null when the name is not a path. */
export function firstHopOf(name: string): string | null {
  const parts = name.split('.');
  return parts.length === 2 && parts[0] !== '' && parts[1] !== '' ? parts[0] : null;
}

/** True when the URL name is a related path rather than a plain column name. */
export function isPathName(name: string): boolean {
  return firstHopOf(name) !== null;
}

/** The distinct relationship names to expand: the group, then the first hops of the paths, at most three. */
export function expandNamesOf(columns: readonly string[], group: string | null): string[] {
  const names: string[] = [];
  for (const name of [group, ...columns.map(firstHopOf)]) {
    if (name && !names.includes(name) && names.length < MAX_EXPANDED) {
      names.push(name);
    }
  }
  return names;
}

/** True when a path through `relationship` may be chosen: it is already expanded, or a slot is free. */
export function canExpand(expanded: readonly string[], relationship: string): boolean {
  return expanded.includes(relationship) || expanded.length < MAX_EXPANDED;
}

/** The text of a related value for one row. Empty gives a dash; a missing target says so. */
export function relatedText(row: BusinessObjectResponse, path: RelatedPath): string {
  const id = referenceId(row.references?.[path.first.name]) ?? referenceId(row.properties[path.first.name]);
  if (id === null) {
    return EMPTY;
  }
  if (row.related === undefined) {
    warnOnce();
    return EMPTY;
  }
  const target = row.related[path.first.name]?.[0];
  if (target === undefined) {
    return NO_LONGER_EXISTS;
  }
  const text = valueOf(target, path.second);
  return text === '' ? EMPTY : text;
}

/** The text of one property of a related object: a label for a relationship, the value otherwise. */
function valueOf(object: RelatedObjectResponse, property: PropertyResponse): string {
  if (isRelationshipProperty(property)) {
    return referenceLabel(object, property.name) ?? '';
  }
  return cellText(object, property);
}

/** Up to three visible single-valued fields of a related object, with a non-empty text, in type order. */
export function groupFacts(target: TypeDetailResponse, object: RelatedObjectResponse, max = 3): Fact[] {
  const facts: Fact[] = [];
  for (const property of target.properties) {
    if (facts.length >= max) {
      break;
    }
    if (property.hidden || property.cardinalityMax !== 1) {
      continue;
    }
    const text = cellText(object, property);
    if (text !== '') {
      facts.push({ label: property.label, text });
    }
  }
  return facts;
}

/** The key of a row's group for a relationship: the id of its target, empty when unset. */
export function referenceGroupKey(row: BusinessObjectResponse, name: string): string {
  return referenceId(row.references?.[name]) ?? '';
}

/**
 * The heading of a relationship group: the label of the first row's target, its facts, and a link to the target.
 * `target` is the target type's descriptor, or undefined while it loads.
 */
export function referenceGroupHead(
  property: RelationshipPropertyResponse,
  key: string,
  rows: readonly BusinessObjectResponse[],
  target: TypeDetailResponse | undefined,
): GroupHead {
  const first = rows[0];
  if (first === undefined) {
    return { title: 'Loading…', facts: [], link: null, quiet: true };
  }
  const reference = asReference(first.references?.[property.name]);
  const related = first.related?.[property.name]?.[0];
  return {
    title: referenceLabel(first, property.name) ?? `Unnamed ${reference?.type ?? property.label}`,
    facts: related !== undefined && target !== undefined ? groupFacts(target, related) : [],
    link: reference ? ['/objects', reference.type, key] : null,
    quiet: false,
  };
}

/** The relationship a group-by names, when it is a visible single-valued relationship of the type. */
function groupRelationship(type: TypeDetailResponse | null, name: string): string | null {
  const property = type?.properties.find((p) => p.name === name);
  return property && isRelationshipProperty(property) && !property.hidden && property.cardinalityMax === 1
    ? property.name
    : null;
}

/** The target types a type's first hops point to, once each. */
function targetIris(type: TypeDetailResponse | null): string[] {
  return type ? [...new Set(firstHops(type).map((p) => p.targetTypeIri))] : [];
}

async function loadTargets(types: TypesClient, iris: readonly string[]): Promise<TargetTypes> {
  const loaded = await Promise.all(
    iris.map(async (iri) => {
      try {
        return [iri, await firstValueFrom(types.describe(iri))] as const;
      } catch {
        return null;
      }
    }),
  );
  return new Map(loaded.flatMap((entry) => (entry === null ? [] : [entry])));
}

/**
 * The related displays of one results page. The first call for a page creates the target-type resource, so it must
 * run where an injection context exists (a field initializer). Later calls return the same object.
 */
export function relatedPage(
  type: Signal<TypeDetailResponse | null>,
  layout: Signal<BrowseLayout>,
  types: TypesClient,
): RelatedPage {
  const known = pages.get(type);
  if (known) {
    return known;
  }
  const page = createPage(type, layout, types);
  pages.set(type, page);
  return page;
}

function createPage(
  type: Signal<TypeDetailResponse | null>,
  layout: Signal<BrowseLayout>,
  types: TypesClient,
): RelatedPage {
  const loaded = resource({
    params: () => targetIris(type()),
    loader: ({ params }) => loadTargets(types, params),
  });
  const targets = computed(() => loaded.value() ?? NO_TARGETS);
  const paths = computed(() => relatedPaths(type(), targets()));
  const expandNames = computed(() =>
    expandNamesOf(layout().cols ?? [], groupRelationship(type(), layout().group)),
  );

  const columns = computed<readonly BrowseExtraColumn[]>(() => {
    const expanded = new Set(expandNames());
    const byName = new Map(paths().map((path): [string, RelatedPath] => [path.name, path]));
    const chosen = [...new Set(layout().cols ?? [])].flatMap((name) => {
      const path = byName.get(name);
      return path === undefined ? [] : [path];
    });
    const related = chosen.map(
      (path): BrowseExtraColumn => ({
        key: path.name,
        label: path.label,
        title: NOT_SORTABLE,
        sortable: false,
        text: (row) => (expanded.has(path.first.name) ? relatedText(row, path) : EMPTY),
      }),
    );
    return [...stateColumns(type()), ...related];
  });

  const choices = computed<readonly BrowseColumnChoice[]>(() => {
    const chosen = new Set(layout().cols ?? []);
    const expanded = expandNames();
    return paths().map((path) => {
      const checked = chosen.has(path.name);
      const disabled = !checked && !canExpand(expanded, path.first.name);
      return {
        key: path.name,
        label: path.second.label,
        group: `Through ${path.first.label}`,
        checked,
        disabled,
        ...(disabled ? { reason: LIMIT_REASON } : {}),
      };
    });
  });

  return { targets, expandNames, columns, choices };
}

/** Reports one console warning: a row without `related` means the page did not send `expand`. */
function warnOnce(): void {
  if (!warnedWithoutRelated) {
    warnedWithoutRelated = true;
    console.warn('Related values are missing from a row: the browse request did not return `related`.');
  }
}
