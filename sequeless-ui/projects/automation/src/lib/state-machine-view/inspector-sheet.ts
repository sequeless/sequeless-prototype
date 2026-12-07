/**
 * The phone sheet of the automation editor: below the phone breakpoint the transition inspector opens as a sheet
 * over the list of transitions. The sheet keeps a history entry, so the browser's Back closes it; Escape closes it;
 * closing returns focus to the element that opened it; the page behind is scroll-locked until it closes. Growing the
 * window past the breakpoint closes it too.
 *
 * A plain class, not an injectable: the host creates it, reads `open` and `phone` in its template (the list is made
 * `inert` while `open()` is true) and calls `dispose()` when it is destroyed.
 */
import { signal, type Signal } from '@angular/core';

/** The phone layout. The sheet opens only while this query matches. */
export const SHEET_PHONE_QUERY = '(max-width: 900px)';

/** The key on the history state that marks the sheet's entry. */
export const SHEET_HISTORY_KEY = 'sqSheet';

export interface InspectorSheetOptions {
  /** Read each time the sheet opens: the element that takes focus first. */
  readonly initialFocus?: () => HTMLElement | null | undefined;
  /** Read each time the sheet opens: the element whose scrolling is locked. Defaults to the document body. */
  readonly scroller?: () => HTMLElement | null | undefined;
  /** The media query of the phone layout. Defaults to `SHEET_PHONE_QUERY`. */
  readonly query?: string;
}

export class InspectorSheet {
  private readonly options: InspectorSheetOptions;
  private readonly mql: MediaQueryList | null;
  private readonly isOpen = signal(false);
  private readonly isPhone = signal(false);
  /** True between asking the browser to go back and its popstate; a second close in that gap does nothing. */
  private leaving = false;
  private opener: HTMLElement | null = null;
  private unlock: (() => void) | null = null;

  /** True while the sheet is showing. */
  readonly open: Signal<boolean> = this.isOpen.asReadonly();
  /** True in the phone layout, the only layout where the sheet opens. */
  readonly phone: Signal<boolean> = this.isPhone.asReadonly();

  constructor(options: InspectorSheetOptions = {}) {
    this.options = options;
    // jsdom has no matchMedia: without it the layout is treated as wide and the sheet never opens.
    this.mql = typeof matchMedia === 'function' ? matchMedia(options.query ?? SHEET_PHONE_QUERY) : null;
    this.isPhone.set(this.mql?.matches === true);
    this.mql?.addEventListener('change', this.onLayout);
    window.addEventListener('popstate', this.onPopState);
  }

  /**
   * Opens the sheet over the list, in the phone layout only. `opener` takes focus back when the sheet closes.
   * Returns whether the sheet is open afterwards.
   */
  show(opener: HTMLElement | null): boolean {
    if (this.isOpen() || !this.isPhone()) {
      return this.isOpen();
    }
    this.opener = opener;
    this.unlock = this.lockScroll();
    window.history.pushState({ ...window.history.state, [SHEET_HISTORY_KEY]: true }, '');
    document.addEventListener('keydown', this.onKey);
    this.isOpen.set(true);
    // After the host has rendered the sheet, so the first control exists and is visible.
    setTimeout(() => {
      if (this.isOpen()) {
        this.options.initialFocus?.()?.focus();
      }
    });
    return true;
  }

  /** Closes the sheet: back over its history entry when that entry is the current one, otherwise at once. */
  hide(): void {
    if (!this.isOpen() || this.leaving) {
      return;
    }
    if (window.history.state?.[SHEET_HISTORY_KEY]) {
      this.leaving = true;
      window.history.back(); // the popstate that follows closes the sheet
    } else {
      this.close();
    }
  }

  /** Removes the listeners and undoes the scroll lock. Call from the host's destroy hook. */
  dispose(): void {
    window.removeEventListener('popstate', this.onPopState);
    this.mql?.removeEventListener('change', this.onLayout);
    document.removeEventListener('keydown', this.onKey);
    this.unlock?.();
    this.unlock = null;
    this.opener = null;
    this.leaving = false;
    this.isOpen.set(false);
  }

  private close(): void {
    if (!this.isOpen()) {
      return;
    }
    this.isOpen.set(false);
    this.leaving = false;
    document.removeEventListener('keydown', this.onKey);
    this.unlock?.();
    this.unlock = null;
    const opener = this.opener;
    this.opener = null;
    // Focus moves once the host has made the list live again (it is inert while the sheet is open).
    setTimeout(() => {
      if (opener?.isConnected) {
        opener.focus({ preventScroll: true });
      }
    });
  }

  private lockScroll(): () => void {
    const target = this.options.scroller?.() ?? document.body;
    const overflow = target.style.overflow;
    const top = target.scrollTop;
    target.style.overflow = 'hidden';
    return () => {
      target.style.overflow = overflow;
      target.scrollTop = top;
    };
  }

  private readonly onPopState = (): void => {
    this.close();
  };

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      this.hide();
    }
  };

  private readonly onLayout = (): void => {
    const phone = this.mql?.matches === true;
    this.isPhone.set(phone);
    if (!phone) {
      this.hide();
    }
  };
}
