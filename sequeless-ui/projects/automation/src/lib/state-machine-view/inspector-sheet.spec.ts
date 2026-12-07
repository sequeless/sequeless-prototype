/**
 * Contract (state-machine-view/inspector-sheet.ts): the phone sheet opens with a history entry marked `sqSheet`, closes on
 * Escape, on popstate and when the window widens past the breakpoint, returns focus to the element that opened it, and
 * undoes the scroll lock on close. Without matchMedia the sheet never opens.
 */
import { InspectorSheet, SHEET_HISTORY_KEY } from './inspector-sheet';

function stubMatchMedia(matches: boolean): { media: { matches: boolean }; resize(next: boolean): void } {
  let listener: (() => void) | null = null;
  const media = {
    matches,
    addEventListener: vi.fn((_type: string, fn: () => void) => {
      listener = fn;
    }),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => media),
  );
  return {
    media,
    resize(next: boolean): void {
      media.matches = next;
      listener?.();
    },
  };
}

function button(label: string): HTMLButtonElement {
  const el = document.createElement('button');
  el.textContent = label;
  document.body.append(el);
  return el;
}

function escape(): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
}

let sheet: InspectorSheet | null = null;

describe('InspectorSheet', () => {
  beforeEach(() => {
    // A real browser runs the Back navigation later and then fires popstate; the stub does both at once.
    vi.spyOn(window.history, 'back').mockImplementation(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
  });

  afterEach(() => {
    sheet?.dispose();
    sheet = null;
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.history.replaceState(null, '');
    document.body.replaceChildren();
    document.body.style.overflow = '';
  });

  it('opens with a history entry marked sqSheet', () => {
    stubMatchMedia(true);
    sheet = new InspectorSheet();
    expect(sheet.show(button('row'))).toBe(true);
    expect(sheet.open()).toBe(true);
    expect(window.history.state).toEqual(expect.objectContaining({ [SHEET_HISTORY_KEY]: true }));
  });

  it('does not open in the wide layout', () => {
    stubMatchMedia(false);
    sheet = new InspectorSheet();
    expect(sheet.phone()).toBe(false);
    expect(sheet.show(button('row'))).toBe(false);
    expect(sheet.open()).toBe(false);
  });

  it('closes on Escape by going back over its entry', () => {
    stubMatchMedia(true);
    sheet = new InspectorSheet();
    sheet.show(button('row'));
    escape();
    expect(window.history.back).toHaveBeenCalledTimes(1);
    expect(sheet.open()).toBe(false);
  });

  it('asks the browser to go back only once while it is leaving', () => {
    vi.mocked(window.history.back).mockImplementation(() => undefined);
    stubMatchMedia(true);
    sheet = new InspectorSheet();
    sheet.show(button('row'));
    escape();
    escape();
    expect(window.history.back).toHaveBeenCalledTimes(1);
  });

  it('closes on popstate, for example the browser Back button', () => {
    stubMatchMedia(true);
    sheet = new InspectorSheet();
    sheet.show(button('row'));
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(sheet.open()).toBe(false);
  });

  it('closes when the window widens past the breakpoint', () => {
    const stub = stubMatchMedia(true);
    sheet = new InspectorSheet();
    sheet.show(button('row'));
    stub.resize(false);
    expect(sheet.phone()).toBe(false);
    expect(sheet.open()).toBe(false);
  });

  it('returns focus to the element that opened it', () => {
    vi.useFakeTimers();
    stubMatchMedia(true);
    const row = button('row');
    const back = button('back');
    sheet = new InspectorSheet({ initialFocus: () => back });
    row.focus();

    sheet.show(row);
    vi.runAllTimers();
    expect(document.activeElement).toBe(back);

    sheet.hide();
    vi.runAllTimers();
    expect(document.activeElement).toBe(row);
  });

  it('locks the page scroll while open and undoes it on close', () => {
    stubMatchMedia(true);
    document.body.style.overflow = 'auto';
    sheet = new InspectorSheet();
    sheet.show(button('row'));
    expect(document.body.style.overflow).toBe('hidden');
    sheet.hide();
    expect(document.body.style.overflow).toBe('auto');
  });

  it('never touches matchMedia when it is missing', () => {
    vi.stubGlobal('matchMedia', undefined);
    sheet = new InspectorSheet();
    expect(sheet.phone()).toBe(false);
    expect(sheet.show(button('row'))).toBe(false);
  });
});
