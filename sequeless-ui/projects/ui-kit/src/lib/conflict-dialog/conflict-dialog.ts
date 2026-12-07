import {
  ChangeDetectionStrategy,
  Component,
  inject,
} from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { SqDialog } from '../components/dialog';
import { computed } from '@angular/core';
import { Observable } from 'rxjs';
import { reapplyLocal, threeWayDiff } from '../util/three-way-diff';

export interface ConflictDialogData {
  local: Record<string, unknown>;
  server: Record<string, unknown>;
  base: Record<string, unknown>;
  labels?: Record<string, string>;
}

export interface ConflictResolution {
  action: 'reapply' | 'discard';
  value: Record<string, unknown>;
}

@Component({
  selector: 'sq-conflict-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqDialog],
  template: `
    <sq-dialog title="This record changed on the server" [closable]="false">
      <p class="sq-hint lead">Someone saved it while you were editing. Rows in colour were changed on both sides: keep yours, or take the server's.</p>
      <div class="sq-table-wrap">
        <table class="sq-table">
          <thead>
            <tr>
              <th>Field</th>
              <th>Original</th>
              <th>Yours</th>
              <th>Server</th>
            </tr>
          </thead>
          <tbody>
            @for (d of changed(); track d.key) {
              <tr [attr.data-key]="d.key" [class.sq-conflict]="d.conflict">
                <th>
                  {{ label(d.key) }}
                  @if (d.conflict) {
                    <span class="sq-badge attention">both changed</span>
                  }
                </th>
                <td data-col="base">{{ show(d.base) }}</td>
                <td data-col="local">{{ show(d.local) }}</td>
                <td data-col="server">{{ show(d.server) }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <ng-container sqDialogActions>
        <button type="button" class="sq-btn primary" [attr.data-action]="'reapply'" (click)="reapply()">Reapply my changes</button>
        <button type="button" class="sq-btn" [attr.data-action]="'discard'" (click)="discard()">Discard my changes</button>
      </ng-container>
    </sq-dialog>
  `,
  styles: `
    .lead { margin-bottom: 12px; max-width: 64ch; }
    /* Row headers are field names, not column labels; values wrap so the table fits a phone. */
    tbody th { background: none; font: 600 var(--sq-text-sm) / 1.4 var(--sq-font-body); letter-spacing: 0; text-transform: none; color: var(--sq-ink-900); white-space: normal; }
    .sq-table th, .sq-table td { padding: 8px 12px; }
    .sq-table td { white-space: normal; overflow-wrap: anywhere; min-width: 72px; }
    tr.sq-conflict { background: var(--sq-warning-container); }
  `,
})
export class SqConflictDialog {
  private readonly ref = inject(MatDialogRef<SqConflictDialog, ConflictResolution>);

  readonly data = inject<ConflictDialogData>(MAT_DIALOG_DATA);

  readonly diffs = computed(() =>
    threeWayDiff(this.data.local, this.data.server, this.data.base),
  );

  readonly changed = computed(() =>
    this.diffs().filter((d) => d.localChanged || d.serverChanged),
  );

  label(key: string): string {
    const label = this.data.labels?.[key];
    return label === undefined ? key : label;
  }

  show(value: unknown): string {
    if (value === null || value === undefined) {
      return '—';
    }
    if (typeof value === 'object') {
      return JSON.stringify(value);
    }
    return String(value);
  }

  discard(): void {
    this.ref.close({ action: 'discard', value: this.data.server });
  }

  reapply(): void {
    this.ref.close({
      action: 'reapply',
      value: reapplyLocal(this.diffs()),
    });
  }
}

export function openConflictDialog(
  dialog: MatDialog,
  data: ConflictDialogData,
): Observable<ConflictResolution | undefined> {
  return dialog
    .open<SqConflictDialog, ConflictDialogData, ConflictResolution>(
      SqConflictDialog,
      { data, disableClose: true, width: '720px', maxWidth: '100vw' },
    )
    .afterClosed();
}
