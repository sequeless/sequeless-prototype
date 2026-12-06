/**
 * PROTOTYPE, throwaway. The small floating control that flips between UI variants on one route through the
 * `?variant=` query parameter. Not part of any design being judged; hidden outside dev mode.
 *
 * Each route has a winner, shown when the URL has no `variant`; the winner's own key still works, so old
 * links do. The page as it was before the prototype is `?variant=current`, labelled "Original".
 * The control folds to a small handle (remembered for the browser tab), so it stays out of the way.
 */
import { ChangeDetectionStrategy, Component, computed, inject, input, isDevMode, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';

import { scrollPageToTop } from './prototype-crumbs';

export interface PrototypeVariant {
  /** The variant's key. The empty string is the page as it was before the prototype ("Original"). */
  key: string;
  name: string;
}

/** The `?variant=` value that means the original page. */
export const ORIGINAL_VARIANT = 'current';
const FOLDED_KEY = 'sq-proto-switcher-folded';

/** The variant key a `?variant=` value stands for: none is the winner, `current` is the original page (''). */
export function resolveVariant(param: string | null | undefined, winner: string): string {
  return !param ? winner : param === ORIGINAL_VARIANT ? '' : param;
}

/** The `?variant=` value that shows a variant: nothing for the winner, so its URL is clean. */
export function variantParam(key: string, winner: string): string | null {
  return key === winner ? null : key === '' ? ORIGINAL_VARIANT : key;
}

@Component({
  selector: 'sq-prototype-switcher',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    @if (dev) {
      @if (folded()) {
        <button type="button" class="handle" [class.raised]="raised()" [attr.aria-label]="'Show the variant switcher: ' + question()" title="Prototype variants" (click)="fold(false)">‹›</button>
      } @else {
        <div class="bar" [class.raised]="raised()" role="group" [attr.aria-label]="'Prototype variant: ' + question()">
          <button type="button" aria-label="Previous variant" (click)="step(-1)">‹</button>
          <span class="label" [title]="question()">{{ current().key ? current().key + ' · ' : '' }}{{ current().name }}{{ current().key === winner() && winner() ? ' ★' : '' }}</span>
          <button type="button" aria-label="Next variant" (click)="step(1)">›</button>
          <button type="button" class="fold" aria-label="Hide the variant switcher" title="Hide" (click)="fold(true)">×</button>
        </div>
      }
    }
  `,
  styles: `
    .bar, .handle { position: fixed; right: 8px; bottom: 8px; z-index: 2000; background: #111; color: #fff; font: 12px/1.2 system-ui, sans-serif; box-shadow: 0 2px 10px rgb(0 0 0 / 0.3); opacity: 0.92; }
    .bar { display: flex; align-items: center; gap: 2px; max-width: calc(100vw - 16px); padding: 2px; border-radius: 999px; }
    /* Lifted clear of a footer the page pins to the bottom of the viewport. */
    .raised { bottom: 64px; }
    .label { min-width: 0; max-width: 168px; padding: 0 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    button { flex: none; width: 28px; height: 28px; min-height: 0; padding: 0; border: 0; border-radius: 50%; background: #333; color: #fff; font: 15px/1 system-ui, sans-serif; cursor: pointer; }
    button:hover { background: #ffd54a; color: #111; }
    .fold { background: none; color: #bbb; }
    .handle { width: 28px; height: 28px; border-radius: 50%; background: #111; color: #fff; font-size: 12px; letter-spacing: -1px; opacity: 0.6; }
    .handle:hover { opacity: 1; }
  `,
})
export class SqPrototypeSwitcher {
  readonly variants = input.required<readonly PrototypeVariant[]>();
  /** The key of the variant shown when the URL names none. */
  readonly winner = input('');
  readonly question = input('Prototype');
  /** True when the page pins a footer to the bottom of the viewport: the control sits above it instead of on it. */
  readonly raised = input(false);

  protected readonly dev = isDevMode();
  protected readonly folded = signal(sessionStorage.getItem(FOLDED_KEY) === '1');
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly param = toSignal(this.route.queryParamMap.pipe(map((p) => p.get('variant'))), { initialValue: null });

  constructor() {
    // A new page starts at its top; flipping variants on the same page keeps the place.
    scrollPageToTop();
  }

  protected readonly current = computed(() => {
    const key = resolveVariant(this.param(), this.winner());
    return this.variants().find((v) => v.key === key) ?? this.variants().find((v) => v.key === '') ?? this.variants()[0];
  });

  protected fold(folded: boolean): void {
    sessionStorage.setItem(FOLDED_KEY, folded ? '1' : '0');
    this.folded.set(folded);
  }

  protected step(by: number): void {
    const all = this.variants();
    const next = all[(all.indexOf(this.current()) + by + all.length) % all.length];
    // Only `variant` changes hands; every other parameter (filters, sort, page) stays in the URL.
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { variant: variantParam(next.key, this.winner()) },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected onKey(event: KeyboardEvent): void {
    if (!this.dev || this.folded() || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable], .cm-editor')) {
      return;
    }
    this.step(event.key === 'ArrowLeft' ? -1 : 1);
  }
}

/**
 * The variant to show, as a signal, for the host page that swaps the rendered subtree: the winner when the
 * URL names none, '' for the original page.
 */
export function injectVariant(winner = '') {
  return toSignal(inject(ActivatedRoute).queryParamMap.pipe(map((p) => resolveVariant(p.get('variant'), winner))), {
    initialValue: winner,
  });
}
