/**
 * Contract under test (theme/index.ts): the theme barrel exports the registry, the default theme, the
 * storage key and the service, and nothing else.
 */
import * as theme from './index';

describe('theme barrel', () => {
  it('exports exactly SQ_THEMES, DEFAULT_THEME, DEFAULT_THEME_ID, SQ_THEME_STORAGE_KEY, SqThemeService', () => {
    expect(Object.keys(theme).sort()).toEqual(
      [
        'SQ_THEMES',
        'DEFAULT_THEME',
        'DEFAULT_THEME_ID',
        'SQ_THEME_STORAGE_KEY',
        'SqThemeService',
      ].sort(),
    );
  });
});
