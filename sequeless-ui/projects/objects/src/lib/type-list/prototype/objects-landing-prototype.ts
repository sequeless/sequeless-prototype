/**
 * PROTOTYPE, throwaway. Question: what should the page behind "Objects" in the menu look like?
 * `?variant=current` shows today's SqTypeList (a bare list of names), untouched. A, what the route shows with no `?variant=`, is a
 * landing page: one card per kind of object with how many exist, a one-line breakdown and Browse / New.
 * Abstract types are left out, as on today's page: they have no objects of their own, and a footnote says so.
 * GET requests only: the type list, each type's description, and one `size=1` browse per type for the counts.
 */
import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { isRelationshipProperty, ObjectsClient, TypesClient } from '@sequeless/core-api';
import type { TypeSummaryResponse } from '@sequeless/core-api';
import { injectVariant, PROTO_LANDING_STYLES, SqPageHeader, SqPrototypeSwitcher } from '@sequeless/ui-kit';
import type { PrototypeVariant } from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

import { SqTypeList } from '../type-list';

const VARIANTS: readonly PrototypeVariant[] = [
  { key: '', name: 'Original' },
  { key: 'A', name: 'Landing cards' },
];

interface Card {
  name: string;
  label: string;
  /** Null while loading or when the API did not answer. */
  count: number | null;
  failed: boolean;
  breakdown: { label: string; buckets: { value: string; count: number }[]; more: number } | null;
}

@Component({
  selector: 'sq-proto-objects-landing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SqPageHeader],
  template: `
    <sq-page-header title="Objects" lead="The things your organisation keeps track of. Pick a kind to search, filter and open its objects, or add a new one." />
    @if (cards(); as all) {
      <div class="grid">
        @for (c of all; track c.name) {
          <article class="sq-card card">
            <div class="chead">
              <h3 class="sq-h3"><a [routerLink]="['/objects', c.name]">{{ c.label }}</a></h3>
            </div>
            <dl class="sq-stats">
              <div>
                <dt>Objects</dt>
                <dd>{{ c.count === null ? (c.failed ? 'not available' : '…') : c.count }}</dd>
              </div>
            </dl>
            @if (c.breakdown; as b) {
              <ul class="tags" [attr.aria-label]="'By ' + b.label">
                <li>By {{ b.label.toLowerCase() }}</li>
                @for (k of b.buckets; track k.value) {
                  <li class="sq-badge outline">{{ k.value }} <b>{{ k.count }}</b></li>
                }
                @if (b.more) {
                  <li>+ {{ b.more }} more</li>
                }
              </ul>
            }
            <div class="sq-actions">
              <a class="sq-btn primary" [routerLink]="['/objects', c.name]">Browse</a>
              <a class="sq-btn" [routerLink]="['/objects', c.name, 'new']">+ New</a>
            </div>
          </article>
        } @empty {
          <p class="sq-hint">No types available.</p>
        }
      </div>
      @if (abstract().length) {
        <p class="sq-hint foot">
          Not listed: {{ abstract().join(', ') }}. {{ abstract().length === 1 ? 'It is an abstract type' : 'They are abstract types' }}, a shared
          set of fields with no objects of {{ abstract().length === 1 ? 'its' : 'their' }} own; browse the kinds built on
          {{ abstract().length === 1 ? 'it' : 'them' }} instead.
        </p>
      }
    } @else {
      <p class="sq-hint">{{ failed() ? 'The list of types could not be read.' : 'Loading…' }}</p>
    }
  `,
  styles: [PROTO_LANDING_STYLES, `.foot { margin-top: 16px; max-width: 70ch; }`],
})
export class ProtoObjectsLanding {
  private readonly types = inject(TypesClient);
  private readonly objects = inject(ObjectsClient);

  protected readonly cards = signal<readonly Card[] | null>(null);
  protected readonly abstract = signal<readonly string[]>([]);
  protected readonly failed = signal(false);

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    let all: readonly TypeSummaryResponse[];
    try {
      all = await firstValueFrom(this.types.list());
    } catch {
      this.failed.set(true);
      return;
    }
    this.abstract.set(all.filter((t) => t.abstract).map((t) => t.label).sort());
    const concrete = all.filter((t) => !t.abstract).sort((a, b) => a.label.localeCompare(b.label));
    this.cards.set(concrete.map((t) => ({ name: t.name, label: t.label, count: null, failed: false, breakdown: null })));
    await Promise.all(concrete.map((t) => this.fill(t.name)));
  }

  /** One request for the count and, when the type has a facet that is not a relationship, its breakdown. */
  private async fill(name: string): Promise<void> {
    let patch: Partial<Card> = { failed: true };
    try {
      const type = await firstValueFrom(this.types.describe(name));
      const facet = type.properties.find((p) => p.facet && !p.hidden && !isRelationshipProperty(p));
      const page = await firstValueFrom(this.objects.browse(name, { page: 0, size: 1, sort: [], facets: facet ? [facet.name] : [], filters: [] }));
      const buckets = facet ? [...(page.facets[facet.name] ?? [])].sort((a, b) => b.count - a.count) : [];
      patch = {
        count: page.totalItems,
        breakdown: facet && buckets.length ? { label: facet.label, buckets: buckets.slice(0, 4), more: Math.max(0, buckets.length - 4) } : null,
      };
    } catch {
      // The card says "not available".
    }
    this.cards.update((cards) => (cards ?? []).map((c) => (c.name === name ? { ...c, ...patch } : c)));
  }
}

@Component({
  selector: 'sq-objects-landing-prototype',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqTypeList, ProtoObjectsLanding, SqPrototypeSwitcher],
  template: `
    @if (variant() === 'A') {
      <sq-proto-objects-landing />
    } @else {
      <sq-type-list />
    }
    <sq-prototype-switcher [variants]="variants" winner="A" question="Objects landing" />
  `,
})
export class SqObjectsLandingPrototype {
  protected readonly variants = VARIANTS;
  protected readonly variant = injectVariant('A');

}
