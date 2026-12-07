/**
 * Contract under test (page-header.ts): `SqPageHeader` (selector `sq-page-header`) takes `title`
 * (required), `lead` and `crumbs`. It renders the title as `h1.sq-h1`, a breadcrumb above it only
 * when `crumbs` is non-empty, and `lead` as `p.lead` only when given. It projects `[sqTitleExtra]`
 * beside the title, `[sqActions]` on the right, and the default slot below the lead.
 */
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SqPageHeader } from './page-header';
import type { SqCrumb } from './breadcrumbs';

@Component({
  selector: 'sq-test-host',
  imports: [SqPageHeader],
  template: `
    <sq-page-header [title]="title()" [lead]="lead()" [crumbs]="crumbs()">
      <span sqTitleExtra class="extra">Open</span>
      <a sqActions class="action" href="#">+ New</a>
      <p class="body-text">Body</p>
    </sq-page-header>
  `,
})
class TestHost {
  readonly title = signal('Objects');
  readonly lead = signal('');
  readonly crumbs = signal<readonly SqCrumb[]>([]);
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

describe('SqPageHeader', () => {
  it('renders the title as an h1', () => {
    const { el } = setup();
    const h1 = el.querySelector('h1');
    expect(h1?.classList).toContain('sq-h1');
    expect(h1?.textContent?.trim()).toBe('Objects');
  });

  it('shows the lead only when given', () => {
    const { el, host, detect } = setup();
    expect(el.querySelector('p.lead')).toBeNull();

    host.lead.set('Every object of this type.');
    detect();
    expect(el.querySelector('p.lead')?.textContent?.trim()).toBe('Every object of this type.');
  });

  it('projects sqActions and sqTitleExtra', () => {
    const { el } = setup();
    expect(el.querySelector('.line .extra')?.textContent?.trim()).toBe('Open');
    expect(el.querySelector('.acts .action')?.textContent?.trim()).toBe('+ New');
    expect(el.querySelector('.body-text')).not.toBeNull();
  });

  it('renders breadcrumbs only when crumbs are given', () => {
    const { el, host, detect } = setup();
    expect(el.querySelector('nav[aria-label="Breadcrumb"]')).toBeNull();

    host.crumbs.set([{ label: 'Objects', link: '/objects' }, { label: 'Task' }]);
    detect();
    expect(el.querySelector('nav[aria-label="Breadcrumb"]')).not.toBeNull();
  });
});
