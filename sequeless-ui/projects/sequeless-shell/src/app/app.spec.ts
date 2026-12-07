import { BreakpointObserver } from '@angular/cdk/layout';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { MatSidenav } from '@angular/material/sidenav';
import { BehaviorSubject } from 'rxjs';
import { App } from './app';

describe('App', () => {
  let phone: BehaviorSubject<{ matches: boolean }>;

  beforeEach(async () => {
    phone = new BehaviorSubject<{ matches: boolean }>({ matches: false });
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        // A fake breakpoint observer, so a test can flip between a phone and a wide screen.
        { provide: BreakpointObserver, useValue: { observe: () => phone.asObservable() } },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    sessionStorage.clear();
    document.documentElement.style.cssText = '';
    delete document.documentElement.dataset['brand'];
  });

  /** Renders the shell at a phone or wide width, and settles the effect that opens or closes the menu. */
  function render(isPhone: boolean): ComponentFixture<App> {
    phone.next({ matches: isPhone });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    fixture.detectChanges();
    return fixture;
  }

  function sidenavOf(fixture: ComponentFixture<App>): MatSidenav {
    return fixture.debugElement.query(By.directive(MatSidenav)).componentInstance as MatSidenav;
  }

  it('should create the app', () => {
    const fixture = render(false);

    expect(fixture.componentInstance).toBeTruthy();
  });

  it('on a wide screen the sidenav is open and in side mode', () => {
    const fixture = render(false);

    expect(sidenavOf(fixture).mode).toBe('side');
    expect(sidenavOf(fixture).opened).toBe(true);
  });

  it('on a phone the sidenav is closed, in over mode, with the top bar shown', () => {
    const fixture = render(true);
    const element: HTMLElement = fixture.nativeElement;

    expect(sidenavOf(fixture).mode).toBe('over');
    expect(sidenavOf(fixture).opened).toBe(false);
    expect(element.querySelector('header.topbar')).not.toBeNull();
  });

  it('the menu button opens the sidenav and a nav click closes it on a phone', () => {
    // A nav click navigates; the shell's routes are empty here, so give the three nav paths empty routes.
    TestBed.inject(Router).resetConfig([
      { path: 'objects', children: [] },
      { path: 'ontology', children: [] },
      { path: 'automation', children: [] },
    ]);
    const fixture = render(true);
    const element: HTMLElement = fixture.nativeElement;

    element.querySelector<HTMLButtonElement>('button[aria-label="Open the menu"]')!.click();
    fixture.detectChanges();
    expect(sidenavOf(fixture).opened).toBe(true);

    element.querySelector<HTMLAnchorElement>('a[mat-list-item]')!.click();
    fixture.detectChanges();
    expect(sidenavOf(fixture).opened).toBe(false);
  });

  it('lists the Objects, Ontology, Automation and Design system links', () => {
    const fixture = render(false);
    const links = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('a[mat-list-item]'),
    );

    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/objects',
      '/ontology',
      '/automation',
      '/design-system',
    ]);
  });

  it('lists the design system link last', () => {
    const fixture = render(false);
    const links = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('a[mat-list-item]'),
    );
    const last = links[links.length - 1];

    expect(last.getAttribute('href')).toBe('/design-system');
    expect(last.textContent?.trim()).toContain('Design system');
  });

  it('shows five theme buttons and marks Amber pressed', () => {
    const fixture = render(false);
    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.themes button'),
    );

    expect(buttons).toHaveLength(5);
    const pressed = buttons.filter((button) => button.getAttribute('aria-pressed') === 'true');
    expect(pressed.map((button) => button.textContent?.trim())).toEqual(['Amber']);
  });

  it('clicking a theme button selects it', () => {
    const fixture = render(false);
    const element: HTMLElement = fixture.nativeElement;
    const rose = Array.from(element.querySelectorAll<HTMLButtonElement>('.themes button')).find(
      (button) => button.textContent?.trim() === 'Rose',
    )!;

    rose.click();
    fixture.detectChanges();

    expect(rose.getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.dataset['brand']).toBe('rose');
  });

  it('the brand link goes to the root', () => {
    const fixture = render(false);
    const brand = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('.brand-row a.brand')!;

    expect(brand.getAttribute('href')).toBe('/');
  });
});
