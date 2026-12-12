/*
 * Contract [CORE-ONTOLOGY]: OntologyClient.load() GETs {base}/ontology as text (Accept text/turtle);
 * OntologyClient.import(turtle) POSTs the text to {base}/ontology with Content-Type text/turtle.
 * A 422 report is returned as `{status: 'rejected', report}`; every other failure is rethrown through
 * rethrowAsApiError using SEQUELESS_ERROR_MAPPER, per [CORE-ERR].
 * getWithEtag() returns the text and the raw ETag header. import(turtle, options) sends If-Match
 * when given, and a dry run sends mode=dryRun with no If-Match.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { SEQUELESS_API_BASE_URL, SEQUELESS_ERROR_MAPPER } from '../tokens';
import { OntologyClient } from './ontology-client';

const TURTLE = '@prefix ex: <http://ex.org/> . ex:A a ex:B .';

describe('OntologyClient', () => {
  let client: OntologyClient;
  let controller: HttpTestingController;

  function setup(providers: unknown[] = []) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ...(providers as never[])],
    });
    client = TestBed.inject(OntologyClient);
    controller = TestBed.inject(HttpTestingController);
  }

  afterEach(() => {
    controller.verify();
    TestBed.resetTestingModule();
  });

  it('load() GETs /api/ontology as text asking for text/turtle', async () => {
    setup();
    const result = firstValueFrom(client.load());
    const req = controller.expectOne('/api/ontology');
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('text');
    expect(req.request.headers.get('Accept')).toBe('text/turtle');
    req.flush(TURTLE);
    expect(await result).toBe(TURTLE);
  });

  it('uses SEQUELESS_API_BASE_URL', async () => {
    setup([{ provide: SEQUELESS_API_BASE_URL, useValue: '/v1' }]);
    const result = firstValueFrom(client.load());
    controller.expectOne('/v1/ontology').flush(TURTLE);
    await result;
  });

  it('import() POSTs the Turtle as text/turtle and returns an accepted outcome', async () => {
    setup();
    const result = firstValueFrom(client.import(TURTLE));
    const req = controller.expectOne('/api/ontology');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toBe(TURTLE);
    expect(req.request.headers.get('Content-Type')).toBe('text/turtle');
    const response = { accepted: true, typeCount: 2, consistent: true, issues: [] };
    req.flush(response);
    expect(await result).toEqual({ status: 'accepted', response });
  });

  it('import() returns a 422 report as a rejected outcome', async () => {
    setup();
    const result = firstValueFrom(client.import(TURTLE));
    const report = {
      consistent: false,
      issues: [{ severity: 'error', subjectIri: 'http://ex.org/A', message: 'bad' }],
    };
    controller.expectOne('/api/ontology').flush(report, { status: 422, statusText: 'Unprocessable' });
    expect(await result).toEqual({ status: 'rejected', report });
  });

  it('import() rethrows other failures as an ApiError through the mapper', async () => {
    setup([{ provide: SEQUELESS_ERROR_MAPPER, useValue: (e: unknown) => ({ mapped: e }) }]);
    const result = firstValueFrom(client.import(TURTLE));
    controller
      .expectOne('/api/ontology')
      .flush({ timestamp: 't', status: 500, error: 'Boom', path: '/api/ontology' }, { status: 500, statusText: 'Err' });
    await expect(result).rejects.toMatchObject({ mapped: { status: 500, kind: 'spring-default' } });
  });

  it('load() rethrows failures through the mapper', async () => {
    setup([{ provide: SEQUELESS_ERROR_MAPPER, useValue: (e: unknown) => ({ mapped: e }) }]);
    const result = firstValueFrom(client.load());
    controller.expectOne('/api/ontology').flush('x', { status: 503, statusText: 'Down' });
    await expect(result).rejects.toHaveProperty('mapped');
  });

  it('load is unchanged and resolves with the text body only', async () => {
    setup();
    const result = firstValueFrom(client.load());
    controller.expectOne('/api/ontology').flush(TURTLE, { headers: { ETag: '"8"' } });
    expect(await result).toBe(TURTLE);
  });

  it('import returns the ETag of an accepted import', async () => {
    setup();
    const result = firstValueFrom(client.import(TURTLE));
    const response = { accepted: true, typeCount: 2, consistent: true, issues: [] };
    controller
      .expectOne('/api/ontology')
      .flush(response, { headers: { ETag: '"8"' } });
    expect(await result).toEqual({ status: 'accepted', response, etag: '"8"' });
  });

  it('import omits etag when the header is absent', async () => {
    setup();
    const result = firstValueFrom(client.import(TURTLE));
    const response = { accepted: true, typeCount: 2, consistent: true, issues: [] };
    controller.expectOne('/api/ontology').flush(response);

    const outcome = await result;
    expect(outcome).toEqual({ status: 'accepted', response });
    expect(outcome).not.toHaveProperty('etag');
  });

  it('getWithEtag returns turtle and the raw ETag', async () => {
    setup();
    const result = firstValueFrom(client.getWithEtag());
    const req = controller.expectOne('/api/ontology');
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('text');
    expect(req.request.headers.get('Accept')).toBe('text/turtle');
    req.flush(TURTLE, { headers: { ETag: '"8"' } });
    expect(await result).toEqual({ turtle: TURTLE, etag: '"8"' });
  });

  it('getWithEtag returns null etag when absent', async () => {
    setup();
    const result = firstValueFrom(client.getWithEtag());
    controller.expectOne('/api/ontology').flush(TURTLE);
    expect(await result).toEqual({ turtle: TURTLE, etag: null });
  });

  it("import without options sends today's request", async () => {
    setup();
    const result = firstValueFrom(client.import(TURTLE));
    const req = controller.expectOne('/api/ontology');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toBe(TURTLE);
    expect(req.request.headers.get('Content-Type')).toBe('text/turtle');
    expect(req.request.headers.has('If-Match')).toBe(false);
    expect(req.request.params.keys()).toEqual([]);
    req.flush({ accepted: true, typeCount: 2, consistent: true, issues: [] });
    await result;
  });

  it('import with ifMatch quotes the value', async () => {
    setup();
    const result = firstValueFrom(client.import(TURTLE, { ifMatch: '7' }));
    const req = controller.expectOne('/api/ontology');
    expect(req.request.headers.get('If-Match')).toBe('"7"');
    req.flush({ accepted: true, typeCount: 2, consistent: true, issues: [] });
    await result;
  });

  it('import with ifMatch given quoted keeps it', async () => {
    setup();
    const result = firstValueFrom(client.import(TURTLE, { ifMatch: '"7"' }));
    const req = controller.expectOne('/api/ontology');
    expect(req.request.headers.get('If-Match')).toBe('"7"');
    req.flush({ accepted: true, typeCount: 2, consistent: true, issues: [] });
    await result;
  });

  it('import with dryRun adds mode=dryRun and sends no If-Match even when ifMatch is given', async () => {
    setup();
    const result = firstValueFrom(client.import(TURTLE, { dryRun: true, ifMatch: '7' }));
    const req = controller.expectOne('/api/ontology?mode=dryRun');
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.has('If-Match')).toBe(false);
    req.flush({ accepted: true, typeCount: 2, consistent: true, issues: [], dryRun: true });
    expect(await result).toEqual({
      status: 'accepted',
      response: { accepted: true, typeCount: 2, consistent: true, issues: [], dryRun: true },
    });
  });

  it('a 409 problem is rethrown as ApiError with slug stale-ontology', async () => {
    setup();
    const result = firstValueFrom(client.import(TURTLE, { ifMatch: '6' }));
    controller.expectOne('/api/ontology').flush(
      {
        type: 'https://sequeless.org/problems/stale-ontology',
        title: 'Stale ontology',
        detail: 'The ontology changed.',
        currentVersion: 7,
      },
      { status: 409, statusText: 'Conflict' },
    );
    await expect(result).rejects.toMatchObject({
      kind: 'problem',
      status: 409,
      slug: 'stale-ontology',
    });
  });
});
