/**
 * The breadcrumb above a page title ("Objects › Task › name"), so there is always a way back to a
 * section's landing page. One line, never wrapping. The last crumb is the current page: it is text,
 * not a link, and it is cut with an ellipsis when it does not fit.
 */
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** One step of a breadcrumb. The last crumb is the current page and is never a link. */
export interface SqCrumb {
  label: string;
  /** A route path or a command array. Absent for a step that is not a link. */
  link?: string | unknown[];
  /** Query parameters for `link`, for example the saved query of a results page. */
  queryParams?: Record<string, string>;
}

@Component({
  selector: 'sq-breadcrumbs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <nav aria-label="Breadcrumb">
      @for (c of crumbs(); track $index; let last = $last) {
        @if (last) {
          <span class="current" aria-current="page">{{ c.label }}</span>
        } @else if (c.link) {
          <a [routerLink]="c.link" [queryParams]="c.queryParams ?? null">{{ c.label }}</a>
        } @else {
          <span>{{ c.label }}</span>
        }
        @if (!last) {
          <i aria-hidden="true">›</i>
        }
      }
    </nav>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    nav {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      margin: 0 0 8px;
      font-size: var(--sq-text-sm);
      line-height: 24px;
      white-space: nowrap;
    }

    a,
    span {
      flex: none;
      color: var(--sq-brand-700);
      font-weight: 500;
      text-decoration: none;
    }

    a:hover {
      text-decoration: underline;
    }

    span {
      color: var(--sq-ink-500);
      font-weight: 400;
    }

    .current {
      flex: 0 1 auto;
      min-width: 0;
      overflow: hidden;
      color: var(--sq-ink-500);
      font-weight: 400;
      text-overflow: ellipsis;
    }

    i {
      flex: none;
      color: var(--sq-ink-300);
      font-style: normal;
    }
  `,
})
export class SqBreadcrumbs {
  readonly crumbs = input.required<readonly SqCrumb[]>();
}
