import { PRIMARY_OUTLET } from '@angular/router';
import type { UrlTree } from '@angular/router';

/**
 * The session storage prefix the results page writes (U-RES-1): the key `sq-results:<type>` holds the router
 * URL of that results page, query included.
 */
export const RESULTS_KEY = 'sq-results:';

/** Where the Type crumb points: a path and the query parameters of the saved results page. */
export interface ResultsLink {
  link: string;
  queryParams: Record<string, string>;
}

/** The saved results URL of a type, or null when the visit did not come from its results page. */
export function savedResultsUrl(typeName: string, storage: Pick<Storage, 'getItem'> = sessionStorage): string | null {
  return storage.getItem(RESULTS_KEY + typeName);
}

/**
 * Splits the saved results URL into its path and query. Without one, the link is the type's list.
 * `parse` is the router's `parseUrl`, injected so the function stays pure.
 */
export function resultsLink(typeName: string, saved: string | null, parse: (url: string) => UrlTree): ResultsLink {
  const tree = parse(saved ?? `/objects/${encodeURIComponent(typeName)}`);
  const segments = tree.root.children[PRIMARY_OUTLET]?.segments ?? [];
  const queryParams: Record<string, string> = {};
  // SqCrumb.queryParams is a Record of strings (spec index 5.6), so a repeated key, which parses to an array,
  // is left out.
  for (const [key, value] of Object.entries(tree.queryParams)) {
    if (typeof value === 'string') {
      queryParams[key] = value;
    }
  }
  return { link: '/' + segments.map((segment) => segment.path).join('/'), queryParams };
}
