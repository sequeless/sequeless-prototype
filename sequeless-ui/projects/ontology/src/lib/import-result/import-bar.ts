import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { NavigationEnd, Router } from '@angular/router';
import { SqProblemBanner } from '@sequeless/ui-kit';
import { filter, map } from 'rxjs';

import { OntologySession } from '../session/ontology-session';
import { ImportFlow } from './import-flow';
import { openImportResult } from './import-result';

/**
 * Undo / redo / "Review & import", with the flow's problems shown in a banner. When the server rejected
 * a positioned issue, a link opens its line in Edit as Turtle, unless the page already is that view.
 */
@Component({
  selector: 'sq-import-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqProblemBanner],
  template: `
    <div class="sq-actions sq-import-bar">
      <button type="button" class="sq-btn quiet" data-action="undo" [disabled]="!session.canUndo()" (click)="session.undo()">Undo</button>
      <button type="button" class="sq-btn quiet" data-action="redo" [disabled]="!session.canRedo()" (click)="session.redo()">Redo</button>
      <button type="button" class="sq-btn primary" data-action="import" [disabled]="!session.dirty()" (click)="review()">Review &amp; import</button>
    </div>
    @if (flow.problems(); as problems) {
      <sq-problem-banner [problems]="problems" />
    }
    @if (turtleLine(); as line) {
      <p class="sq-import-link">
        <a class="sq-btn quiet" data-action="show-in-turtle" [href]="turtleUrl" (click)="openTurtle($event)">
          Show line {{ line }} in Edit as Turtle
        </a>
      </p>
    }
  `,
  styles: `
    sq-problem-banner { display: block; margin-top: 8px; }
  `,
})
export class SqImportBar {
  protected readonly session = inject(OntologySession);
  protected readonly flow = inject(ImportFlow);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);

  protected readonly turtleUrl = this.router.serializeUrl(
    this.router.createUrlTree(['/ontology', 'raw'], { queryParams: { view: 'code' } }),
  );

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** The line of the first positioned issue, or null when there is none or the view is the code view. */
  protected readonly turtleLine = computed(() => {
    const first = this.session.positioned()[0];
    const onCodeView = this.router.parseUrl(this.url()).queryParamMap.get('view') === 'code';
    return first && !onCodeView ? first.line : null;
  });

  protected async review(): Promise<void> {
    if ((await this.flow.run()) === 'accepted') {
      const result = this.session.lastImport();
      if (result) {
        openImportResult(this.dialog, result);
      }
    }
  }

  /** Navigates inside the app, so the page keeps its session. */
  protected openTurtle(event: Event): void {
    event.preventDefault();
    void this.router.navigateByUrl(this.turtleUrl);
  }
}
