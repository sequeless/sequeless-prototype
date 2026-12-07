import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { DS_DEMO_STYLES } from './ds-demo-styles';

/** Each page of the app, by its address, with the components it draws. */
const PAGES: readonly { name: string; link: string; query: Record<string, string>; shows: string }[] = [
  { name: 'Objects', link: '/objects', query: {}, shows: 'Landing cards with counts, the page header and badges.' },
  {
    name: 'New object',
    link: '/objects/Task/new',
    query: {},
    shows: 'The create form: fields of every datatype, groups, the actions bar and the validation summary.',
  },
  {
    name: 'Results',
    link: '/objects/Task',
    query: {},
    shows: 'The where line, filter menus, pills, a segmented control, a table, cards, notices and the pager.',
  },
  { name: 'Ontology', link: '/ontology', query: {}, shows: 'The change card, cards in a hierarchy and stats.' },
  {
    name: 'Type editor',
    link: '/ontology/Task',
    query: {},
    shows: 'The change card, form fields, checkboxes, icon buttons and the add field dialog.',
  },
  {
    name: 'All statements',
    link: '/ontology/raw',
    query: {},
    shows: 'A segmented control between the two editors, a notice, lists, fields and the empty state.',
  },
  {
    name: 'Edit as Turtle',
    link: '/ontology/raw',
    query: { view: 'code' },
    shows: 'The same header and switch around the Turtle code editor.',
  },
  { name: 'Automation', link: '/automation', query: {}, shows: 'Landing cards, stats and badges.' },
  {
    name: 'Rules editor',
    link: '/automation/Project',
    query: {},
    shows: 'The state diagram, the inspector tabs, the change card and the phone sheet.',
  },
  {
    name: 'Read all rules',
    link: '/automation/Project',
    query: { view: 'rules' },
    shows: 'The same header and switch, with every rule as a card.',
  },
];

@Component({
  selector: 'sq-ds-pages',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="ds-section" id="pages">
      <h2 class="sq-h2">Pages</h2>
      <p class="lede">Where to see the components in use, each at its own address.</p>
      <ul class="sq-list pages">
        @for (p of pages; track p.name) {
          <li>
            <a [routerLink]="p.link" [queryParams]="p.query">
              <strong>{{ p.name }}</strong>
              <code class="sq-code bare">{{ p.link }}{{ queryText(p.query) }}</code>
              <span>{{ p.shows }}</span>
            </a>
          </li>
        }
      </ul>
    </section>
  `,
  styles: [
    DS_DEMO_STYLES,
    `
    .pages a { display: grid; gap: 2px; }
    .pages code { justify-self: start; }
    `,
  ],
})
export class DsPages {
  protected readonly pages = PAGES;

  /** The query text shown after the address, such as `?view=code`. */
  protected queryText(query: Record<string, string>): string {
    const entries = Object.entries(query);
    return entries.length === 0 ? '' : '?' + entries.map(([key, value]) => `${key}=${value}`).join('&');
  }
}
