/**
 * PROTOTYPE, throwaway. The living reference for the Sequeless design system: brand, colour, type, space,
 * shape, the shared components rendered live in their variations, and the plain-HTML primitives, all read
 * from the tokens in projects/ui-kit/src/styles and following the theme picker on this page.
 */
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import type { OntologyIssue } from '@sequeless/core-api';
import { RouterLink } from '@angular/router';

import { SqChangeCardFrame } from '../components/change-card-frame';
import { openConfirm, SqDialog } from '../components/dialog';
import { SqField } from '../components/field';
import { SqDurationField } from '../duration-field/duration-field';
import { SqProblemBanner } from '../problem-banner/problem-banner';
import { SqNotice } from '../components/notice';
import { SqPageHeader } from '../components/page-header';
import type { PrototypeCrumb } from '../prototype-switcher/prototype-crumbs';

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

/** The chosen variant of each prototype route: where the components are in use. */
const PAGES: readonly { name: string; link: string; query: Record<string, string>; shows: string }[] = [
  { name: 'Objects', link: '/objects', query: {}, shows: 'Page header, cards, stats, badges, buttons.' },
  { name: 'New object', link: '/objects/Task/new', query: {}, shows: 'The form: every field type from the type\'s own definition, groups, the actions bar, the validation summary when the server refuses it.' },
  { name: 'Results', link: '/objects/Task', query: {}, shows: 'Page header with an action, menus, segmented control, pills, table, cards, joined tags, notices, pager. Open a row for the object page: badge beside the title, key and value rows, link chips, related cards, disclosure, a destructive button.' },
  { name: 'Ontology', link: '/ontology', query: {}, shows: 'Change card, cards in a hierarchy, stats.' },
  { name: 'Type editor', link: '/ontology/Task', query: {}, shows: 'Change card, form fields, checkboxes, icon buttons, card preview.' },
  { name: 'All statements', link: '/ontology/raw', query: {}, shows: 'Segmented control between the two editors, folding notice, lists, fields, code, empty state.' },
  { name: 'Edit as Turtle', link: '/ontology/raw', query: { variant: 'A' }, shows: 'The same header, switch and change card around the code editor.' },
  { name: 'Automation', link: '/automation', query: {}, shows: 'Cards, stats, badges, the demo tag.' },
  { name: 'Rules editor', link: '/automation/Project', query: {}, shows: 'Info and mock notices, change card, table, tabs in the inspector, boxed choices, the phone sheet.' },
  { name: 'Read all rules', link: '/automation/Task', query: { variant: 'A' }, shows: 'The same header and switch; every rule as a card; demo data tagged.' },
];

