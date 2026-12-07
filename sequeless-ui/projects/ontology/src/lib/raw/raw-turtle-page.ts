import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { scrollPageToTop, SqPageHeader } from '@sequeless/ui-kit';
import type { SqCrumb } from '@sequeless/ui-kit';
import { map } from 'rxjs';

import { SqTurtleCodeEditor } from '../turtle/turtle-code-editor';
import { SqStatementsEditor } from './statements-editor';

const STATEMENTS_TITLE = 'All statements';
const CODE_TITLE = 'Edit as Turtle';

/**
 * The raw page under /ontology/raw: the statements editor, or with `view=code` the whole document as Turtle. Both
 * edit the one OntologySession, so a change made in either shows in the other and in the change card.
 */
@Component({
  selector: 'sq-raw-turtle-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqPageHeader, RouterLink, SqStatementsEditor, SqTurtleCodeEditor],
  template: `
    <sq-page-header [title]="title()" [lead]="lead()" [crumbs]="crumbs()">
      <span sqActions class="sq-seg" role="group" aria-label="View">
        <a [routerLink]="['/ontology', 'raw']" [class.on]="!code()" data-view="statements">Statements</a>
        <a [routerLink]="['/ontology', 'raw']" [queryParams]="{ view: 'code' }" [class.on]="code()" data-view="turtle">Edit as Turtle</a>
      </span>
    </sq-page-header>
    @if (code()) {
      <sq-turtle-code-editor />
    } @else {
      <sq-statements-editor />
    }
  `,
})
export class SqRawTurtlePage {
  private readonly view = toSignal(inject(ActivatedRoute).queryParamMap.pipe(map((params) => params.get('view'))), {
    initialValue: null,
  });

  protected readonly code = computed(() => this.view() === 'code');
  protected readonly title = computed(() => (this.code() ? CODE_TITLE : STATEMENTS_TITLE));
  protected readonly lead = computed(() =>
    this.code()
      ? 'The schema as one text document, for pasting a schema, adding a type or making many changes at once.'
      : 'The whole schema, one statement at a time. It changes what exists; to add a type, a field, a state or a transition, use Edit as Turtle.',
  );
  protected readonly crumbs = computed<SqCrumb[]>(() => [{ label: 'Ontology', link: '/ontology' }, { label: this.title() }]);

  constructor() {
    scrollPageToTop();
  }
}
