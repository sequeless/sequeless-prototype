import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';

import type { VocabularyResponse } from '../models';
import { SEQUELESS_API_BASE_URL, SEQUELESS_ERROR_MAPPER } from '../tokens';
import { rethrowAsApiError } from './api-error-operator';

/** Reads the catalogue of datatypes, property flags, trigger and action kinds, and derivations. */
@Injectable({ providedIn: 'root' })
export class VocabularyClient {
  private readonly http = inject(HttpClient);
  private readonly base = inject(SEQUELESS_API_BASE_URL, { optional: true }) ?? '/api';
  private readonly mapError =
    inject(SEQUELESS_ERROR_MAPPER, { optional: true }) ?? ((e: unknown) => e);

  get(): Observable<VocabularyResponse> {
    return this.http
      .get<VocabularyResponse>(`${this.base}/vocabulary`)
      .pipe(rethrowAsApiError(this.mapError));
  }
}
