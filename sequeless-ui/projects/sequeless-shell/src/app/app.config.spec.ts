/**
 * Contract [SHELL-CONFIG] (app.config.ts, `appConfig`):
 * Guards that the shell registers the etag interceptor (via provideSequelessHttp) so
 * PUT/DELETE/transition requests carry `If-Match` after an object's ETag was seen, and that
 * the default API base URL is '/api'.
 * The shell imports only SqLogoMark and SqThemeService from the ui-kit barrel. provideUiKit() is deliberately
 * NOT applied at the root: SqDynamicField spreads DEFAULT_FIELD_RENDERERS itself and treats FIELD_RENDERERS as
 * optional overrides, and providing the kit here would add ~418 kB to the eager bundle.
 */
import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GRAPH_LAYOUT, SEQUELESS_API_BASE_URL, TURTLE_EDITOR } from '@sequeless/core-api';

import { appConfig } from './app.config';

const ID = '123e4567-e89b-12d3-a456-426614174000';
const URL = `/api/objects/Project/${ID}`;

describe('appConfig [SHELL-CONFIG]', () => {
  let http: HttpClient;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers!, provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it("sends If-Match on a PUT after a GET recorded the object's ETag", () => {
    http.get(URL).subscribe();
    controller.expectOne(URL).flush({ id: ID, version: 42 }, { headers: { ETag: '"42"' } });

    http.put(URL, { properties: {} }).subscribe();
    const request = controller.expectOne(URL);

    expect(request.request.headers.get('If-Match')).toBe('"42"');
    request.flush({});
  });

  it('does not send If-Match on a PUT when no ETag was recorded', () => {
    http.put(URL, { properties: {} }).subscribe();
    const request = controller.expectOne(URL);

    expect(request.request.headers.has('If-Match')).toBe(false);
    request.flush({});
  });

  it('uses /api as the default API base URL', () => {
    expect(TestBed.inject(SEQUELESS_API_BASE_URL)).toBe('/api');
  });

  it('does not apply provideUiKit at the root', () => {
    expect(TestBed.inject(TURTLE_EDITOR)).toBeNull();
    expect(TestBed.inject(GRAPH_LAYOUT)).toBeNull();
  });
});
