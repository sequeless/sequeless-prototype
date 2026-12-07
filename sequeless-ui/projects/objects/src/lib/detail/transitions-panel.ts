import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { ApiError, ObjectsClient, TransitionResponse } from '@sequeless/core-api';
import { firstValueFrom } from 'rxjs';

import { ObjectDetailStore } from './object-detail.store';

/**
 * The transitions of the object on the detail screen, as buttons in the action row. Each button says the
 * transition's label. An unavailable one is disabled, and a line says why. Shares the detail's store.
 */
@Component({
  selector: 'sq-transitions-panel',
  template: `
    @for (transition of transitions(); track transition.name) {
      <button
        type="button"
        class="sq-btn"
        [disabled]="!transition.available"
        [attr.data-transition]="transition.name"
        [attr.title]="transition.reason"
        (click)="fire(transition.name)"
      >
        {{ labelOf(transition) }}
      </button>
    } @empty {
      <p class="sq-hint why">Nothing can move this object from its current state.</p>
    }
    @for (transition of unavailable(); track transition.name) {
      <p class="sq-hint why">
        <strong>{{ labelOf(transition) }}</strong>
        is not available{{ transition.reason ? ': ' + transition.reason : ' from this state.' }}
      </p>
    }
    @if (transitionError(); as detail) {
      <p class="sq-error why" role="alert" data-transition-error>{{ detail }}</p>
    }
  `,
  styles: `
    :host { display: contents; }
    .why { flex: 1 1 100%; margin: 0; }
  `,
})
export class SqTransitionsPanel {
  private readonly route = inject(ActivatedRoute);
  private readonly objects = inject(ObjectsClient);
  private readonly store = inject(ObjectDetailStore);

  private readonly params = toSignal(this.route.paramMap, { requireSync: true });
  private readonly typeName = computed(() => this.params().get('type') ?? '');
  private readonly objectId = computed(() => this.params().get('id') ?? '');

  protected readonly transitions = signal<readonly TransitionResponse[]>([]);
  protected readonly unavailable = computed(() => this.transitions().filter((t) => !t.available));
  protected readonly transitionError = signal<string | null>(null);

  constructor() {
    // A new id on the same route reloads the list, as the object page does.
    effect(() => {
      const type = this.typeName();
      const id = this.objectId();
      untracked(() => {
        this.transitionError.set(null);
        void this.loadTransitions(type, id);
      });
    });
  }

  protected labelOf(transition: TransitionResponse): string {
    return transition.label ?? transition.name;
  }

  async fire(name: string): Promise<void> {
    this.transitionError.set(null);
    try {
      await firstValueFrom(this.objects.fireTransition(this.typeName(), this.objectId(), name));
      await this.store.refetch();
      await this.loadTransitions();
    } catch (err) {
      const error = err as ApiError;
      if (error.transitionName !== null) {
        await this.loadTransitions();
        this.transitionError.set(error.detail);
      } else if (error.slug === 'stale-object') {
        // The transition POST carries If-Match, so a concurrent edit can reject it. Refresh and
        // report; never retry the transition silently.
        await this.store.refetch();
        await this.loadTransitions();
        this.store.error.set(error);
      } else {
        this.store.error.set(error);
      }
    }
  }

  private async loadTransitions(type = this.typeName(), id = this.objectId()): Promise<void> {
    const transitions = await firstValueFrom(this.objects.transitions(type, id));
    // An answer for an object the panel no longer shows must not replace the current list.
    if (type !== this.typeName() || id !== this.objectId()) {
      return;
    }
    this.transitions.set(transitions);
  }
}
