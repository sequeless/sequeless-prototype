import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import type { MatDialog } from '@angular/material/dialog';
import type { OntologyImportResponse } from '@sequeless/core-api';
import { SqDialog, SqNotice } from '@sequeless/ui-kit';

/** Shown after an accepted import: how many types the server now has and any warnings it raised. */
@Component({
  selector: 'sq-import-result',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqDialog, SqNotice],
  template: `
    <sq-dialog title="Ontology imported" (dismiss)="ref.close()">
      <sq-notice [kind]="result.consistent ? 'success' : 'attention'">
        {{ result.typeCount }} types loaded; the ontology is {{ result.consistent ? '' : 'not ' }}consistent.
      </sq-notice>
      @for (issue of result.issues; track $index) {
        <p class="sq-hint sq-import-warning">
          {{ issue.message }}
          @if (issue.subjectIri) {
            <code class="sq-code">{{ issue.subjectIri }}</code>
          }
        </p>
      }
      <ng-container sqDialogActions>
        <button type="button" class="sq-btn primary" data-action="close" (click)="ref.close()">Close</button>
      </ng-container>
    </sq-dialog>
  `,
  styles: `
    .sq-hint { margin-top: 8px; color: var(--sq-ink-700); }
  `,
})
export class SqImportResult {
  protected readonly ref = inject(MatDialogRef<SqImportResult>);
  protected readonly result = inject<OntologyImportResponse>(MAT_DIALOG_DATA);
}

export function openImportResult(dialog: MatDialog, result: OntologyImportResponse): void {
  dialog.open(SqImportResult, { data: result, width: '560px', maxWidth: '100vw' });
}
