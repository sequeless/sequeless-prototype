import type { ApiError } from './api-error';

export interface ProblemErrorItem {
  message: string;
  offset?: number | null;
  line?: number | null;
  column?: number | null;
  length?: number | null;
}

const ERROR_LIST_SLUGS: readonly string[] = ['invalid-filter', 'invalid-expression'];

function recordOf(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' ? value : null;
}

function toProblemItem(entry: unknown): ProblemErrorItem[] {
  const item = recordOf(entry);
  if (item === null) {
    return [];
  }
  const message = item['message'];
  if (typeof message !== 'string') {
    return [];
  }
  return [
    {
      message,
      offset: numberOrNull(item['offset']),
      line: numberOrNull(item['line']),
      column: numberOrNull(item['column']),
      length: numberOrNull(item['length']),
    },
  ];
}

/**
 * The `errors` list of an `invalid-filter` or `invalid-expression` problem. Returns [] for any
 * other ApiError.
 */
export function problemErrors(error: ApiError): readonly ProblemErrorItem[] {
  if (error.kind !== 'problem' || !ERROR_LIST_SLUGS.includes(error.slug ?? '')) {
    return [];
  }
  const list = recordOf(error.raw)?.['errors'];
  if (!Array.isArray(list)) {
    return [];
  }
  return (list as readonly unknown[]).flatMap(toProblemItem);
}

/** The `currentVersion` of a `stale-ontology` problem as a string, else null. */
export function currentOntologyVersion(error: ApiError): string | null {
  if (error.kind !== 'problem' || error.slug !== 'stale-ontology') {
    return null;
  }
  const version = recordOf(error.raw)?.['currentVersion'];
  if (typeof version === 'number' && Number.isFinite(version)) {
    return String(version);
  }
  return typeof version === 'string' ? version : null;
}
