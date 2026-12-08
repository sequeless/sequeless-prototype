import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import type { MatDialog } from '@angular/material/dialog';
import type { OntologyImportResponse } from '@sequeless/core-api';
import { SqDialog } from '@sequeless/ui-kit';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';

import { SqDiffPreview } from './diff-preview';
import type { OntologyDiff } from './ontology-diff';
import { SqServerCheck } from './server-check';

/** What the review dialog shows besides the diff. Every member is optional. */
export interface DiffPreviewOptions {
  check?: OntologyImportResponse | null;
  stale?: boolean;
  currentVersion?: string | number | null;
}

/** The dialog data: the diff alone, or the diff with the options. */
export type DiffPreviewData = OntologyDiff & DiffPreviewOptions;

@Component({
  selector: 'sq-diff-preview-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqDialog, SqDiffPreview, SqServerCheck],
  template: `
    <sq-dialog title="Review changes" (dismiss)="ref.close(false)">
      <p class="sq-hint lead">What import will change on the server: each subject that differs, then the whole document side by side.</p>
      <sq-server-check
        [check]="data.check ?? null"
        [stale]="data.stale ?? false"
        [currentVersion]="data.currentVersion ?? null"
      />
      <sq-diff-preview [diff]="data" />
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
  protected readonly data = inject<DiffPreviewData>(MAT_DIALOG_DATA);
}

/**
 * Opens the preview; resolves `true` when the user chooses Import, `false` otherwise. Without
 * `options` the dialog data is the diff itself.
 */
export function openDiffPreview(
  dialog: MatDialog,
  diff: OntologyDiff,
  options?: DiffPreviewOptions,
): Observable<boolean> {
  return dialog
    .open<SqDiffPreviewDialog, DiffPreviewData, boolean>(SqDiffPreviewDialog, {
      data: options ? { ...diff, ...options } : diff,
      width: '960px',
      maxWidth: '100vw',
    })
    .afterClosed()
    .pipe(map((result) => result === true));
}
