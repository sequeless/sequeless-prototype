import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { ApiError, OntologyIssue } from '@sequeless/core-api';
import { normalizeProblems } from '../util/problems';

@Component({
  selector: 'sq-problem-banner',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (items().length) {
      <div role="alert" class="sq-problem-banner">
        <ul>
          @for (p of items(); track $index) {
            <li
              [attr.data-severity]="p.severity"
              [class]="'sq-problem--' + p.severity"
            >
              {{ p.message }}
              @if (p.subject) {
                <code>{{ p.subject }}</code>
              }
            </li>
          }
        </ul>
      </div>
    }
  `,
  styles: `
    /* The same box as sq-notice; the colour follows the worst thing in it. */
    :host { display: block; min-width: 0; }
    .sq-problem-banner { margin: 0 0 12px; padding: 8px 12px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-100); color: var(--sq-ink-900); font-size: var(--sq-text-sm); line-height: 1.5; }
    .sq-problem-banner:has(.sq-problem--warning) { border-color: var(--sq-warning); background: var(--sq-warning-container); }
    .sq-problem-banner:has(.sq-problem--error) { border-color: var(--sq-danger); background: var(--sq-danger-container); }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
    li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0 8px; align-items: baseline; overflow-wrap: anywhere; }
    li::before { grid-row: 1 / span 2; font-weight: 600; }
    .sq-problem--error::before { content: 'Error'; color: var(--sq-danger); }
    .sq-problem--warning::before { content: 'Check'; color: var(--sq-warning); }
    .sq-problem--info::before { content: 'Note'; color: var(--sq-ink-700); }
    code { grid-column: 2; font: 400 12px / 1.4 var(--sq-font-mono); color: var(--sq-ink-700); overflow-wrap: anywhere; }
  `,
})
export class SqProblemBanner {
  readonly problems = input.required<ApiError | readonly OntologyIssue[]>();
  readonly items = computed(() => normalizeProblems(this.problems()));
}
