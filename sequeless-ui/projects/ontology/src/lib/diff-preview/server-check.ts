import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { OntologyImportResponse } from '@sequeless/core-api';

/**
 * The server's answer above the review diff. A dry-run `check` says the ontology was checked without
 * changing anything, and lists its warnings. `stale` warns that the server holds a newer version.
 * Without either it renders nothing.
 */
@Component({
  selector: 'sq-server-check',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (stale()) {
      <div class="sq-server-check" data-stale>
        <p>The ontology changed on the server. {{ versionSentence() }} The changes below are measured against that version. Importing replaces the server's ontology with your document, including anything they changed.</p>
      </div>
    } @else if (check(); as result) {
      <div class="sq-server-check" data-check>
        <p>The server checked this ontology without changing anything: {{ result.typeCount }} types, {{ result.consistent ? 'consistent' : 'not consistent' }}.</p>
        @if (warnings().length > 0) {
          <ul>
            @for (item of warnings(); track $index) {
              <li data-warning><code>{{ item.subjectIri ?? 'No subject' }}</code> {{ item.message }}</li>
            }
          </ul>
        }
      </div>
    }
  `,
})
export class SqServerCheck {
  readonly check = input<OntologyImportResponse | null>(null);
  readonly stale = input(false);
  readonly currentVersion = input<string | number | null>(null);

  protected readonly versionSentence = computed(() => {
    const version = this.currentVersion();
    return version === null
      ? 'Someone imported a newer version after you loaded it.'
      : `Someone imported version ${version} after you loaded it.`;
  });

  /** Every issue that is not an error. The server accepted the document, so these are advice. */
  protected readonly warnings = computed(() =>
    (this.check()?.issues ?? []).filter((item) => item.severity !== 'error'),
  );
}
