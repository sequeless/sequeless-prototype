import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';

import type { SettingsResponse } from '../models';
import { SEQUELESS_API_BASE_URL, SEQUELESS_ERROR_MAPPER } from '../tokens';
import { rethrowAsApiError } from './api-error-operator';

/** Reads the server settings: the API base path, adapter names and automation state. */
@Injectable({ providedIn: 'root' })
export class SettingsClient {
  private readonly http = inject(HttpClient);
  private readonly base = inject(SEQUELESS_API_BASE_URL, { optional: true }) ?? '/api';
  private readonly mapError =
    inject(SEQUELESS_ERROR_MAPPER, { optional: true }) ?? ((e: unknown) => e);

  get(): Observable<SettingsResponse> {
    return this.http
      .get<SettingsResponse>(`${this.base}/settings`)
      .pipe(rethrowAsApiError(this.mapError));
  }
}
