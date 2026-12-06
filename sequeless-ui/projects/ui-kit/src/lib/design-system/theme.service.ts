/**
 * PROTOTYPE. Holds the current theme and applies it: the theme's token overrides are set as custom
 * properties on the root element (and the previous theme's removed), `data-brand` carries the key for any
 * CSS that wants it, and the choice is kept in sessionStorage so a reload does not lose it.
 */
import { Injectable, signal } from '@angular/core';

import { DEFAULT_THEME, THEMES } from './themes';
import type { SqTheme } from './themes';

const STORAGE_KEY = 'sq-prototype-brand';

@Injectable({ providedIn: 'root' })
export class SqThemeService {
  readonly themes = THEMES;
  private readonly current = signal<SqTheme>(DEFAULT_THEME);
  readonly theme = this.current.asReadonly();

  constructor() {
    this.select(sessionStorage.getItem(STORAGE_KEY) ?? DEFAULT_THEME.key);
  }

  /** Applies the theme with this key; an unknown key gives the default. */
  select(key: string): void {
    const next = THEMES.find((t) => t.key === key) ?? DEFAULT_THEME;
    const root = document.documentElement;
    for (const name of Object.keys(this.current().tokens)) {
      root.style.removeProperty(name);
    }
    for (const [name, value] of Object.entries(next.tokens)) {
      root.style.setProperty(name, value);
    }
    root.dataset['brand'] = next.key;
    sessionStorage.setItem(STORAGE_KEY, next.key);
    this.current.set(next);
  }
}
