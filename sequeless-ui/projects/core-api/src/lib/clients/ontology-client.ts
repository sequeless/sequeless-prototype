import {
  HttpClient,
  HttpErrorResponse,
  HttpHeaders,
  HttpParams,
  HttpResponse,
} from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, throwError } from 'rxjs';

import type { OntologyImportResponse, OntologyReportResponse } from '../models';
import { SEQUELESS_API_BASE_URL, SEQUELESS_ERROR_MAPPER } from '../tokens';
import { rethrowAsApiError } from './api-error-operator';

/** An accepted import carries the ETag of the new version. A dry run carries none. */
export type ImportOutcome =
  | { status: 'accepted'; response: OntologyImportResponse; etag?: string | null }
  | { status: 'rejected'; report: OntologyReportResponse };

/** The current Turtle text and the raw ETag header, quotes kept. The etag is null when absent. */
export interface OntologyWithEtag {
  turtle: string;
  etag: string | null;
}

/** Options for an import. `ifMatch` guards the version. `dryRun` checks without adopting. */
export interface OntologyImportOptions {
  ifMatch?: string;
  dryRun?: boolean;
}

function isReport(body: unknown): body is OntologyReportResponse {
  return (
    typeof body === 'object' &&
    body !== null &&
    typeof (body as Record<string, unknown>)['consistent'] === 'boolean' &&
    Array.isArray((body as Record<string, unknown>)['issues'])
  );
}

/** Wraps a version in double quotes unless the value already contains a quote. */
function ifMatchValue(value: string): string {
  return value.includes('"') ? value : `"${value}"`;
}

function acceptedOutcome(
  response: HttpResponse<OntologyImportResponse>,
  dryRun: boolean,
): ImportOutcome {
  const body = response.body as OntologyImportResponse;
  const etag = dryRun ? null : response.headers.get('ETag');
  return etag === null
    ? { status: 'accepted', response: body }
    : { status: 'accepted', response: body, etag };
}

@Injectable({ providedIn: 'root' })
export class OntologyClient {
  private readonly http = inject(HttpClient);
  private readonly base = inject(SEQUELESS_API_BASE_URL, { optional: true }) ?? '/api';
  private readonly mapError = inject(SEQUELESS_ERROR_MAPPER, { optional: true }) ?? ((e: unknown) => e);

  load(): Observable<string> {
    return this.http
      .get(`${this.base}/ontology`, {
        responseType: 'text',
        headers: new HttpHeaders({ Accept: 'text/turtle' }),
      })
      .pipe(rethrowAsApiError(this.mapError));
  }

  /** Reads the Turtle text and the raw ETag header of the current ontology version. */
  getWithEtag(): Observable<OntologyWithEtag> {
    return this.http
      .get(`${this.base}/ontology`, {
        observe: 'response',
        responseType: 'text',
        headers: new HttpHeaders({ Accept: 'text/turtle' }),
      })
      .pipe(
        map((response): OntologyWithEtag => ({
          turtle: response.body ?? '',
          etag: response.headers.get('ETag'),
        })),
        rethrowAsApiError(this.mapError),
      );
  }

  /**
   * Posts Turtle for import. Without options the request is today's request. A dry run adds
   * `mode=dryRun` and sends no If-Match header, even when `ifMatch` is given.
   */
  import(turtle: string, options: OntologyImportOptions = {}): Observable<ImportOutcome> {
    const dryRun = options.dryRun === true;

    let headers = new HttpHeaders({ 'Content-Type': 'text/turtle' });
    if (!dryRun && options.ifMatch !== undefined) {
      headers = headers.set('If-Match', ifMatchValue(options.ifMatch));
    }
    const params = dryRun ? new HttpParams().set('mode', 'dryRun') : undefined;

    return this.http
      .post<OntologyImportResponse>(`${this.base}/ontology`, turtle, {
        headers,
        params,
        observe: 'response',
      })
      .pipe(
        map((response): ImportOutcome => acceptedOutcome(response, dryRun)),
        catchError((error: unknown) =>
          error instanceof HttpErrorResponse && error.status === 422 && isReport(error.error)
            ? of<ImportOutcome>({ status: 'rejected', report: error.error })
            : throwError(() => error),
        ),
        rethrowAsApiError(this.mapError),
      );
  }
}
