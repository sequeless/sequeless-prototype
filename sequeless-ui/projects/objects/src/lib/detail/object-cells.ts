import {
  asReferenceList,
  isRelationshipProperty,
  referenceIds,
} from '@sequeless/core-api';
import type {
  AttributePropertyResponse,
  BusinessObjectResponse,
  Datatype,
  PropertyResponse,
  ReferenceResponse,
  RelationshipPropertyResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';

import { visibleColumns } from '../browse/browse-columns';

/** Relationship chips shown before the "Show all" button. */
export const CHIP_LIMIT = 6;

/** Text longer than this takes a full row of its own. */
const LONG_TEXT = 48;

/** The marker of a relationship that is empty here but kept on the other side. */
export const OTHER_SIDE_MARKER = 'from the other side';

/** Relationship name to the references found from the other side of it. */
export type DerivedReferences = Readonly<Record<string, readonly ReferenceResponse[]>>;

export type CellKind = 'empty' | 'text' | 'long' | 'chips';

export interface Chip {
  type: string;
  id: string;
  text: string;
}

/** One field of the read view: its label, its marker and its values, as text or as chips. */
export interface Cell {
  name: string;
  label: string;
  marker: string | null;
  markerTitle: string;
  kind: CellKind;
  texts: readonly string[];
  chips: readonly Chip[];
  numeric: boolean;
}

export interface Section {
  title: string;
  cells: readonly Cell[];
}

const NUMERIC: ReadonlySet<Datatype> = new Set<Datatype>(['INTEGER', 'LONG', 'DECIMAL', 'DOUBLE']);
const NUMBER = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });
const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const DATE_TIME = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const TIME = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' });

/**
 * The read view's sections: visible fields in display order, each under its group. Ungrouped fields go under
 * "Details". A group sits where its first field sits. The title property is left out: it is the page title.
 */
export function buildSections(
  type: TypeDetailResponse,
  object: BusinessObjectResponse,
  derived: DerivedReferences,
  titleProperty: string | null,
): Section[] {
  const sections = new Map<string, Cell[]>();
  for (const property of visibleColumns(type)) {
    if (property.name === titleProperty) {
      continue;
    }
    const cell = isRelationshipProperty(property)
      ? relationshipCell(property, object, derived)
      : attributeCell(property, object);
    const key = property.group ?? 'Details';
    sections.set(key, [...(sections.get(key) ?? []), cell]);
  }
  return [...sections].map(([title, cells]) => ({ title, cells }));
}

/** One value as the read view shows it: Yes or No, grouped numbers, long dates and times, text as it is. */
export function formatValue(datatype: Datatype, value: string): string {
  switch (datatype) {
    case 'BOOLEAN':
      if (value === 'true') {
        return 'Yes';
      }
      return value === 'false' ? 'No' : value;
    case 'INTEGER':
    case 'LONG':
    case 'DECIMAL':
    case 'DOUBLE': {
      const number = Number(value);
      return Number.isFinite(number) ? NUMBER.format(number) : value;
    }
    case 'DATE': {
      // A plain date has no time zone: build it in local time so it does not slip a day.
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
      return match ? DATE.format(new Date(+match[1]!, +match[2]! - 1, +match[3]!)) : value;
    }
    case 'TIME': {
      const match = /^(\d{2}):(\d{2})(?::(\d{2}))?/.exec(value);
      return match
        ? TIME.format(new Date(2000, 0, 1, +match[1]!, +match[2]!, +(match[3] ?? 0)))
        : value;
    }
    case 'DATE_TIME': {
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? value : DATE_TIME.format(date);
    }
    default:
      return value;
  }
}

function attributeCell(property: AttributePropertyResponse, object: BusinessObjectResponse): Cell {
  const texts = valuesOf(object.properties[property.name]).map((value) =>
    formatValue(property.datatype, String(value)),
  );
  const isLong =
    texts.some((text) => text.length > LONG_TEXT || text.includes('\n')) ||
    (property.datatype === 'STRING' && property.name === 'description');
  return {
    ...markerOf(property),
    kind: texts.length === 0 ? 'empty' : isLong ? 'long' : 'text',
    texts,
    chips: [],
    numeric: NUMERIC.has(property.datatype),
  };
}

/**
 * The chips a relationship shows: the labels in `references`, else the bare ids. When nothing is set here,
 * the references found from the other side are shown under their own marker.
 */
function relationshipCell(
  property: RelationshipPropertyResponse,
  object: BusinessObjectResponse,
  derived: DerivedReferences,
): Cell {
  const references = asReferenceList(object.references?.[property.name]);
  const ids = referenceIds(object.properties[property.name]);
  const targetType = targetNameOf(property.targetTypeIri);
  const chips =
    references.length > 0
      ? references.map(chipOf)
      : ids.map((id): Chip => ({ type: targetType, id, text: id }));
  const base = { ...markerOf(property), texts: [], numeric: false };

  if (chips.length > 0) {
    return { ...base, kind: 'chips', chips };
  }
  const otherSide = (derived[property.name] ?? []).map(chipOf);
  if (otherSide.length > 0) {
    return {
      ...base,
      marker: OTHER_SIDE_MARKER,
      markerTitle: 'Empty on this object; these point to it through the other side of the relationship.',
      kind: 'chips',
      chips: otherSide,
    };
  }
  return { ...base, kind: 'empty', chips: [] };
}

function chipOf(reference: ReferenceResponse): Chip {
  return { type: reference.type, id: reference.id, text: reference.label ?? `Unnamed ${reference.type}` };
}

function markerOf(property: PropertyResponse): Pick<Cell, 'name' | 'label' | 'marker' | 'markerTitle'> {
  if (property.derivation) {
    return {
      name: property.name,
      label: property.label,
      marker: 'computed',
      markerTitle: `Worked out by the system: ${property.derivation.summary}`,
    };
  }
  if (property.readOnly) {
    return {
      name: property.name,
      label: property.label,
      marker: 'read-only',
      markerTitle: 'Set by the system; it cannot be edited here.',
    };
  }
  return { name: property.name, label: property.label, marker: null, markerTitle: '' };
}

/** The values of a raw property as a list, without the empty ones. */
function valuesOf(raw: unknown): unknown[] {
  const list = Array.isArray(raw) ? raw : [raw];
  return list.filter((value) => value !== null && value !== undefined && value !== '');
}

/** The type name at the end of a type IRI, for the link of a bare id. */
function targetNameOf(iri: string): string {
  return iri.slice(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1);
}
