import { Routes } from '@angular/router';

import { provideObjectsRelationshipLookup } from './relationship/objects-relationship-lookup';

/**
 * Mounted by the shell under `/objects`. The wrapper route provides the relationship lookup to
 * every child. `:type/new` must precede `:type/:id`.
 */
export const objectsRoutes: Routes = [
  {
    path: '',
    providers: [provideObjectsRelationshipLookup()],
    children: [
      {
        path: '',
        // PROTOTYPE: the host renders the chosen landing page; `?variant=current` shows SqTypeList.
        loadComponent: () =>
          import('./type-list/prototype/objects-landing-prototype').then((m) => m.SqObjectsLandingPrototype),
      },
      {
        path: ':type/new',
        loadComponent: () => import('./create/object-create').then((m) => m.SqObjectCreate),
      },
      {
        path: ':type/:id',
        // PROTOTYPE: the host renders SqObjectDetail, and adds a Related section when `?variant=G`.
        loadComponent: () =>
          import('./detail/prototype/object-detail-prototype').then((m) => m.SqObjectDetailPrototype),
      },
      {
        path: ':type',
        // PROTOTYPE: the host renders the chosen variant; `?variant=current` shows SqObjectBrowse.
        loadComponent: () =>
          import('./browse/prototype/object-browse-prototype').then((m) => m.SqObjectBrowsePrototype),
      },
    ],
  },
];
