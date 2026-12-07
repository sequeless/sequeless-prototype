/**
 * The top of every page: an optional breadcrumb, the title, an optional sentence of purpose, and
 * optional actions on the right, with the same spacing everywhere.
 *   <sq-page-header title="Task" lead="..." [crumbs]="crumbs">
 *     <span sqTitleExtra class="sq-badge state">Open</span>
 *     <a sqActions class="sq-btn primary">+ New</a>
 *     anything else goes under the lead
 *   </sq-page-header>
 * A view switch (`.sq-seg`) goes in `[sqActions]`.
 */
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SqBreadcrumbs, type SqCrumb } from './breadcrumbs';

@Component({
  selector: 'sq-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqBreadcrumbs],
  template: `
    @if (crumbs().length) {
      <sq-breadcrumbs [crumbs]="crumbs()" />
    }
    <div class="line">
      <h1 class="sq-h1">{{ title() }}</h1>
      <ng-content select="[sqTitleExtra]" />
      <span class="acts"><ng-content select="[sqActions]" /></span>
    </div>
    @if (lead()) {
      <p class="lead">{{ lead() }}</p>
    }
    <ng-content />
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
      margin: 0 0 16px;
    }

    .line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
      min-height: 40px;
    }

    .line > h1 {
      min-width: 0;
    }

    .acts {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-left: auto;
    }

    .acts:empty {
      display: none;
    }

    .lead {
      margin: 4px 0 0;
      max-width: 70ch;
      font-size: var(--sq-text-md);
      line-height: 1.5;
      color: var(--sq-ink-700);
    }
  `,
})
export class SqPageHeader {
  readonly title = input.required<string>();
  readonly lead = input('');
  readonly crumbs = input<readonly SqCrumb[]>([]);
}
