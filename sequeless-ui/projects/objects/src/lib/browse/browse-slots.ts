/**
 * The seam between the results page and the related displays (U-RES-2). The page ships each member with a neutral
 * default; U-RES-2 replaces only the bodies. The types live here so neither side imports the other.
 */
import type { BusinessObjectResponse } from '@sequeless/core-api';

/** A column the page renders after its normal columns and does not sort. */
export interface BrowseExtraColumn {
  key: string;
  label: string;
  /** The tooltip of the column header. */
  title: string;
  sortable: false;
  text(row: BusinessObjectResponse): string;
}

/** One entry of the Columns menu that is not a normal column. */
export interface BrowseColumnChoice {
  key: string;
  label: string;
  /** The heading the entry is listed under. */
  group: string;
  checked: boolean;
  disabled: boolean;
  reason?: string;
}

/** The heading of one group of the grouped view. */
export interface GroupHead {
  title: string;
  facts: readonly { label: string; text: string }[];
  link: readonly string[] | null;
  /** A placeholder title: loading, missing or no value. */
  quiet: boolean;
}
