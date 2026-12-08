import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  isRelationshipProperty,
  ObjectsClient,
  TypesClient,
  type ApiError,
  type TypeSummaryResponse,
} from '@sequeless/core-api';
import {
  scrollPageToTop,
  SqLandingCard,
  SqLandingGrid,
  SqPageHeader,
  SqProblemBanner,
} from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

/** Types whose cards are filling in at once. Each card makes two requests, one after the other. */
const FILL_PARALLELISM = 6;
/** Buckets shown on a card; the rest are counted as "+ N more". */
const BUCKETS_SHOWN = 4;

interface Breakdown {
  label: string;
  buckets: readonly { value: string; count: number }[];
  more: number;
}

interface Card {
  name: string;
  label: string;
  /** Null while the count loads, or when it could not be read. */
  count: number | null;
  failed: boolean;
  breakdown: Breakdown | null;
}

/**
 * Runs `task` for every item with at most `limit` tasks in flight. Every worker takes the next item
 * from the same iterator, so each item runs once.
 */
async function runBounded<T>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<void>,
): Promise<void> {
  const pending = items.values();
  const worker = async (): Promise<void> => {
    for (const item of pending) {
      await task(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

/**
 * The landing page of /objects: one card per concrete type, with its count, a breakdown by first
 * facet, and Browse and New actions. Abstract types are named in a footnote.
 */
@Component({
  selector: 'sq-type-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SqLandingCard, SqLandingGrid, SqPageHeader, SqProblemBanner],
  template: `
    <sq-page-header
      title="Objects"
      lead="The things your organisation keeps track of. Pick a kind to search, filter and open its objects, or add a new one."
    />
    @if (error(); as error) {
      <sq-problem-banner [problems]="error" />
      <p class="sq-hint">The list of types could not be read.</p>
    } @else if (cards(); as cards) {
      @if (cards.length) {
        <sq-landing-grid>
          @for (card of cards; track card.name) {
            <sq-landing-card [title]="card.label" [link]="['/objects', card.name]">
              <dl class="sq-stats">
                <div>
                  <dt>Objects</dt>
                  <dd>{{ countText(card) }}</dd>
                </div>
              </dl>
              @if (card.breakdown; as breakdown) {
                <ul class="sq-tags" [attr.aria-label]="'By ' + breakdown.label">
                  <li>By {{ breakdown.label.toLowerCase() }}</li>
                  @for (bucket of breakdown.buckets; track bucket.value) {
                    <li class="sq-badge outline">{{ bucket.value }} <b>{{ bucket.count }}</b></li>
                  }
                  @if (breakdown.more) {
                    <li>+ {{ breakdown.more }} more</li>
                  }
                </ul>
              }
              <div class="sq-actions">
                <a class="sq-btn primary" [routerLink]="['/objects', card.name]">Browse</a>
                <a class="sq-btn" [routerLink]="['/objects', card.name, 'new']">+ New</a>
              </div>
            </sq-landing-card>
          }
        </sq-landing-grid>
      } @else {
        <p class="sq-hint">No types available.</p>
      }
      @if (footnote()) {
        <p class="sq-hint foot">{{ footnote() }}</p>
      }
    } @else {
      <p class="sq-hint">Loading…</p>
    }
  `,
  styles: `
    :host { display: block; padding-bottom: 48px; }

    .foot {
      margin-top: 16px;
      max-width: 70ch;
    }
  `,
})
export class SqTypeList {
  private readonly types = inject(TypesClient);
  private readonly objects = inject(ObjectsClient);

  protected readonly cards = signal<readonly Card[] | null>(null);
  protected readonly abstractLabels = signal<readonly string[]>([]);
  protected readonly error = signal<ApiError | null>(null);

  protected readonly footnote = computed(() => {
    const labels = this.abstractLabels();
    if (labels.length === 0) {
      return '';
    }
    const one = labels.length === 1;
    return (
      `Not listed: ${labels.join(', ')}. ` +
      `${one ? 'It is an abstract type' : 'They are abstract types'}, a shared set of fields with no objects of ` +
      `${one ? 'its' : 'their'} own; browse the kinds built on ${one ? 'it' : 'them'} instead.`
    );
  });

  constructor() {
    scrollPageToTop();
    void this.load();
  }

  protected countText(card: Card): string {
    if (card.count !== null) {
      return String(card.count);
    }
    return card.failed ? 'not available' : '…';
  }

  private async load(): Promise<void> {
    let all: readonly TypeSummaryResponse[];
    try {
      all = await firstValueFrom(this.types.list());
    } catch (err) {
      this.error.set(err as ApiError);
      return;
    }
    this.abstractLabels.set(
      all
        .filter((type) => type.abstract)
        .map((type) => type.label)
        .sort((a, b) => a.localeCompare(b)),
    );
    const concrete = all
      .filter((type) => !type.abstract)
      .sort((a, b) => a.label.localeCompare(b.label));
    this.cards.set(
      concrete.map((type) => ({
        name: type.name,
        label: type.label,
        count: null,
        failed: false,
        breakdown: null,
      })),
    );
    await runBounded(concrete, FILL_PARALLELISM, (type) => this.fill(type.name));
  }

  /**
   * One description and one size-1 browse. The first facet that is not hidden and not a
   * relationship gives the breakdown. A failure marks only this card.
   */
  private async fill(name: string): Promise<void> {
    let patch: Partial<Card> = { failed: true };
    try {
      const type = await firstValueFrom(this.types.describe(name));
      const facet = type.properties.find(
        (property) => property.facet && !property.hidden && !isRelationshipProperty(property),
      );
      const result = await firstValueFrom(
        this.objects.browse(name, {
          page: 0,
          size: 1,
          sort: [],
          facets: facet ? [facet.name] : [],
          filters: [],
        }),
      );
      const buckets = facet
        ? [...(result.facets[facet.name] ?? [])].sort((a, b) => b.count - a.count)
        : [];
      patch = {
        count: result.totalItems,
        breakdown: facet && buckets.length
          ? {
              label: facet.label,
              buckets: buckets.slice(0, BUCKETS_SHOWN),
              more: Math.max(0, buckets.length - BUCKETS_SHOWN),
            }
          : null,
      };
    } catch {
      // The card says "not available".
    }
    this.cards.update((cards) =>
      (cards ?? []).map((card) => (card.name === name ? { ...card, ...patch } : card)),
    );
  }
}
