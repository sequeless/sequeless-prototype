import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';

import type { AutomationSummaryResponse, PageResponse, RunResponse } from '../models';
import { listParams } from '../query/list-params';
import { SEQUELESS_API_BASE_URL, SEQUELESS_ERROR_MAPPER } from '../tokens';
import { rethrowAsApiError } from './api-error-operator';

/** Optional filters and paging for the run history. Only the members that are set are sent. */
export interface RunQuery {
  page?: number;
  size?: number;
  outcome?: 'FIRED' | 'FAILED';
  transition?: string;
  objectId?: string;
}

/** Reads the automation run history and the per-type automation summary. */
@Injectable({ providedIn: 'root' })
export class AutomationRunsClient {
  private readonly http = inject(HttpClient);
  private readonly base = inject(SEQUELESS_API_BASE_URL, { optional: true }) ?? '/api';
  private readonly mapError =
    inject(SEQUELESS_ERROR_MAPPER, { optional: true }) ?? ((e: unknown) => e);

  runs(type: string, query: RunQuery = {}): Observable<PageResponse<RunResponse>> {
    return this.http
      .get<PageResponse<RunResponse>>(`${this.typeUrl(type)}/runs`, {
        params: listParams({
          page: query.page,
          size: query.size,
          outcome: query.outcome,
          transition: query.transition,
          objectId: query.objectId,
        }),
      })
      .pipe(rethrowAsApiError(this.mapError));
  }

  summary(type: string, days?: number): Observable<AutomationSummaryResponse> {
    return this.http
      .get<AutomationSummaryResponse>(`${this.typeUrl(type)}/summary`, {
        params: listParams({ days }),
      })
      .pipe(rethrowAsApiError(this.mapError));
  }

  private typeUrl(type: string): string {
    return `${this.base}/automation/${encodeURIComponent(type)}`;
  }
}
