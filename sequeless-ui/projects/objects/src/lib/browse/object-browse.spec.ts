/*
 * Contract [OBJ-BROWSE] (browse/object-browse.ts, `SqObjectBrowse`): the results page of one type. Every value comes
 * from the API. The find box sets `q` after a pause; the where line sets `filter`; the Filters menu writes clauses;
 * sort, columns, view, group and paging live in the URL. The seam members have neutral defaults.
 */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, NavigationEnd, provideRouter, Router } from '@angular/router';
import type {
  ApiError,
  BrowseQueryState,
  BusinessObjectResponse,
  FilterCompletionResponse,
  QueryResultResponse,
  RangeResponse,
  SuggestionsResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';
import { ObjectsClient, TypesClient } from '@sequeless/core-api';
import { PROJECT_TYPE_DETAIL } from '@sequeless/testing';
import { provideUiKit, RELATIONSHIP_LOOKUP } from '@sequeless/ui-kit';
import { BehaviorSubject, Observable, of, Subject, throwError } from 'rxjs';

import { SqObjectBrowse } from './object-browse';

const TYPE: TypeDetailResponse = PROJECT_TYPE_DETAIL;

const FACETS: QueryResultResponse['facets'] = {
  status: [
    { value: 'Open', count: 3 },
    { value: 'Closed', count: 1 },
  ],
};

const NO_COMPLETION: FilterCompletionResponse = {
  complete: true,
  replaceFrom: 0,
  replaceTo: 0,
  suggestions: [],
  error: null,
};

const NO_RANGE: RangeResponse = { property: 'x', min: null, max: null, approximate: false };
const NO_SUGGESTIONS: SuggestionsResponse = { property: 'x', approximate: false, items: [] };

/** A Project row whose owner points at a Person labelled Ann. */
const ROW_WITH_OWNER = {
  id: 'p1',
  type: 'Project',
  typeIri: TYPE.iri,
  version: 1,
  state: null,
  properties: { owner: 'a1' },
  audit: { createdAt: '', createdBy: '', modifiedAt: '', modifiedBy: '' },
  references: { owner: { id: 'a1', type: 'Person', label: 'Ann' } },
} as unknown as BusinessObjectResponse;

interface SetupOptions {
  params?: Record<string, string>;
  browseError?: ApiError;
  rows?: readonly BusinessObjectResponse[];
}

function setup({ params = {}, browseError, rows = [] }: SetupOptions = {}) {
  const result: QueryResultResponse = {
    items: rows,
    page: 0,
    size: 20,
    totalItems: rows.length,
    totalPages: rows.length ? 1 : 0,
    facets: FACETS,
  };
  const browse = vi.fn<(type: string, state: BrowseQueryState) => Observable<QueryResultResponse>>(() =>
    browseError ? throwError(() => browseError) : of(result),
  );
  const objects = {
    browse,
    filterCompletion: vi.fn(() => of(NO_COMPLETION)),
    range: vi.fn(() => of(NO_RANGE)),
    suggestions: vi.fn(() => of(NO_SUGGESTIONS)),
  };
  const queryParamMap = new BehaviorSubject(convertToParamMap(params));

  TestBed.configureTestingModule({
    providers: [
      provideUiKit(),
      provideNoopAnimations(),
      provideRouter([]),
      { provide: ObjectsClient, useValue: objects },
      { provide: TypesClient, useValue: { describe: vi.fn(() => of(TYPE)) } },
      { provide: RELATIONSHIP_LOOKUP, useValue: { search: () => of([]), targetType: () => of(TYPE) } },
      {
        provide: ActivatedRoute,
        useValue: { paramMap: of(convertToParamMap({ type: 'Project' })), queryParamMap },
      },
    ],
  });
  const router = TestBed.inject(Router);
  const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
  // The router's events, driven by the test: the page listens to them for the results URL.
  const events = new Subject<NavigationEnd>();
  Object.defineProperty(router, 'events', { value: events.asObservable(), configurable: true });
  const fixture = TestBed.createComponent(SqObjectBrowse);
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement, browse, navigate, events, queryParamMap };
}

/** The query parameters of the n-th navigation the page asked for. */
function queryOf(navigate: ReturnType<typeof setup>['navigate'], index = 0): Record<string, string | string[]> {
  return (navigate.mock.calls[index][1] as { queryParams: Record<string, string | string[]> }).queryParams;
}

async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }): Promise<void> {
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
}

