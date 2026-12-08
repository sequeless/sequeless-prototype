import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { Params, Router, RouterLink } from '@angular/router';
import {
  NeighbourhoodResponse,
  ObjectsClient,
  TypeDetailResponse,
  TypesClient,
} from '@sequeless/core-api';
import { SqNotice } from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

import { ObjectDetailStore } from '../object-detail.store';
import { GraphPick, SqObjectRelatedGraph } from './object-related-graph';
import { buildRelated, RelatedGroup, RelatedMore } from './related-groups';

/** Items per group the neighbourhood request asks for. */
const LIMIT = 12;
const WIDE_QUERY = '(min-width: 901px)';

/** A missing matchMedia (jsdom) is not a wide screen: the graph stays closed. */
function isWide(): boolean {
  return typeof matchMedia === 'function' && matchMedia(WIDE_QUERY).matches;
}

/**
 * The related objects of the object on the detail page: what it points to and what points to it, one hop each way.
 * One neighbourhood request gives the objects; the types it names are described once, for cardinality and the
 * inverse names. The list is the content; the graph draws the same content beside it.
 */
@Component({
  selector: 'sq-object-related',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SqNotice, SqObjectRelatedGraph],
  template: `
    <section class="related">
      <h3 class="sq-h2">
        Related
        @if (status() === 'ready') {
          <small>{{ groups().length }} {{ groups().length === 1 ? 'relationship' : 'relationships' }}</small>
        }
      </h3>

      @switch (status()) {
        @case ('loading') {
          <p class="sq-hint" role="status">Looking for related objects…</p>
        }
        @case ('failed') {
          <sq-notice kind="error">
            Related objects could not be read.
            <button type="button" class="sq-btn" data-action="retry" (click)="retry()">Retry</button>
          </sq-notice>
        }
        @default {
          @if (groups().length === 0) {
            <p class="sq-hint">This object has no relationships.</p>
          } @else {
            <div class="both">
              <div class="list">
                @for (group of groups(); track group.key) {
                  <div class="sq-card group">
                    <h4 class="head">
                      <span class="dot" [class.in]="group.direction === 'in'" aria-hidden="true"></span>
                      {{ group.label }}
                      <small>{{ group.sentence }}</small>
                      <span class="sq-badge count">{{ group.total }}</span>
                    </h4>
                    @if (group.total === 0) {
                      <p class="sq-hint">—</p>
                    }
                    <ul>
                      @for (item of group.items; track item.id) {
                        <li>
                          <a [routerLink]="['/objects', item.type, item.id]">{{ item.label ?? item.id }}</a>
                          @if (item.state; as state) {
                            <span class="sq-badge">{{ state }}</span>
                          }
                        </li>
                      }
                      @if (group.total > group.items.length) {
                        <li class="rest">
                          @if (group.more; as more) {
                            <a [routerLink]="['/objects', more.typeName]" [queryParams]="moreQuery(more)">+ {{ group.total - group.items.length }} more →</a>
                          } @else {
                            <span class="sq-hint">+ {{ group.total - group.items.length }} more</span>
                          }
                        </li>
                      }
                    </ul>
                    @if (!group.complete) {
                      <p class="sq-hint">Counted over the objects fetched; there may be more.</p>
                    }
                  </div>
                }
              </div>

              <details class="sq-card sq-more graph" [open]="wide()">
                <summary>As a graph <small>around this object</small></summary>
                <sq-object-related-graph
                  [groups]="groups()"
                  [centreLabel]="centreLabel()"
                  [wide]="wide()"
                  (pick)="onPick($event)"
                />
                <p class="legend">
                  <span><span class="dot" aria-hidden="true"></span> this object points to it</span>
                  <span><span class="dot in" aria-hidden="true"></span> it points to this object</span>
                  <span><span class="dot more" aria-hidden="true"></span> more</span>
                </p>
              </details>
            </div>
          }
        }
      }
    </section>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .related { margin: 0 0 24px; }
    .related > .sq-h2 small { font-weight: 400; font-size: var(--sq-text-sm); color: var(--sq-ink-500); margin-left: 8px; }
    .both { display: flex; flex-direction: column; gap: 12px; }
    .group { margin-bottom: 12px; overflow-wrap: anywhere; }
    .head { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin: 0 0 4px; font: 600 var(--sq-text-md) / 1.4 var(--sq-font-body); }
    .head small { font-weight: 400; font-size: var(--sq-text-sm); color: var(--sq-ink-500); }
    .count { margin-left: auto; }
    .dot { display: inline-block; flex: none; width: 10px; height: 10px; border-radius: 50%; background: var(--sq-brand-600); }
    .dot.in { background: var(--sq-accent-700); }
    .dot.more { background: var(--sq-paper-0); border: 2px dashed var(--sq-ink-500); box-sizing: border-box; }
    ul { list-style: none; margin: 0; padding: 0; }
    li { padding: 12px 0; border-top: 1px solid var(--sq-line); }
    li:first-child { border-top: 0; }
    li a { display: block; margin-bottom: 4px; font-weight: 500; }
    .legend { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 8px 0 0; font-size: var(--sq-text-xs); color: var(--sq-ink-500); }
    @media (min-width: 901px) {
      .graph { order: -1; }
      .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 0 16px; align-items: start; }
    }
  `,
})
export class SqObjectRelated {
  readonly typeName = input.required<string>();
  readonly objectId = input.required<string>();

