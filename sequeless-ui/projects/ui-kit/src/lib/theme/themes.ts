/**
 * The colour themes, as data. A theme is one entry in SQ_THEMES: the tokens it overrides, by name.
 * To add a theme, add an entry here and nothing else. The picker, the design-system page and
 * SqThemeService all read this list. The base every theme starts from is the Amber set in
 * projects/ui-kit/src/styles/_sequeless-theme.scss.
 *
 * Rules a theme must meet:
 *   - `--sq-brand-700` and `--sq-brand-600` must reach 4.5:1 as text on paper and on `--sq-brand-100`.
 *     White on `--sq-brand-600` must reach 4.5:1.
 *   - One colour, one meaning: a theme that gives a role a hue another role uses must move that role to a different hue.
 *   - `--sq-brand-mark-ink` on `--sq-brand-mark` must reach 3:1.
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

/** One colour theme. The service sets `tokens` as inline custom properties on the root element. */
export interface SqTheme {
  /** The service stores the id in sessionStorage and sets `data-brand` to it on the root element. */
  readonly id: string;
  readonly label: string;
  /** The dot in the picker. A plain colour, because it shows next to the other themes' dots. */
  readonly swatch: string;
  /** One line for the design-system page: what the theme changes and why. */
  readonly description?: string;
  readonly tokens: Readonly<Partial<Record<SqThemeToken, string>>>;
}

/**
 * The Iris values that the SCSS base no longer holds. Iris, Paper, Mint and Rose spread this object,
 * so their look stays as it was before Amber became the base.
 */
const IRIS_BASE = {
  '--sq-brand-700': 'var(--sq-iris-700)',
  '--sq-brand-600': 'var(--sq-iris-600)',
  '--sq-brand-200': 'var(--sq-iris-200)',
  '--sq-brand-100': 'var(--sq-iris-100)',
  '--sq-brand-50': 'var(--sq-iris-50)',
  '--sq-brand-mark': 'var(--sq-iris-600)',
  '--sq-brand-mark-ink': '#ffffff',
  '--sq-brand-mark-dot': '#b8f2e6',
  '--sq-warning': 'var(--sq-amber-700)',
  '--sq-warning-container': 'var(--sq-amber-100)',
  '--sq-paper-50': '#fbfaf7',
  '--sq-paper-100': '#f4f2ec',
  '--sq-paper-200': '#ebe8e0',
  '--sq-paper-300': '#e1ddd3',
  '--sq-line': '#dedad1',
} as const;

/** The five themes, in picker order. Amber is first and is the default. */
export const SQ_THEMES: readonly SqTheme[] = [
  {
    id: 'amber',
    label: 'Amber',
    swatch: '#f2a93b',
    description:
      'The default. Brand in deep amber, the bright amber kept for the mark. Attention moves to Iris.',
    tokens: {},
  },
  {
    id: 'iris',
    label: 'Iris',
    swatch: '#4b3fd6',
    description: 'The original palette: brand and action in Iris, attention in Amber.',
    tokens: { ...IRIS_BASE },
  },
  {
    id: 'paper',
    label: 'Paper',
    swatch: '#14162b',
    description:
      'No hue: ink does the work of the brand, so the status colours are the only colour on the page.',
    tokens: {
      ...IRIS_BASE,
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
    id: 'mint',
    label: 'Mint',
    swatch: '#0fa68a',
    description:
      'Brand in deep mint. "Runs by itself" and success move to Iris, so they are not mistaken for an action.',
    tokens: {
      ...IRIS_BASE,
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
    id: 'rose',
    label: 'Rose',
    swatch: '#a81e5f',
    description:
      'Brand in a cool, pink rose. Errors move to a warm red-orange and attention to Iris, so the three stay apart.',
    tokens: {
      ...IRIS_BASE,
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

/** The id of the theme that a browser gets when it has no stored choice. */
export const DEFAULT_THEME_ID = 'amber';

/** The theme for the default id. It is the fallback for an unknown id too. */
export const DEFAULT_THEME: SqTheme =
  SQ_THEMES.find((t) => t.id === DEFAULT_THEME_ID) ?? SQ_THEMES[0];
