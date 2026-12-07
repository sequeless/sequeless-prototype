/*
 * Contract under test (lib/detail/results-link.ts): the object page reads the results URL that the results page
 * stored under `sq-results:<type>` in session storage. The Type crumb takes its path and query from it, and
 * falls back to the type's list when nothing was stored. The literal key is pinned here.
 */
import { DefaultUrlSerializer } from '@angular/router';

import { RESULTS_KEY, resultsLink, savedResultsUrl } from './results-link';

const parse = (url: string) => new DefaultUrlSerializer().parse(url);

describe('results-link', () => {
  it('keeps the key the results page writes', () => {
    expect(RESULTS_KEY).toBe('sq-results:');
  });

  it('reads the saved URL of the type from session storage', () => {
    const storage = { getItem: vi.fn(() => '/objects/Project?page=2') };

    expect(savedResultsUrl('Project', storage)).toBe('/objects/Project?page=2');
    expect(storage.getItem).toHaveBeenCalledWith('sq-results:Project');
  });

  it('returns null when nothing was saved for the type', () => {
    expect(savedResultsUrl('Project', { getItem: () => null })).toBeNull();
  });

  it('splits the saved URL into its path and its query parameters', () => {
    const link = resultsLink('Project', '/objects/Project?page=2&size=20', parse);

    expect(link).toEqual({ link: '/objects/Project', queryParams: { page: '2', size: '20' } });
  });

  it('links to the type list with no query when nothing was saved', () => {
    expect(resultsLink('Project', null, parse)).toEqual({ link: '/objects/Project', queryParams: {} });
  });

  it('keeps a type name with a space in one path segment', () => {
    expect(resultsLink('My Type', null, parse).link).toBe('/objects/My Type');
  });
});
