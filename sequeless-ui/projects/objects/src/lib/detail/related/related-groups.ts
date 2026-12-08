import { isRelationshipProperty } from '@sequeless/core-api';
import type {
  IncomingNeighbourhoodResponse,
  NeighbourhoodResponse,
  NeighbourObjectResponse,
  OutgoingNeighbourhoodResponse,
  RelationshipPropertyResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';

/** One related object, as the neighbourhood answer gives it. */
export type RelatedItem = NeighbourObjectResponse;

/** "+ N more" link target: `['/objects', typeName]` with `filter[filterName][eq]=objectId`. */
export interface RelatedMore {
  readonly typeName: string;
  readonly filterName: string;
  readonly objectId: string;
}

export interface RelatedGroup {
  /** `${direction}:${relationshipIri}`, unique on the page. */
  readonly key: string;
  readonly direction: 'out' | 'in';
  /** Short relationship name (the property name). */
  readonly relationship: string;
  readonly relationshipIri: string;
  /** The group label from the API (own property label for out; the incoming label for in). */
  readonly label: string;
  /** Type of the other end: targetType for out, sourceType for in. */
  readonly otherType: string;
  /** Human sentence under the label, e.g. "this Project points to". */
  readonly sentence: string;
  readonly total: number;
  /** False only for an incoming group the API could not count completely. Out groups are always true. */
  readonly complete: boolean;
  readonly items: readonly RelatedItem[];
  readonly more: RelatedMore | null;
  /** True for an own relationship filled from the other side, shown once under its own label. */
  readonly derived: boolean;
}

/** Derived references keyed by own relationship name, same shape as ObjectDetailStore.derived. */
export type DerivedReferences = Readonly<
  Record<string, readonly { id: string; type: string; label: string | null }[]>
>;

export interface RelatedModel {
  readonly groups: readonly RelatedGroup[];
  readonly derived: DerivedReferences;
}

type Reference = DerivedReferences[string][number];

/** The sentence under a derived group. */
const DERIVED_SENTENCE = 'Empty on this object; found from the other side of the relationship.';

interface Scope {
  readonly objectId: string;
  readonly ownType: string;
  readonly descriptors: ReadonlyMap<string, TypeDetailResponse>;
}

/**
 * The display groups for the Related section and the derived map. Outgoing groups come first, in the order
 * the API gives them, then incoming groups. A group with nothing to show is left out.
 *
 * Every incoming group on the inverse of an own relationship is dropped, whether or not that relationship is
 * set: it is the same edge seen from the far end. An own relationship that is empty on this object takes its
 * dropped group as the derived group (in place of the outgoing group, or after the outgoing groups when there
 * is none).
 */
export function buildRelated(
  neighbourhood: NeighbourhoodResponse,
  descriptors: ReadonlyMap<string, TypeDetailResponse>,
): RelatedModel {
  const scope: Scope = {
    objectId: neighbourhood.object.id,
    ownType: neighbourhood.object.type,
    descriptors,
  };
  const own = ownRelationships(descriptors.get(scope.ownType));
  const ownInverses = new Set(
    own.map((property) => property.inverseIri).filter((iri): iri is string => !!iri),
  );
  const outgoing = neighbourhood.outgoing.filter(hasContent);
  const incoming = neighbourhood.incoming.filter(hasContent);
  const inverseGroups = incoming.filter((group) => ownInverses.has(group.relationshipIri));
  const otherGroups = incoming.filter((group) => !ownInverses.has(group.relationshipIri));
  const merged = new Set<IncomingNeighbourhoodResponse>();
  const derivedByIri = new Map<string, RelatedGroup>();
  const derived: Record<string, Reference[]> = {};

  for (const property of own) {
    const inverseIri = property.inverseIri;
    const ownGroup = outgoing.find((group) => group.relationshipIri === property.iri);
    if (!inverseIri || (ownGroup && ownGroup.items.length > 0)) {
      continue;
    }
    const source = inverseGroups.find(
      (group) => !merged.has(group) && group.relationshipIri === inverseIri,
    );
    if (!source) {
      continue;
    }
    merged.add(source);
    derivedByIri.set(property.iri, derivedGroup(property, source, scope));
    derived[property.name] = source.items.map(toReference);
  }

  const groups: RelatedGroup[] = [];
  for (const group of outgoing) {
    groups.push(derivedByIri.get(group.relationshipIri) ?? outgoingGroup(group, scope));
    derivedByIri.delete(group.relationshipIri);
  }
  groups.push(...derivedByIri.values());
  groups.push(...otherGroups.map((group) => incomingGroup(group, scope)));

  return { groups, derived };
}

function hasContent(group: Pick<OutgoingNeighbourhoodResponse, 'total' | 'items'>): boolean {
  return group.total > 0 || group.items.length > 0;
}

function toReference(item: RelatedItem): Reference {
  return { id: item.id, type: item.type, label: item.label };
}

function ownRelationships(
  descriptor: TypeDetailResponse | undefined,
): readonly RelationshipPropertyResponse[] {
  // A hidden relationship is not shown on the page, so it neither covers nor merges an incoming group (as the prototype).
  return (
    descriptor?.properties.filter(
      (p): p is RelationshipPropertyResponse => isRelationshipProperty(p) && !p.hidden,
    ) ?? []
  );
}

function typeLabel(descriptors: ReadonlyMap<string, TypeDetailResponse>, type: string): string {
  return descriptors.get(type)?.label || type;
}

function outgoingGroup(group: OutgoingNeighbourhoodResponse, scope: Scope): RelatedGroup {
  return {
    key: `out:${group.relationshipIri}`,
    direction: 'out',
    relationship: group.relationship,
    relationshipIri: group.relationshipIri,
    label: group.label,
    otherType: group.targetType,
    sentence: `this ${typeLabel(scope.descriptors, scope.ownType)} points to`,
    total: group.total,
    complete: true,
    items: group.items,
    more: outgoingMore(group, scope),
    derived: false,
  };
}

function incomingGroup(group: IncomingNeighbourhoodResponse, scope: Scope): RelatedGroup {
  return {
    key: `in:${group.relationshipIri}`,
    direction: 'in',
    relationship: group.relationship,
    relationshipIri: group.relationshipIri,
    label: group.label,
    otherType: group.sourceType,
    sentence: `${typeLabel(scope.descriptors, group.sourceType)} objects that point to this`,
    total: group.total,
    complete: group.complete,
    items: group.items,
    more: incomingMore(group, scope),
    derived: false,
  };
}

function derivedGroup(
  own: RelationshipPropertyResponse,
  source: IncomingNeighbourhoodResponse,
  scope: Scope,
): RelatedGroup {
  const more = incomingMore(source, scope);
  return {
    key: `out:${own.iri}`,
    direction: 'out',
    relationship: own.name,
    relationshipIri: own.iri,
    label: own.label || source.label,
    otherType: source.sourceType,
    sentence: DERIVED_SENTENCE,
    total: source.total,
    complete: source.complete,
    items: source.items,
    more,
    derived: true,
  };
}

/** Outgoing: the inverse property on the target must be single-valued for a filtered list. */
function outgoingMore(group: OutgoingNeighbourhoodResponse, scope: Scope): RelatedMore | null {
  const own = ownRelationships(scope.descriptors.get(scope.ownType)).find(
    (property) => property.iri === group.relationshipIri,
  );
  const inverseIri = own?.inverseIri;
  if (!inverseIri) {
    return null;
  }
  const inverse = scope.descriptors
    .get(group.targetType)
    ?.properties.find((property) => property.iri === inverseIri);
  return inverse?.cardinalityMax === 1
    ? { typeName: group.targetType, filterName: inverse.name, objectId: scope.objectId }
    : null;
}

/** Incoming: the property on the source type must be single-valued for a filtered list. */
function incomingMore(group: IncomingNeighbourhoodResponse, scope: Scope): RelatedMore | null {
  const property = scope.descriptors
    .get(group.sourceType)
    ?.properties.find((candidate) => candidate.name === group.relationship);
  return property?.cardinalityMax === 1
    ? { typeName: group.sourceType, filterName: group.relationship, objectId: scope.objectId }
    : null;
}
