import { ChangeDetectionStrategy, Component } from '@angular/core';

import { SqLogoMark } from '../components/logo-mark';
import { DsComponents } from './ds-components';
import { DsFoundations } from './ds-foundations';
import { DsForms } from './ds-forms';
import { DsPages } from './ds-pages';
import { DsStateGraph } from './ds-state-graph';
import { DsThemes } from './ds-themes';

/**
 * The living reference for the design system: the themes, every shared component rendered live, the state graph,
 * the colour, type and space foundations, and the pages that use them. Each part is a section component of this folder;
 * only this page is exported.
 */
@Component({
  selector: 'sq-design-system-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DsComponents, DsFoundations, DsForms, DsPages, DsStateGraph, DsThemes, SqLogoMark],
  template: `
    <header class="hero">
      <sq-logo-mark />
      <div>
        <h1>sequeless</h1>
        <p>
          Business objects from your ontology. The mark is a triple: three linked nodes, subject to predicate to object,
          drawn as an S.
        </p>
      </div>
    </header>

    <section class="ds-section">
      <h2 class="sq-h2">Principles</h2>
      <ol class="principles">
        <li><b>Say it in plain words first.</b> Every setting explains what it does for the people using the objects.</li>
        <li><b>Show the consequence.</b> A control states what will change before it is changed, and what is not saved yet.</li>
        <li><b>One colour, one meaning.</b> The brand colour is an action, the accent runs by itself, and danger means an error.</li>
        <li><b>Phone first.</b> One column and thumb-sized targets by default; side panels and wide tables start from 901px.</li>
        <li><b>Dense, not cramped.</b> A 4px grid, 13 to 14px text, and tables over cards when comparing.</li>
      </ol>
    </section>

    <sq-ds-themes />
    <sq-ds-components />
    <sq-ds-forms />
    <sq-ds-state-graph />
    <sq-ds-foundations />
    <sq-ds-pages />
  `,
  styles: `
    :host { display: block; max-width: 1040px; padding-bottom: 48px; }
    .hero {
      display: flex; gap: var(--sq-space-6); align-items: center; padding: var(--sq-space-8);
      border-radius: var(--sq-radius-lg); background: linear-gradient(120deg, var(--sq-brand-100), var(--sq-accent-100));
      margin-bottom: var(--sq-space-8);
    }
    .hero sq-logo-mark { width: 96px; height: 96px; flex: none; filter: drop-shadow(var(--sq-shadow-2)); }
    .hero h1 { font: 700 44px/1 var(--sq-font-brand); letter-spacing: -0.04em; margin: 0 0 var(--sq-space-2); }
    .hero p { margin: 0; max-width: 520px; color: var(--sq-ink-700); }
    .ds-section { margin-bottom: var(--sq-space-8); }
    .principles { display: grid; grid-template-columns: 1fr; gap: var(--sq-space-3) var(--sq-space-6); padding-left: 18px; color: var(--sq-ink-700); }
    .principles b { display: block; color: var(--sq-ink-900); }
    @media (min-width: 901px) {
      .principles { grid-template-columns: 1fr 1fr; }
    }
    @media (max-width: 900px) {
      .hero { flex-direction: column; align-items: flex-start; padding: var(--sq-space-4); }
      .hero h1 { font-size: 34px; }
    }
  `,
})
export class SqDesignSystemPage {}
