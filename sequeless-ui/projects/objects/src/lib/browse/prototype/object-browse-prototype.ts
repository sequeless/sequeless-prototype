/**
 * PROTOTYPE, throwaway. Question: what should searching and filtering business objects look like?
 * Four variants of the browse page are left, switchable via `?variant=` on the existing `/objects/:type` route:
 * B (facet rail), C (filter grid), D (basic + advanced) and E (one bar). They keep their letters so links stay valid.
 * A, the first-round "Command bar", is gone: D and E superseded it, and they use the real sequeless-filter
 * grammar where A had a grammar of its own. `?variant=A`, like any unknown key, shows the current page.
 * With no `variant` parameter the page is the current SqObjectBrowse, untouched.
 */
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SqPrototypeSwitcher } from '@sequeless/ui-kit';
import type { PrototypeVariant } from '@sequeless/ui-kit';

import { SqObjectBrowse } from '../object-browse';
import { ProtoBrowseStore } from './proto-browse.store';
import { ProtoBrowseB } from './variant-b-facet-rail';
import { ProtoBrowseC } from './variant-c-grid';
import { ProtoBrowseD } from './variant-d-combined';
import { ProtoBrowseE } from './variant-e-one-bar';

const VARIANTS: readonly PrototypeVariant[] = [
  { key: '', name: 'Current page' },
  { key: 'B', name: 'Facet rail' },
  { key: 'C', name: 'Filter grid' },
  { key: 'D', name: 'Basic + Advanced' },
  { key: 'E', name: 'One bar' },
];

@Component({
  selector: 'sq-object-browse-prototype',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqObjectBrowse, ProtoBrowseB, ProtoBrowseC, ProtoBrowseD, ProtoBrowseE, SqPrototypeSwitcher],
  providers: [ProtoBrowseStore],
  template: `
    @switch (store.variant()) {
      @case ('B') {
        <sq-proto-browse-b />
      }
      @case ('C') {
        <sq-proto-browse-c />
      }
      @case ('D') {
        <sq-proto-browse-d />
      }
      @case ('E') {
        <sq-proto-browse-e />
      }
      @default {
        <sq-object-browse />
      }
    }
    @if (store.variant()) {
      <pre class="request" [class.raised]="store.variant() === 'E'">{{ store.lastRequest() }}</pre>
    }
    <!-- Variant E pins its pagination footer to the bottom of the viewport; the bar moves up to clear it. -->
    <sq-prototype-switcher [variants]="variants" question="Search and filter" [raised]="store.variant() === 'E'" />
  `,
  styles: `
    .request { margin: 24px 0 72px; padding: 8px 12px; background: var(--sq-code-bg); color: var(--sq-code-fg); border-radius: 6px; font-size: 12px; white-space: pre-wrap; word-break: break-all; }
    @media (max-width: 900px) {
      .request { font-size: 10px; margin-bottom: 24px; }
      .request.raised { margin-bottom: 80px; }
    }
  `,
})
export class SqObjectBrowsePrototype {
  protected readonly store = inject(ProtoBrowseStore);
  protected readonly variants = VARIANTS;
}
