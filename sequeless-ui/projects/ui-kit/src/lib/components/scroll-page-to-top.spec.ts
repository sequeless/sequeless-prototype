/**
 * Contract under test (scroll-page-to-top.ts): `scrollPageToTop()` scrolls the shell's
 * `mat-sidenav-content` element to the top. It does nothing when that element is missing, and
 * nothing when the element has no `scrollTo` method (jsdom has none).
 */
import { scrollPageToTop } from './scroll-page-to-top';

function addContent(): HTMLElement {
  const el = document.createElement('mat-sidenav-content');
  document.body.appendChild(el);
  return el;
}

describe('scrollPageToTop', () => {
  afterEach(() => {
    document.querySelector('mat-sidenav-content')?.remove();
  });

  it('scrolls mat-sidenav-content to the top', () => {
    const content = addContent();
    const scrollTo = vi.fn();
    Object.assign(content, { scrollTo });

    scrollPageToTop();

    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
  });

  it('does nothing when the element is missing', () => {
    expect(() => scrollPageToTop()).not.toThrow();
  });

  it('does nothing when scrollTo is missing', () => {
    const content = addContent();
    Object.assign(content, { scrollTo: undefined });

    expect(() => scrollPageToTop()).not.toThrow();
  });
});
