/**
 * Contract (runs/automation-summary.ts): one type's 30-day summary loads once per type, again after an accepted import
 * and on refresh(). No type means no load. A failure leaves the summary null and sets the error.
 */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AutomationRunsClient, OntologyClient } from '@sequeless/core-api';
import type { ApiError, AutomationSummaryResponse } from '@sequeless/core-api';
import { OntologySession } from '@sequeless/ontology';
import { NEVER, of, throwError } from 'rxjs';

import { AutomationSummary } from './automation-summary';

const SUMMARY: AutomationSummaryResponse = {
  running: true,
  states: [{ state: 'Draft', objects: 3 }],
  transitions: [{ name: 'submit', trigger: 'USER_ACTION', fired: 2, failed: 1, waiting: 0, nextDueAt: null }],
  waitingDerived: true,
};

function apiError(): ApiError {
  return {
    status: 500,
    kind: 'unknown',
    title: 'Server error',
    detail: null,
    slug: null,
    violations: [],
    issues: [],
    expectedVersion: null,
    transitionName: null,
    typeIri: null,
    signalName: null,
    raw: null,
  };
}

/** Runs change detection so the resource starts its load, then waits for the loader's promise. */
async function settle(): Promise<void> {
  TestBed.tick();
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

async function setup(summary = vi.fn(() => of(SUMMARY))) {
  const runs = { summary };
  TestBed.configureTestingModule({
    providers: [
      AutomationSummary,
      OntologySession,
      { provide: OntologyClient, useValue: { load: () => of(''), getWithEtag: () => of({ turtle: '', etag: null }) } },
      { provide: AutomationRunsClient, useValue: runs },
    ],
  });
  const session = TestBed.inject(OntologySession);
  await session.load();
  return { service: TestBed.inject(AutomationSummary), session, runs };
}

it('loads once for a type', async () => {
  const { service, runs } = await setup();
  service.follow(signal<string | null>('Task').asReadonly());
  await settle();
  await settle();

  expect(runs.summary).toHaveBeenCalledTimes(1);
  expect(runs.summary).toHaveBeenCalledWith('Task', 30);
  expect(service.summary()).toEqual(SUMMARY);
  expect(service.error()).toBeNull();
});

it('no load while the type is null', async () => {
  const { service, runs } = await setup();
  service.follow(signal<string | null>(null).asReadonly());
  await settle();

  expect(runs.summary).not.toHaveBeenCalled();
  expect(service.summary()).toBeNull();
  expect(service.loading()).toBe(false);
});

it('reloads when the import revision changes', async () => {
  const { service, session, runs } = await setup();
  service.follow(signal<string | null>('Task').asReadonly());
  await settle();

  session.importSucceeded({ accepted: true, typeCount: 1, consistent: true, issues: [] });
  await settle();

  expect(runs.summary).toHaveBeenCalledTimes(2);
  expect(service.summary()).toEqual(SUMMARY);
});

it('keeps the last summary while the same type reloads', async () => {
  const summary = vi.fn().mockReturnValueOnce(of(SUMMARY)).mockReturnValueOnce(NEVER);
  const { service } = await setup(summary);
  service.follow(signal<string | null>('Task').asReadonly());
  await settle();

  service.refresh();
  await settle();

  expect(service.summary()).toEqual(SUMMARY);
});

it('reloads on refresh', async () => {
  const { service, runs } = await setup();
  service.follow(signal<string | null>('Task').asReadonly());
  await settle();

  service.refresh();
  await settle();

  expect(runs.summary).toHaveBeenCalledTimes(2);
});

it('a failure leaves the summary null and sets error', async () => {
  const failure = apiError();
  const { service } = await setup(vi.fn(() => throwError(() => failure)));
  service.follow(signal<string | null>('Task').asReadonly());
  await settle();

  expect(service.summary()).toBeNull();
  expect(service.error()).toEqual(failure);
  expect(service.loading()).toBe(false);
});
