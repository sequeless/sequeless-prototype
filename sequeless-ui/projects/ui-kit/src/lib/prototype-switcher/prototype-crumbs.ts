/**
 * PROTOTYPE, throwaway. The breadcrumb the prototype variants put above their title ("Objects › Task › name"),
 * so there is always a way back to the section's landing page. One line, never wrapping: the last crumb is
 * where you are and is cut with an ellipsis when it does not fit.
 */
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { UrlTree } from '@angular/router';

export interface PrototypeCrumb {
  label: string;
  /** Where the crumb goes; the last crumb usually has none. */
  link?: string | readonly string[] | UrlTree;
  /** Not with a UrlTree link, which carries its own query. */
  queryParams?: Record<string, string>;
}

const LANDING_KEY = 'sq-proto-landing:';

/** A landing page says which variant it is showing, so pages under it can link back to the same one. */
export function rememberLanding(section: string, variant: string): void {
  sessionStorage.setItem(LANDING_KEY + section, variant);
}

/** The crumb back to a section's landing page ("Objects" to `/objects`), with the variant it was last seen in. */
export function landingCrumb(section: 'objects' | 'ontology' | 'automation'): PrototypeCrumb {
  const variant = sessionStorage.getItem(LANDING_KEY + section) ?? '';
  return { label: section.charAt(0).toUpperCase() + section.slice(1), link: '/' + section, queryParams: variant ? { variant } : {} };
}

/**
 * The shell scrolls inside mat-sidenav-content and keeps its position across navigation, so a page opened from
 * far down a list would start half way down. The prototype pages call this when they are created.
 */
export function scrollPageToTop(): void {
  document.querySelector('mat-sidenav-content')?.scrollTo({ top: 0 });
}

@Component({
  selector: 'sq-proto-crumbs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <nav aria-label="Breadcrumb">
      @for (c of crumbs(); track $index; let last = $last) {
        @if (c.link && c.queryParams) {
          <a [routerLink]="c.link" [queryParams]="c.queryParams" [class.here]="last">{{ c.label }}</a>
        } @else if (c.link) {
          <a [routerLink]="c.link" [class.here]="last">{{ c.label }}</a>
        } @else {
          <span [class.here]="last" [attr.aria-current]="last ? 'page' : null">{{ c.label }}</span>
        }
        @if (!last) {
          <i aria-hidden="true">›</i>
        }
      }
    </nav>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    nav { display: flex; align-items: center; gap: 8px; min-width: 0; margin: 0 0 8px; font-size: var(--sq-text-sm); line-height: 24px; white-space: nowrap; }
    a, span { flex: none; color: var(--sq-brand-700); font-weight: 500; text-decoration: none; }
    a:hover { text-decoration: underline; }
    span { color: var(--sq-ink-500); font-weight: 400; }
    .here { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    i { flex: none; font-style: normal; color: var(--sq-ink-300); }
  `,
})
export class SqPrototypeCrumbs {
  readonly crumbs = input.required<readonly PrototypeCrumb[]>();
}
