/**
 * The layout of the landing pages (/objects, /ontology, /automation): a grid of cards, one column on a
 * phone and auto-fill columns from 901px. `SqLandingCard` is one card: a title (a link when `link` is
 * set), an optional badge beside it, and the body in the default slot. The card's rows (`dl.sq-stats`,
 * `ul.sq-tags`, `ul.sq-ways`, `div.sq-actions`) are global classes that the page puts in the body.
 */
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'sq-landing-grid',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ng-content />`,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
    }

    @media (min-width: 901px) {
      :host {
        grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
        gap: 16px;
      }
    }
  `,
})
export class SqLandingGrid {}

@Component({
  selector: 'sq-landing-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <article class="sq-card">
      <div class="head">
        <h3 class="sq-h3">
          @if (link(); as target) {
            <a [routerLink]="target">{{ title() }}</a>
          } @else {
            {{ title() }}
          }
        </h3>
        <ng-content select="[sqCardBadge]" />
      </div>
      <ng-content />
    </article>
  `,
  styles: `
    :host {
      display: flex;
      min-width: 0;
    }

    article {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      gap: 12px;
      min-width: 0;
    }

    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
    }

    .sq-h3 {
      margin: 0;
    }

    .sq-h3 a {
      color: inherit;
      text-decoration: none;
    }

    .sq-h3 a:hover {
      color: var(--sq-brand-700);
    }
  `,
})
export class SqLandingCard {
  readonly title = input.required<string>();
  /** A route path or a command array. Null (the default) leaves the title as plain text. */
  readonly link = input<string | unknown[] | null>(null);
}
