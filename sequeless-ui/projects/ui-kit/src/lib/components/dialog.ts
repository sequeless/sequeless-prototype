/**
 * PROTOTYPE. The frame of every dialog: a title, the content, and the buttons at the foot, primary first.
 * On a wide screen it is a card in the middle; on a phone it is a full sheet with a Back bar, like the
 * automation inspector. It goes inside a Material dialog, which supplies the overlay, the focus trap and Escape.
 *   <sq-dialog title="Add field" (dismiss)="ref.close()">
 *     …
 *     <ng-container sqDialogActions><button class="sq-btn primary">Add</button><button class="sq-btn">Cancel</button></ng-container>
 *   </sq-dialog>
 * `openConfirm` is the one question dialog: "Delete this Task?" with the answer as a boolean.
 */
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';

@Component({
  selector: 'sq-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="sq-sheet-head">
      @if (closable()) {
        <button type="button" class="sq-back" data-action="back" (click)="dismiss.emit()">‹ Back</button>
      }
      <strong>{{ title() }}</strong>
    </header>
    <div class="body"><ng-content /></div>
    <footer class="sq-form-actions"><ng-content select="[sqDialogActions]" /></footer>
  `,
  styles: `
    /* Phone first: a full sheet. */
    :host { display: flex; flex-direction: column; min-width: 0; height: 100%; max-height: 100dvh; background: var(--sq-paper-0); color: var(--sq-ink-900); }
    header { flex: none; }
    header strong:first-child { padding-left: 8px; }
    .body { flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 16px; font-size: var(--sq-text-md); line-height: 1.5; }
    footer { flex: none; padding: 12px 16px; }
    @media (min-width: 901px) {
      :host { height: auto; max-height: 80vh; }
      header { height: auto; padding: 24px 24px 0; border-bottom: 0; }
      header strong, header strong:first-child { padding: 0; font-size: var(--sq-text-lg); white-space: normal; }
      header .sq-back { display: none; }
      .body { padding: 16px 24px 24px; }
      footer { padding: 16px 24px; }
    }
  `,
})
export class SqDialog {
  readonly title = input.required<string>();
  /** False when the dialog must be answered with one of its buttons: no Back on the phone sheet. */
  readonly closable = input(true);
  readonly dismiss = output<void>();
}

export interface ConfirmDialogData {
  title: string;
  /** What will happen, in a sentence. */
  message: string;
  /** The words on the button that goes ahead. */
  confirm: string;
  /** The action cannot be undone: the button is the danger one. */
  danger?: boolean;
}

@Component({
  selector: 'sq-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqDialog],
  template: `
    <sq-dialog [title]="data.title" (dismiss)="ref.close(false)">
      <p class="msg">{{ data.message }}</p>
      <ng-container sqDialogActions>
        <button type="button" class="sq-btn" [class.primary]="!data.danger" [class.danger]="data.danger" data-action="confirm" (click)="ref.close(true)">{{ data.confirm }}</button>
        <button type="button" class="sq-btn" data-action="cancel" (click)="ref.close(false)">Cancel</button>
      </ng-container>
    </sq-dialog>
  `,
  styles: `
    .msg { margin: 0; max-width: 56ch; }
  `,
})
export class SqConfirmDialog {
  protected readonly ref = inject(MatDialogRef<SqConfirmDialog, boolean>);
  protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}

/** Asks one question; resolves `true` only when the user chooses to go ahead. */
export function openConfirm(dialog: MatDialog, data: ConfirmDialogData): Observable<boolean> {
  return dialog
    .open<SqConfirmDialog, ConfirmDialogData, boolean>(SqConfirmDialog, { data, width: '440px', maxWidth: '100vw' })
    .afterClosed()
    .pipe(map((result) => result === true));
}
