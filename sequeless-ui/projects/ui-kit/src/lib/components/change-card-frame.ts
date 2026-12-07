/**
 * The frame of a change card: the status in words, the buttons, and one line of explanation. It
 * holds no product text of its own. A page passes the status and the note, and puts its buttons in
 * the default slot.
 */
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'sq-change-card-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.dirty]': 'dirty()' },
  template: `
    <div class="words">
      <strong data-change-status>
        <i aria-hidden="true"></i>
        <span>{{ dirty() ? pending() : 'No pending changes' }}</span>
      </strong>
      <p class="note">{{ note() }}</p>
    </div>
    <div class="buttons"><ng-content /></div>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
      margin: 0 0 16px;
      padding: 12px 16px;
      border: 1px solid var(--sq-line);
      border-radius: var(--sq-radius-md);
      background: var(--sq-paper-0);
    }

    :host(.dirty) {
      border-color: var(--sq-warning);
      background: var(--sq-warning-container);
    }

    .words {
      display: grid;
      flex: 1 1 240px;
      gap: 2px;
      min-width: 0;
    }

    strong {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--sq-ink-900);
      font-size: var(--sq-text-md);
      font-weight: 600;
    }

    i {
      flex: none;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--sq-ink-300);
    }

    :host(.dirty) i {
      background: var(--sq-warning);
    }

    .note {
      margin: 0;
      color: var(--sq-ink-500);
      font-size: var(--sq-text-sm);
      line-height: 1.5;
    }

    :host(.dirty) .note {
      color: var(--sq-ink-700);
    }

    .buttons {
      flex: none;
      max-width: 100%;
      min-width: 0;
    }
  `,
})
export class SqChangeCardFrame {
  readonly dirty = input(false);
  /** The status while there are changes. */
  readonly pending = input('Changes not imported yet');
  /** One line of explanation under the status. Empty by default. */
  readonly note = input('');
}
