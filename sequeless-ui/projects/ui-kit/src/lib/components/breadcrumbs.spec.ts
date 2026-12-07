/**
 * Contract under test (breadcrumbs.ts): `SqBreadcrumbs` (selector `sq-breadcrumbs`) takes `crumbs`
 * (required, `SqCrumb[]`). It renders `nav[aria-label="Breadcrumb"]`. Every crumb but the last is a
 * router link (`link` may be a string or a command array; `queryParams` is passed through). The
 * last crumb is text with `aria-current="page"`, and no separator follows it. A separator sits
 * between crumbs and is hidden from assistive technology.
 */
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SqBreadcrumbs, type SqCrumb } from './breadcrumbs';

@Component({
  selector: 'sq-test-host',
  imports: [SqBreadcrumbs],
  template: `<sq-breadcrumbs [crumbs]="crumbs" />`,
})
class TestHost {
  crumbs: readonly SqCrumb[] = [];
}

function setup(crumbs: readonly SqCrumb[]): HTMLElement {
  TestBed.configureTestingModule({ imports: [TestHost], providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(TestHost);
  fixture.componentInstance.crumbs = crumbs;
  fixture.detectChanges();
  return fixture.nativeElement;
}

const THREE: readonly SqCrumb[] = [
  { label: 'Objects', link: '/objects' },
  { label: 'Task', link: '/objects/task' },
  { label: 'Item 1' },
];

describe('SqBreadcrumbs', () => {
  it('links all but the last', () => {
    const el = setup(THREE);
    const links = Array.from(el.querySelectorAll('nav a')) as HTMLAnchorElement[];
    expect(links.map((a) => a.textContent?.trim())).toEqual(['Objects', 'Task']);
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/objects', '/objects/task']);
  });

  it('marks the last with aria-current', () => {
    const el = setup(THREE);
    const current = el.querySelectorAll('[aria-current="page"]');
    expect(current.length).toBe(1);
    expect(current[0].textContent?.trim()).toBe('Item 1');
  });

  it('renders a separator between crumbs', () => {
    const el = setup(THREE);
    const separators = el.querySelectorAll('nav i[aria-hidden="true"]');
    expect(separators.length).toBe(2);
    expect(separators[0].textContent).toBe('›');
  });

  it('accepts a command array as link', () => {
    const el = setup([{ label: 'Task', link: ['/objects', 'task'] }, { label: 'Item' }]);
    expect(el.querySelector('nav a')?.getAttribute('href')).toBe('/objects/task');
  });

  it('passes queryParams to the link', () => {
    const el = setup([
      { label: 'Results', link: '/objects/task', queryParams: { q: 'open' } },
      { label: 'Item' },
    ]);
    const href = el.querySelector('nav a')?.getAttribute('href') ?? '';
    expect(href).toContain('/objects/task');
    expect(new URL(href, 'http://localhost').searchParams.get('q')).toBe('open');
  });
});
