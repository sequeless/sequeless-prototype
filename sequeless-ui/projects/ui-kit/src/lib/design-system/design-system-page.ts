/**
 * PROTOTYPE, throwaway. The living reference for the Sequeless design system: brand, colour, type, space,
 * shape and the plain-HTML primitives, all read from the tokens in projects/ui-kit/src/styles.
 */
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';

import { SqLogoMark } from './logo-mark';

const COLOURS: readonly { group: string; use: string; tokens: readonly string[] }[] = [
  { group: 'Brand (current theme)', use: 'What components read: actions, selection, links, focus. Iris or Amber fills this role', tokens: ['brand-700', 'brand-600', 'brand-200', 'brand-100', 'brand-50'] },
  { group: 'Iris', use: 'Default brand hue; attention in the Amber theme', tokens: ['iris-700', 'iris-600', 'iris-200', 'iris-100', 'iris-50'] },
  { group: 'Mint', use: 'Automation, success, things that run on their own', tokens: ['mint-700', 'mint-600', 'mint-100'] },
  { group: 'Amber', use: 'Attention and unsaved changes; the brand hue in the Amber theme', tokens: ['amber-700', 'amber-500', 'amber-100'] },
  { group: 'Rose', use: 'Errors and destructive actions only', tokens: ['rose-700', 'rose-100'] },
  { group: 'Ink', use: 'Text and icons', tokens: ['ink-900', 'ink-700', 'ink-500', 'ink-300'] },
  { group: 'Paper', use: 'Surfaces and lines; warm, never pure grey', tokens: ['paper-0', 'paper-50', 'paper-100', 'paper-200', 'paper-300', 'line'] },
];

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
        <li><b>One colour, one meaning.</b> The brand colour is an action, Mint runs by itself, the attention colour wants a look, Rose is an error.</li>
        <li><b>Phone first.</b> One column and thumb-sized targets by default; side panels and wide tables are added from 901px.</li>
        <li><b>Dense, not cramped.</b> 4px grid, 13–14px text, tables over cards when comparing.</li>
      </ol>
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
    .hero { display: flex; gap: var(--sq-space-6); align-items: center; padding: var(--sq-space-8); border-radius: var(--sq-radius-lg); background: linear-gradient(120deg, var(--sq-brand-100), var(--sq-mint-100)); margin-bottom: var(--sq-space-8); }
    .hero sq-logo-mark { width: 96px; height: 96px; flex: none; filter: drop-shadow(var(--sq-shadow-2)); }
    .hero h1 { font: 700 44px/1 var(--sq-font-brand); letter-spacing: -0.04em; margin: 0 0 var(--sq-space-2); }
    .hero p { margin: 0; max-width: 520px; color: var(--sq-ink-700); }
    section { margin-bottom: var(--sq-space-8); }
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
  protected readonly colours = COLOURS;
}
