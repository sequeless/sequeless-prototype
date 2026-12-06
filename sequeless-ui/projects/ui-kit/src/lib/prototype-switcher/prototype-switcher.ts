/**
 * PROTOTYPE, throwaway. The floating bar that flips between UI variants on one route through the
 * `?variant=` query parameter. Not part of any design being judged; hidden outside dev mode.
 */
import { ChangeDetectionStrategy, Component, computed, inject, input, isDevMode } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';

import { scrollPageToTop } from './prototype-crumbs';

export interface PrototypeVariant {
  /** The `?variant=` value. The empty string is the page as it is today. */
  key: string;
  name: string;
}

@Component({
  selector: 'sq-prototype-switcher',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    @if (dev) {
      <div class="bar" [class.raised]="raised()" role="group" aria-label="Prototype variant">
        <button type="button" aria-label="Previous variant" (click)="step(-1)">←</button>
        <span class="label">
          <small>{{ question() }}</small>
          <strong>{{ current().key || 'Current' }}</strong> {{ current().key ? '(' + current().name + ')' : '' }}
        </span>
        <button type="button" aria-label="Next variant" (click)="step(1)">→</button>
      </div>
    }
  `,
  styles: `
    .bar {
      position: fixed;
      bottom: 16px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 2000;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 6px 10px;
      border-radius: 999px;
      background: #111;
      color: #fff;
      font: 13px/1.2 system-ui, sans-serif;
      box-shadow: 0 6px 24px rgb(0 0 0 / 0.35);
    }
    /* Lifted clear of a footer the page pins to the bottom of the viewport. */
    .bar.raised {
      bottom: 72px;
    }
    .label {
      display: flex;
      flex-direction: column;
      align-items: center;
      min-width: 220px;
      text-align: center;
    }
    small {
      opacity: 0.6;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    button {
      width: 30px;
      height: 30px;
      border: 0;
      border-radius: 50%;
      background: #333;
      color: #fff;
      font-size: 16px;
      cursor: pointer;
    }
    button:hover {
      background: #ffd54a;
      color: #111;
    }
    @media (max-width: 900px) {
      .bar { bottom: 10px; gap: 6px; max-width: calc(100vw - 16px); }
      .bar.raised { bottom: 66px; }
      .label { min-width: 0; width: 180px; }
      button { width: 40px; height: 40px; }
    }
  `,
})
export class SqPrototypeSwitcher {
  readonly variants = input.required<readonly PrototypeVariant[]>();
  readonly question = input('Prototype');
  /** True when the page pins a footer to the bottom of the viewport: the bar sits above it instead of on it. */
  readonly raised = input(false);

  protected readonly dev = isDevMode();
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly key = toSignal(this.route.queryParamMap.pipe(map((p) => p.get('variant') ?? '')), {
    initialValue: '',
  });

  constructor() {
    // A new page starts at its top; flipping variants on the same page keeps the place.
    scrollPageToTop();
  }

  protected readonly current = computed(
    () => this.variants().find((v) => v.key === this.key()) ?? this.variants()[0],
  );

  protected step(by: number): void {
    const all = this.variants();
    const next = all[(all.indexOf(this.current()) + by + all.length) % all.length];
    // Only `variant` changes hands; every other parameter (filters, sort, page) stays in the URL.
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { variant: next.key || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected onKey(event: KeyboardEvent): void {
    if (!this.dev || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable], .cm-editor')) {
      return;
    }
    this.step(event.key === 'ArrowLeft' ? -1 : 1);
  }
}

/** The current `?variant=` value as a signal, for the host page that swaps the rendered subtree. */
export function injectVariant() {
  return toSignal(inject(ActivatedRoute).queryParamMap.pipe(map((p) => p.get('variant') ?? '')), {
    initialValue: '',
  });
}