  private readonly objects = inject(ObjectsClient);
  private readonly types = inject(TypesClient);
  private readonly router = inject(Router);
  private readonly store = inject(ObjectDetailStore);

  protected readonly status = signal<'loading' | 'ready' | 'failed'>('loading');
  protected readonly groups = signal<readonly RelatedGroup[]>([]);
  protected readonly centreLabel = signal('');
  /** Read once: the graph is open from the start on a wide screen and a resize does not reopen or close it. */
  protected readonly wide = signal(isWide());

  /** Each load gets a number; an answer for an older number is dropped, so a newer answer is never overwritten. */
  private requests = 0;
  /** Successful type descriptions, kept for the lifetime of the section. */
  private readonly described = new Map<string, TypeDetailResponse>();
  /** A filtered-list query per "more" link, kept so the template binds the same object on each check. */
  private readonly queries = new WeakMap<RelatedMore, Params>();

  constructor() {
    // Runs for the first pair of inputs and again whenever either input changes.
    effect(() => {
      const typeName = this.typeName();
      const id = this.objectId();
      untracked(() => void this.load(typeName, id));
    });
  }

  protected retry(): void {
    void this.load(this.typeName(), this.objectId());
  }

  protected moreQuery(more: RelatedMore): Params {
    let query = this.queries.get(more);
    if (query === undefined) {
      query = { [`filter[${more.filterName}][eq]`]: more.objectId };
      this.queries.set(more, query);
    }
    return query;
  }

  protected onPick(pick: GraphPick): void {
    if (pick.kind === 'more') {
      void this.router.navigate(['/objects', pick.more.typeName], { queryParams: this.moreQuery(pick.more) });
    } else {
      void this.router.navigate(['/objects', pick.type, pick.id]);
    }
  }

  private async load(typeName: string, id: string): Promise<void> {
    const request = ++this.requests;
    this.status.set('loading');
    try {
      const answer = await firstValueFrom(this.objects.neighbourhood(typeName, id, { limit: LIMIT }));
      await this.describeTypes(answer);
      if (request !== this.requests) {
        return;
      }
      const model = buildRelated(answer, this.described);
      this.centreLabel.set(centreLabelOf(answer, this.described));
      this.groups.set(model.groups);
      this.store.derived.set(model.derived);
      this.status.set('ready');
    } catch {
      if (request !== this.requests) {
        return;
      }
      this.groups.set([]);
      this.store.derived.set({});
      this.status.set('failed');
    }
  }

  /** Describes the own type and every type the groups name. A type that fails is left out, and the section goes on. */
  private async describeTypes(answer: NeighbourhoodResponse): Promise<void> {
    const names = new Set<string>([answer.object.type]);
    answer.outgoing.forEach((group) => names.add(group.targetType));
    answer.incoming.forEach((group) => names.add(group.sourceType));
    await Promise.all([...names].map((name) => this.describe(name)));
  }

  private async describe(name: string): Promise<void> {
    if (this.described.has(name)) {
      return;
    }
    try {
      this.described.set(name, await firstValueFrom(this.types.describe(name)));
    } catch {
      // Left out: the groups of that type show without a "more" link, and nothing else changes.
    }
  }
}

/** The object's label; without one, the type's label and the first 8 characters of the id. */
function centreLabelOf(answer: NeighbourhoodResponse, descriptors: ReadonlyMap<string, TypeDetailResponse>): string {
  const { object } = answer;
  if (object.label) {
    return object.label;
  }
  const typeLabel = descriptors.get(object.type)?.label || object.type;
  return `${typeLabel} ${object.id.slice(0, 8)}`;
}
