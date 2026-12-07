/**
 * The Sequeless mark: a triple drawn as three linked nodes in the shape of an S. It follows the
 * theme's mark colours (`--sq-brand-mark`, `--sq-brand-mark-ink`, `--sq-brand-mark-dot`).
 */
import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'sq-logo-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="var(--sq-brand-mark)" />
      <path
        d="M17 7.5H10.5a3 3 0 0 0 0 6h3a3 3 0 0 1 0 6H7"
        fill="none"
        stroke="var(--sq-brand-mark-ink)"
        stroke-width="1.8"
        stroke-linecap="round"
      />
      <circle cx="17" cy="7.5" r="2.1" fill="var(--sq-brand-mark-ink)" />
      <circle cx="12" cy="13.5" r="2.1" fill="var(--sq-brand-mark-dot)" />
      <circle cx="7" cy="19.5" r="2.1" fill="var(--sq-brand-mark-ink)" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-block;
      width: 30px;
      height: 30px;
      line-height: 0;
    }

    svg {
      width: 100%;
      height: 100%;
    }
  `,
})
export class SqLogoMark {}
