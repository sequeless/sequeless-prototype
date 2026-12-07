import { isAttributeProperty } from '@sequeless/core-api';
import type { BusinessObjectResponse, TypeDetailResponse } from '@sequeless/core-api';

import { visibleColumns } from '../browse/browse-columns';

/** The page title and the property it came from. `property` is null when the title is a fallback. */
export interface ObjectTitle {
  text: string;
  property: string | null;
}

/** Name-like properties tried, in order, when no visible attribute holds a value. */
const NAME_FIELDS = ['name', 'title', 'label'] as const;

/**
 * The first visible attribute that holds a value, else `name`, `title` or `label`, else the id.
 * Relationships are skipped, so a title is always text the object carries itself.
 */
export function objectTitle(type: TypeDetailResponse, object: BusinessObjectResponse): ObjectTitle {
  for (const property of visibleColumns(type)) {
    if (!isAttributeProperty(property)) {
      continue;
    }
    const text = firstText(object.properties[property.name]);
    if (text !== null) {
      return { text, property: property.name };
    }
  }
  for (const key of NAME_FIELDS) {
    const text = firstText(object.properties[key]);
    if (text !== null) {
      return { text, property: null };
    }
  }
  return { text: object.id, property: null };
}

/** The first value of a raw property as text, or null when it is empty. */
function firstText(raw: unknown): string | null {
  const first = Array.isArray(raw) ? raw[0] : raw;
  if (typeof first === 'string') {
    return first === '' ? null : first;
  }
  if (typeof first === 'number' || typeof first === 'boolean') {
    return String(first);
  }
  return null;
}
