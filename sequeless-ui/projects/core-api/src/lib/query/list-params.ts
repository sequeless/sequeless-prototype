import { HttpParams } from '@angular/common/http';

/** Builds a query string from the members that are set. Undefined members are left out. */
export function listParams(
  values: Readonly<Record<string, string | number | undefined>>,
): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) {
      params = params.set(key, String(value));
    }
  }
  return params;
}

/** A comma list for a query parameter, or undefined when the list is absent or empty. */
export function commaList(values: readonly string[] | undefined): string | undefined {
  return values !== undefined && values.length > 0 ? values.join(',') : undefined;
}
