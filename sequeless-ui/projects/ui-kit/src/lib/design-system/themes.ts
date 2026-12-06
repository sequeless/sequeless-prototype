/**
 * PROTOTYPE. The colour themes, as data. A theme is one entry in THEMES: the tokens it overrides, by name.
 * To add a theme, add an entry here and nothing else: the picker, the design-system page and SqThemeService
 * all read this list. The defaults every theme starts from are in projects/ui-kit/src/styles/_sequeless-theme.scss.
 *
 * Rules a theme must meet:
 *   - `--sq-brand-700` and `--sq-brand-600` as text on paper and on `--sq-brand-100`, and white on
 *     `--sq-brand-600`, reach 4.5:1.
 *   - One colour, one meaning: a theme that takes a hue another role uses by default (accent = Mint,
 *     warning = Amber, danger = Rose) moves that role to a different hue.
 *   - The mark stays legible: `--sq-brand-mark-ink` on `--sq-brand-mark` reaches 3:1.
 */

/** The tokens a theme may override. A name that is not here is a compile error. */
export type SqThemeToken =
  | `--sq-brand-${'700' | '600' | '200' | '100' | '50' | 'mark' | 'mark-ink' | 'mark-dot'}`
  | `--sq-accent-${'700' | '600' | '100'}`
  | `--sq-${'success' | 'warning' | 'danger'}${'' | '-container'}`
  | `--sq-paper-${'0' | '50' | '100' | '200' | '300'}`
  | `--sq-ink-${'900' | '700' | '500' | '300'}`
  | '--sq-line'
  | '--sq-code-bg'
  | '--sq-code-fg';

export interface SqTheme {
  /** Stored in sessionStorage and set as `data-brand` on the root element. */
  readonly key: string;
  readonly label: string;
  /** The dot in the picker. A plain colour, because it shows next to the other themes' dots. */
  readonly swatch: string;
  /** One line for the design-system page: what the theme changes and why. */
  readonly note: string;
  readonly tokens: Readonly<Partial<Record<SqThemeToken, string>>>;
}

export const THEMES: readonly SqTheme[] = [
  {
    key: 'iris',
    label: 'Iris',
    swatch: '#4b3fd6',
    note: 'The base palette: nothing overridden.',
    tokens: {},
  },
  {
    key: 'amber',
    label: 'Amber',
    swatch: '#f2a93b',
    note: 'The default. Brand in deep amber, the bright amber kept for the mark. Attention moves to Iris.',
    tokens: {
      '--sq-brand-700': '#7a4700',
      '--sq-brand-600': '#9a5a00',
      '--sq-brand-200': '#f6cf85',
      '--sq-brand-100': '#fdeccb',
      '--sq-brand-50': '#fef7e8',
      '--sq-brand-mark': 'var(--sq-amber-500)',
      '--sq-brand-mark-ink': 'var(--sq-ink-900)',
      '--sq-brand-mark-dot': '#ffffff',
      '--sq-warning': 'var(--sq-iris-700)',
      '--sq-warning-container': 'var(--sq-iris-100)',
      '--sq-paper-50': '#fcfaf5',
      '--sq-paper-100': '#f6f1e6',
      '--sq-paper-200': '#eee7d8',
      '--sq-paper-300': '#e4dbc8',
      '--sq-line': '#e2d9c6',
    },
  },
  {
    key: 'paper',
    label: 'Paper',
    swatch: '#14162b',
    note: 'No hue: ink does the work of the brand, so the status colours are the only colour on the page.',
    tokens: {
      '--sq-brand-700': 'var(--sq-ink-900)',
      '--sq-brand-600': '#2b2e45',
      '--sq-brand-200': '#cfccc3',
      '--sq-brand-100': 'var(--sq-paper-200)',
      '--sq-brand-50': 'var(--sq-paper-100)',
      '--sq-brand-mark': 'var(--sq-ink-900)',
      '--sq-brand-mark-ink': 'var(--sq-paper-50)',
      '--sq-brand-mark-dot': 'var(--sq-amber-500)',
      '--sq-paper-50': '#fdfcfa',
      '--sq-code-fg': '#f4f2ec',
    },
  },
  {
    key: 'mint',
    label: 'Mint',
    swatch: '#0fa68a',
    note: 'Brand in deep mint. "Runs by itself" and success move to Iris, so they are not mistaken for an action.',
    tokens: {
      '--sq-brand-700': '#075a4b',
      '--sq-brand-600': '#0a6f5d',
      '--sq-brand-200': '#a5e3d6',
      '--sq-brand-100': '#d3f3ec',
      '--sq-brand-50': '#edfaf7',
      '--sq-brand-mark': '#0a6f5d',
      '--sq-brand-mark-ink': '#ffffff',
      '--sq-brand-mark-dot': 'var(--sq-amber-500)',
      '--sq-accent-700': 'var(--sq-iris-700)',
      '--sq-accent-600': 'var(--sq-iris-600)',
      '--sq-accent-100': 'var(--sq-iris-100)',
    },
  },
  {
    key: 'rose',
    label: 'Rose',
    swatch: '#a81e5f',
    note: 'Brand in a cool, pink rose. Errors move to a warm red-orange and attention to Iris, so the three stay apart.',
    tokens: {
      '--sq-brand-700': '#8a174d',
      '--sq-brand-600': '#a81e5f',
      '--sq-brand-200': '#f3b8d2',
      '--sq-brand-100': '#fbe0ec',
      '--sq-brand-50': '#fdf2f7',
      '--sq-brand-mark': '#a81e5f',
      '--sq-brand-mark-ink': '#ffffff',
      '--sq-brand-mark-dot': '#ffc9dd',
      '--sq-danger': '#b02e0a',
      '--sq-danger-container': '#fde3d6',
      '--sq-warning': 'var(--sq-iris-700)',
      '--sq-warning-container': 'var(--sq-iris-100)',
    },
  },
];

/** Amber: what a browser with no stored choice gets. */
export const DEFAULT_THEME = THEMES.find((t) => t.key === 'amber') ?? THEMES[0];
