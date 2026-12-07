import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';

import type {
  BusinessObjectResponse,
  CreateObjectRequest,
  FilterCompletionResponse,
  NeighbourhoodResponse,
  QueryResultResponse,
  RangeResponse,
  SuggestionsResponse,
  TransitionResponse,
} from '../models';
import { toHttpParams, type BrowseQueryState } from '../query/browse-query';
import { commaList, listParams } from '../query/list-params';
import { SEQUELESS_API_BASE_URL, SEQUELESS_ERROR_MAPPER } from '../tokens';
import { rethrowAsApiError } from './api-error-operator';

/**
 * Thin wrapper over the generic object endpoints and their query helpers. Concurrency (If-Match)
 * is added by etagInterceptor, so update() never sends a version in the body.
 */
@Injectable({ providedIn: 'root' })
export class ObjectsClient {
  private readonly http = inject(HttpClient);
  private readonly base = inject(SEQUELESS_API_BASE_URL, { optional: true }) ?? '/api';
  private readonly mapError = inject(SEQUELESS_ERROR_MAPPER, { optional: true }) ?? ((e: unknown) => e);

  /** The state's optional `filter` and `expand` members are sent with the paging parameters. */
  browse(type: string, state: BrowseQueryState): Observable<QueryResultResponse> {
    return this.http
      .get<QueryResultResponse>(this.typeUrl(type), { params: toHttpParams(state) })
      .pipe(rethrowAsApiError(this.mapError));
  }

  /** Sends `expand` only when the options name at least one relationship. */
  get(
    type: string,
    id: string,
    options?: { expand?: readonly string[] },
  ): Observable<BusinessObjectResponse> {
    return this.http
      .get<BusinessObjectResponse>(this.objectUrl(type, id), {
        params: listParams({ expand: commaList(options?.expand) }),
      })
      .pipe(rethrowAsApiError(this.mapError));
  }

  filterCompletion(
    type: string,
    query: { expression: string; cursor?: number; limit?: number },
  ): Observable<FilterCompletionResponse> {
    return this.http
      .get<FilterCompletionResponse>(`${this.typeUrl(type)}/filter-completion`, {
        params: listParams({
          expression: query.expression,
          cursor: query.cursor,
          limit: query.limit,
        }),
      })
      .pipe(rethrowAsApiError(this.mapError));
  }

  suggestions(
    type: string,
    property: string,
    query: { q?: string; limit?: number } = {},
  ): Observable<SuggestionsResponse> {
    return this.http
      .get<SuggestionsResponse>(`${this.propertyUrl(type, property)}/suggestions`, {
        params: listParams({ q: query.q, limit: query.limit }),
      })
      .pipe(rethrowAsApiError(this.mapError));
  }

  range(type: string, property: string): Observable<RangeResponse> {
    return this.http
      .get<RangeResponse>(`${this.propertyUrl(type, property)}/range`)
      .pipe(rethrowAsApiError(this.mapError));
  }

  neighbourhood(
    type: string,
    id: string,
    query: { limit?: number } = {},
  ): Observable<NeighbourhoodResponse> {
    return this.http
      .get<NeighbourhoodResponse>(`${this.objectUrl(type, id)}/neighbourhood`, {
        params: listParams({ limit: query.limit }),
      })
      .pipe(rethrowAsApiError(this.mapError));
  }

  create(type: string, request: CreateObjectRequest): Observable<BusinessObjectResponse> {
    return this.http
      .post<BusinessObjectResponse>(this.typeUrl(type), request)
      .pipe(rethrowAsApiError(this.mapError));
  }

  update(
    type: string,
    id: string,
    properties: Record<string, unknown>,
  ): Observable<BusinessObjectResponse> {
    return this.http
      .put<BusinessObjectResponse>(this.objectUrl(type, id), { properties })
      .pipe(rethrowAsApiError(this.mapError));
  }

  delete(type: string, id: string): Observable<void> {
    return this.http
      .delete(this.objectUrl(type, id))
      .pipe(map(() => undefined), rethrowAsApiError(this.mapError));
  }

  transitions(type: string, id: string): Observable<TransitionResponse[]> {
    return this.http
      .get<TransitionResponse[]>(`${this.objectUrl(type, id)}/transitions`)
      .pipe(rethrowAsApiError(this.mapError));
  }

  fireTransition(type: string, id: string, name: string): Observable<BusinessObjectResponse> {
    return this.http
      .post<BusinessObjectResponse>(`${this.objectUrl(type, id)}/transitions/${encodeURIComponent(name)}`, {})
      .pipe(rethrowAsApiError(this.mapError));
  }

  signal(
    type: string,
    id: string,
    name: string,
    payload: Record<string, unknown> = {},
  ): Observable<void> {
    return this.http
      .post(`${this.objectUrl(type, id)}/signals/${encodeURIComponent(name)}`, payload)
      .pipe(map(() => undefined), rethrowAsApiError(this.mapError));
  }

  private typeUrl(type: string): string {
    return `${this.base}/objects/${encodeURIComponent(type)}`;
  }

  private objectUrl(type: string, id: string): string {
    return `${this.typeUrl(type)}/${encodeURIComponent(id)}`;
  }

  private propertyUrl(type: string, property: string): string {
    return `${this.typeUrl(type)}/properties/${encodeURIComponent(property)}`;
  }
}
