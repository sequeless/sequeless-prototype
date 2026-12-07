import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';

import type {
  DryRunRequest,
  DryRunResponse,
  ExpressionValidationResponse,
  TypeDetailResponse,
  TypeSummaryResponse,
} from '../models';
import { SEQUELESS_API_BASE_URL, SEQUELESS_ERROR_MAPPER } from '../tokens';
import { rethrowAsApiError } from './api-error-operator';

@Injectable({ providedIn: 'root' })
export class TypesClient {
  private readonly http = inject(HttpClient);
  private readonly base = inject(SEQUELESS_API_BASE_URL, { optional: true }) ?? '/api';
  private readonly mapError = inject(SEQUELESS_ERROR_MAPPER, { optional: true }) ?? ((e: unknown) => e);

  list(): Observable<TypeSummaryResponse[]> {
    return this.http
      .get<TypeSummaryResponse[]>(`${this.base}/types`)
      .pipe(rethrowAsApiError(this.mapError));
  }

  describe(nameOrIri: string): Observable<TypeDetailResponse> {
    return this.http
      .get<TypeDetailResponse>(`${this.base}/types/${encodeURIComponent(nameOrIri)}`)
      .pipe(rethrowAsApiError(this.mapError));
  }

  /** Runs a transition against a state and properties without storing anything. */
  dryRun(type: string, transition: string, request: DryRunRequest): Observable<DryRunResponse> {
    return this.http
      .post<DryRunResponse>(
        `${this.typeUrl(type)}/transitions/${encodeURIComponent(transition)}/dry-run`,
        request,
      )
      .pipe(rethrowAsApiError(this.mapError));
  }

  /** Checks an expression against the type's properties. */
  validateExpression(type: string, expression: string): Observable<ExpressionValidationResponse> {
    return this.http
      .post<ExpressionValidationResponse>(`${this.typeUrl(type)}/expressions/validate`, {
        expression,
      })
      .pipe(rethrowAsApiError(this.mapError));
  }

  private typeUrl(type: string): string {
    return `${this.base}/types/${encodeURIComponent(type)}`;
  }
}
