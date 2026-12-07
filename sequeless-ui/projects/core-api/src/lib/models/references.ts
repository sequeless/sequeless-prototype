import type { BusinessObjectResponse, ReferenceResponse, ReferenceValue } from './index';

function isReference(value: unknown): value is ReferenceResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  return typeof (value as Record<string, unknown>)['id'] === 'string';
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

/** One entry for a single value, the entries of a list, or none for null and undefined. */
function valuesOf(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? (value as readonly unknown[]) : [value];
}

function referencesOf(value: unknown): readonly ReferenceResponse[] {
  return valuesOf(value).filter(isReference);
}

function referenceOf(value: unknown): ReferenceResponse | null {
  const first = valuesOf(value)[0];
  return isReference(first) ? first : null;
}

/** The id of a single-valued relationship value: a reference object, or today's bare id string. */
export function referenceId(value: unknown): string | null {
  if (typeof value === 'string') {
    return value;
  }
  return isReference(value) ? value.id : null;
}

/** Every id of a relationship value: one for a single value, many for a list; empty for null. */
export function referenceIds(value: unknown): readonly string[] {
  return valuesOf(value).map(referenceId).filter(isString);
}

/** The label of the first reference of `property`, else its bare id, else null. */
export function referenceLabel(row: BusinessObjectResponse, property: string): string | null {
  const reference = referenceOf(row.references?.[property]);
  if (reference !== null) {
    return reference.label ?? reference.id;
  }
  return valuesOf(row.properties[property]).find(isString) ?? null;
}

/** Narrows `row.references?.[name]` (single or array) to a list; [] when absent. */
export function asReferenceList(value: ReferenceValue | undefined): readonly ReferenceResponse[] {
  return referencesOf(value);
}

/** Narrows it to one reference: the single value, the first of an array, else null. */
export function asReference(value: ReferenceValue | undefined): ReferenceResponse | null {
  return referenceOf(value);
}

/** One label per value of `property`. Falls back to the bare id without a usable `references` entry. */
export function referenceLabels(row: BusinessObjectResponse, property: string): readonly string[] {
  const references = referencesOf(row.references?.[property]);
  if (references.length > 0) {
    return references.map((reference) => reference.label ?? reference.id);
  }
  return valuesOf(row.properties[property]).filter(isString);
}
