/**
 * Contract under test (components/index.ts): the components barrel exports the shared notice, page
 * header, change card frame, breadcrumbs, landing grid and card, logo mark and scroll helper, the field and
 * dialog frames with their error text and confirm helper, and nothing else at runtime. Type-only exports are
 * not keys and are not pinned here.
 */
import * as components from './index';

describe('components barrel', () => {
  it('exports exactly the shared components, the field and dialog frames, and their helpers', () => {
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
        'SqField',
        'fieldErrorText',
        'SqDialog',
        'SqConfirmDialog',
        'openConfirm',
      ].sort(),
    );
  });
});
