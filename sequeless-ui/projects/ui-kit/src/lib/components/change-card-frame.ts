/**
 * PROTOTYPE. The frame of the change card: the status in words, the buttons, and one line on what import does.
 * It knows nothing of the ontology: pages use SqChangeCard from @sequeless/ontology, which puts the real
 * Undo / Redo / "Review & import" bar inside this frame. The design-system page shows the frame with stand-ins.
 */
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'sq-change-card-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.dirty]': 'dirty()' },
  template: `
    <div class="words">
      <strong data-change-status><i aria-hidden="true"></i>{{ dirty() ? pending() : 'No pending changes' }}</strong>
      <span>{{ note() }}</span>
    </div>
    <div class="buttons"><ng-content /></div>
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin: 0 0 16px; padding: 12px 16px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-0); }
    :host(.dirty) { border-color: var(--sq-warning); background: var(--sq-warning-container); }
    .words { flex: 1 1 240px; min-width: 0; display: grid; gap: 2px; }
    strong { display: flex; align-items: center; gap: 8px; font-size: var(--sq-text-md); font-weight: 600; color: var(--sq-ink-900); }
    i { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--sq-ink-300); }
    :host(.dirty) i { background: var(--sq-warning); }
    span { font-size: var(--sq-text-sm); line-height: 1.5; color: var(--sq-ink-500); }
    :host(.dirty) span { color: var(--sq-ink-700); }
    .buttons { flex: none; min-width: 0; max-width: 100%; }
  `,
})
export class SqChangeCardFrame {
  readonly dirty = input(false);
  /** The status when there are changes. */
  readonly pending = input('Changes not imported yet');
  readonly note = input('Edits stay in this browser. "Review & import" shows what changed, then saves it to the server.');
}