describe('SqObjectBrowse', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.useRealTimers();
    sessionStorage.clear();
  });

  it('describes the type and browses with facets', async () => {
    const { fixture, host, browse } = setup();
    await settle(fixture);

    expect(host.querySelector('sq-page-header')?.textContent).toContain('Project');
    expect(browse).toHaveBeenCalled();
    const [type, state] = browse.mock.calls[0];
    expect(type).toBe('Project');
    expect(state.facets).toContain('status');
  });

  it('the find box sets q after a pause, replacing the history entry', () => {
    vi.useFakeTimers();
    const { fixture, host, navigate } = setup();
    fixture.detectChanges();
    const find = host.querySelector<HTMLInputElement>('input[data-search]')!;

    find.value = '  alpha ';
    find.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(299);
    expect(navigate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);

    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ replaceUrl: true }));
    expect(queryOf(navigate)['q']).toBe('alpha');
  });

  it('a sortable header asks for an ascending sort on that column', async () => {
    const { fixture, host, navigate } = setup();
    await settle(fixture);
    const header = host.querySelector<HTMLElement>('th.sortable')!;
    const label = header.textContent?.trim().split(/\s+/)[0] ?? '';
    const name = TYPE.properties.find((p) => p.label === label)?.name ?? label;

    header.click();

    expect(queryOf(navigate)['sort']).toBe(name);
  });

  it('a sortable header that is already ascending asks for descending', async () => {
    const { fixture, host, navigate, queryParamMap } = setup();
    await settle(fixture);
    const label = host.querySelector<HTMLElement>('th.sortable')!.textContent?.trim().split(/\s+/)[0] ?? '';
    const name = TYPE.properties.find((p) => p.label === label)?.name ?? label;

    // The URL now names the column ascending, as a page reload would.
    queryParamMap.next(convertToParamMap({ sort: name }));
    fixture.detectChanges();
    host.querySelector<HTMLElement>('th.sortable')!.click();

    expect(queryOf(navigate)['sort']).toBe(`-${name}`);
  });

  it('group by forces size 200, and leaving the grouping restores the size it had', async () => {
    const { fixture, host, navigate, queryParamMap } = setup({ params: { size: '50' } });
    await settle(fixture);
    const select = host.querySelector<HTMLSelectElement>('select[aria-label="Group by"]')!;
    const option = [...select.options].find((o) => o.value !== '');
    expect(option).toBeDefined();

    select.value = option!.value;
    select.dispatchEvent(new Event('change'));
    expect(queryOf(navigate)['size']).toBe('200');

    // The URL now names the grouping and the 200-row size, as a reload would; leaving the grouping restores 50.
    queryParamMap.next(convertToParamMap({ size: '200', group: option!.value }));
    fixture.detectChanges();
    select.value = '';
    select.dispatchEvent(new Event('change'));
    expect(queryOf(navigate, 1)['size']).toBe('50');
  });

  it('view and cols come from the URL: cards, with the named columns only', async () => {
    const { fixture, host } = setup({ params: { view: 'cards', cols: 'title' } });
    await settle(fixture);

    expect(host.querySelector('button[aria-label="Card view"]')?.classList).toContain('on');
    expect(host.querySelector('table')).toBeNull();
  });

  it('cols limits the table to the named columns', async () => {
    const { fixture, host } = setup({ params: { view: 'table', cols: 'title' } });
    await settle(fixture);

    expect(host.querySelectorAll('thead th').length).toBe(1);
  });

  it('a relationship column shows the label of the object it points to', async () => {
    const { fixture, host } = setup({ params: { view: 'table', cols: 'owner' }, rows: [ROW_WITH_OWNER] });
    await settle(fixture);

    expect(host.querySelector('tbody td')?.textContent).toContain('Ann');
  });

  it('a facet bucket writes filter[status][eq] to the URL', async () => {
    const { fixture, host, navigate } = setup();
    await settle(fixture);
    const bucket = [...host.querySelectorAll<HTMLInputElement>('label.bucket input')].find((input) =>
      input.closest('label')?.textContent?.includes('Open'),
    )!;

    bucket.click();

    expect(queryOf(navigate)['filter[status][eq]']).toBe('Open');
  });

  it('the seam defaults render no expand cell and no extra column', async () => {
    const { fixture, host } = setup({ params: { view: 'table' } });
    await settle(fixture);

    expect(host.querySelector('th.x')).toBeNull();
    expect(host.querySelector('tr.exp')).toBeNull();
  });

  it('a 400 invalid-filter shows each message under the where line and keeps the page', async () => {
    const error = {
      status: 400,
      kind: 'problem',
      slug: 'invalid-filter',
      title: 'Invalid filter',
      detail: null,
      violations: [],
      issues: [],
      raw: { errors: [{ message: 'Unknown field nope', offset: 0, line: 1, column: 1, length: 4 }] },
    } as unknown as ApiError;
    const { fixture, host } = setup({ browseError: error });
    await settle(fixture);

    expect(host.querySelector('sq-where-bar')?.textContent).toContain('Unknown field nope');
    expect(host.querySelector('sq-problem-banner')).toBeNull();
  });

  it('a failed browse that is not a filter error shows the problem banner', async () => {
    const error = {
      status: 500,
      kind: 'problem',
      slug: null,
      title: 'Boom',
      detail: null,
      violations: [],
      issues: [],
      raw: null,
    } as unknown as ApiError;
    const { fixture, host } = setup({ browseError: error });
    await settle(fixture);

    expect(host.querySelector('sq-problem-banner')).not.toBeNull();
  });

  it('stores the results URL under the type when the page is navigated to', async () => {
    const { fixture, events } = setup();
    await settle(fixture);

    events.next(new NavigationEnd(1, '/objects/Project?page=1', '/objects/Project?page=1'));

    expect(sessionStorage.getItem('sq-results:Project')).toBe('/objects/Project?page=1');
  });

  it('calls onExpandRejected on a 400 invalid-query while expand names are given', async () => {
    const error = {
      status: 400,
      kind: 'problem',
      slug: 'invalid-query',
      title: 'Bad expand',
      detail: null,
      violations: [],
      issues: [],
      raw: null,
    } as unknown as ApiError;
    const { fixture } = setup({ browseError: error });
    // The seam's expand names are U-RES-2's to supply; the test supplies one to exercise the call.
    Object.assign(fixture.componentInstance, { expandNames: signal(['owner']) });
    const onExpandRejected = vi.spyOn(
      fixture.componentInstance as unknown as { onExpandRejected(e: ApiError): void },
      'onExpandRejected',
    );
    await settle(fixture);

    expect(onExpandRejected).toHaveBeenCalledWith(error);
  });

  it('calls scrollPageToTop when it is created', async () => {
    const content = document.createElement('mat-sidenav-content');
    const scrollTo = vi.fn();
    Object.assign(content, { scrollTo });
    document.body.append(content);
    try {
      const { fixture } = setup();
      await settle(fixture);
      expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
    } finally {
      content.remove();
    }
  });
});
