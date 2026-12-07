/**
 * A short message set apart from the content, the same on every page.
 *   info       something worth knowing: paper and ink, never the brand colour.
 *   attention  wants a look before going on (unsaved changes, a partial result).
 *   success    it worked.
 *   error      it did not. Announced at once (role alert).
 * With `summary` (the first sentence), the projected text folds behind "more" on a phone.
 */
import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';

export type SqNoticeKind = 'info' | 'attention' | 'success' | 'error';

@Component({
  selector: 'sq-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': '"k-" + kind()',
    '[class.open]': 'open()',
    '[class.folds]': '!!summary()',
    '[attr.role]': 'kind() === "error" ? "alert" : "note"',
  },
  template: `
    <p>
      @if (title()) {
        <strong>{{ title() }}</strong>
      }
      @if (summary()) {
        <span class="sum">{{ summary() }}</span>
      }
      <span class="rest"><ng-content /></span>
      @if (summary()) {
        <button
          type="button"
          class="more"
          [attr.aria-expanded]="open()"
          (click)="open.set(!open())"
        >
          {{ open() ? 'less' : 'more' }}
        </button>
      }
    </p>
    <ng-content select="[sqNoticeActions]" />
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px 12px;
      margin: 0 0 12px;
      padding: 8px 12px;
      border: 1px solid var(--sq-line);
      border-radius: var(--sq-radius-md);
      background: var(--sq-paper-100);
      color: var(--sq-ink-700);
      font-size: var(--sq-text-sm);
      line-height: 1.5;
    }

    p {
      flex: 1 1 240px;
      min-width: 0;
      margin: 0;
    }

    strong {
      margin-right: 4px;
      color: var(--sq-ink-900);
      font-weight: 600;
    }

    .sum {
      margin-right: 4px;
    }

    :host(.k-attention) {
      border-color: var(--sq-warning);
      background: var(--sq-warning-container);
      color: var(--sq-ink-900);
    }

    :host(.k-attention) strong {
      color: var(--sq-warning);
    }

    :host(.k-success) {
      border-color: var(--sq-success);
      background: var(--sq-success-container);
      color: var(--sq-ink-900);
    }

    :host(.k-success) strong {
      color: var(--sq-success);
    }

    :host(.k-error) {
      border-color: var(--sq-danger);
      background: var(--sq-danger-container);
      color: var(--sq-ink-900);
    }

    :host(.k-error) strong {
      color: var(--sq-danger);
    }

    .more {
      display: none;
      min-height: 0 !important;
      margin-left: 4px;
      padding: 0;
      border: 0;
      background: none;
      color: var(--sq-brand-700);
      font: inherit;
      font-weight: 600;
      text-decoration: underline;
      cursor: pointer;
    }

    .more:hover {
      background: none !important;
    }

    @media (max-width: 900px) {
      :host(.folds:not(.open)) .rest {
        display: none;
      }

      :host(.folds) .more {
        display: inline;
      }
    }
  `,
})
export class SqNotice {
  readonly kind = input<SqNoticeKind>('info');
  /** A few words in bold at the start. */
  readonly title = input('');
  /** The first sentence. With it, the projected content is "the rest" and folds away on a phone. */
  readonly summary = input('');
  protected readonly open = signal(false);
}
