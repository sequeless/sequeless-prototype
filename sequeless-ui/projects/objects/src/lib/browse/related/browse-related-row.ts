import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  BusinessObjectResponse,
  IncomingNeighbourhoodResponse,
  isRelationshipProperty,
  NeighbourhoodResponse,
  ObjectsClient,
  TypeDetailResponse,
  TypesClient,
} from '@sequeless/core-api';
import { SqNotice } from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

import { readable } from '../browse-text';

/** Items per group the neighbourhood request asks for. */
const LIMIT = 6;

/** One answer per row object: a row that is opened again, or a page that keeps its rows, asks once. */
const answers = new WeakMap<BusinessObjectResponse, Promise<NeighbourhoodResponse>>();

/**
 * The related objects of one row, shown under an expanded table row or in a card. One neighbourhood request
 * gives the objects the row points to (outgoing) and the objects that point to it (incoming).
 */
@Component({
  selector: 'sq-browse-related-row',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SqNotice],
  template: `
    @if (failed()) {
      <sq-notice kind="error">Related objects could not be read.</sq-notice>
    } @else if (answer(); as data) {
      @if (data.outgoing.length === 0 && data.incoming.length === 0) {
        <p class="sq-hint">Nothing is related to this object.</p>
      }
      @for (group of data.outgoing; track group.relationshipIri) {
        <div class="rel-block">
          <h5 class="sq-label">{{ group.label }}</h5>
          <ul>
            @for (item of group.items; track item.id) {
              <li>
                <a [routerLink]="['/objects', item.type, item.id]">{{ item.label ?? item.id }}</a>
                @if (item.state; as state) {
                  <span class="sq-badge">{{ readable(state) }}</span>
                }
              </li>
            }
          </ul>
          @if (group.total > group.items.length) {
            <p class="sq-hint">+ {{ group.total - group.items.length }} more</p>
          }
          @if (group.maxCardinality === 1 && group.items.length > 0) {
            <a
              class="sq-link"
              [routerLink]="['/objects', typeName()]"
              [queryParams]="filterOf(group.relationship, group.items[0].id)"
            >Other {{ typeName() }} of this {{ group.targetType }}</a>
          }
        </div>
      }
      @for (group of data.incoming; track group.relationshipIri) {
        <div class="rel-block">
          <h5 class="sq-label">{{ group.total }} {{ group.sourceType }} point here</h5>
          <ul>
            @for (item of group.items; track item.id) {
              <li>
                <a [routerLink]="['/objects', item.type, item.id]">{{ item.label ?? item.id }}</a>
                @if (item.state; as state) {
                  <span class="sq-badge">{{ readable(state) }}</span>
                }
              </li>
            }
          </ul>
          @if (group.total > group.items.length) {
            @if (linked(group)) {
              <a
                class="sq-link"
                [routerLink]="['/objects', group.sourceType]"
                [queryParams]="filterOf(group.relationship, row().id)"
              >+ {{ group.total - group.items.length }} more →</a>
            } @else {
              <p class="sq-hint">+ {{ group.total - group.items.length }} more</p>
            }
          }
          @if (!group.complete) {
            <p class="sq-hint">counted over a part of the objects</p>
          }
        </div>
      }
    } @else {
      <p class="sq-hint">Loading…</p>
    }
  `,
  styles: `
    .rel-block + .rel-block { margin-top: 12px; }
    .rel-block ul { margin: 4px 0; padding-left: 18px; }
  `,
})
export class SqBrowseRelatedRow implements OnInit {
  readonly row = input.required<BusinessObjectResponse>();
  readonly typeName = input.required<string>();
  protected readonly readable = readable;
  private readonly objects = inject(ObjectsClient);
  private readonly types = inject(TypesClient);
  protected readonly answer = signal<NeighbourhoodResponse | null>(null);
  protected readonly failed = signal(false);
  /** The incoming groups whose relationship is single-valued on the source type, by `linkKey`. */
  private readonly linkable = signal<ReadonlySet<string>>(new Set());

  ngOnInit(): void {
    const row = this.row();
    let pending = answers.get(row);
    if (pending === undefined) {
      pending = firstValueFrom(this.objects.neighbourhood(this.typeName(), row.id, { limit: LIMIT }));
      answers.set(row, pending);
    }
    void pending.then(
      (answer) => {
        this.answer.set(answer);
        void this.checkLinks(answer);
      },
      () => {
        answers.delete(row);
        this.failed.set(true);
      },
    );
  }

  protected linked(group: IncomingNeighbourhoodResponse): boolean {
    return this.linkable().has(linkKey(group));
  }

  /** The query parameters of a filtered list: one relationship equal to an id. */
  protected filterOf(relationship: string, id: string): Record<string, string> {
    return { [`filter[${relationship}][eq]`]: id };
  }

  /** A "more" link filters the source list, which the API can do only for a single-valued relationship. */
  private async checkLinks(answer: NeighbourhoodResponse): Promise<void> {
    const groups = answer.incoming.filter((group) => group.total > group.items.length);
    const sources = [...new Set(groups.map((group) => group.sourceType))];
    const found = new Set<string>();
    await Promise.all(
      sources.map(async (sourceType) => {
        try {
          const type = await firstValueFrom(this.types.describe(sourceType));
          for (const group of groups) {
            if (group.sourceType === sourceType && isSingleValued(type, group.relationship)) {
              found.add(linkKey(group));
            }
          }
        } catch {
          // Without the descriptor the group keeps its plain count.
        }
      }),
    );
    this.linkable.set(found);
  }
}

function linkKey(group: IncomingNeighbourhoodResponse): string {
  return `${group.sourceType}.${group.relationship}`;
}

function isSingleValued(type: TypeDetailResponse, name: string): boolean {
  return type.properties.some((p) => p.name === name && isRelationshipProperty(p) && p.cardinalityMax === 1);
}