@Component({
  selector: 'sq-design-system-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatChipsModule, ReactiveFormsModule, RouterLink, SqLogoMark, SqChangeCardFrame, SqNotice, SqPageHeader, SqField, SqDialog, SqDurationField, SqProblemBanner],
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

    <section id="components">
      <h2>Components</h2>
      <p class="lede">
        One implementation of each thing the pages draw more than once. Where there is behaviour or structure it is a component
        (<code>projects/ui-kit/src/lib/components</code>); where it is only a look it is a class
        (<code>projects/ui-kit/src/styles/_sq-components.scss</code>). They read role tokens only, so they follow the theme chosen above.
      </p>

      <article class="demo">
        <header><h3>Page header</h3><code>&lt;sq-page-header title lead [crumbs]&gt;</code><p>The top of every page: breadcrumb, title, an optional sentence, actions on the right (<code>sqActions</code>), a badge beside the title (<code>sqTitleExtra</code>).</p></header>
        <div class="stage">
          <sq-page-header title="Draft invoice template" lead="An optional sentence on what the page is for." [crumbs]="crumbs">
            <span sqTitleExtra class="sq-badge state">In progress</span>
            <button sqActions type="button" class="sq-btn primary">Edit</button>
          </sq-page-header>
        </div>
      </article>

      <article class="demo">
        <header><h3>Change card</h3><code>&lt;sq-change-card /&gt;</code><p>On every page that edits the ontology: whether there are changes, Undo, Redo and "Review &amp; import". The real one is in <code>&#64;sequeless/ontology</code> and holds the import bar; this is its frame, <code>&lt;sq-change-card-frame [dirty]&gt;</code>, with stand-in buttons.</p></header>
        <div class="stage">
          <sq-change-card-frame>
            <button mat-button disabled>Undo</button><button mat-button disabled>Redo</button><button mat-flat-button disabled>Review &amp; import</button>
          </sq-change-card-frame>
          <sq-change-card-frame [dirty]="true">
            <button mat-button>Undo</button><button mat-button disabled>Redo</button><button mat-flat-button>Review &amp; import</button>
          </sq-change-card-frame>
        </div>
      </article>

      <article class="demo">
        <header><h3>Notice</h3><code>&lt;sq-notice kind="info | attention | mock | success | error" title summary tag&gt;</code><p>A short message set apart from the content. Info is paper and ink, never the brand colour. Mock is dashed and tagged, wherever data is made up or put together in the browser. With <code>summary</code>, the rest folds behind "more" on a phone.</p></header>
        <div class="stage">
          <sq-notice kind="info" summary="Automatic rules run only when the server has an automation adapter.">The rest of a long notice: shown on a wide screen, behind "more" on a phone.</sq-notice>
          <sq-notice kind="attention" title="Grouped over 20 of 48.">The groups and their counts leave out the rest.</sq-notice>
          <sq-notice kind="mock" summary="Run history and waiting timers are made up: the API has no endpoint for them."></sq-notice>
          <sq-notice kind="mock" tag="joined">Related values are put together in the browser.</sq-notice>
          <sq-notice kind="success" title="Valid Turtle.">265 triples.</sq-notice>
          <sq-notice kind="error" title="Not imported.">Unknown property 'state'.<button sqNoticeActions type="button" class="sq-btn">Undo</button></sq-notice>
        </div>
      </article>

      <article class="demo">
        <header><h3>Buttons</h3><code>.sq-btn</code> <code>.primary</code> <code>.quiet</code> <code>.danger</code> <code>.icon</code> <code>.sm</code> <code>.block</code><p>One look per role, on a button or a link. Secondary is the default; one primary per group; quiet for the least important; danger for what cannot be undone. Material buttons have the same shape and height: flat is primary, stroked is secondary, plain is quiet.</p></header>
        <div class="stage">
          <div class="sq-actions">
            <button type="button" class="sq-btn primary">Review &amp; import</button>
            <a class="sq-btn primary" routerLink="/objects">Browse</a>
            <button type="button" class="sq-btn">Edit</button>
            <button type="button" class="sq-btn">Add action</button>
            <a class="sq-btn" routerLink="/automation">Open rules</a>
            <button type="button" class="sq-btn quiet">Undo</button>
            <button type="button" class="sq-btn danger">Delete</button>
            <button type="button" class="sq-btn quiet danger">Remove</button>
            <button type="button" class="sq-btn icon" aria-label="Move up">↑</button>
            <button type="button" class="sq-btn quiet sm">clear all</button>
            <button type="button" class="sq-btn" disabled>Disabled</button>
          </div>
          <div class="sq-actions">
            <button mat-flat-button>Material flat</button>
            <button mat-stroked-button>Material stroked</button>
            <button mat-button>Material plain</button>
            <button mat-flat-button disabled>Disabled</button>
          </div>
          <div><button type="button" class="sq-back">‹ Back to the list</button> <code>.sq-back</code>, the way out of a phone sheet or detail view; in a bar it sits in <code>.sq-sheet-head</code>.</div>
        </div>
      </article>

      <article class="demo">
        <header><h3>Badges and tags</h3><code>.sq-badge</code> <code>.state</code> <code>.brand</code> <code>.attention</code> <code>.danger</code> <code>.outline</code> <code>.mock</code><p>A word or a count beside something. Grey unless the word is a status. Dashed means it is not what the server said: mock, demo, joined.</p></header>
        <div class="stage">
          <div class="sq-actions">
            <span class="sq-badge">abstract</span>
            <span class="sq-badge">12</span>
            <span class="sq-badge state">In progress</span>
            <span class="sq-badge brand">selected</span>
            <span class="sq-badge attention">not imported</span>
            <span class="sq-badge danger">failed</span>
            <span class="sq-badge outline">open <b>20</b></span>
            <span class="sq-badge mock">mock</span>
            <span class="sq-badge mock">demo rules</span>
            <span class="sq-badge mock">joined</span>
          </div>
        </div>
      </article>

      <article class="demo">
        <header><h3>Headings and text</h3><code>.sq-h1</code> <code>.sq-h2</code> <code>.sq-h3</code> <code>.sq-label</code> <code>.sq-hint</code> <code>.sq-link</code><p>One size per level: page title, section, card or panel. One treatment for secondary text.</p></header>
        <div class="stage">
          <p class="sq-h1">Page title</p>
          <h2 class="sq-h2">Section heading <small>with a note</small></h2>
          <h3 class="sq-h3">Card or panel heading</h3>
          <p class="sq-label">Group or column label</p>
          <p class="sq-hint">Secondary text: hints, notes under a control, footnotes. <b>A word that matters</b> is in ink.</p>
          <a class="sq-link" routerLink="/ontology/raw">See all statements ›</a>
        </div>
      </article>

      <article class="demo">
        <header><h3>Card, stats, key and value</h3><code>.sq-card</code> <code>.quiet</code> <code>.sq-stats</code> <code>.sq-kv</code> <code>.sq-kv.rows</code><p>One card padding and radius. Stats are a label over a number. Key and value two to a row on a card; one to a row with hairlines on an object's own page.</p></header>
        <div class="stage grid">
          <div class="sq-card">
            <h3 class="sq-h3">Project <span class="sq-badge accent">state machine</span></h3>
            <dl class="sq-stats"><div><dt>States</dt><dd>4</dd></div><div><dt>Transitions</dt><dd>7</dd></div><div><dt>Fields</dt><dd>9 <small>5 own, 4 inherited</small></dd></div></dl>
          </div>
          <div class="sq-card">
            <h3 class="sq-h3">Draft invoice template</h3>
            <dl class="sq-kv"><div><dt>Status</dt><dd>open</dd></div><div><dt>Priority</dt><dd>1</dd></div><div><dt>Assigned to</dt><dd>Ada Okafor</dd></div><div><dt>Due date</dt><dd>2027-01-01</dd></div></dl>
          </div>
          <div class="sq-card">
            <h3 class="sq-h3">Details</h3>
            <dl class="sq-kv rows"><div><dt>Status</dt><dd>open</dd></div><div><dt>Assigned to</dt><dd><span class="sq-chips"><a class="sq-chip" routerLink="/objects">Ada Okafor<i aria-hidden="true">›</i></a><span class="sq-chip quiet">no longer exists</span></span></dd></div></dl>
          </div>
          <div class="sq-card quiet"><h3 class="sq-h3">Quiet card</h3><p class="sq-hint">For what is there but has nothing in it yet.</p></div>
        </div>
        <p class="also"><code>.sq-chip</code> in <code>.sq-chips</code>: a value that is another object; tap to open it.</p>
      </article>

      <article class="demo">
        <header><h3>Pills, tabs, segmented control</h3><code>.sq-pills &gt; .sq-pill</code> <code>.sq-tabs &gt; button</code> <code>.sq-seg &gt; button</code><p><b>Pills</b> are quick filters over a list, and scroll sideways. <b>Tabs</b> are the sections of one thing. A <b>segmented control</b> switches between views of the same content. The current one has <code>.on</code>.</p></header>
        <div class="stage">
          <nav class="sq-pills" aria-label="Quick filter">
            @for (p of ['All', 'Open', 'In progress', 'Blocked', 'Done']; track p) {
              <button type="button" class="sq-pill" [class.on]="pill() === p" (click)="pill.set(p)">{{ p }} @if (p !== 'All') { <small class="sq-badge">{{ p.length }}</small> }</button>
            }
          </nav>
          <nav class="sq-tabs">
            @for (t of ['Trigger', 'Condition', 'Actions', 'Try it', 'Runs']; track t) {
              <button type="button" [class.on]="tab() === t" (click)="tab.set(t)">{{ t }}</button>
            }
          </nav>
          <div class="sq-actions">
            <div class="sq-seg" role="group" aria-label="View">
              @for (v of ['Statements', 'Edit as Turtle']; track v) {
                <button type="button" [class.on]="seg() === v" (click)="seg.set(v)">{{ v }}</button>
              }
            </div>
            <div class="sq-seg" role="group" aria-label="Layout">
              <button type="button" class="on" aria-label="Table view">☰</button><button type="button" aria-label="Card view">▦</button>
            </div>
          </div>
        </div>
      </article>

      <article class="demo">
        <header><h3>Menu and popover</h3><code>&lt;details class="sq-menu"&gt;&lt;summary&gt;…&lt;/summary&gt;&lt;div class="sq-pop"&gt;</code><p>A button that opens a small panel of choices under it.</p></header>
        <div class="stage tall">
          <details class="sq-menu">
            <summary>Sort</summary>
            <div class="sq-pop">
              <label><input type="radio" name="sq-ds-sort" checked /> Relevance</label>
              <label><input type="radio" name="sq-ds-sort" /> Due date</label>
              <label><input type="checkbox" checked /> Show priority</label>
            </div>
          </details>
        </div>
      </article>

      <article class="demo">
        <header><h3>Form field</h3><code>&lt;sq-field label note hint error required [group] [control]&gt;</code> <code>label.sq-field</code> <code>.sq-input</code><p>Every field on every form: the label, a <b>*</b> when a value is required, the control, the error in words, then a hint. Given the form control, the mark and the error follow it; the error shows once the field has been touched, or when the server sent one. The label is tied to the control by id, and the control carries <code>aria-invalid</code> and <code>aria-describedby</code>. By hand, <code>&lt;label class="sq-field"&gt;</code> round a single control has the same look.</p></header>
        <div class="stage grid">
          <sq-field label="Title" hint="Empty: the hint says what goes here."><input placeholder="A few words" /></sq-field>
          <sq-field label="Title" [required]="true"><input value="Draft invoice template" /></sq-field>
          <sq-field label="Title" [required]="true" error="A value is required."><input /></sq-field>
          <sq-field label="Title" hint="Disabled: read only, or worked out by the server."><input value="Draft invoice template" disabled /></sq-field>
        </div>
        <p class="also">The same four states for each kind of control:</p>
        <div class="stage grid">
          <sq-field label="Status" note="(select)"><select><option value="">Choose…</option><option>Open</option><option>Done</option></select></sq-field>
          <sq-field label="Status"><select><option>Open</option><option selected>Done</option></select></sq-field>
          <sq-field label="Status" error="A value is required."><select><option value="">Choose…</option></select></sq-field>
          <sq-field label="Status"><select disabled><option>Done</option></select></sq-field>

          <sq-field label="Due date" note="(date)"><input type="date" /></sq-field>
          <sq-field label="Due date"><input type="date" value="2026-12-18" /></sq-field>
          <sq-field label="Due date" error="A value is required."><input type="date" /></sq-field>
          <sq-field label="Due date"><input type="date" value="2026-12-18" disabled /></sq-field>

          <sq-field label="Starts" note="(date and time)" [group]="true"><span class="sq-field-row"><input type="date" aria-label="Starts, date" /><input type="time" step="1" aria-label="Starts, time" /></span></sq-field>
          <sq-field label="Starts" [group]="true"><span class="sq-field-row"><input type="date" value="2026-12-18" aria-label="Starts, date" /><input type="time" step="1" value="09:30:00" aria-label="Starts, time" /></span></sq-field>

          <sq-field label="Priority" note="(number)"><input type="number" inputmode="numeric" /></sq-field>
          <sq-field label="Priority"><input type="number" value="3" /></sq-field>
          <sq-field label="Priority" error="Enter a whole number."><input type="number" value="2.5" /></sq-field>
          <sq-field label="Priority"><input type="number" value="3" disabled /></sq-field>

          <sq-field label="Notes" note="(long text)"><textarea class="prose" rows="2"></textarea></sq-field>
          <sq-field label="Allowed only if" note="(JEXL)" hint="Code is set in the mono face."><textarea rows="2">self.openTaskCount == 0</textarea></sq-field>
        </div>
      </article>

      <article class="demo">
        <header><h3>Duration</h3><code>&lt;sq-duration-field&gt;</code> <code>.sq-duration</code><p>Days, hours, minutes and seconds as four number boxes under one label; the value is an ISO-8601 duration.</p></header>
        <div class="stage grid">
          <sq-field label="Remind after" [group]="true" hint="Empty."><sq-duration-field [value]="null" /></sq-field>
          <sq-field label="Remind after" [group]="true" hint="Filled: P2DT4H."><sq-duration-field value="P2DT4H" /></sq-field>
          <sq-field label="Remind after" [group]="true" error="A value is required."><sq-duration-field [value]="null" /></sq-field>
          <sq-field label="Remind after" [group]="true" hint="Disabled."><sq-duration-field [formControl]="offDuration" /></sq-field>
        </div>
      </article>

      <article class="demo">
        <header><h3>Checkbox and choice</h3><code>label.sq-check</code> <code>.sq-check.boxed</code><p>A yes or no value is a checkbox with its words, never a switch. A title may be followed by an explanation. Boxed when the choices are the main thing on the panel.</p></header>
        <div class="stage grid">
          <div>
            <label class="sq-check"><input type="checkbox" /><span><b>Billable</b></span></label>
            <label class="sq-check"><input type="checkbox" checked /><span><b>Billable</b></span></label>
            <label class="sq-check"><input type="checkbox" checked disabled /><span><b>Billable</b> Disabled.</span></label>
            <label class="sq-check"><input type="checkbox" checked /><span><b>Facet</b> Offered as a quick filter with counts beside the list.</span></label>
          </div>
          <div>
            <label class="sq-check boxed on"><input type="radio" name="sq-ds-kind" checked /><span><b>When a person does it</b> A button on the object.</span></label>
            <label class="sq-check boxed"><input type="radio" name="sq-ds-kind" /><span><b>When a timer runs out</b> By itself, after a time in the state.</span></label>
          </div>
        </div>
      </article>

      <article class="demo">
        <header><h3>Relationship picker</h3><code>&lt;sq-relationship-picker [property] [control]&gt;</code> <code>.sq-chip &gt; button</code><p>A field whose value is another object. What is chosen shows as chips; typing searches, and the matches list under the box. Each chip has its remove button; a single value that is required can only be replaced by choosing another. The label is tied to the search box, never wrapped round the chips.</p></header>
        <div class="stage grid">
          <div class="sq-field"><label class="sq-field-label" for="sq-ds-rel1">Assigned to</label><input id="sq-ds-rel1" type="search" placeholder="Search Person…" /><small>Empty. Type to search, then choose one.</small></div>
          <div>
            <div class="sq-field"><label class="sq-field-label" for="sq-ds-rel2">Watchers</label><span class="sq-chips"><span class="sq-chip">Ada Lovelace <button type="button" aria-label="Remove Ada Lovelace">×</button></span><span class="sq-chip">Grace Hopper <button type="button" aria-label="Remove Grace Hopper">×</button></span></span><input id="sq-ds-rel2" type="search" value="al" /><small>Filled, searching. You can choose several.</small></div>
            <ul class="sq-list picker"><li><button type="button">Alan Turing</button></li><li><button type="button">Alice Ball</button></li></ul>
          </div>
          <div class="sq-field invalid"><label class="sq-field-label" for="sq-ds-rel3">Belongs to project <i class="req" aria-hidden="true">*</i></label><input id="sq-ds-rel3" type="search" placeholder="Search Project…" aria-invalid="true" /><small class="err">A value is required.</small></div>
          <div class="sq-field"><label class="sq-field-label" for="sq-ds-rel4">Assigned to</label><span class="sq-chips"><span class="sq-chip">Ada Lovelace <button type="button" aria-label="Clear Ada Lovelace">×</button></span></span><input id="sq-ds-rel4" type="search" placeholder="Search Person…" /><small>One value, not required: it can be cleared.</small></div>
          <div class="sq-field"><label class="sq-field-label" for="sq-ds-rel5">Belongs to project</label><span class="sq-chips"><span class="sq-chip">Website relaunch</span></span><input id="sq-ds-rel5" type="search" placeholder="Search Project…" disabled /><small>Disabled.</small></div>
        </div>
      </article>

      <article class="demo">
        <header><h3>List of values</h3><code>.sq-multi &gt; .item</code><p>A field that holds several values (<code>&lt;sq-dynamic-field&gt;</code> draws it for a repeatable attribute): the label once with a count, a row per value with its remove button, then Add.</p></header>
        <div class="stage grid">
          <div class="sq-field" role="group" aria-label="Tags"><span class="sq-field-label">Tags <small>no values yet</small></span><div class="sq-multi"><button type="button" class="sq-btn">+ Add a value</button></div></div>
          <div class="sq-field" role="group" aria-label="Tags"><span class="sq-field-label">Tags <i class="req" aria-hidden="true">*</i> <small>2 values</small></span><div class="sq-multi"><div class="item"><input class="sq-input" value="billing" aria-label="Tags 1" /><button type="button" class="sq-btn icon" aria-label="Remove value 1">×</button></div><div class="item"><input class="sq-input" value="template" aria-label="Tags 2" /><button type="button" class="sq-btn icon" aria-label="Remove value 2">×</button></div><button type="button" class="sq-btn">+ Add a value</button></div></div>
        </div>
      </article>

      <article class="demo">
        <header><h3>Form, groups and the actions bar</h3><code>.sq-form</code> <code>fieldset.sq-form-group</code> <code>.sq-form-actions</code><p>Fields one under the other, 16px apart, no wider than 720px. A named group is a fieldset under a hairline. The form ends with its buttons: the primary one first, then the way out, and anything destructive last.</p></header>
        <div class="stage">
          <form class="sq-card" (submit)="$event.preventDefault()">
            <div class="sq-form">
              <sq-field label="Title" [required]="true"><input value="Draft invoice template" /></sq-field>
              <fieldset class="sq-form-group"><legend>Planning</legend>
                <sq-field label="Due date"><input type="date" value="2026-12-18" /></sq-field>
                <label class="sq-check"><input type="checkbox" checked /><span><b>Billable</b></span></label>
              </fieldset>
              <div class="sq-form-actions">
                <button type="button" class="sq-btn primary">Save</button>
                <button type="button" class="sq-btn">Cancel</button>
                <button type="button" class="sq-btn danger">Delete</button>
              </div>
            </div>
          </form>
        </div>
      </article>

      <article class="demo">
        <header><h3>Validation summary</h3><code>&lt;sq-problem-banner [problems]&gt;</code><p>Everything the server said was wrong, in one box above the form; each field that it names also shows its own error. The box takes the colour of the worst thing in it.</p></header>
        <div class="stage grid">
          <sq-problem-banner [problems]="sampleErrors" />
          <sq-problem-banner [problems]="sampleWarnings" />
        </div>
      </article>

      <article class="demo">
        <header><h3>Dialog and sheet</h3><code>&lt;sq-dialog title [closable] (dismiss)&gt;</code> <code>sqDialogActions</code> <code>openConfirm(dialog, data)</code><p>One frame for every dialog: title, content, buttons at the foot with the primary one first. On a wide screen it is a card in the middle of the page; on a phone it is a full sheet with a Back bar. A question with a yes or no answer is <code>openConfirm</code>, never the browser's own box.</p></header>
        <div class="stage grid">
          <div class="sq-card flush frame">
            <sq-dialog title="Add attribute">
              <div class="sq-form">
                <sq-field label="Name" [required]="true" hint="The name in the API and in Turtle."><input value="dueDate" /></sq-field>
                <sq-field label="Datatype"><select><option>DATE</option></select></sq-field>
              </div>
              <ng-container sqDialogActions>
                <button type="button" class="sq-btn primary">Add</button>
                <button type="button" class="sq-btn">Cancel</button>
              </ng-container>
            </sq-dialog>
          </div>
          <div>
            <button type="button" class="sq-btn" (click)="tryConfirm()">Open a confirm dialog</button>
            <button type="button" class="sq-btn danger" (click)="tryConfirm(true)">Open a destructive one</button>
            <p class="sq-hint">{{ answer() }}</p>
          </div>
        </div>
      </article>

      <article class="demo">
        <header><h3>Loading, empty, error</h3><code>p.sq-hint</code> <code>.sq-empty</code> <code>&lt;sq-problem-banner&gt;</code> <code>.sq-error</code><p>While a page loads it says so in a line of secondary text. Nothing to show is an empty state that says what would put something there. A failed request is the validation summary at the top of the page; one line that failed beside a control is <code>.sq-error</code>.</p></header>
        <div class="stage grid">
          <p class="sq-hint">Loading…</p>
          <p class="sq-empty"><strong>No types yet.</strong>Types are defined in the ontology; once one exists its objects are listed here.</p>
          <p class="sq-error" role="alert">Close is not available: 2 tasks are still open.</p>
        </div>
      </article>

      <article class="demo">
        <header><h3>Table and list</h3><code>.sq-table-wrap &gt; table.sq-table</code> <code>.pick</code> <code>ul.sq-list</code><p>A table to compare; <code>.pick</code> when a row can be chosen. A list of rows to tap when there is one thing to choose.</p></header>
        <div class="stage grid">
          <div class="sq-table-wrap">
            <table class="sq-table pick">
              <thead><tr><th>Transition</th><th>From → To</th><th>Runs when</th></tr></thead>
              <tbody>
                <tr class="on"><td><strong>Activate</strong></td><td>Draft → Active</td><td>a person does it</td></tr>
                <tr><td><strong>Hold</strong></td><td>Active → On Hold</td><td>a person does it</td></tr>
                <tr><td><strong>Close</strong></td><td>Active → Closed</td><td>after 30 days</td></tr>
              </tbody>
            </table>
          </div>
          <ul class="sq-list">
            <li><button type="button"><strong>Title</strong> <code class="sq-code bare">title</code><span>string · optional list · position 1</span></button></li>
            <li><button type="button"><strong>Due date</strong> <code class="sq-code bare">dueDate</code><span>date · optional, one value · position 4</span></button></li>
          </ul>
        </div>
      </article>

      <article class="demo">
        <header><h3>Empty state, pager, disclosure</h3><code>.sq-empty</code> <code>.sq-pager</code> <code>details.sq-card.sq-more</code><p>What to show when there is nothing; the foot of a paged list; a card that opens for what most visits do not need.</p></header>
        <div class="stage">
          <div class="sq-empty"><strong>Nothing chosen yet.</strong>Choose a type, field or state from the list to see what the schema says about it.</div>
          <footer class="sq-pager">
            <label>Rows per page <select aria-label="Rows per page"><option>20</option><option>50</option></select></label>
            <span>1–20 of 48</span>
            <span class="pages"><button type="button" class="sq-btn icon" disabled aria-label="Previous page">‹</button><button type="button" class="sq-btn icon" aria-label="Next page">›</button></span>
          </footer>
          <details class="sq-card sq-more"><summary>More <small>signals, refresh, delete</small></summary><p class="sq-hint">What was folded away.</p></details>
        </div>
      </article>

      <article class="demo">
        <header><h3>Code</h3><code>.sq-code</code> <code>.sq-code.bare</code> <code>pre.sq-pre</code><p>A name or term inside a sentence; a block of Turtle, a request or an expression.</p></header>
        <div class="stage">
          <p class="sq-hint">Datatype <code class="sq-code">INTEGER</code>, API name <code class="sq-code bare">priority</code>.</p>
          <pre class="sq-pre">ex:dueDate a owl:DatatypeProperty ;
    sq:label "Due date" ;
    sq:facet true .</pre>
        </div>
      </article>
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
        <h2>Status colours</h2>
        <p class="lede">Success, attention and danger each have a text colour and a container. In the app they appear through <code>&lt;sq-notice&gt;</code> and <code>.sq-badge</code>, above.</p>
        <div class="sq-actions"><span class="sq-badge state">success</span><span class="sq-badge attention">attention</span><span class="sq-badge danger">danger</span></div>
      </div>
    </section>

    <section>
      <h2>Plain HTML controls</h2>
      <p class="lede">What an unclassed button, input or select looks like inside the app, before a component class is added.</p>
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
    </section>

    <section id="pages">
      <h2>Pages</h2>
      <p class="lede">Where to see the components in use. These are the chosen variants; each is what its address shows with no <code>?variant=</code>.</p>
      <ul class="sq-list pages">
        @for (p of pages; track p.link) {
          <li><a [routerLink]="p.link" [queryParams]="p.query"><strong>{{ p.name }}</strong> <code class="sq-code bare">{{ p.link }}{{ p.query['variant'] ? '?variant=' + p.query['variant'] : '' }}</code><span>{{ p.shows }}</span></a></li>
        }
      </ul>
    </section>
  `,
  styles: `
    :host { display: block; max-width: 1040px; padding-bottom: 48px; }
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
      .stage.grid { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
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
    /* One component: its name, the selector or class, when to use it, then the live thing. */
    .demo { margin: 0 0 var(--sq-space-6); padding-top: var(--sq-space-4); border-top: 1px solid var(--sq-line); }
    .demo > header h3 { display: inline-block; margin: 0 var(--sq-space-2) var(--sq-space-1) 0; }
    .demo > header code, .also code { display: inline-block; margin-right: 4px; padding: 1px 4px; border-radius: 4px; background: var(--sq-paper-200); color: var(--sq-ink-700); font-size: var(--sq-text-xs); }
    .demo > header p, .also { margin: var(--sq-space-1) 0 var(--sq-space-3); max-width: 720px; font-size: var(--sq-text-sm); line-height: 1.5; color: var(--sq-ink-700); }
    .stage { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sq-space-3); padding: var(--sq-space-4); border: 1px dashed var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-50); }
    .stage > * { margin: 0; min-width: 0; }
    .stage.tall { min-height: 176px; align-content: start; }
    .stage .sq-check + .sq-check { margin-top: var(--sq-space-2); }
    .stage .picker { margin-top: 4px; }
    .stage .frame { overflow: hidden; }
    .stage .frame sq-dialog { height: auto; }
    .stage .sq-btn + .sq-btn { margin-left: var(--sq-space-2); }
    .stage .sq-btn + .sq-hint { margin-top: var(--sq-space-2); }
    .stage pre { font-size: 12px; }
    .also { margin-top: var(--sq-space-2); }
    .pages code { margin-left: auto; }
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
  protected readonly pages = PAGES;
  protected readonly crumbs: readonly PrototypeCrumb[] = [{ label: 'Objects', link: '/objects' }, { label: 'Task', link: '/objects/Task' }, { label: 'Draft invoice template' }];
  protected readonly pill = signal('All');
  protected readonly tab = signal('Trigger');
  protected readonly seg = signal('Statements');
  protected readonly offDuration = new FormControl<string | null>({ value: 'PT30M', disabled: true });
  protected readonly sampleErrors: readonly OntologyIssue[] = [
    { severity: 'error', subjectIri: 'dueDate', message: 'Due date must not be before the start date.' },
    { severity: 'error', subjectIri: null, message: 'Title needs a value.' },
  ];
  protected readonly sampleWarnings: readonly OntologyIssue[] = [
    { severity: 'warning', subjectIri: 'https://example.org/ns#Task', message: 'This type has no label; its name is shown instead.' },
  ];
  private readonly dialog = inject(MatDialog);
  protected readonly answer = signal('Nothing asked yet.');

  protected tryConfirm(danger = false): void {
    openConfirm(this.dialog, {
      title: danger ? 'Delete this Task?' : 'Import the changes?',
      message: danger ? 'It is removed for good, along with its links to other objects. This cannot be undone.' : 'Three statements are added and one is removed on the server.',
      confirm: danger ? 'Delete this Task' : 'Import',
      danger,
    }).subscribe((yes) => this.answer.set(yes ? 'Answered: go ahead.' : 'Answered: cancel.'));
  }

  protected count(tokens: object): string {
    const n = Object.keys(tokens).length;
    return n === 0 ? 'no overrides' : `${n} tokens overridden`;
  }
}
