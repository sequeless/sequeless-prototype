/**
 * Contract under test (components/index.ts): the components barrel exports the shared notice, page
 * header, change card frame, breadcrumbs, landing grid and card, logo mark and scroll helper, and
 * nothing else at runtime. Type-only exports are not keys and are not pinned here.
 */
import * as components from './index';

describe('components barrel', () => {
  it('exports exactly SqNotice, SqPageHeader, SqChangeCardFrame, SqBreadcrumbs, SqLandingGrid, SqLandingCard, SqLogoMark, scrollPageToTop', () => {
    expect(Object.keys(components).sort()).toEqual(
      [
        'SqNotice',
        'SqPageHeader',
        'SqChangeCardFrame',
        'SqBreadcrumbs',
        'SqLandingGrid',
        'SqLandingCard',
        'SqLogoMark',
        'scrollPageToTop',
      ].sort(),
    );
  });
});
