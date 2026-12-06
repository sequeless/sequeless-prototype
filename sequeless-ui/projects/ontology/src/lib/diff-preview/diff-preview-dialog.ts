import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import type { MatDialog } from '@angular/material/dialog';
import { SqDialog } from '@sequeless/ui-kit';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';

import { SqDiffPreview } from './diff-preview';
import type { OntologyDiff } from './ontology-diff';

@Component({
  selector: 'sq-diff-preview-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqDialog, SqDiffPreview],
  template: `
    <sq-dialog title="Review changes" (dismiss)="ref.close(false)">
      <p class="sq-hint lead">What import will change on the server: each subject that differs, then the whole document side by side.</p>
      <sq-diff-preview [diff]="diff" />
      <ng-container sqDialogActions>
        <button type="button" class="sq-btn primary" data-action="import" (click)="ref.close(true)">Import</button>
        <button type="button" class="sq-btn" data-action="cancel" (click)="ref.close(false)">Cancel</button>
      </ng-container>
    </sq-dialog>
  `,
  styles: `
    .lead { margin-bottom: 12px; }
  `,
})
export class SqDiffPreviewDialog {
  protected readonly ref = inject(MatDialogRef<SqDiffPreviewDialog, boolean>);
  protected readonly diff = inject<OntologyDiff>(MAT_DIALOG_DATA);
}

/** Opens the preview; resolves `true` when the user chooses Import, `false` otherwise. */
export function openDiffPreview(dialog: MatDialog, diff: OntologyDiff): Observable<boolean> {
  return dialog
    .open<SqDiffPreviewDialog, OntologyDiff, boolean>(SqDiffPreviewDialog, {
      data: diff,
      width: '960px',
      maxWidth: '100vw',
    })
    .afterClosed()
    .pipe(map((result) => result === true));
}
