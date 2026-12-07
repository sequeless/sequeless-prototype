/**
 * Contract under test (themes.ts): five colour themes in a fixed order, amber as the default, and
 * every override naming a known colour token. Each non-default theme overrides the Iris base keys.
 */
import { SQ_BASE_COLOURS } from './base-colours';
import { DEFAULT_THEME, DEFAULT_THEME_ID, SQ_THEMES } from './themes';
import type { SqTheme } from './themes';

function themeNamed(id: string): SqTheme {
  const found = SQ_THEMES.find((t) => t.id === id);
  if (!found) {
    throw new Error(`no theme named ${id}`);
  }
  return found;
}

describe('SQ_THEMES', () => {
  it('has five themes in the order amber, iris, paper, mint, rose', () => {
    expect(SQ_THEMES.map((t) => t.id)).toEqual(['amber', 'iris', 'paper', 'mint', 'rose']);
  });

  it('DEFAULT_THEME.id is amber', () => {
    expect(DEFAULT_THEME.id).toBe('amber');
    expect(DEFAULT_THEME_ID).toBe('amber');
  });

  it('amber overrides nothing', () => {
    expect(themeNamed('amber').tokens).toEqual({});
  });

  it('ids and labels are unique', () => {
    const ids = SQ_THEMES.map((t) => t.id);
    const labels = SQ_THEMES.map((t) => t.label);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('every override key is a known token name', () => {
    const known = new Set(Object.keys(SQ_BASE_COLOURS).map((name) => `--sq-${name}`));
    const unknown = SQ_THEMES.flatMap((t) => Object.keys(t.tokens)).filter(
      (key) => !known.has(key),
    );
    expect(unknown).toEqual([]);
  });

  it('non-default themes override the same Iris base keys', () => {
    const irisKeys = Object.keys(themeNamed('iris').tokens);
    expect(irisKeys).toContain('--sq-brand-600');
    for (const id of ['paper', 'mint', 'rose']) {
      expect(Object.keys(themeNamed(id).tokens)).toEqual(expect.arrayContaining(irisKeys));
    }
  });
});
