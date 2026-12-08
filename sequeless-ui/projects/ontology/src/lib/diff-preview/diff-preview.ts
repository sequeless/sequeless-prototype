import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import type { OntologyDiff } from './ontology-diff';
import { SqTextDiff } from './text-diff';

/** Quad changes grouped by subject, followed by a side-by-side text diff. */
@Component({
  selector: 'sq-diff-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqTextDiff],
  template: `
    @if (diff().subjects.length === 0) {
      <p class="sq-empty">No changes.</p>
    } @else {
      @for (change of diff().subjects; track change.subject) {
        <details class="sq-card sq-more subject" [attr.data-subject]="change.subject">
          <summary>
            <code class="sq-code bare">{{ change.subject }}</code>
            <span class="sq-badge accent">+{{ change.added.length }}</span>
            <span class="sq-badge danger">−{{ change.removed.length }}</span>
          </summary>
          @for (line of change.removed; track $index) {
            <pre class="sq-removed">− {{ line }}</pre>
          }
          @for (line of change.added; track $index) {
            <pre class="sq-added">+ {{ line }}</pre>
          }
        </details>
      }
    }
    <h3 class="sq-label whole">The whole document</h3>
    <div class="text"><sq-text-diff [base]="diff().baseText" [working]="diff().workingText" /></div>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .subject { margin-bottom: 8px; }
    .subject > summary { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font: inherit; }
    .subject > summary code { flex: 1 1 200px; min-width: 0; color: var(--sq-ink-900); font-size: var(--sq-text-sm); }
    pre { margin: 0; padding: 2px 8px; font: 400 12px / 1.5 var(--sq-font-mono); white-space: pre-wrap; overflow-wrap: anywhere; }
    .sq-removed { background: var(--sq-danger-container); color: var(--sq-danger); }
    .sq-added { background: var(--sq-success-container); color: var(--sq-success); }
    .whole { margin: 16px 0 8px; }
    .text { border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); overflow: auto; }
  `,
})
export class SqDiffPreview {
  readonly diff = input.required<OntologyDiff>();
}
