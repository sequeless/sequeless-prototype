import { Routes } from '@angular/router';

import { SqAutomationLandingPrototype } from './prototype/automation-landing-prototype';

/** Mounted by the shell under `/automation`: the type picker, then one type's state machine. */
export const automationRoutes: Routes = [
  // PROTOTYPE: the host renders SqAutomationTypeList unless `?variant=A` picks the landing page.
  { path: '', component: SqAutomationLandingPrototype },
  // PROTOTYPE: the host renders SqStateMachineView unless `?variant=` picks a variant.
  { path: ':type', loadComponent: () => import('./prototype/automation-prototype').then((m) => m.SqAutomationPrototype) },
];
