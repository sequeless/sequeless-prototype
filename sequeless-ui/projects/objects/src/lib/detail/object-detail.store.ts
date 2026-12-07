import { inject, Injectable, signal } from '@angular/core';
import {
  ApiError,
  BusinessObjectResponse,
  ObjectsClient,
  ReferenceResponse,
  TypeDetailResponse,
  TypesClient,
} from '@sequeless/core-api';
import { firstValueFrom } from 'rxjs';

interface Target {
  typeName: string;
  id: string;
}

/**
 * Holds the type metadata and the object being viewed or edited for one detail screen. A failed
 * load or refetch sets `error` and keeps whatever object was already on screen. Each load starts
 * `derived` empty.
 */
@Injectable()
export class ObjectDetailStore {
  private readonly types = inject(TypesClient);
  private readonly objects = inject(ObjectsClient);
  private target: Target | null = null;

  readonly type = signal<TypeDetailResponse | null>(null);
  readonly object = signal<BusinessObjectResponse | null>(null);
  readonly error = signal<ApiError | null>(null);
  /**
   * Relationship name to the references found from the other side of it. The related section fills it;
   * every load empties it.
   */
  readonly derived = signal<Readonly<Record<string, readonly ReferenceResponse[]>>>({});

  async load(typeName: string, id: string): Promise<void> {
    const target: Target = { typeName, id };
    this.target = target;
    this.error.set(null);
    this.derived.set({});
    try {
      const [type, object] = await Promise.all([
        firstValueFrom(this.types.describe(typeName)),
        firstValueFrom(this.objects.get(typeName, id)),
      ]);
      // A later load has replaced this one; its answer must not overwrite the newer object.
      if (this.target !== target) {
        return;
      }
      this.type.set(type);
      this.object.set(object);
    } catch (err) {
      if (this.target !== target) {
        return;
      }
      this.error.set(err as ApiError);
    }
  }

  async refetch(): Promise<BusinessObjectResponse | null> {
    if (this.target === null) {
      return this.object();
    }
    const target = this.target;
    const { typeName, id } = target;
    try {
      const object = await firstValueFrom(this.objects.get(typeName, id));
      // A load for another object started meanwhile; its object must not be replaced by this answer.
      if (this.target !== target) {
        return this.object();
      }
      this.error.set(null);
      this.object.set(object);
      return object;
    } catch (err) {
      if (this.target !== target) {
        return this.object();
      }
      this.error.set(err as ApiError);
      return this.object();
    }
  }

  set(object: BusinessObjectResponse): void {
    this.object.set(object);
  }
}
