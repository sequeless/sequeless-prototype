import {
  Component,
  DestroyRef,
  InjectionToken,
  computed,
  inject,
  signal,
  Type,
} from '@angular/core';
import { ApiError, ObjectsClient } from '@sequeless/core-api';
import { SqNotice, SqProblemBanner } from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

import { ObjectDetailStore } from '../detail/object-detail.store';
import { knownSignals } from './known-signals';

/**
 * The 202 for a signal comes once its transition is applied. The object is refetched this long after a
 * dispatch to show it.
 */
export const OBJECTS_SIGNAL_REFETCH_DELAY_MS = new InjectionToken<number>(
  'OBJECTS_SIGNAL_REFETCH_DELAY_MS',
  { providedIn: 'root', factory: () => 1500 },
);

/**
 * The component the object detail view renders as its signals panel. Any component bound to it
 * must need NO inputs or outputs: it gets everything by injecting `ObjectDetailStore`.
 */
export const OBJECT_SIGNALS_PANEL = new InjectionToken<Type<unknown>>('OBJECT_SIGNALS_PANEL', {
  providedIn: 'root',
  factory: () => SqObjectSignals,
});

/**
 * Fires the signals that the object's type says apply from its current state. The catalogue of all
 * signals belongs to another feature; this panel only offers the ones known for this object.
 */
@Component({
  selector: 'sq-object-signals',
  imports: [SqNotice, SqProblemBanner],
  template: `
    <div class="sq-actions">
      @for (name of signalNames(); track name) {
        <button type="button" class="sq-btn" [attr.data-signal]="name" (click)="fire(name)">{{ name }}</button>
      }
      <button type="button" class="sq-btn quiet" (click)="refetch()">Refresh</button>
    </div>
    @if (dispatched(); as name) {
      <sq-notice kind="success"><span role="status">Signal "{{ name }}" dispatched. The transition is applied when the request is accepted.</span></sq-notice>
    }
    @if (error(); as error) {
      @if (error.slug === 'unknown-signal') {
        <p class="sq-error" role="alert" data-signal-error>{{ error.detail }}</p>
      } @else {
        <sq-problem-banner [problems]="error" />
      }
    }
  `,
  styles: `
    :host { display: block; min-width: 0; flex: 1 1 100%; }
    sq-notice, sq-problem-banner, .sq-error { margin: 8px 0 0; }
    sq-problem-banner { display: block; }
  `,
})
export class SqObjectSignals {
  private readonly objects = inject(ObjectsClient);
  private readonly refetchDelayMs = inject(OBJECTS_SIGNAL_REFETCH_DELAY_MS);
  private refetchTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly store = inject(ObjectDetailStore);

  readonly dispatched = signal<string | null>(null);
  readonly error = signal<ApiError | null>(null);

  protected readonly signalNames = computed(() => {
    const type = this.store.type();
    const object = this.store.object();
    return type === null || object === null ? [] : knownSignals(type, object.state);
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancelRefetch());
  }

  async fire(name: string): Promise<void> {
    const type = this.store.type();
    const object = this.store.object();
    if (type === null || object === null) {
      return;
    }
    this.cancelRefetch();
    this.dispatched.set(null);
    this.error.set(null);
    try {
      await firstValueFrom(this.objects.signal(type.name, object.id, name));
      this.dispatched.set(name);
      this.refetchTimer = setTimeout(() => {
        this.refetchTimer = null;
        this.refetch();
      }, this.refetchDelayMs);
    } catch (err) {
      this.error.set(err as ApiError);
    }
  }

  protected refetch(): void {
    void this.store.refetch();
  }

  private cancelRefetch(): void {
    if (this.refetchTimer !== null) {
      clearTimeout(this.refetchTimer);
      this.refetchTimer = null;
    }
  }
}
