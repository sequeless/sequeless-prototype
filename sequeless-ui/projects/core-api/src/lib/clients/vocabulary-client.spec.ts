/*
 * Contract [CORE-VOCABULARY]: VocabularyClient.get() GETs {base}/vocabulary and resolves with the
 * body. A failure is rethrown through rethrowAsApiError using SEQUELESS_ERROR_MAPPER, per [CORE-ERR].
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { SEQUELESS_API_BASE_URL, SEQUELESS_ERROR_MAPPER } from '../tokens';
import { VocabularyClient } from './vocabulary-client';

const VOCABULARY = {
  datatypes: [],
  propertyFlags: [],
  triggerKinds: [],
  actionKinds: [],
  derivations: [],
  criterionOperators: [],
};

describe('VocabularyClient', () => {
  let client: VocabularyClient;
  let controller: HttpTestingController;

  function setup(providers: unknown[] = []) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ...providers],
    });
    client = TestBed.inject(VocabularyClient);
    controller = TestBed.inject(HttpTestingController);
  }

  afterEach(() => {
    controller.verify();
    TestBed.resetTestingModule();
  });

  it('is provided in root', () => {
    setup();
    expect(client).toBeInstanceOf(VocabularyClient);
  });

  it('get() sends a GET to /api/vocabulary and resolves with the body', async () => {
    setup();

    const result = firstValueFrom(client.get());
    const req = controller.expectOne('/api/vocabulary');
    expect(req.request.method).toBe('GET');
    req.flush(VOCABULARY);

    await expect(result).resolves.toEqual(VOCABULARY);
  });

  it('uses SEQUELESS_API_BASE_URL', () => {
    setup([{ provide: SEQUELESS_API_BASE_URL, useValue: '/v1' }]);

    client.get().subscribe();

    controller.expectOne('/v1/vocabulary').flush(VOCABULARY);
  });

  it('routes a failure through the error mapper', async () => {
    const mapper = vi.fn((e: unknown) => ({ mapped: e }));
    setup([{ provide: SEQUELESS_ERROR_MAPPER, useValue: mapper }]);

    const result = firstValueFrom(client.get());
    controller
      .expectOne('/api/vocabulary')
      .flush({ message: 'down' }, { status: 503, statusText: 'Unavailable' });

    await expect(result).rejects.toMatchObject({
      mapped: expect.objectContaining({ kind: 'legacy-message' }),
    });
    expect(mapper).toHaveBeenCalledTimes(1);
  });
});
