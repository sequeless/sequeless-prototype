/**
 * Contract under test: each text pair in the table reaches its floor in every theme. A colour resolves
 * through SQ_BASE_COLOURS and the theme's overrides, following `var(--sq-x)` aliases. The WCAG 2.x
 * formulas for relative luminance and contrast ratio are written in this file. The parity checks read
 * the SCSS from the test runner's working directory, which is the sequeless-ui folder.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SQ_BASE_COLOURS } from './base-colours';
import { SQ_THEMES } from './themes';
import type { SqTheme } from './themes';

const SCSS_PATH = 'projects/ui-kit/src/styles/_sequeless-theme.scss';

/** A colour token name without the prefix, for every colour role the SCSS declares. */
const COLOUR_NAME =
  /^(iris|mint|amber|rose|brand|accent|ink|paper|success|warning|danger|line|code)(-|$)/;

/** One token declaration in the SCSS: the name without the prefix, then the value. */
const DECLARATION = /^\s*--sq-([a-z0-9-]+):\s*(.+?);\s*$/;

interface ContrastPair {
  readonly text: string;
  readonly surface: string;
  readonly floor: number;
}

/** The contrast table. Each pair must reach its floor in all five themes. */
const CONTRAST_PAIRS: readonly ContrastPair[] = [
  { text: 'ink-900', surface: 'paper-50', floor: 4.5 },
  { text: 'ink-900', surface: 'brand-100', floor: 4.5 },
  { text: 'ink-700', surface: 'paper-50', floor: 4.5 },
  { text: 'ink-500', surface: 'paper-50', floor: 4.5 },
  { text: 'brand-700', surface: 'paper-50', floor: 4.5 },
  { text: 'brand-700', surface: 'brand-100', floor: 4.5 },
  { text: 'brand-600', surface: 'paper-50', floor: 4.5 },
  { text: 'brand-600', surface: 'brand-100', floor: 4.5 },
  { text: 'paper-0', surface: 'brand-600', floor: 4.5 },
  { text: 'danger', surface: 'danger-container', floor: 4.5 },
  { text: 'danger', surface: 'paper-50', floor: 4.5 },
  { text: 'warning', surface: 'warning-container', floor: 4.5 },
  { text: 'paper-0', surface: 'accent-700', floor: 4.5 },
  { text: 'brand-mark-ink', surface: 'brand-mark', floor: 3.0 },
  { text: 'code-fg', surface: 'code-bg', floor: 4.5 },
  { text: 'success', surface: 'success-container', floor: 3.0 },
  { text: 'accent-700', surface: 'accent-100', floor: 3.0 },
];

/** WCAG 2.x relative luminance of a colour written as #rrggbb. */
function relativeLuminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** WCAG 2.x contrast ratio of two colours, from 1 to 21. */
function contrastRatio(first: string, second: string): number {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * The colour of a token in one theme, as #rrggbb. The theme's override wins over the SCSS base.
 * A `var(--sq-x)` value resolves to the token it names, through the same theme.
 */
function resolveColour(theme: SqTheme, name: string): string {
  const overrides: Readonly<Record<string, string | undefined>> = { ...theme.tokens };
  const value = overrides[`--sq-${name}`] ?? SQ_BASE_COLOURS[name];
  if (value === undefined) {
    throw new Error(`no colour named ${name}`);
  }
  const alias = /^var\(--sq-([a-z0-9-]+)\)$/.exec(value);
  if (alias) {
    return resolveColour(theme, alias[1]);
  }
  if (!/^#[0-9a-f]{6}$/i.test(value)) {
    throw new Error(`${name} is not a hex colour: ${value}`);
  }
  return value;
}

/** The colour declarations of the SCSS tokens mixin, keyed by name without the prefix. */
function scssColours(): Record<string, string> {
  const scss = readFileSync(join(process.cwd(), SCSS_PATH), 'utf8');
  const colours: Record<string, string> = {};
  for (const line of scss.split('\n')) {
    const declaration = DECLARATION.exec(line);
    if (declaration && COLOUR_NAME.test(declaration[1])) {
      colours[declaration[1]] = declaration[2];
    }
  }
  return colours;
}

describe('SQ_BASE_COLOURS and the SCSS', () => {
  it('SQ_BASE_COLOURS has all 42 colour tokens of the SCSS', () => {
    const scssNames = Object.keys(scssColours()).sort();
    expect(scssNames).toHaveLength(42);
    expect(Object.keys(SQ_BASE_COLOURS).sort()).toEqual(scssNames);
  });

  it('SQ_BASE_COLOURS matches the SCSS text', () => {
    expect(SQ_BASE_COLOURS).toEqual(scssColours());
  });
});

describe('theme contrast', () => {
  const cases = SQ_THEMES.flatMap((theme) =>
    CONTRAST_PAIRS.map((pair) => ({ themeId: theme.id, theme, ...pair })),
  );

  it.each(cases)('$themeId: $text on $surface, floor $floor', ({ theme, text, surface, floor }) => {
    const ratio = contrastRatio(resolveColour(theme, text), resolveColour(theme, surface));
    expect(ratio).toBeGreaterThanOrEqual(floor);
  });
});
