import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import type { SqTheme } from '../theme/themes';
import { SqThemeService } from '../theme/theme.service';
import { DS_DEMO_STYLES } from './ds-demo-styles';

/** A new theme as it reads in the registry: one entry, in the shape of the entries already there. */
const NEW_THEME_ENTRY = `{
  id: 'plum',
  label: 'Plum',
  swatch: '#7a2a7e',
  description: 'Brand in plum.',
  tokens: {
    '--sq-brand-700': '#5f1f63',
    '--sq-brand-600': '#7a2a7e',
    '--sq-brand-200': '#e3bfe5',
    '--sq-brand-100': '#f3e1f4',
    '--sq-brand-50': '#faf2fa',
    '--sq-brand-mark': '#7a2a7e',
  },
},`;

@Component({
  selector: 'sq-ds-themes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="ds-section" id="themes">
      <h2 class="sq-h2">Themes</h2>
      <p class="lede">
        A theme is a list of token overrides. The current one is <b>{{ current().label }}</b>; everything on this page
        follows it.
      </p>
      <div class="ds-theme-picker">
        @for (t of themes; track t.id) {
          <button
            type="button"
            class="ds-theme"
            [attr.data-theme-id]="t.id"
            [class.on]="t.id === current().id"
            [attr.aria-pressed]="t.id === current().id"
            (click)="theming.select(t.id)"
          >
            <i [style.background]="t.swatch"></i>
            <b>{{ t.label }}</b>
            @if (t.description) {
              <span>{{ t.description }}</span>
            }
            <small>{{ overrides(t) }}</small>
          </button>
        }
      </div>

      <h3 class="sq-h3">Adding a theme</h3>
      <p class="lede">
        Add one entry to <code>SQ_THEMES</code> in <code>projects/ui-kit/src/lib/theme/themes.ts</code>. Nothing else: the
        picker in the menu, this list and the service that applies a theme all read it. Token names are typed, so a typo
        does not compile.
      </p>
      <pre class="sq-pre">{{ newTheme }}</pre>
      <ul class="rules">
        <li>
          Text in <code>--sq-brand-700</code> and <code>--sq-brand-600</code> on paper and on <code>--sq-brand-100</code>,
          and white on <code>--sq-brand-600</code>, reach 4.5:1. <code>theme-contrast.spec.ts</code> checks these pairs.
        </li>
        <li>
          If the brand takes the hue of the accent, warning or danger role, move that role to another hue in the same
          entry.
        </li>
        <li>
          The mark stays legible: set <code>--sq-brand-mark</code>, and <code>-ink</code> and <code>-dot</code> if white
          does not read on it.
        </li>
      </ul>
    </section>
  `,
  styles: [
    DS_DEMO_STYLES,
    `
    .ds-theme-picker { display: grid; grid-template-columns: 1fr; gap: var(--sq-space-2); margin-bottom: var(--sq-space-6); }
    .ds-theme {
      display: grid; grid-template-columns: 20px 1fr; gap: 2px var(--sq-space-2); align-items: center; align-content: start;
      text-align: left; padding: var(--sq-space-3); border-radius: var(--sq-radius-md);
      border: 1px solid var(--sq-line); background: var(--sq-paper-0); color: var(--sq-ink-900);
    }
    .ds-theme.on { border-color: var(--sq-brand-600); box-shadow: var(--sq-focus-ring); }
    .ds-theme i { width: 16px; height: 16px; border-radius: 50%; }
    .ds-theme span, .ds-theme small { grid-column: 2; font-weight: 400; font-size: var(--sq-text-xs); color: var(--sq-ink-500); }
    .rules { margin: var(--sq-space-3) 0 0; padding-left: 18px; color: var(--sq-ink-700); font-size: var(--sq-text-sm); display: grid; gap: var(--sq-space-1); }
    .sq-pre { margin: 0 0 var(--sq-space-3); font-size: 12px; }
    @media (min-width: 901px) {
      .ds-theme-picker { grid-template-columns: repeat(5, minmax(0, 1fr)); }
    }
    `,
  ],
})
export class DsThemes {
  protected readonly theming = inject(SqThemeService);
  protected readonly themes = this.theming.themes;
  protected readonly current = this.theming.current;
  protected readonly newTheme = NEW_THEME_ENTRY;

  /** The count the picker shows under each theme: how many tokens it overrides. */
  protected overrides(theme: SqTheme): string {
    const n = Object.keys(theme.tokens).length;
    return n === 0 ? 'no overrides' : `${n} tokens overridden`;
  }
}
