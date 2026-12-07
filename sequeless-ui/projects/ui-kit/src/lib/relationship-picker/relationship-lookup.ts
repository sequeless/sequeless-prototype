import { InjectionToken } from '@angular/core';
import type { BusinessObjectResponse, TypeDetailResponse } from '@sequeless/core-api';
import type { Observable } from 'rxjs';

/** Data source for sq-relationship-picker; supplied by the feature library (ui-kit makes no HTTP calls). */
export interface RelationshipLookup {
  /** GET /api/objects/{targetTypeIri}?q=<term>&size=20 */
  search(targetTypeIri: string, term: string): Observable<readonly BusinessObjectResponse[]>;
  /** Type detail of the relationship target, used to pick option/chip labels. */
  targetType(targetTypeIri: string): Observable<TypeDetailResponse>;
  /**
   * Display label of one target object, by id, labelled the way the options are: GET /api/objects/{type}/{id}.
   * Emits `null` when the object was not found. Optional: without it a chip shows the id as its text.
   */
  labelFor?(targetTypeIri: string, id: string): Observable<string | null>;
}

export const RELATIONSHIP_LOOKUP = new InjectionToken<RelationshipLookup>('Sequeless relationship lookup');
