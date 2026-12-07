/**
 * Contract [SHELL-AUTOMATION] (app.routes.ts, `routes`): the shell composes automation into the other features
 * lazily, so none of it is in the initial bundle. Loading the `objects` route binds OBJECT_SIGNALS_PANEL to
 * automation's signals panel, provided on that route only. `automation` still loads `automationRoutes`, and
 * `ontology` loads `ontologyRoutes`.
 */
import { EnvironmentInjector, Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Route, Routes } from '@angular/router';
import { SqAutomationSignalsPanel, automationRoutes } from '@sequeless/automation';
import { OBJECT_SIGNALS_PANEL } from '@sequeless/objects';
import { ontologyRoutes } from '@sequeless/ontology';
import { SqDesignSystemPage } from '@sequeless/ui-kit/design-system';
import { createEnvironmentInjector } from '@angular/core';

import { routes } from './app.routes';

async function load(path: string): Promise<Routes> {
  const route = routes.find((r) => r.path === path) as Route;
  return (await runInInjectionContext(TestBed.inject(EnvironmentInjector), () =>
    (route.loadChildren as () => Promise<Routes>)(),
  )) as Routes;
}

function routeInjector(loaded: Routes): Injector {
  return createEnvironmentInjector(loaded[0].providers ?? [], TestBed.inject(EnvironmentInjector));
}

describe('routes [SHELL-AUTOMATION]', () => {
  it('loads the ontology routes on the ontology route', async () => {
    expect(await load('ontology')).toBe(ontologyRoutes);
  });

  it('binds the automation signals panel on the objects route', async () => {
    const injector = routeInjector(await load('objects'));
    expect(injector.get(OBJECT_SIGNALS_PANEL)).toBe(SqAutomationSignalsPanel);
    expect(TestBed.inject(OBJECT_SIGNALS_PANEL)).not.toBe(SqAutomationSignalsPanel);
  });

  it('redirects the root path to objects', () => {
    const root = routes.find((r) => r.path === '');
    expect(root?.redirectTo).toBe('objects');
    expect(root?.pathMatch).toBe('full');
  });

  it('still loads the automation routes', async () => {
    expect(await load('automation')).toBe(automationRoutes);
  });

  it('loads the design system page lazily', async () => {
    const route = routes.find((r) => r.path === 'design-system') as Route;
    const component = await runInInjectionContext(TestBed.inject(EnvironmentInjector), () =>
      (route.loadComponent as () => Promise<unknown>)(),
    );
    expect(component).toBe(SqDesignSystemPage);
  });
});
