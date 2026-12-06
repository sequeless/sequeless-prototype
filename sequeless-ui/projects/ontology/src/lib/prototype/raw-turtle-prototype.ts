/**
 * PROTOTYPE, throwaway. Question: what should a client-side Turtle editor look like?
 * Two variants on the existing `/ontology/raw` route. B, plain statements, is the editor and what the route
 * shows; A, the code editor, is offered from it as "Edit as Turtle" (`?variant=A`). The page as it was is
 * `?variant=current`.
 */
import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { injectVariant, landingCrumb, SqPageHeader, SqPrototypeSwitcher } from '@sequeless/ui-kit';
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
  imports: [SqRawTurtlePage, ProtoTurtleA, ProtoTurtleB, SqPrototypeSwitcher, SqPageHeader, RouterLink],
  template: `
    @if (variant()) {
      <sq-page-header
        [title]="variant() === 'A' ? 'Edit as Turtle' : 'All statements'"
        [lead]="variant() === 'A' ? 'The schema as one text document, for pasting a schema, adding a type or making many changes at once.' : 'The whole schema, one statement at a time: every type, field, state and rule.'"
        [crumbs]="crumbs()"
      >
        <!-- Two views of the same document: a segmented control, here and on the automation editor. -->
        <span sqActions class="sq-seg" role="group" aria-label="View">
          <a [routerLink]="[]" [class.on]="variant() !== 'A'" data-view="statements">Statements</a>
          <a [routerLink]="[]" [queryParams]="{ variant: 'A' }" [class.on]="variant() === 'A'" data-view="turtle">Edit as Turtle</a>
        </span>
      </sq-page-header>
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
    <div style="height: 48px"></div>
    <sq-prototype-switcher [variants]="variants" winner="B" question="Turtle editor" />
  `,
})
export class SqRawTurtlePrototype {
  protected readonly variants = VARIANTS;
  protected readonly variant = injectVariant('B');
  protected readonly crumbs = computed(() => [landingCrumb('ontology'), { label: this.variant() === 'A' ? 'Edit as Turtle' : 'All statements' }]);
}
