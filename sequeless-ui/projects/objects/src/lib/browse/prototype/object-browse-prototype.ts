/**
 * PROTOTYPE, throwaway. Question: what should searching and filtering business objects look like?
 * Five variants of the browse page are left, switchable via `?variant=` on the existing `/objects/:type` route:
 * B (facet rail), C (filter grid), D (basic + advanced), E (one bar) and F (E plus related objects, joined in the browser as a stand-in for issue #287). They keep their letters so links stay valid.
 * A, the first-round "Command bar", is gone: D and E superseded it, and they use the real sequeless-filter
 * grammar where A had a grammar of its own. `?variant=A`, like any unknown key, shows the current page.
 * With no `variant` parameter the page is the current SqObjectBrowse, untouched.
 */
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { SqPrototypeSwitcher } from '@sequeless/ui-kit';
import type { PrototypeVariant } from '@sequeless/ui-kit';

import { SqObjectBrowse } from '../object-browse';
import { ProtoBrowseStore } from './proto-browse.store';
import { ProtoJoin } from './proto-join';
import { ProtoBrowseB } from './variant-b-facet-rail';
import { ProtoBrowseC } from './variant-c-grid';
import { ProtoBrowseD } from './variant-d-combined';
import { ProtoBrowseE } from './variant-e-one-bar';
import { ProtoBrowseF } from './variant-f-related';

const VARIANTS: readonly PrototypeVariant[] = [
  { key: '', name: 'Original' },
  { key: 'B', name: 'Facet rail' },
  { key: 'C', name: 'Filter grid' },
  { key: 'D', name: 'Basic + Advanced' },
  { key: 'E', name: 'One bar' },
  { key: 'F', name: 'Related objects' },
];

@Component({
  selector: 'sq-object-browse-prototype',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqObjectBrowse, ProtoBrowseB, ProtoBrowseC, ProtoBrowseD, ProtoBrowseE, ProtoBrowseF, SqPrototypeSwitcher],
  providers: [ProtoJoin, ProtoBrowseStore],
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
      @case ('F') {
        <sq-proto-browse-f />
      }
      @default {
        <sq-object-browse />
      }
    }
    @if (store.variant()) {
      <pre class="request" [class.raised]="pinned()">{{ store.lastRequest() }}@if (store.variant() === 'F') {{{ '\n' }}+ {{ join.requests() }} more GET requests made by the browser to join related objects (the stand-in for issue #287)}</pre>
    }
    <!-- Variants E and F pin their pagination footer to the bottom of the viewport; the bar moves up to clear it. -->
    <sq-prototype-switcher [variants]="variants" winner="F" question="Search and filter" [raised]="pinned()" />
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
  protected readonly join = inject(ProtoJoin);
  protected readonly variants = VARIANTS;
  protected readonly pinned = computed(() => this.store.variant() === 'E' || this.store.variant() === 'F');
}
