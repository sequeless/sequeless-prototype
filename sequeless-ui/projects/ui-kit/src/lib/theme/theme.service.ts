/**
 * Holds the current colour theme and applies it. The service sets the theme's token overrides as
 * custom properties on the root element and removes the previous theme's. It sets `data-brand` to the
 * theme id for any CSS that reads it. It keeps the choice in sessionStorage, so a reload keeps it.
 */
import { Injectable, signal, type Signal } from '@angular/core';

import { DEFAULT_THEME, DEFAULT_THEME_ID, SQ_THEMES } from './themes';
import type { SqTheme } from './themes';

/** The sessionStorage key that holds the chosen theme id. */
export const SQ_THEME_STORAGE_KEY = 'sq-theme';

@Injectable({ providedIn: 'root' })
export class SqThemeService {
  readonly themes = SQ_THEMES;
  private readonly currentTheme = signal<SqTheme>(DEFAULT_THEME);
  /** The theme in use. Change it with `select`. */
  readonly current: Signal<SqTheme> = this.currentTheme.asReadonly();

  constructor() {
    this.select(readStoredId() ?? DEFAULT_THEME_ID);
  }

  /** Applies the theme with this id. An unknown id selects the default theme. */
  select(id: string): void {
    const next = SQ_THEMES.find((t) => t.id === id) ?? DEFAULT_THEME;
    const root = document.documentElement;
    for (const name of Object.keys(this.currentTheme().tokens)) {
      root.style.removeProperty(name);
    }
    for (const [name, value] of Object.entries(next.tokens)) {
      root.style.setProperty(name, value);
    }
    root.dataset['brand'] = next.id;
    writeStoredId(next.id);
    this.currentTheme.set(next);
  }
}

/** Reads the stored theme id. A storage that throws reads as no stored choice. */
function readStoredId(): string | null {
  try {
    return sessionStorage.getItem(SQ_THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Stores the theme id. A storage that throws keeps the theme for this page view only. */
function writeStoredId(id: string): void {
  try {
    sessionStorage.setItem(SQ_THEME_STORAGE_KEY, id);
  } catch {
    // The storage is blocked, so the choice does not survive a reload.
  }
}
