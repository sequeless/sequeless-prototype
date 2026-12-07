/*
 * Contract [CORE-AUTOMATION-RUNS]: AutomationRunsClient.runs(type, query) GETs
 * {base}/automation/{type}/runs and sends only the query members that are set. summary(type, days)
 * GETs {base}/automation/{type}/summary and sends days only when given. Errors go through
 * rethrowAsApiError using SEQUELESS_ERROR_MAPPER, per [CORE-ERR].
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { SEQUELESS_API_BASE_URL, SEQUELESS_ERROR_MAPPER } from '../tokens';
import { AutomationRunsClient } from './automation-runs-client';

const TASK_ID = '3f1c2a8e-5b7d-4e0f-9a61-2c4d8e6f0b13';

const PAGE = { items: [], page: 0, size: 20, totalItems: 0, totalPages: 0 };

const SUMMARY = {
  running: true,
  states: [{ state: 'Draft', objects: 12 }],
  transitions: [
    {
      name: 'expireHold',
      trigger: 'TIMER',
      fired: 4,
      failed: 1,
      waiting: 2,
      nextDueAt: '2026-11-03T08:00:00Z',
    },
  ],
  waitingDerived: true,
};

describe('AutomationRunsClient', () => {
  let client: AutomationRunsClient;
  let controller: HttpTestingController;

  function setup(providers: unknown[] = []) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ...providers],
    });
    client = TestBed.inject(AutomationRunsClient);
    controller = TestBed.inject(HttpTestingController);
  }

  afterEach(() => {
    controller.verify();
    TestBed.resetTestingModule();
  });

  it('is provided in root', () => {
    setup();
    expect(client).toBeInstanceOf(AutomationRunsClient);
  });

  it('runs sends no parameters for an empty query', () => {
    setup();

    client.runs('Task').subscribe();

    const req = controller.expectOne('/api/automation/Task/runs');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.keys()).toEqual([]);
    req.flush(PAGE);
  });

  it('runs sends only the parameters that are set', () => {
    setup();

    client.runs('Task', { page: 2, outcome: 'FAILED' }).subscribe();

    const req = controller.expectOne((r) => r.url === '/api/automation/Task/runs');
    expect(req.request.params.keys()).toEqual(['page', 'outcome']);
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('outcome')).toBe('FAILED');
    expect(req.request.params.has('size')).toBe(false);
    req.flush(PAGE);
  });

  it('runs sends every set parameter and resolves with the page envelope', async () => {
    setup();

    const result = firstValueFrom(
      client.runs('Task', {
        page: 1,
        size: 50,
        outcome: 'FIRED',
        transition: 'expireHold',
        objectId: TASK_ID,
      }),
    );
    const req = controller.expectOne((r) => r.url === '/api/automation/Task/runs');
    expect(req.request.params.get('size')).toBe('50');
    expect(req.request.params.get('transition')).toBe('expireHold');
    expect(req.request.params.get('objectId')).toBe(TASK_ID);
    req.flush(PAGE);

    await expect(result).resolves.toEqual(PAGE);
  });

  it('runs encodes the type', () => {
    setup();
    const iri = 'https://example.org/ontology#Task';

    client.runs(iri).subscribe();

    controller.expectOne(`/api/automation/${encodeURIComponent(iri)}/runs`).flush(PAGE);
  });

  it('summary sends days only when given', async () => {
    setup();

    const withDays = firstValueFrom(client.summary('Task', 30));
    const sent = controller.expectOne('/api/automation/Task/summary?days=30');
    expect(sent.request.method).toBe('GET');
    sent.flush(SUMMARY);
    await expect(withDays).resolves.toEqual(SUMMARY);

    client.summary('Task').subscribe();
    controller.expectOne('/api/automation/Task/summary').flush(SUMMARY);
  });

  it('uses SEQUELESS_API_BASE_URL', () => {
    setup([{ provide: SEQUELESS_API_BASE_URL, useValue: '/v1' }]);

    client.summary('Task').subscribe();

    controller.expectOne('/v1/automation/Task/summary').flush(SUMMARY);
  });

  it('routes a failure through the error mapper', async () => {
    const mapper = vi.fn((e: unknown) => ({ mapped: e }));
    setup([{ provide: SEQUELESS_ERROR_MAPPER, useValue: mapper }]);

    const result = firstValueFrom(client.runs('Task', { outcome: 'FAILED' }));
    controller
      .expectOne((r) => r.url === '/api/automation/Task/runs')
      .flush({ message: 'down' }, { status: 503, statusText: 'Unavailable' });

    await expect(result).rejects.toMatchObject({
      mapped: expect.objectContaining({ kind: 'legacy-message' }),
    });
    expect(mapper).toHaveBeenCalledTimes(1);
  });
});
