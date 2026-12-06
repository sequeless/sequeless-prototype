/**
 * PROTOTYPE, throwaway. The living reference for the Sequeless design system: brand, colour, type, space,
 * shape and the plain-HTML primitives, all read from the tokens in projects/ui-kit/src/styles.
 */
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';

import { SqLogoMark } from './logo-mark';
import { SqThemeService } from './theme.service';

// Roles first: these are what components read, and what a theme changes. The hues under them are the raw
// material; which role a hue fills depends on the theme, so the hue rows do not name one.
const COLOURS: readonly { group: string; use: string; tokens: readonly string[] }[] = [
  { group: 'Brand (role)', use: 'Actions, selection, links, focus. 700 and 600 are safe for text; 200 to 50 are fills', tokens: ['brand-700', 'brand-600', 'brand-200', 'brand-100', 'brand-50'] },
  { group: 'Accent (role)', use: 'Things that run by themselves: automation. Also carries success', tokens: ['accent-700', 'accent-600', 'accent-100'] },
  { group: 'Status (roles)', use: 'Success, attention and unsaved changes, errors and destructive actions; each with its container', tokens: ['success', 'success-container', 'warning', 'warning-container', 'danger', 'danger-container'] },
  { group: 'Iris', use: 'Hue. Fills the brand role unless the theme says otherwise', tokens: ['iris-700', 'iris-600', 'iris-200', 'iris-100', 'iris-50'] },
  { group: 'Mint', use: 'Hue. Fills the accent role unless the theme says otherwise', tokens: ['mint-700', 'mint-600', 'mint-100'] },
  { group: 'Amber', use: 'Hue. Fills the warning role unless the theme says otherwise', tokens: ['amber-700', 'amber-500', 'amber-100'] },
  { group: 'Rose', use: 'Hue. Fills the danger role unless the theme says otherwise', tokens: ['rose-700', 'rose-100'] },
  { group: 'Ink', use: 'Text and icons', tokens: ['ink-900', 'ink-700', 'ink-500', 'ink-300'] },
  { group: 'Paper', use: 'Surfaces and lines; warm, never pure grey', tokens: ['paper-0', 'paper-50', 'paper-100', 'paper-200', 'paper-300', 'line'] },
];

const NEW_THEME = `{
  key: 'plum',
  label: 'Plum',
  swatch: '#7a2a7e',
  note: 'Brand in plum.',
  tokens: {
    '--sq-brand-700': '#5f1f63',
    '--sq-brand-600': '#7a2a7e',
    '--sq-brand-200': '#e3bfe5',
    '--sq-brand-100': '#f3e1f4',
    '--sq-brand-50': '#faf2fa',
    '--sq-brand-mark': '#7a2a7e',
  },
},`;

