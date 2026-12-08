/**
 * Contract (runs/automation-summary.ts): `AutomationSummary` holds the 30-day automation summary of the type a host
 * follows. It loads when the type changes, when the import revision changes and on refresh(). It never polls. A failed
 * call leaves the summary null and sets error(); it never throws to the page. The host provides it, not the root.
 */
import { computed, inject, Injectable, Injector, resource, signal } from '@angular/core';
import type { Signal } from '@angular/core';
import { AutomationRunsClient } from '@sequeless/core-api';
import type { ApiError, AutomationSummaryResponse } from '@sequeless/core-api';
import { OntologySession } from '@sequeless/ontology';
import { firstValueFrom } from 'rxjs';

const SUMMARY_DAYS = 30;

/** The outcome of one load and the type it was asked for, so that another type's result is never shown. */
type Loaded =
  | { readonly type: string; readonly summary: AutomationSummaryResponse }
  | { readonly type: string; readonly error: ApiError };

@Injectable()
export class AutomationSummary {
  private readonly session = inject(OntologySession);
  private readonly injector = inject(Injector);
  private readonly followedType = signal<Signal<string | null>>(signal<string | null>(null).asReadonly());
  private readonly refreshCount = signal(0);

  /**
   * The outcome of the newest load. It is kept while a reload of the same type runs, so the counts do not blank on
   * each import. Angular clears a resource's value when its params change, so the loader records the outcome itself.
   */
  private readonly outcome = signal<Loaded | undefined>(undefined);
  private newestLoad = 0;

  // The client is read inside the loader, so a host without an HttpClient can still provide this service.
  private readonly request = resource({
    params: () => {
      const type = this.followedType()();
      if (type === null) {
        return undefined;
      }
      return { type, revision: this.session.importRevision(), refreshCount: this.refreshCount() };
    },
    loader: ({ params }) => this.load(params.type),
  });

  /** The 30-day summary of the followed type; null before the first load, on error, with no type. */
  readonly summary = computed(() => {
    const loaded = this.outcome();
    return loaded !== undefined && 'summary' in loaded && loaded.type === this.followedType()()
      ? loaded.summary
      : null;
  });

  /** The error of the last load of the followed type; null when it worked or has not run. */
  readonly error = computed<ApiError | null>(() => {
    const loaded = this.outcome();
    return loaded !== undefined && 'error' in loaded && loaded.type === this.followedType()()
      ? loaded.error
      : null;
  });

  readonly loading = this.request.isLoading;

  /** Follows the type of a host. Called once by the host. */
  follow(typeName: Signal<string | null>): void {
    this.followedType.set(typeName);
  }

  /** Loads the summary again. */
  refresh(): void {
    this.refreshCount.update((count) => count + 1);
  }

  /** Records the outcome only when no later load has started, so an old answer never replaces a newer one. */
  private async load(type: string): Promise<void> {
    const load = ++this.newestLoad;
    let loaded: Loaded;
    try {
      const summary = await firstValueFrom(
        this.injector.get(AutomationRunsClient).summary(type, SUMMARY_DAYS),
      );
      loaded = { type, summary };
    } catch (error) {
      // Angular wraps a rejection that is not an Error, so the loader keeps the ApiError as a value instead.
      loaded = { type, error: error as ApiError };
    }
    if (load === this.newestLoad) {
      this.outcome.set(loaded);
    }
  }
}
