/**
 * PROTOTYPE, throwaway. Question: how should an object's related objects be shown on its own page?
 * With no `?variant=` the route shows today's SqObjectDetail, untouched. `?variant=G` adds a "Related"
 * section under it (graph and list). The letter follows on from the browse variants B to F, which ask the
 * same question for the results list.
 */
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { injectVariant, SqPrototypeSwitcher } from '@sequeless/ui-kit';
import type { PrototypeVariant } from '@sequeless/ui-kit';

import { ProtoJoin } from '../../browse/prototype/proto-join';
import { SqObjectDetail } from '../object-detail.component';
import { ProtoRelated } from './variant-g-related';

const VARIANTS: readonly PrototypeVariant[] = [
  { key: '', name: 'Current page' },
  { key: 'G', name: 'Related objects' },
];

@Component({
  selector: 'sq-object-detail-prototype',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqObjectDetail, ProtoRelated, SqPrototypeSwitcher],
  providers: [ProtoJoin],
  template: `
    <!-- Keyed on the object: the detail page loads once when created, so re-centring on another object needs a new one. -->
    @for (target of [key()]; track target) {
      <sq-object-detail />
      @if (variant() === 'G') {
        <sq-proto-related [typeName]="typeName()" [objectId]="objectId()" />
      }
    }
    <sq-prototype-switcher [variants]="variants" question="Related objects" />
  `,
})
export class SqObjectDetailPrototype {
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  protected readonly variant = injectVariant();
  protected readonly variants = VARIANTS;
  protected readonly typeName = computed(() => this.params().get('type') ?? '');
  protected readonly objectId = computed(() => this.params().get('id') ?? '');
  protected readonly key = computed(() => `${this.typeName()}/${this.objectId()}`);
}
