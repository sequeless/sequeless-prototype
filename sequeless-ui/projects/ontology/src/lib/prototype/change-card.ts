/**
 * PROTOTYPE. The change card: the one control for the ontology session's pending changes, the same on every
 * page that edits it. It says whether there are changes in words and holds the real SqImportBar (Undo, Redo,
 * "Review & import" and the import flow's problems), so the import flow is not forked. The look is ui-kit's
 * SqChangeCardFrame; this lives here because ui-kit must not depend on the ontology library.
 * The session does not expose how many changes are pending, so the status is not a count.
 */
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SqChangeCardFrame } from '@sequeless/ui-kit';

import { SqImportBar } from '../import-result/import-bar';
import { OntologySession } from '../session/ontology-session';

@Component({
  selector: 'sq-change-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqChangeCardFrame, SqImportBar],
  template: `<sq-change-card-frame [dirty]="session.dirty()"><sq-import-bar /></sq-change-card-frame>`,
  styles: `:host { display: block; }`,
})
export class SqChangeCard {
  protected readonly session = inject(OntologySession);
}
