/**
 * Contract under test (landing.ts): `SqLandingGrid` (selector `sq-landing-grid`) has no inputs and
 * projects its cards in the default slot. `SqLandingCard` (selector `sq-landing-card`) is an
 * `article.sq-card` with `title` (required) in `h3.sq-h3`. The title is a router link when `link`
 * is set and plain text otherwise. `[sqCardBadge]` sits beside the title; the default slot is the body.
 */
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SqLandingCard, SqLandingGrid } from './landing';

@Component({
  selector: 'sq-test-host',
  imports: [SqLandingGrid, SqLandingCard],
  template: `
    <sq-landing-grid>
      <sq-landing-card [title]="title()" [link]="link()">
        <span sqCardBadge class="badge">Live</span>
        <p class="body">Card body</p>
      </sq-landing-card>
      <sq-landing-card title="Second" />
    </sq-landing-grid>
  `,
})
class TestHost {
  readonly title = signal('Objects');
  readonly link = signal<string | null>(null);
}

function setup(): { el: HTMLElement; host: TestHost; detect: () => void } {
  TestBed.configureTestingModule({ imports: [TestHost], providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  return {
    el: fixture.nativeElement,
    host: fixture.componentInstance,
    detect: () => fixture.detectChanges(),
  };
}

describe('SqLandingGrid and SqLandingCard', () => {
  it('grid projects its cards', () => {
    const { el } = setup();
    const grid = el.querySelector('sq-landing-grid');
    expect(grid?.querySelectorAll('sq-landing-card').length).toBe(2);
    expect(grid?.querySelectorAll('article.sq-card').length).toBe(2);
  });

  it('card title links when link is set', () => {
    const { el, host, detect } = setup();
    host.link.set('/objects');
    detect();

    const link = el.querySelector('h3.sq-h3 a') as HTMLAnchorElement | null;
    expect(link?.getAttribute('href')).toBe('/objects');
    expect(link?.textContent?.trim()).toBe('Objects');
  });

  it('card title is plain text without link', () => {
    const { el } = setup();
    expect(el.querySelector('h3.sq-h3 a')).toBeNull();
    expect(el.querySelector('h3.sq-h3')?.textContent?.trim()).toBe('Objects');
  });

  it('card projects badge and body', () => {
    const { el } = setup();
    const card = el.querySelector('article.sq-card') as HTMLElement;
    expect(card.querySelector('.badge')?.textContent?.trim()).toBe('Live');
    expect(card.querySelector('.body')?.textContent?.trim()).toBe('Card body');
  });
});
