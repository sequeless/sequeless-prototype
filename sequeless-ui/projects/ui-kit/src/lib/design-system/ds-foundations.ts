import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

import { DS_DEMO_STYLES } from './ds-demo-styles';

/** The colour roles first: what components read, and what a theme changes. Then the hues under them. */
export const COLOUR_GROUPS: readonly { group: string; use: string; tokens: readonly string[] }[] = [
  {
    group: 'Brand (role)',
    use: 'Actions, selection, links, focus. 700 and 600 are safe for text; 200 to 50 are fills.',
    tokens: ['brand-700', 'brand-600', 'brand-200', 'brand-100', 'brand-50'],
  },
  {
    group: 'Accent (role)',
    use: 'Things that run by themselves: automation. Also carries success.',
    tokens: ['accent-700', 'accent-600', 'accent-100'],
  },
  {
    group: 'Status (roles)',
    use: 'Success, attention and unsaved changes, errors and destructive actions; each with its container.',
    tokens: ['success', 'success-container', 'warning', 'warning-container', 'danger', 'danger-container'],
  },
  {
    group: 'Iris',
    use: 'Hue. Fills the brand role unless the theme says otherwise.',
    tokens: ['iris-700', 'iris-600', 'iris-200', 'iris-100', 'iris-50'],
  },
  {
    group: 'Mint',
    use: 'Hue. Fills the accent role unless the theme says otherwise.',
    tokens: ['mint-700', 'mint-600', 'mint-100'],
  },
  {
    group: 'Amber',
    use: 'Hue. Fills the warning role unless the theme says otherwise.',
    tokens: ['amber-700', 'amber-500', 'amber-100'],
  },
  {
    group: 'Rose',
    use: 'Hue. Fills the danger role unless the theme says otherwise.',
    tokens: ['rose-700', 'rose-100'],
  },
  { group: 'Ink', use: 'Text and icons.', tokens: ['ink-900', 'ink-700', 'ink-500', 'ink-300'] },
  {
    group: 'Paper',
    use: 'Surfaces and lines: warm, never pure grey.',
    tokens: ['paper-0', 'paper-50', 'paper-100', 'paper-200', 'paper-300', 'line'],
  },
];

@Component({
  selector: 'sq-ds-foundations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule],
  template: `
    <section class="ds-section">
      <h2 class="sq-h2">Colour</h2>
      @for (c of colours; track c.group) {
        <div class="ramp">
          <div class="meta">
            <b>{{ c.group }}</b>
            <span>{{ c.use }}</span>
          </div>
          @for (t of c.tokens; track t) {
            <div class="swatch">
              <i [style.background]="'var(--sq-' + t + ')'"></i>
              <code>--sq-{{ t }}</code>
            </div>
          }
        </div>
      }
    </section>

    <section class="ds-section">
      <h2 class="sq-h2">Type</h2>
      <div class="type">
        <p style="font: 700 var(--sq-text-2xl)/1.1 var(--sq-font-brand)">Space Grotesk 30: page titles</p>
        <p style="font: 600 var(--sq-text-xl)/1.2 var(--sq-font-brand)">Space Grotesk 22: section headings</p>
        <p style="font: 600 var(--sq-text-lg)/1.3 var(--sq-font-brand)">Space Grotesk 17: card and panel headings</p>
        <p style="font: 400 var(--sq-text-md)/1.5 var(--sq-font-body)">Inter 14: body text, form values and table cells.</p>
        <p style="font: 400 var(--sq-text-sm)/1.5 var(--sq-font-body); color: var(--sq-ink-500)">
          Inter 13: hints and secondary text, in Ink 500.
        </p>
        <p style="font: 600 var(--sq-text-xs)/1.5 var(--sq-font-body); letter-spacing: 0.06em; text-transform: uppercase; color: var(--sq-ink-500)">
          Inter 11 caps: column and group labels
        </p>
        <p style="font: 400 var(--sq-text-sm)/1.5 var(--sq-font-mono)">
          JetBrains Mono 13: ex:Task sq:label "Task" · self.openTaskCount == 0 · filter[status][in]
        </p>
      </div>
    </section>

    <section class="ds-section two">
      <div>
        <h2 class="sq-h2">Space and shape</h2>
        <div class="scale">
          @for (s of spaces; track s) {
            <span><i [style.width.px]="s" [style.height.px]="s"></i>{{ s }}</span>
          }
        </div>
        <div class="scale">
          <span><i class="r" style="border-radius: var(--sq-radius-sm)"></i>sm 6, controls</span>
          <span><i class="r" style="border-radius: var(--sq-radius-md)"></i>md 10, cards</span>
          <span><i class="r" style="border-radius: var(--sq-radius-lg)"></i>lg 16, dialogs</span>
          <span><i class="r" style="border-radius: var(--sq-radius-pill)"></i>pill, chips</span>
        </div>
      </div>
      <div>
        <h2 class="sq-h2">Status colours</h2>
        <p class="lede">
          Success, attention and danger each have a text colour and a container. In the app they appear through
          <code>&lt;sq-notice&gt;</code> and <code>.sq-badge</code>.
        </p>
        <div class="sq-actions">
          <span class="sq-badge state">success</span>
          <span class="sq-badge attention">attention</span>
          <span class="sq-badge danger">danger</span>
        </div>
      </div>
    </section>

    <section class="ds-section">
      <h2 class="sq-h2">Plain HTML controls</h2>
      <p class="lede">What an unclassed button, input or select looks like inside the app, before a component class is added.</p>
      <div class="row">
        <button mat-flat-button>Review and import</button>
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
      </div>
    </section>
  `,
  styles: [
    DS_DEMO_STYLES,
    `
    .ramp { display: flex; gap: var(--sq-space-2); align-items: stretch; margin-bottom: var(--sq-space-3); }
    .meta { width: 220px; flex: none; display: flex; flex-direction: column; }
    .meta span { font-size: var(--sq-text-xs); color: var(--sq-ink-500); }
    .swatch { display: flex; flex-direction: column; gap: 4px; width: 118px; }
    .swatch i { display: block; height: 44px; border-radius: var(--sq-radius-sm); border: 1px solid var(--sq-line); }
    code { font-size: 10px; color: var(--sq-ink-500); }
    .type p { margin: 0 0 var(--sq-space-2); }
    .two { display: grid; grid-template-columns: 1fr; gap: var(--sq-space-8); }
    .scale { display: flex; flex-wrap: wrap; gap: var(--sq-space-4); align-items: flex-end; margin-bottom: var(--sq-space-4); font-size: var(--sq-text-xs); color: var(--sq-ink-500); }
    .scale span { display: flex; flex-direction: column; align-items: center; gap: 4px; }
    .scale i { display: block; background: var(--sq-brand-200); }
    .scale i.r { width: 64px; height: 40px; background: var(--sq-paper-0); border: 1.5px solid var(--sq-brand-600); }
    .row { display: flex; flex-wrap: wrap; gap: var(--sq-space-3); align-items: center; margin-bottom: var(--sq-space-4); }
    .row input:not([type='checkbox']):not([type='radio']), .row select { padding: 6px 8px; }
    @media (min-width: 901px) {
      .two { grid-template-columns: 1fr 1fr; }
    }
    `,
  ],
})
export class DsFoundations {
  protected readonly colours = COLOUR_GROUPS;
  protected readonly spaces = [4, 8, 12, 16, 24, 32];
}
