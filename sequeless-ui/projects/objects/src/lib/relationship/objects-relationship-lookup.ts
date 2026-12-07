import { inject, Injectable, type Provider } from '@angular/core';
import {
  BusinessObjectResponse,
  ObjectsClient,
  TypeDetailResponse,
  TypesClient,
} from '@sequeless/core-api';
import { pickLabel, RELATIONSHIP_LOOKUP, type RelationshipLookup } from '@sequeless/ui-kit';
import { catchError, defer, map, of, shareReplay, switchMap, tap, type Observable } from 'rxjs';

const PICKER_PAGE_SIZE = 20;

/** Feeds ui-kit's relationship picker from the generic objects endpoints. */
@Injectable({ providedIn: 'root' })
export class ObjectsRelationshipLookup implements RelationshipLookup {
  private readonly objects = inject(ObjectsClient);
  private readonly types = inject(TypesClient);
  private readonly targetTypes = new Map<string, Observable<TypeDetailResponse>>();
  /** Object labels per target type IRI and id; filled by labelFor() and by every search() result. */
  private readonly labels = new Map<string, Observable<string | null>>();

  search(targetTypeIri: string, term: string): Observable<readonly BusinessObjectResponse[]> {
    return this.objects
      .browse(targetTypeIri, {
        page: 0,
        size: PICKER_PAGE_SIZE,
        q: term,
        sort: [],
        filters: [],
        facets: [],
      })
      .pipe(
        map((result) => result.items),
        tap((items) => {
          // A chosen option's label is then known without a request for the object.
          for (const object of items) {
            this.cachedLabel(targetTypeIri, object.id, () => this.labelOfObject(targetTypeIri, object));
          }
        }),
      );
  }

  targetType(targetTypeIri: string): Observable<TypeDetailResponse> {
    let cached = this.targetTypes.get(targetTypeIri);
    if (cached === undefined) {
      cached = defer(() => this.types.describe(targetTypeIri)).pipe(shareReplay(1));
      this.targetTypes.set(targetTypeIri, cached);
    }
    return cached;
  }

  /** The label of one object by id (GET /api/objects/{type}/{id}); emits null when it cannot be had. */
  labelFor(targetTypeIri: string, id: string): Observable<string | null> {
    return this.cachedLabel(targetTypeIri, id, () => this.fetchLabel(targetTypeIri, id));
  }

  private fetchLabel(targetTypeIri: string, id: string): Observable<string | null> {
    return this.targetType(targetTypeIri).pipe(
      switchMap((detail) =>
        this.objects.get(detail.name, id).pipe(map((object) => pickLabel(object, detail))),
      ),
      catchError(() => of(null)),
    );
  }

  /** The label of an object already in hand (a search result): only the type detail is needed. */
  private labelOfObject(targetTypeIri: string, object: BusinessObjectResponse): Observable<string | null> {
    return this.targetType(targetTypeIri).pipe(
      map((detail) => pickLabel(object, detail)),
      catchError(() => of(null)),
    );
  }

  private cachedLabel(
    targetTypeIri: string,
    id: string,
    load: () => Observable<string | null>,
  ): Observable<string | null> {
    const key = JSON.stringify([targetTypeIri, id]);
    let cached = this.labels.get(key);
    if (cached === undefined) {
      cached = defer(load).pipe(shareReplay(1));
      this.labels.set(key, cached);
    }
    return cached;
  }
}

export function provideObjectsRelationshipLookup(): Provider[] {
  return [
    ObjectsRelationshipLookup,
    { provide: RELATIONSHIP_LOOKUP, useExisting: ObjectsRelationshipLookup },
  ];
}
