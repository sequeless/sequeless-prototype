import { inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, type ParamMap } from '@angular/router';
import {
  fromQueryParamMap,
  toHttpParams,
  type BrowseQueryState,
} from '@sequeless/core-api';
import { map } from 'rxjs';

const DEFAULT_PAGE = 0;
const DEFAULT_SIZE = 20;
/** Parameters the server never sees from the URL: facets are requested by the page, expand is sent by the page. */
const NOT_IN_URL: readonly string[] = ['facets', 'expand'];

export type BrowseView = 'table' | 'cards';

/** The presentation state of the results page: how rows are shown, not what is fetched. */
export interface BrowseLayout {
  view: BrowseView;
  /** A facet or relationship name the rows are grouped by; empty for no grouping. */
  group: string;
  /** The columns to show by name, or null for every visible column except `description`. */
  cols: readonly string[] | null;
}

/** A change to the query, the layout or both. */
export type BrowseUpdate = Partial<BrowseQueryState> & Partial<BrowseLayout>;

/**
 * Keeps all browse state in the URL query string. Serialisation goes through core-api's
 * toHttpParams/fromQueryParamMap, so the URL grammar has one definition. Facets are deliberately
 * not written to the URL; the layout (view, group, cols) is.
 */
@Injectable()
export class BrowseQueryStateService {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly state = toSignal(
    this.route.queryParamMap.pipe(map((params) => fromQueryParamMap(toRecord(params)))),
    { requireSync: true },
  );

  readonly layout = toSignal(
    this.route.queryParamMap.pipe(map((params) => layoutOf(toRecord(params)))),
    { requireSync: true },
  );

  /** Whether the URL names a view; once it does, every change keeps the view in the URL. */
  private readonly urlNamesView = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.has('view'))),
    { requireSync: true },
  );

  toQueryParams(state: BrowseQueryState): Params {
    const http = toHttpParams(state);
    const params: Params = {};

    for (const key of http.keys()) {
      if (NOT_IN_URL.includes(key)) {
        continue;
      }
      const values = http.getAll(key) ?? [];
      params[key] = values.length === 1 ? values[0] : values;
    }

    if (state.page === DEFAULT_PAGE) {
      delete params['page'];
    }
    if (state.size === DEFAULT_SIZE) {
      delete params['size'];
    }

    return params;
  }

  fromQueryParams(params: Params): BrowseQueryState {
    return fromQueryParamMap(params as Record<string, string | readonly string[]>);
  }

  withFacets(state: BrowseQueryState, facets: readonly string[]): BrowseQueryState {
    return { ...state, facets: [...facets] };
  }

  /**
   * Merges `patch` into the current state and navigates. Changing filters, sort, q or the filter text resets the page
   * to 0 unless the patch sets a page itself. `replace` replaces the current history entry, for text being typed.
   */
  update(patch: BrowseUpdate, options: { replace?: boolean } = {}): Promise<boolean> {
    const { view, group, cols, ...queryPatch } = patch;
    const touchesResultSet =
      'filters' in queryPatch || 'sort' in queryPatch || 'q' in queryPatch || 'filter' in queryPatch;
    const next: BrowseQueryState = { ...this.state(), ...queryPatch };
    if (touchesResultSet && !('page' in queryPatch)) {
      next.page = DEFAULT_PAGE;
    }

    const params = this.toQueryParams(next);
    const current = this.layout();
    const layout: BrowseLayout = {
      view: view ?? current.view,
      group: group ?? current.group,
      cols: 'cols' in patch ? (cols ?? null) : current.cols,
    };
    if (view !== undefined || this.urlNamesView()) {
      params['view'] = layout.view;
    }
    if (layout.group !== '') {
      params['group'] = layout.group;
    } else {
      delete params['group'];
    }
    if (layout.cols !== null) {
      params['cols'] = layout.cols.join(',');
    } else {
      delete params['cols'];
    }

    // The explicit `page: undefined` key clears a previous page param on navigation.
    return this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { ...params, page: params['page'] },
      replaceUrl: options.replace === true,
    });
  }
}

function toRecord(params: ParamMap): Record<string, string | readonly string[]> {
  const record: Record<string, string | readonly string[]> = {};
  for (const key of params.keys) {
    const values = params.getAll(key);
    record[key] = values.length === 1 ? values[0] : values;
  }
  return record;
}

/** The layout a URL names. A missing or unknown `view` is cards on a phone-sized viewport, else table. */
function layoutOf(record: Record<string, string | readonly string[]>): BrowseLayout {
  const view = record['view'];
  const group = record['group'];
  const cols = record['cols'];
  return {
    view: view === 'table' || view === 'cards' ? view : defaultView(),
    group: typeof group === 'string' ? group : '',
    cols: typeof cols === 'string' && cols !== '' ? cols.split(',') : null,
  };
}

function defaultView(): BrowseView {
  const narrow =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 900px)').matches
      : false;
  return narrow ? 'cards' : 'table';
}
