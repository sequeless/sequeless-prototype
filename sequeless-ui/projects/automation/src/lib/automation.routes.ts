import { Routes } from '@angular/router';

import { SqAutomationTypeList } from './state-machine-view/type-list';

/** Mounted by the shell under `/automation`: the type picker, then one type's state machine. */
export const automationRoutes: Routes = [
  { path: '', component: SqAutomationTypeList },
  // PROTOTYPE: the host renders SqStateMachineView unless `?variant=` picks a variant.
  { path: ':type', loadComponent: () => import('./prototype/automation-prototype').then((m) => m.SqAutomationPrototype) },
];
