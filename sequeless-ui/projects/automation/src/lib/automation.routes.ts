import { Routes } from '@angular/router';

import { SqAutomationLandingPrototype } from './prototype/automation-landing-prototype';

/** Mounted by the shell under `/automation`: the type picker, then one type's state machine. */
export const automationRoutes: Routes = [
  // PROTOTYPE: the host renders the chosen landing page; `?variant=current` shows SqAutomationTypeList.
  { path: '', component: SqAutomationLandingPrototype },
  // PROTOTYPE: the host renders the chosen variant; `?variant=current` shows SqStateMachineView.
  { path: ':type', loadComponent: () => import('./prototype/automation-prototype').then((m) => m.SqAutomationPrototype) },
];
