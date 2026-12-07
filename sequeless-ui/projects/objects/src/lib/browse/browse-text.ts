import {
  isRelationshipProperty,
  referenceLabels,
  type BusinessObjectResponse,
  type PropertyResponse,
} from '@sequeless/core-api';

/** A value made of letters, joined by single `-` or `_`: a code, not a sentence. */
const CODE_VALUE = /^[A-Za-z]+([-_][A-Za-z0-9]+)*$/;

/**
 * The readable form of a stored value: "in-progress" gives "In progress". Any other value (one with spaces, digits
 * first or punctuation) is returned as it is.
 */
export function readable(value: string): string {
  if (!CODE_VALUE.test(value)) {
    return value;
  }
  const spaced = value.replace(/[-_]/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * The text of one cell. A relationship shows the labels of the objects it points to; an attribute shows its value,
 * a list joined with ", ", and nothing for null or absent.
 */
export function cellText(row: BusinessObjectResponse, column: PropertyResponse): string {
  if (isRelationshipProperty(column)) {
    return referenceLabels(row, column.name).join(', ');
  }
  const value = row.properties[column.name];
  if (value === null || value === undefined) {
    return '';
  }
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).join(', ');
  }
  return String(value);
}