@Component({
  selector: 'sq-design-system-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatChipsModule, SqLogoMark],
  template: `
    <header class="hero">
      <sq-logo-mark />
      <div>
        <h1>sequeless</h1>
        <p>Business objects from your ontology. The mark is a triple: three linked nodes, subject to predicate to object, drawn as an S.</p>
      </div>
    </header>

    <section>
      <h2>Principles</h2>
      <ol class="principles">
        <li><b>Say it in plain words first.</b> Every setting explains what it does for the people using the objects; the Turtle comes second.</li>
        <li><b>Show the consequence.</b> A control states what will change before it is changed, and what is not saved yet.</li>
        <li><b>One colour, one meaning.</b> The brand colour is an action, the accent colour runs by itself, the attention colour wants a look, the danger colour is an error. A theme may change which hue each one is, never share one hue between two.</li>
        <li><b>Phone first.</b> One column and thumb-sized targets by default; side panels and wide tables are added from 901px.</li>
        <li><b>Dense, not cramped.</b> 4px grid, 13–14px text, tables over cards when comparing.</li>
      </ol>
    </section>

    <section>
      <h2>Themes</h2>
      <p class="lede">A theme is a list of token overrides. The current one is <b>{{ theming.theme().label }}</b>; everything on this page follows it.</p>
      <div class="themes">
        @for (t of theming.themes; track t.key) {
          <button type="button" class="theme" [class.on]="t.key === theming.theme().key" [attr.aria-pressed]="t.key === theming.theme().key" (click)="theming.select(t.key)">
            <i [style.background]="t.swatch"></i>
            <b>{{ t.label }}</b>
            <span>{{ t.note }}</span>
            <small>{{ count(t.tokens) }}</small>
          </button>
        }
      </div>
      <h3>Adding a theme</h3>
      <p class="lede">
        Add one entry to <code>THEMES</code> in <code>projects/ui-kit/src/lib/design-system/themes.ts</code>. Nothing else: the picker in the
        menu, this list and the service that applies a theme all read it. Token names are typed, so a typo does not compile.
      </p>
      <pre>{{ newTheme }}</pre>
      <ul class="rules">
        <li>Text in <code>--sq-brand-700</code> and <code>--sq-brand-600</code> on paper and on <code>--sq-brand-100</code>, and white on <code>--sq-brand-600</code>, reach 4.5:1.</li>
        <li>If the brand takes the hue of the accent, warning or danger role, move that role to another hue in the same entry.</li>
        <li>The mark stays legible: set <code>--sq-brand-mark</code>, and <code>-ink</code> and <code>-dot</code> if white does not read on it.</li>
      </ul>
    </section>

    <section>
      <h2>Colour</h2>
      @for (c of colours; track c.group) {
        <div class="ramp">
          <div class="meta"><b>{{ c.group }}</b><span>{{ c.use }}</span></div>
          @for (t of c.tokens; track t) {
            <div class="swatch"><i [style.background]="'var(--sq-' + t + ')'"></i><code>--sq-{{ t }}</code></div>
          }
        </div>
      }
    </section>

    <section>
      <h2>Type</h2>
      <div class="type">
        <p style="font: 700 var(--sq-text-2xl)/1.1 var(--sq-font-brand)">Space Grotesk 30 — page titles</p>
        <p style="font: 600 var(--sq-text-xl)/1.2 var(--sq-font-brand)">Space Grotesk 22 — section headings</p>
        <p style="font: 600 var(--sq-text-lg)/1.3 var(--sq-font-brand)">Space Grotesk 17 — card and panel headings</p>
        <p style="font: 400 var(--sq-text-md)/1.5 var(--sq-font-body)">Inter 14 — body text, form values and table cells.</p>
        <p style="font: 400 var(--sq-text-sm)/1.5 var(--sq-font-body); color: var(--sq-ink-500)">Inter 13 — hints and secondary text, in Ink 500.</p>
        <p style="font: 600 var(--sq-text-xs)/1.5 var(--sq-font-body); letter-spacing: 0.06em; text-transform: uppercase; color: var(--sq-ink-500)">Inter 11 caps — column and group labels</p>
        <p style="font: 400 var(--sq-text-sm)/1.5 var(--sq-font-mono)">JetBrains Mono 13 — ex:Task sq:label "Task" · self.openTaskCount == 0 · filter[status][in]</p>
      </div>
    </section>

    <section class="two">
      <div>
        <h2>Space and shape</h2>
        <div class="scale">
          @for (s of [4, 8, 12, 16, 24, 32]; track s) {
            <span><i [style.width.px]="s" [style.height.px]="s"></i>{{ s }}</span>
          }
        </div>
        <div class="scale">
          <span><i class="r" style="border-radius: var(--sq-radius-sm)"></i>sm 6 · controls</span>
          <span><i class="r" style="border-radius: var(--sq-radius-md)"></i>md 10 · cards</span>
          <span><i class="r" style="border-radius: var(--sq-radius-lg)"></i>lg 16 · dialogs</span>
          <span><i class="r" style="border-radius: var(--sq-radius-pill)"></i>pill · chips</span>
        </div>
      </div>
      <div>
        <h2>Status</h2>
        <p class="status ok">✓ Valid Turtle · 265 triples</p>
        <p class="status warn">You have changes that are not imported yet.</p>
        <p class="status bad">✗ Unknown property 'state'</p>
        <p class="status info">Automatic rules run only when the server has an automation adapter.</p>
      </div>
    </section>

    <section>
      <h2>Controls</h2>
      <div class="row">
        <button mat-flat-button>Review &amp; import</button>
        <button mat-stroked-button>New</button>
        <button mat-button>Undo</button>
        <button type="submit">Add action</button>
        <button type="button">Load more</button>
        <button type="button" disabled>Disabled</button>
      </div>
      <div class="row">
        <input placeholder="Text input" />
        <select><option>Select</option></select>
        <input type="date" />
        <label><input type="checkbox" checked /> Checkbox</label>
        <label><input type="radio" checked /> Radio</label>
        <mat-chip-set><mat-chip>Status is open</mat-chip><mat-chip>Priority ≥ 3</mat-chip></mat-chip-set>
      </div>
      <pre>ex:dueDate a owl:DatatypeProperty ;
    sq:label "Due date" ;
    sq:facet true .</pre>
    </section>
  `,
  styles: `
    :host { display: block; max-width: 1040px; }
    .hero { display: flex; gap: var(--sq-space-6); align-items: center; padding: var(--sq-space-8); border-radius: var(--sq-radius-lg); background: linear-gradient(120deg, var(--sq-brand-100), var(--sq-accent-100)); margin-bottom: var(--sq-space-8); }
    .hero sq-logo-mark { width: 96px; height: 96px; flex: none; filter: drop-shadow(var(--sq-shadow-2)); }
    .hero h1 { font: 700 44px/1 var(--sq-font-brand); letter-spacing: -0.04em; margin: 0 0 var(--sq-space-2); }
    .hero p { margin: 0; max-width: 520px; color: var(--sq-ink-700); }
    section { margin-bottom: var(--sq-space-8); }
    .lede { margin: 0 0 var(--sq-space-3); color: var(--sq-ink-700); max-width: 720px; }
    .lede code, .rules code { font-size: var(--sq-text-xs); color: var(--sq-ink-700); }
    .themes { display: grid; grid-template-columns: 1fr; gap: var(--sq-space-2); margin-bottom: var(--sq-space-6); }
    .themes .theme { display: grid; grid-template-columns: 20px 1fr; gap: 2px var(--sq-space-2); align-items: center; text-align: left; padding: var(--sq-space-3); border-radius: var(--sq-radius-md); border-color: var(--sq-line); }
    .themes .theme.on { border-color: var(--sq-brand-600); box-shadow: var(--sq-focus-ring); }
    .themes i { width: 16px; height: 16px; border-radius: 50%; }
    .themes span, .themes small { grid-column: 2; font-weight: 400; font-size: var(--sq-text-xs); color: var(--sq-ink-500); }
    .rules { margin: var(--sq-space-3) 0 0; padding-left: 18px; color: var(--sq-ink-700); font-size: var(--sq-text-sm); display: grid; gap: var(--sq-space-1); }
    @media (min-width: 901px) {
      .themes { grid-template-columns: repeat(5, minmax(0, 1fr)); }
      .themes .theme { align-content: start; }
    }
    .principles { display: grid; grid-template-columns: 1fr 1fr; gap: var(--sq-space-3) var(--sq-space-6); padding-left: 18px; color: var(--sq-ink-700); }
    .principles b { display: block; color: var(--sq-ink-900); }
    .ramp { display: flex; gap: var(--sq-space-2); align-items: stretch; margin-bottom: var(--sq-space-3); }
    .meta { width: 220px; flex: none; display: flex; flex-direction: column; }
    .meta span { font-size: var(--sq-text-xs); color: var(--sq-ink-500); }
    .swatch { display: flex; flex-direction: column; gap: 4px; width: 118px; }
    .swatch i { display: block; height: 44px; border-radius: var(--sq-radius-sm); border: 1px solid var(--sq-line); }
    code { font-size: 10px; color: var(--sq-ink-500); }
    .type p { margin: 0 0 var(--sq-space-2); }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: var(--sq-space-8); }
    .scale { display: flex; gap: var(--sq-space-4); align-items: flex-end; margin-bottom: var(--sq-space-4); font-size: var(--sq-text-xs); color: var(--sq-ink-500); }
    .scale span { display: flex; flex-direction: column; align-items: center; gap: 4px; }
    .scale i { display: block; background: var(--sq-brand-200); }
    .scale i.r { width: 64px; height: 40px; background: var(--sq-paper-0); border: 1.5px solid var(--sq-brand-600); }
    .status { margin: 0 0 var(--sq-space-2); padding: var(--sq-space-2) var(--sq-space-3); border-radius: var(--sq-radius-md); font-size: var(--sq-text-sm); }
    .ok { background: var(--sq-success-container); color: var(--sq-success); }
    .warn { background: var(--sq-warning-container); color: var(--sq-warning); }
    .bad { background: var(--sq-danger-container); color: var(--sq-danger); }
    .info { background: var(--sq-brand-100); color: var(--sq-brand-700); }
    .row { display: flex; flex-wrap: wrap; gap: var(--sq-space-3); align-items: center; margin-bottom: var(--sq-space-4); }
    .row input:not([type='checkbox']):not([type='radio']), .row select { padding: 6px 8px; }
    @media (max-width: 900px) {
      .hero { flex-direction: column; align-items: flex-start; padding: var(--sq-space-4); }
      .hero h1 { font-size: 34px; }
      .principles, .two { grid-template-columns: 1fr; }
      .ramp { flex-wrap: wrap; }
      .meta { width: 100%; }
      .swatch { width: calc(33% - 6px); }
      .scale { flex-wrap: wrap; }
      pre { overflow-x: auto; }
    }
    pre { background: var(--sq-code-bg); color: var(--sq-code-fg); padding: var(--sq-space-4); border-radius: var(--sq-radius-md); font-size: var(--sq-text-sm); margin: 0; }
  `,
})
export class SqDesignSystemPage {
  protected readonly theming = inject(SqThemeService);
  protected readonly colours = COLOURS;
  protected readonly newTheme = NEW_THEME;

  protected count(tokens: object): string {
    const n = Object.keys(tokens).length;
    return n === 0 ? 'no overrides' : `${n} tokens overridden`;
  }
}
