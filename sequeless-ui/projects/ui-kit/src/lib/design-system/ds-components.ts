import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';

import { SqBreadcrumbs, type SqCrumb } from '../components/breadcrumbs';
import { SqChangeCardFrame } from '../components/change-card-frame';
import { SqLandingCard, SqLandingGrid } from '../components/landing';
import { SqLogoMark } from '../components/logo-mark';
import { SqNotice } from '../components/notice';
import { SqPageHeader } from '../components/page-header';
import { DS_DEMO_STYLES } from './ds-demo-styles';

const CRUMBS: readonly SqCrumb[] = [
  { label: 'Objects', link: '/objects' },
  { label: 'Task', link: '/objects/Task' },
  { label: 'Draft invoice template' },
];

@Component({
  selector: 'sq-ds-components',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    RouterLink,
    SqBreadcrumbs,
    SqChangeCardFrame,
    SqLandingCard,
    SqLandingGrid,
    SqLogoMark,
    SqNotice,
    SqPageHeader,
  ],
  template: `
    <section class="ds-section" id="components">
      <h2 class="sq-h2">Components</h2>
      <p class="lede">
        One implementation of each thing the pages draw more than once. Where there is behaviour or structure it is a
        component (<code>projects/ui-kit/src/lib/components</code>); where it is only a look it is a class
        (<code>projects/ui-kit/src/styles/_sq-components.scss</code>). Both read role tokens only, so they follow the
        theme chosen above.
      </p>

      <article class="demo">
        <header>
          <h3>Page header</h3>
          <code>&lt;sq-page-header title lead [crumbs]&gt;</code>
          <p>
            The top of every page: breadcrumb, title, an optional sentence, actions on the right (<code>sqActions</code>),
            a badge beside the title (<code>sqTitleExtra</code>).
          </p>
        </header>
        <div class="stage">
          <sq-page-header title="Draft invoice template" lead="An optional sentence on what the page is for." [crumbs]="crumbs">
            <span sqTitleExtra class="sq-badge state">In progress</span>
            <button sqActions type="button" class="sq-btn primary">Edit</button>
          </sq-page-header>
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Breadcrumbs</h3>
          <code>&lt;sq-breadcrumbs [crumbs]&gt;</code>
          <p>The way back up a page. The page header draws them; the last crumb is the page itself and has no link.</p>
        </header>
        <div class="stage">
          <sq-breadcrumbs [crumbs]="crumbs" />
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Change card frame</h3>
          <code>&lt;sq-change-card-frame [dirty]&gt;</code>
          <p>
            On every page that edits the ontology: whether there are changes, Undo, Redo and "Review and import". This is
            the frame, with stand-in buttons; the real card holds the import bar.
          </p>
        </header>
        <div class="stage">
          <sq-change-card-frame>
            <button mat-button disabled>Undo</button>
            <button mat-button disabled>Redo</button>
            <button mat-flat-button disabled>Review and import</button>
          </sq-change-card-frame>
          <sq-change-card-frame [dirty]="true">
            <button mat-button>Undo</button>
            <button mat-button disabled>Redo</button>
            <button mat-flat-button>Review and import</button>
          </sq-change-card-frame>
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Notice</h3>
          <code>&lt;sq-notice kind="info | attention | success | error" title summary&gt;</code>
          <p>
            A short message set apart from the content. Info is paper and ink, never the brand colour. With
            <code>summary</code>, the rest folds behind "more" on a phone.
          </p>
        </header>
        <div class="stage">
          <sq-notice kind="info" summary="Automatic rules run only when the server has an automation adapter.">
            The rest of a long notice: shown on a wide screen, behind "more" on a phone.
          </sq-notice>
          <sq-notice kind="attention" title="Grouped over 20 of 48.">
            The groups and their counts leave out the rest.
          </sq-notice>
          <sq-notice kind="success" title="Valid Turtle.">265 triples.</sq-notice>
          <sq-notice kind="error" title="Not imported.">
            Unknown property 'state'.
            <button sqNoticeActions type="button" class="sq-btn">Undo</button>
          </sq-notice>
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Buttons</h3>
          <code>.sq-btn</code> <code>.primary</code> <code>.quiet</code> <code>.danger</code> <code>.icon</code> <code>.sm</code>
          <p>
            One look per role, on a button or a link. Secondary is the default; one primary per group; quiet for the least
            important; danger for what cannot be undone. Material buttons have the same height: flat is primary, stroked is
            secondary, plain is quiet.
          </p>
        </header>
        <div class="stage">
          <div class="sq-actions">
            <button type="button" class="sq-btn primary">Review and import</button>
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
          <div><button type="button" class="sq-back">‹ Back to the list</button> <code>.sq-back</code>, the way out of a phone sheet or a detail view.</div>
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Badges</h3>
          <code>.sq-badge</code> <code>.state</code> <code>.brand</code> <code>.attention</code> <code>.danger</code> <code>.accent</code> <code>.outline</code>
          <p>A word or a count beside something. Grey unless the word is a status.</p>
        </header>
        <div class="stage">
          <div class="sq-actions">
            <span class="sq-badge">abstract</span>
            <span class="sq-badge">12</span>
            <span class="sq-badge state">In progress</span>
            <span class="sq-badge brand">selected</span>
            <span class="sq-badge attention">not imported</span>
            <span class="sq-badge danger">failed</span>
            <span class="sq-badge accent">runs by itself</span>
            <span class="sq-badge outline">open <b>20</b></span>
          </div>
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Headings and text</h3>
          <code>.sq-h1</code> <code>.sq-h2</code> <code>.sq-h3</code> <code>.sq-label</code> <code>.sq-hint</code> <code>.sq-link</code>
          <p>One size per level: page title, section, card or panel. One treatment for secondary text.</p>
        </header>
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
        <header>
          <h3>Card, stats, key and value</h3>
          <code>.sq-card</code> <code>.quiet</code> <code>.sq-stats</code> <code>.sq-kv</code> <code>.sq-kv.rows</code>
          <p>
            One card padding and radius. Stats are a label over a number. Key and value two to a row on a card; one to a row
            with hairlines on an object's own page.
          </p>
        </header>
        <div class="stage grid">
          <div class="sq-card">
            <h3 class="sq-h3">Project <span class="sq-badge accent">state machine</span></h3>
            <dl class="sq-stats">
              <div><dt>States</dt><dd>4</dd></div>
              <div><dt>Transitions</dt><dd>5</dd></div>
              <div><dt>Fields</dt><dd>9 <small>5 own, 4 inherited</small></dd></div>
            </dl>
          </div>
          <div class="sq-card">
            <h3 class="sq-h3">Draft invoice template</h3>
            <dl class="sq-kv">
              <div><dt>Status</dt><dd>open</dd></div>
              <div><dt>Priority</dt><dd>1</dd></div>
              <div><dt>Due date</dt><dd>2027-01-01</dd></div>
            </dl>
          </div>
          <div class="sq-card">
            <h3 class="sq-h3">Details</h3>
            <dl class="sq-kv rows">
              <div><dt>Status</dt><dd>open</dd></div>
              <div>
                <dt>Assigned to</dt>
                <dd>
                  <span class="sq-chips">
                    <a class="sq-chip" routerLink="/objects">Ada Lovelace<i aria-hidden="true">›</i></a>
                    <span class="sq-chip quiet">no longer exists</span>
                  </span>
                </dd>
              </div>
            </dl>
          </div>
          <div class="sq-card quiet"><h3 class="sq-h3">Quiet card</h3><p class="sq-hint">For what is there but has nothing in it yet.</p></div>
        </div>
        <p class="also"><code>.sq-chip</code> in <code>.sq-chips</code>: a value that is another object; tap to open it.</p>
      </article>

      <article class="demo">
        <header>
          <h3>Pills, tabs and segmented control</h3>
          <code>.sq-pills &gt; .sq-pill</code> <code>.sq-tabs &gt; button</code> <code>.sq-seg &gt; button</code>
          <p>
            <b>Pills</b> are quick filters over a list, and scroll sideways. <b>Tabs</b> are the sections of one thing. A
            <b>segmented control</b> switches between views of the same content. The current one has <code>.on</code>.
          </p>
        </header>
        <div class="stage">
          <nav class="sq-pills" aria-label="Quick filter">
            @for (p of pills; track p) {
              <button type="button" class="sq-pill" [class.on]="pill() === p" (click)="pill.set(p)">
                {{ p }}
                @if (p !== 'All') {
                  <small class="sq-badge">{{ p.length }}</small>
                }
              </button>
            }
          </nav>
          <nav class="sq-tabs">
            @for (t of tabs; track t) {
              <button type="button" [class.on]="tab() === t" (click)="tab.set(t)">{{ t }}</button>
            }
          </nav>
          <div class="sq-actions">
            <div class="sq-seg" role="group" aria-label="View">
              @for (v of views; track v) {
                <button type="button" [class.on]="view() === v" (click)="view.set(v)">{{ v }}</button>
              }
            </div>
          </div>
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Menu and popover</h3>
          <code>&lt;details class="sq-menu"&gt;</code> <code>.sq-pop</code>
          <p>A button that opens a small panel of choices under it.</p>
        </header>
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
        <header>
          <h3>Table and list</h3>
          <code>.sq-table-wrap &gt; table.sq-table</code> <code>.pick</code> <code>ul.sq-list</code>
          <p>A table to compare; <code>.pick</code> when a row can be chosen. A list of rows to tap when there is one thing to choose.</p>
        </header>
        <div class="stage grid">
          <div class="sq-table-wrap">
            <table class="sq-table pick">
              <thead><tr><th>Transition</th><th>From to</th><th>Runs when</th></tr></thead>
              <tbody>
                <tr class="on"><td><strong>Activate</strong></td><td>Draft to Active</td><td>a person does it</td></tr>
                <tr><td><strong>Hold</strong></td><td>Active to On hold</td><td>a person does it</td></tr>
                <tr><td><strong>Close</strong></td><td>Active to Closed</td><td>after 30 days</td></tr>
              </tbody>
            </table>
          </div>
          <ul class="sq-list">
            <li><button type="button"><strong>Title</strong> <code class="sq-code bare">title</code><span>string, optional, position 1</span></button></li>
            <li><button type="button"><strong>Due date</strong> <code class="sq-code bare">dueDate</code><span>date, optional, one value, position 4</span></button></li>
          </ul>
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Empty state, pager and disclosure</h3>
          <code>.sq-empty</code> <code>.sq-pager</code> <code>details.sq-card.sq-more</code>
          <p>What to show when there is nothing; the foot of a paged list; a card that opens for what most visits do not need.</p>
        </header>
        <div class="stage">
          <div class="sq-empty"><strong>Nothing chosen yet.</strong>Choose a type, field or state from the list to see what the schema says about it.</div>
          <footer class="sq-pager">
            <label>Rows per page <select aria-label="Rows per page"><option>20</option><option>50</option></select></label>
            <span>1 to 20 of 48</span>
            <span class="pages">
              <button type="button" class="sq-btn icon" disabled aria-label="Previous page">‹</button>
              <button type="button" class="sq-btn icon" aria-label="Next page">›</button>
            </span>
          </footer>
          <details class="sq-card sq-more">
            <summary>More <small>signals, refresh, delete</small></summary>
            <p class="sq-hint">What was folded away.</p>
          </details>
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Code</h3>
          <code>.sq-code</code> <code>.sq-code.bare</code> <code>pre.sq-pre</code>
          <p>A name or term inside a sentence; a block of Turtle, a request or an expression.</p>
        </header>
        <div class="stage">
          <p class="sq-hint">Datatype <code class="sq-code">INTEGER</code>, API name <code class="sq-code bare">priority</code>.</p>
          <pre class="sq-pre">ex:dueDate a owl:DatatypeProperty ;
    sq:label "Due date" ;
    sq:facet true .</pre>
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Landing grid and card</h3>
          <code>&lt;sq-landing-grid&gt;</code> <code>&lt;sq-landing-card title link&gt;</code> <code>[sqCardBadge]</code>
          <p>The overview of a section: one card per type or kind, each with a count and a link to its page.</p>
        </header>
        <div class="stage">
          <sq-landing-grid>
            <sq-landing-card title="Projects" link="/objects/Project">
              <span sqCardBadge class="sq-badge">12</span>
              <p class="sq-hint">Open and closed projects, with their tasks.</p>
            </sq-landing-card>
            <sq-landing-card title="Tasks" link="/objects/Task">
              <span sqCardBadge class="sq-badge">48</span>
              <p class="sq-hint">Work items, assigned to people.</p>
            </sq-landing-card>
          </sq-landing-grid>
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Logo mark</h3>
          <code>&lt;sq-logo-mark&gt;</code>
          <p>The mark in the top bar and on this page. It follows the brand tokens of the theme.</p>
        </header>
        <div class="stage">
          <div class="logo"><sq-logo-mark /></div>
        </div>
      </article>
    </section>
  `,
  styles: [
    DS_DEMO_STYLES,
    `
    .logo sq-logo-mark { display: inline-block; width: 64px; height: 64px; }
    .sq-pre { margin: 0; font-size: 12px; }
    `,
  ],
})
export class DsComponents {
  protected readonly crumbs = CRUMBS;
  protected readonly pills = ['All', 'Open', 'In progress', 'Blocked', 'Done'];
  protected readonly tabs = ['Trigger', 'Condition', 'Actions', 'Try it', 'Runs'];
  protected readonly views = ['Statements', 'Edit as Turtle'];
  protected readonly pill = signal('All');
  protected readonly tab = signal('Trigger');
  protected readonly view = signal('Statements');
}
