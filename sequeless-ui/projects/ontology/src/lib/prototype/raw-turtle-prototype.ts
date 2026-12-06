/**
 * PROTOTYPE, throwaway. Question: what should a client-side Turtle editor look like?
 * Two variants of the raw Turtle page, switchable via `?variant=`, on the existing `/ontology/raw` route.
 * With no `variant` parameter the page is the current SqRawTurtlePage, untouched.
 */
import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { injectVariant, landingCrumb, SqPrototypeCrumbs, SqPrototypeSwitcher } from '@sequeless/ui-kit';
import type { PrototypeVariant } from '@sequeless/ui-kit';

import { SqRawTurtlePage } from '../raw/raw-turtle-page';
import { ProtoTurtleA } from './turtle-variant-a-workbench';
import { ProtoTurtleB } from './turtle-variant-b-statements';

const VARIANTS: readonly PrototypeVariant[] = [
  { key: '', name: 'Original' },
  { key: 'A', name: 'Edit as Turtle' },
  { key: 'B', name: 'Plain statements' },
];

@Component({
  selector: 'sq-raw-turtle-prototype',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqRawTurtlePage, ProtoTurtleA, ProtoTurtleB, SqPrototypeSwitcher, SqPrototypeCrumbs],
  template: `
    @if (variant()) {
      <sq-proto-crumbs [crumbs]="crumbs()" />
    }
    @switch (variant()) {
      @case ('A') {
        <sq-proto-turtle-a />
      }
      @case ('B') {
        <sq-proto-turtle-b />
      }
      @default {
        <sq-raw-turtle-page />
      }
    }
    <div style="height: 72px"></div>
    <sq-prototype-switcher [variants]="variants" winner="B" question="Turtle editor" />
  `,
})
export class SqRawTurtlePrototype {
  protected readonly variants = VARIANTS;
  protected readonly variant = injectVariant('B');
  protected readonly crumbs = computed(() => [landingCrumb('ontology'), { label: this.variant() === 'A' ? 'Edit as Turtle' : 'All statements' }]);
}
