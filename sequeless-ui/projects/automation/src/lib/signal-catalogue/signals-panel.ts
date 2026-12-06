import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import type { Provider } from '@angular/core';
import { ObjectsClient } from '@sequeless/core-api';
import type { ApiError } from '@sequeless/core-api';
import { OBJECT_SIGNALS_PANEL, OBJECTS_SIGNAL_REFETCH_DELAY_MS, ObjectDetailStore } from '@sequeless/objects';
import { SqField, SqNotice, SqProblemBanner } from '@sequeless/ui-kit';

import { parsePayload } from './payload';
import { SignalCatalogue, signalsForState } from './signal-catalogue';

/**
 * Fires the signals the catalogue says the object's type accepts, the ones valid from its current state enabled
 * and the rest greyed. A signal is applied in its request: the 202 comes once the transition is applied.
 * The object is refetched after a delay to show it, and the status text reports only the dispatch.
 */
@Component({
  selector: 'sq-automation-signals-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqField, SqNotice, SqProblemBanner],
  template: `
    @if (catalogue.error(); as catalogueError) {
      <sq-problem-banner [problems]="catalogueError" />
    }
    <sq-field label="Payload" note="(optional)" hint="A JSON object sent with the signal, for example the id of what caused it." [error]="payloadError() ?? ''">
      <textarea rows="2" (input)="payloadText.set($any($event.target).value)"></textarea>
    </sq-field>
    <div class="sq-actions row">
      @for (s of available().enabled; track s.signalName) {
        <button type="button" class="sq-btn" [attr.data-signal]="s.signalName" (click)="fire(s.signalName)">{{ s.signalName }}</button>
      }
      @for (s of available().disabled; track s.signalName) {
        <button type="button" class="sq-btn" disabled [attr.data-signal-disabled]="s.signalName" [attr.title]="'Requires state ' + stateLabel(s.requires)">{{ s.signalName }}</button>
      }
      <button type="button" class="sq-btn quiet" data-refresh (click)="refresh()">Refresh</button>
    </div>
    @for (s of available().disabled; track s.signalName) {
      <p class="sq-hint"><strong>{{ s.signalName }}</strong> requires state {{ stateLabel(s.requires) }}.</p>
    }
    @if (!available().enabled.length && !available().disabled.length) {
      <p class="sq-hint">This type listens for no signals.</p>
    }
    @if (rowError(); as row) {
      <p class="sq-error" role="alert" [attr.data-signal-error]="row.signalName"><strong>{{ row.signalName }}:</strong> {{ row.message }}</p>
    }
    @if (dispatched(); as name) {
      <sq-notice kind="success"><span role="status">Signal "{{ name }}" dispatched. The transition is applied when the request is accepted.</span></sq-notice>
    }
    @if (error(); as error) {
      <sq-problem-banner [problems]="error" />
    }
  `,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; flex: 1 1 100%; max-width: 720px; }
    sq-notice, sq-problem-banner { margin: 0; }
    .sq-hint, .sq-error { margin: 0; }
  `,
})
export class SqAutomationSignalsPanel implements OnInit {
  protected readonly catalogue = inject(SignalCatalogue);
  private readonly store = inject(ObjectDetailStore);
  private readonly objects = inject(ObjectsClient);
  private readonly refetchDelayMs = inject(OBJECTS_SIGNAL_REFETCH_DELAY_MS);
  private refetchTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly payloadText = signal('');
  protected readonly payloadError = signal<string | null>(null);
  protected readonly dispatched = signal<string | null>(null);
  protected readonly rowError = signal<{ signalName: string; message: string } | null>(null);
  protected readonly error = signal<ApiError | null>(null);

  protected readonly available = computed(() => {
    const type = this.store.type();
    const object = this.store.object();
    return type === null || object === null
      ? { enabled: [], disabled: [] }
      : signalsForState(this.catalogue.entries(), type.iri, object.state);
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancelRefetch());
  }

  ngOnInit(): void {
    void this.catalogue.ensureLoaded();
  }

  protected stateLabel(iri: string): string {
    return this.store.type()?.stateMachine?.states.find((s) => s.iri === iri)?.label ?? iri;
  }

  protected fire(signalName: string): void {
    const type = this.store.type();
    const object = this.store.object();
    if (type === null || object === null) {
      return;
    }
    const payload = parsePayload(this.payloadText());
    if (!payload.ok) {
      this.payloadError.set(payload.error);
      return;
    }
    this.cancelRefetch();
    this.payloadError.set(null);
    this.dispatched.set(null);
    this.rowError.set(null);
    this.error.set(null);
    this.objects.signal(type.name, object.id, signalName, payload.value).subscribe({
      complete: () => {
        this.dispatched.set(signalName);
        this.refetchTimer = setTimeout(() => {
          this.refetchTimer = null;
          void this.store.refetch();
        }, this.refetchDelayMs);
      },
      error: (err: ApiError) => {
        if (err.slug === 'unknown-signal') {
          this.rowError.set({ signalName: err.signalName ?? signalName, message: err.detail ?? err.title });
          void this.catalogue.refresh();
        } else {
          this.error.set(err);
        }
      },
    });
  }

  protected refresh(): void {
    void this.store.refetch();
    void this.catalogue.refresh();
  }

  private cancelRefetch(): void {
    if (this.refetchTimer !== null) {
      clearTimeout(this.refetchTimer);
      this.refetchTimer = null;
    }
  }
}

export function provideAutomationSignalsPanel(): Provider {
  return { provide: OBJECT_SIGNALS_PANEL, useValue: SqAutomationSignalsPanel };
}
