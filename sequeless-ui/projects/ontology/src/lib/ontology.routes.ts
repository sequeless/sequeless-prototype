import { Routes } from '@angular/router';

import { ImportFlow } from './import-result/import-flow';
import { ControlRegistry } from './issues/control-registry';
import { OntologySession } from './session/ontology-session';

/**
 * Mounted by the shell under `/ontology`. One session, import flow and control registry serve every child, so
 * edits survive moving between the list, a type and the raw Turtle page. `raw` must precede `:type`.
 */
export const ontologyRoutes: Routes = [
  {
    path: '',
    providers: [OntologySession, ControlRegistry, ImportFlow],
    children: [
      {
        path: '',
        // PROTOTYPE: the host renders the chosen landing page; `?variant=current` shows SqOntologyTypeList.
        loadComponent: () => import('./prototype/ontology-landing-prototype').then((m) => m.SqOntologyLandingPrototype),
      },
      {
        path: 'raw',
        // PROTOTYPE: the host renders the chosen variant; `?variant=current` shows SqRawTurtlePage.
        loadComponent: () => import('./prototype/raw-turtle-prototype').then((m) => m.SqRawTurtlePrototype),
      },
      {
        path: ':type',
        // PROTOTYPE: the host renders the chosen variant; `?variant=current` shows SqTypeEditor.
        loadComponent: () => import('./prototype/type-editor-prototype').then((m) => m.SqTypeEditorPrototype),
      },
    ],
  },
];
