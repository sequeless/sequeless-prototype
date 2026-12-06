import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { landingCrumb, SqChangeCardFrame, SqPageHeader } from '@sequeless/ui-kit';

import { SqImportBar } from '../import-result/import-bar';
import { OntologySession } from '../session/ontology-session';
import { SqRawTurtleTab } from './raw-turtle-tab';

/** The "Raw Turtle" route: the whole ontology as text, with the same undo / import bar as the type editor. */
@Component({
  selector: 'sq-raw-turtle-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqChangeCardFrame, SqImportBar, SqPageHeader, SqRawTurtleTab],
  template: `
    <sq-page-header title="Raw Turtle" [crumbs]="crumbs" lead="The whole schema as one text document." />
    <sq-change-card-frame [dirty]="session.dirty()"><sq-import-bar /></sq-change-card-frame>
    <div class="sq-card flush editor"><sq-raw-turtle-tab /></div>
  `,
  styles: `
    :host { display: block; padding-bottom: 48px; }
    .editor { overflow: hidden; }
  `,
})
export class SqRawTurtlePage {
  protected readonly session = inject(OntologySession);
  protected readonly crumbs = [landingCrumb('ontology'), { label: 'Raw Turtle' }];
}
