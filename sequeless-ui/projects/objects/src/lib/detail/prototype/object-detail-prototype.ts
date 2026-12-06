/**
 * PROTOTYPE, throwaway. Question: how should an object's related objects be shown on its own page?
 * H is the chosen one and what the route shows with no `?variant=`; today's SqObjectDetail, untouched, is `?variant=current`. `?variant=G` adds a "Related"
 * section under it (graph and list). The letter follows on from the browse variants B to F, which ask the
 * same question for the results list. `?variant=H` is a designed read view of the whole page with the related
 * objects built in; rows opened from browse variant F land on it.
 */
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { injectVariant, SqPrototypeSwitcher } from '@sequeless/ui-kit';
import type { PrototypeVariant } from '@sequeless/ui-kit';

import { ProtoJoin } from '../../browse/prototype/proto-join';
import { SqObjectDetail } from '../object-detail.component';
import { ProtoRelated } from './variant-g-related';
import { ProtoObjectPage } from './variant-h-page';

const VARIANTS: readonly PrototypeVariant[] = [
  { key: '', name: 'Original' },
  { key: 'G', name: 'Related objects' },
  { key: 'H', name: 'Object page' },
];

@Component({
  selector: 'sq-object-detail-prototype',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqObjectDetail, ProtoRelated, ProtoObjectPage, SqPrototypeSwitcher],
  providers: [ProtoJoin],
  template: `
    <!-- Keyed on the object: the detail page loads once when created, so re-centring on another object needs a new one. -->
    @for (target of [key()]; track target) {
      @if (variant() === 'H') {
        <sq-proto-object-page />
      } @else {
        <sq-object-detail />
        @if (variant() === 'G') {
          <sq-proto-related [typeName]="typeName()" [objectId]="objectId()" />
        }
      }
    }
    <sq-prototype-switcher [variants]="variants" winner="H" question="Object page" />
  `,
})
export class SqObjectDetailPrototype {
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  protected readonly variant = injectVariant('H');
  protected readonly variants = VARIANTS;
  protected readonly typeName = computed(() => this.params().get('type') ?? '');
  protected readonly objectId = computed(() => this.params().get('id') ?? '');
  protected readonly key = computed(() => `${this.typeName()}/${this.objectId()}`);
}
