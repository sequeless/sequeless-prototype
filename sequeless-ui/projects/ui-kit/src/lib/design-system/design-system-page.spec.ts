/**
 * Contract under test (design-system-page.ts): the page renders the hero and its sections, one theme button per
 * registry entry with the current theme pressed, a live example of each shared component, a list of the pages with
 * their final addresses, and no address that carries a switch parameter. The graph layout is a fake, so the page never
 * runs dagre.
 */
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { GRAPH_LAYOUT } from '@sequeless/core-api';

import { SQ_THEMES } from '../theme/themes';
import { SqThemeService } from '../theme/theme.service';
import { SqDesignSystemPage } from './design-system-page';
import { COLOUR_GROUPS } from './ds-foundations';

// Built from two parts so that this file does not contain the word the page must never show.
const FORBIDDEN_WORD = ['vari', 'ant'].join('');

describe('SqDesignSystemPage', () => {
  let fixture: ComponentFixture<SqDesignSystemPage>;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SqDesignSystemPage],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: GRAPH_LAYOUT, useValue: { layout: async () => ({ width: 320, height: 160, nodes: [], edges: [] }) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(SqDesignSystemPage);
    element = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    TestBed.inject(MatDialog).closeAll();
    sessionStorage.clear();
    document.documentElement.style.cssText = '';
    delete document.documentElement.dataset['brand'];
  });

  function themeButtons(): HTMLButtonElement[] {
    return Array.from(element.querySelectorAll<HTMLButtonElement>('.ds-theme-picker button'));
  }

  it('renders the hero and the section headings', () => {
    const headings = Array.from(element.querySelectorAll('h2')).map((h) => h.textContent?.trim());

    expect(element.querySelector('header.hero h1')?.textContent?.trim()).toBe('sequeless');
    expect(headings).toEqual(
      expect.arrayContaining([
        'Principles',
        'Themes',
        'Components',
        'Forms and dialogs',
        'State graph',
        'Colour',
        'Type',
        'Space and shape',
        'Status colours',
        'Plain HTML controls',
        'Pages',
      ]),
    );
  });

  it('shows one theme button per registry entry and marks Amber pressed', () => {
    const buttons = themeButtons();
    const pressed = buttons
      .filter((button) => button.getAttribute('aria-pressed') === 'true')
      .map((button) => button.querySelector('b')?.textContent?.trim());

    expect(buttons).toHaveLength(SQ_THEMES.length);
    expect(pressed).toEqual(['Amber']);
  });

  it('clicking a theme button selects it', () => {
    const rose = themeButtons().find((button) => button.querySelector('b')?.textContent?.trim() === 'Rose')!;

    rose.click();
    fixture.detectChanges();

    expect(TestBed.inject(SqThemeService).current().id).toBe('rose');
    expect(rose.getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.dataset['brand']).toBe('rose');
  });

  it('renders a swatch for every colour token of the groups', () => {
    const tokens = COLOUR_GROUPS.reduce((count, group) => count + group.tokens.length, 0);

    expect(element.querySelectorAll('.ramp .swatch')).toHaveLength(tokens);
  });

  it('renders each shared component live', () => {
    const selectors = [
      'sq-page-header',
      'sq-breadcrumbs',
      'sq-change-card-frame',
      'sq-notice',
      'sq-landing-grid',
      'sq-landing-card',
      'sq-logo-mark',
      'sq-field',
      'sq-duration-field',
      'sq-dynamic-field',
      'sq-relationship-picker',
      'sq-problem-banner',
      'sq-dialog',
      'sq-state-machine-graph',
    ];

    for (const selector of selectors) {
      expect(element.querySelector(selector), selector).not.toBeNull();
    }
    expect(element.querySelectorAll('sq-notice').length).toBeGreaterThanOrEqual(4);
    expect(element.querySelector('[data-demo="state-graph"] sq-state-machine-graph')).not.toBeNull();
  });

  it('the pages list links to the final routes', () => {
    const hrefs = Array.from(element.querySelectorAll<HTMLAnchorElement>('#pages a')).map((link) =>
      link.getAttribute('href'),
    );

    expect(hrefs).toEqual([
      '/objects',
      '/objects/Task/new',
      '/objects/Task',
      '/ontology',
      '/ontology/Task',
      '/ontology/raw',
      '/ontology/raw?view=code',
      '/automation',
      '/automation/Project',
      '/automation/Project?view=rules',
    ]);
  });

  it('no link or text contains the forbidden word', () => {
    for (const link of Array.from(element.querySelectorAll('a'))) {
      expect(link.getAttribute('href') ?? '').not.toContain(FORBIDDEN_WORD);
    }
    expect(element.textContent ?? '').not.toContain(FORBIDDEN_WORD);
  });

  it('a confirm button opens the confirm dialog', () => {
    const open = Array.from(element.querySelectorAll<HTMLButtonElement>('button')).find((button) =>
      button.textContent?.includes('Open a confirm dialog'),
    )!;

    open.click();
    fixture.detectChanges();

    expect(document.querySelector('sq-confirm-dialog')).not.toBeNull();
  });
});
