/**
 * Contract under test (index.ts): the design-system barrel exports the page and nothing else at runtime. The section
 * components are internal to the folder, so the barrel never grows a key for them.
 */
import * as designSystem from './index';

describe('design-system barrel', () => {
  it('exports exactly SqDesignSystemPage', () => {
    expect(Object.keys(designSystem)).toEqual(['SqDesignSystemPage']);
  });
});
