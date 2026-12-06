/**
 * PROTOTYPE, throwaway. Variant F, "Related objects": variant E plus three ways to see what a row is related
 * to, so the owner can judge how joined objects should be displayed.
 *  1. Related columns: the Columns menu offers paths through relationships ("Project › Owner"); a chosen
 *     path becomes a column and a card line.
 *  2. Group by a relationship: results fold into groups headed by the related object and a few of its fields.
 *  3. Expandable row: a row or card opens in place to show the objects it points to, and their other members.
 * None of this comes from the API. ProtoJoin puts it together in the browser as a stand-in for issue #287;
 * its header lists what that cannot do. The bar, tabs and pinned footer are E's.
 */
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { isRelationshipProperty } from '@sequeless/core-api';
import type { BusinessObjectResponse, PropertyResponse } from '@sequeless/core-api';
import { resolveVariant, SqNotice, SqPageHeader } from '@sequeless/ui-kit';

import { readable } from './proto-browse.store';
import { filter } from 'rxjs';

import { displayLabel, idsOf, JOIN_ISSUE_URL, ProtoJoin, RESULTS_KEY, targetName } from './proto-join';
import type { Fact, JoinPath } from './proto-join';
import { ProtoBrowseE } from './variant-e-one-bar';

const WHY = 'Joined in the browser. It cannot be sorted or filtered until the API can follow relationships (issue #287).';
const LISTED = 5;

interface Group {
  title: string;
  facts: readonly Fact[];
  link: readonly string[] | null;
  /** A placeholder title: loading, missing or no value. */
  quiet: boolean;
}

interface Section {
  key: string;
  group: Group | null;
  rows: readonly BusinessObjectResponse[];
}

interface Item {
  type: string;
  id: string;
  title: string;
}

interface RelatedCard extends Item {
  state: 'ok' | 'loading' | 'missing';
  facts: readonly Fact[];
  /** The other rows that point to the same object through the same relationship. */
  siblings: { text: string; count: number; items: readonly Item[]; type: string; query: Record<string, string> } | null;
}

interface RelatedBlock {
  label: string;
  loading: boolean;
  derived: boolean;
  cards: readonly RelatedCard[];
  /** Related objects beyond the ones listed: a link when the API can list them, otherwise a number. */
  more: { type: string; query: Record<string, string>; count: number } | null;
  rest: number;
}

@Component({
  selector: 'sq-proto-browse-f',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, NgTemplateOutlet, SqPageHeader, SqNotice],
  template: `
    <sq-page-header [title]="store.type()?.label ?? store.typeName()" [crumbs]="crumbs()">
      <a sqActions class="sq-btn primary" [routerLink]="['/objects', store.typeName(), 'new']">+ New</a>
    </sq-page-header>

    <div class="onebar">
      <div class="combo" [class.bad]="errors().length && !(focused() && completion().options.length)">
        <label class="find">
          <span>find</span>
          <input type="search" placeholder="any text" [value]="store.state().q ?? ''" (input)="search($any($event.target).value)" />
        </label>
        <label class="cond">
          <span>where</span>
          <input
            #box
            spellcheck="false"
            autocapitalize="off"
            autocomplete="off"
            placeholder="status is 'open' and priority >= 3"
            [value]="text()"
            (input)="typed(box.value)"
            (keydown)="key($event, box)"
            (focus)="focused.set(true)"
            (blur)="focused.set(false)"
          />
          @if (text()) {
            <button type="button" class="clear" aria-label="Clear the filter" (click)="typed(''); box.value = ''; box.focus()">×</button>
          }
        </label>
      </div>
      <div class="acts">
        <details class="sq-menu" name="sq-proto-f">
          <summary>Filters{{ store.state().filters.length ? ' · ' + store.state().filters.length : '' }}</summary>
          <div class="sq-pop rail">
            @for (p of store.filterable(); track p.name) {
              <section>
                <h4>
                  {{ p.label }}
                  @if (store.clauses(p.name).length) {
                    <button type="button" class="sq-btn quiet sm" (click)="store.replace(p.name, all, [])">clear</button>
                  }
                </h4>
                @switch (control(p)) {
                  @case ('buckets') {
                    @for (b of buckets(p.name); track b.value) {
                      <label class="bucket">
                        <input type="checkbox" [checked]="b.on" (change)="toggle(p.name, b.id)" />
                        <span>{{ store.bucketText(p.name, b.value) }}</span><span class="meter"><i [style.width.%]="b.share"></i></span><small>{{ b.count }}</small>
                      </label>
                    }
                  }
                  @case ('pick') {
                    <select (change)="store.replace(p.name, all, $any($event.target).value ? [{ property: p.name, op: 'eq', value: $any($event.target).value }] : [])">
                      <option value="">Any</option>
                      @for (o of options(p.name); track o[0]) {
                        <option [value]="o[0]" [selected]="store.value(p.name, 'eq') === o[0]">{{ o[1] }}</option>
                      }
                    </select>
                  }
                  @case ('range') {
                    <div class="pair">
                      <input [type]="rangeType(p)" placeholder="from" [value]="store.value(p.name, 'gte')" (change)="store.set(p.name, 'gte', $any($event.target).value)" />
                      <span>to</span>
                      <input [type]="rangeType(p)" placeholder="to" [value]="store.value(p.name, 'lte')" (change)="store.set(p.name, 'lte', $any($event.target).value)" />
                    </div>
                  }
                  @case ('boolean') {
                    <select (change)="store.set(p.name, 'eq', $any($event.target).value)">
                      <option value="">Either</option>
                      <option value="true" [selected]="store.value(p.name, 'eq') === 'true'">Yes</option>
                      <option value="false" [selected]="store.value(p.name, 'eq') === 'false'">No</option>
                    </select>
                  }
                  @default {
                    <input type="text" placeholder="contains…" [value]="store.value(p.name, 'contains')" (change)="store.set(p.name, 'contains', $any($event.target).value)" />
                  }
                }
              </section>
            }
          </div>
        </details>
        <details class="sq-menu" name="sq-proto-f">
          <summary>{{ sort() ? (sort()!.direction === 'desc' ? '↓ ' : '↑ ') + (store.property(sort()!.property)?.label ?? sort()!.property) : 'Sort' }}</summary>
          <div class="sq-pop">
            <label><input type="radio" name="sq-f-sort" [checked]="!sort()" (change)="sortBy('')" /> Relevance</label>
            @for (p of sortable(); track p.name) {
              <label><input type="radio" name="sq-f-sort" [checked]="sort()?.property === p.name" (change)="sortBy(p.name)" /> {{ p.label }}</label>
            }
            <button type="button" class="sq-btn" [disabled]="!sort()" (click)="flip()">{{ sort()?.direction === 'desc' ? 'Descending ↓' : 'Ascending ↑' }} (tap to flip)</button>
          </div>
        </details>
        <details class="sq-menu" name="sq-proto-f">
          <summary>Columns</summary>
          <div class="sq-pop">
            @for (c of store.columns(); track c.name) {
              <label><input type="checkbox" [checked]="!hidden().has(c.name)" (change)="toggleColumn(c.name)" /> {{ c.label }}</label>
            }
            @if (pathGroups().length) {
              <p class="rel-head">Related <span class="sq-badge mock" [title]="why">joined</span></p>
              @for (g of pathGroups(); track g.via) {
                <p class="rel-via">through {{ g.via }}</p>
                @for (p of g.paths; track p.key) {
                  <label><input type="checkbox" [checked]="chosen().has(p.key)" (change)="togglePath(p.key)" /> {{ p.label }}</label>
                }
              }
            }
            <button type="button" class="sq-btn" (click)="hidden.set(initialHidden()); chosen.set(none)">Reset</button>
          </div>
        </details>
        <div class="sq-seg" role="group" aria-label="View">
          <button type="button" title="Table" aria-label="Table view" [class.on]="view() === 'table'" (click)="view.set('table')">☰</button>
          <button type="button" title="Cards" aria-label="Card view" [class.on]="view() === 'cards'" (click)="view.set('cards')">▦</button>
        </div>
      </div>
      @if (focused() && completion().options.length) {
        <ul class="suggest">
          <li class="expect">{{ expecting() }}</li>
          @for (o of completion().options; track o.label; let i = $index) {
            <li [class.active]="i === active()" (mousedown)="$event.preventDefault(); pick(i, box)">
              <code class="sq-code">{{ o.label }}</code><span>{{ o.hint }}</span>
            </li>
          }
        </ul>
      }
    </div>
    @if (!(focused() && completion().options.length)) {
      @for (e of errors(); track e) {
        <sq-notice kind="error">{{ e }}</sq-notice>
      }
    }

    <div class="strip">
      @if (tabFacet(); as facet) {
        <nav class="sq-pills" aria-label="Quick filter">
          <button type="button" class="sq-pill" [class.on]="!store.clauses(facet).length" (click)="store.replace(facet, all, [])">All</button>
          @for (b of store.facets()[facet] ?? []; track b.value) {
            <button type="button" class="sq-pill" [class.on]="store.value(facet, 'eq') === b.value" (click)="store.replace(facet, all, [{ property: facet, op: 'eq', value: b.value }])">
              {{ store.bucketText(facet, b.value) }} <small class="sq-badge">{{ b.count }}</small>
            </button>
          }
        </nav>
      }
      <label class="groupby">
        Group by
        <select class="sq-input" aria-label="Group by" (change)="setGroup($any($event.target).value)">
          <option value="" [selected]="!groupBy()">None</option>
          @for (p of groupOptions(); track p.name) {
            <option [value]="p.name" [selected]="groupBy() === p.name">{{ p.label }}</option>
          }
        </select>
      </label>
      <span class="found">
        <strong>{{ store.total() }}</strong> found
        @if (store.state().filters.length || store.state().q) {
          <button type="button" class="sq-btn quiet sm" (click)="clearAll()">clear all</button>
        }
      </span>
    </div>

    @if (store.error(); as e) {
      <sq-notice kind="error" [title]="e.title + ':'">
        @for (v of e.violations; track $index) {
          {{ v.message }}.
        } @empty {
          {{ e.detail }}
        }
      </sq-notice>
    }

    @if (joinedShown()) {
      <sq-notice kind="mock" tag="joined" summary="Related values are put together in the browser, a stand-in until the API can return them.">
        See <a [href]="issue" target="_blank" rel="noopener">issue #287</a>. They cannot be sorted or filtered, and they are
        right only for the objects fetched.
      </sq-notice>
    }
    @if (groupBy() && store.total() > store.rows().length) {
      <sq-notice kind="attention">Grouped over the {{ store.rows().length }} loaded of {{ store.total() }}: the groups and their counts leave out the rest.</sq-notice>
    }

    <!-- One row's related objects, opened in place. Shared by the table and the cards. -->
    <ng-template #rel let-row>
      <div class="rel">
        @for (block of related(row); track block.label) {
          <div class="rel-block">
            <h5 class="sq-label">{{ block.label }}@if (block.derived) { <small>found from the other side</small> }</h5>
            @if (block.loading) {
              <p class="sq-hint">Loading…</p>
            } @else if (!block.cards.length) {
              <p class="sq-hint">—</p>
            }
            @for (card of block.cards; track card.id) {
              @switch (card.state) {
                @case ('loading') {
                  <div class="sq-card rcard sq-hint">Loading…</div>
                }
                @case ('missing') {
                  <div class="sq-card rcard sq-hint">This {{ card.type }} no longer exists.</div>
                }
                @default {
                  <div class="sq-card rcard">
                    <a [routerLink]="['/objects', card.type, card.id]"><strong>{{ card.title }}</strong> <small>{{ card.type }}</small></a>
                    @if (card.facts.length) {
                      <p class="facts">
                        @for (f of card.facts; track f.label) {
                          <span><i>{{ f.label }}</i> {{ f.text }}</span>
                        }
                      </p>
                    }
                    @if (card.siblings; as s) {
                      <p class="sib">{{ s.text }}</p>
                      @if (s.items.length) {
                        <ul>
                          @for (o of s.items; track o.id) {
                            <li><a [routerLink]="['/objects', o.type, o.id]">{{ o.title }}</a></li>
                          }
                          @if (s.count > s.items.length) {
                            <li><a [routerLink]="['/objects', s.type]" [queryParams]="s.query">all {{ s.count + 1 }} →</a></li>
                          }
                        </ul>
                      }
                    }
                  </div>
                }
              }
            }
            @if (block.more; as m) {
              <a class="sq-link" [routerLink]="['/objects', m.type]" [queryParams]="m.query">+ {{ m.count }} more →</a>
            } @else if (block.rest) {
              <p class="sq-hint">+ {{ block.rest }} more</p>
            }
          </div>
        }
      </div>
    </ng-template>

    @if (view() === 'table') {
      <div class="sq-table-wrap" [class.loading]="store.loading()">
        <table class="sq-table pick">
          <thead>
            <tr>
              <th class="x"><span class="sr">Related</span></th>
              @for (c of shown(); track c.name) {
                <th [class.sortable]="can(c)" [attr.aria-sort]="ariaSort(c.name)" (click)="headerSort(c)">
                  {{ c.label }} <span class="arrow">{{ arrow(c.name) }}</span>
                </th>
              }
              @for (p of joinedColumns(); track p.key) {
                <th class="joined" [title]="why">{{ p.label }} <span class="sq-badge mock">joined</span></th>
              }
            </tr>
          </thead>
          <tbody>
            @for (s of sections(); track s.key) {
              @if (s.group; as g) {
                <tr class="grp" (click)="toggleGroup(s.key)">
                  <td [attr.colspan]="span()">
                    <button type="button" class="tw" [attr.aria-expanded]="!collapsed().has(s.key)" (click)="$event.stopPropagation(); toggleGroup(s.key)">{{ collapsed().has(s.key) ? '▸' : '▾' }}</button>
                    <strong [class.quiet]="g.quiet">{{ g.title }}</strong>
                    @for (f of g.facts; track f.label) {
                      <span class="gfact"><i>{{ f.label }}</i> {{ f.text }}</span>
                    }
                    <small class="sq-badge count">{{ s.rows.length }}</small>
                    @if (g.link; as l) {
                      <a class="sq-link open" [routerLink]="l" (click)="$event.stopPropagation()">open →</a>
                    }
                  </td>
                </tr>
              }
              @if (!collapsed().has(s.key)) {
                @for (row of s.rows; track row.id) {
                  <tr [routerLink]="['/objects', store.typeName(), row.id]">
                    <td class="x">
                      <button type="button" class="tw" [attr.aria-expanded]="expanded().has(row.id)" aria-label="Show related objects" (click)="$event.stopPropagation(); toggleRow(row.id)">{{ expanded().has(row.id) ? '▾' : '▸' }}</button>
                    </td>
                    @for (c of shown(); track c.name) {
                      <td [class.num]="isNumber(c)">{{ store.cell(row, c) }}</td>
                    }
                    @for (p of joinedColumns(); track p.key) {
                      @let v = join.resolve(row, p);
                      <td class="joined" [class.quiet]="v.state !== 'ok'">{{ v.text }}</td>
                    }
                  </tr>
                  @if (expanded().has(row.id)) {
                    <tr class="exp">
                      <td [attr.colspan]="span()"><ng-container *ngTemplateOutlet="rel; context: { $implicit: row }" /></td>
                    </tr>
                  }
                }
              }
            } @empty {
              <tr><td class="sq-empty" [attr.colspan]="span()">Nothing matches. Remove a condition to widen the search.</td></tr>
            }
          </tbody>
        </table>
      </div>
    } @else {
      <div [class.loading]="store.loading()">
        @for (s of sections(); track s.key) {
          @if (s.group; as g) {
            <div class="ghead">
              <button type="button" [attr.aria-expanded]="!collapsed().has(s.key)" (click)="toggleGroup(s.key)">
                <span class="tw">{{ collapsed().has(s.key) ? '▸' : '▾' }}</span>
                <span class="gtext">
                  <strong [class.quiet]="g.quiet">{{ g.title }}</strong>
                  @if (g.facts.length) {
                    <span class="facts">
                      @for (f of g.facts; track f.label) {
                        <span><i>{{ f.label }}</i> {{ f.text }}</span>
                      }
                    </span>
                  }
                </span>
                <small class="sq-badge count">{{ s.rows.length }}</small>
              </button>
              @if (g.link; as l) {
                <a class="sq-link open" [routerLink]="l">open →</a>
              }
            </div>
          }
          @if (!collapsed().has(s.key)) {
            <div class="cards" [class.grouped]="s.group">
              @for (row of s.rows; track row.id) {
                <div class="sq-card card">
                  <a class="ctitle" [routerLink]="['/objects', store.typeName(), row.id]"><strong>{{ store.cell(row, shown()[0]) || row.id }}</strong></a>
                  @if (row.state) {
                    <span class="sq-badge state">{{ row.state }}</span>
                  }
                  <dl class="sq-kv">
                    @for (c of shown().slice(1); track c.name) {
                      @if (store.cell(row, c); as v) {
                        <div><dt>{{ c.label }}</dt><dd>{{ v }}</dd></div>
                      }
                    }
                    @for (p of joinedColumns(); track p.key) {
                      @let v = join.resolve(row, p);
                      <div class="jline"><dt>{{ p.label }} <span class="sq-badge mock">joined</span></dt><dd [class.quiet]="v.state !== 'ok'">{{ v.text }}</dd></div>
                    }
                  </dl>
                  <button type="button" class="sq-btn block relbtn" [attr.aria-expanded]="expanded().has(row.id)" (click)="toggleRow(row.id)">
                    {{ expanded().has(row.id) ? '▾ Hide related' : '▸ Related objects' }}
                  </button>
                  @if (expanded().has(row.id)) {
                    <ng-container *ngTemplateOutlet="rel; context: { $implicit: row }" />
                  }
                </div>
              }
            </div>
          }
        } @empty {
          <p class="sq-empty">Nothing matches. Remove a condition to widen the search.</p>
        }
      </div>
    }

    <footer class="sq-pager pager">
      <label>
        <span class="wide">Rows per page</span>
        <select aria-label="Rows per page" (change)="store.update({ size: +$any($event.target).value, page: 0 })">
          @for (s of sizes; track s) {
            <option [value]="s" [selected]="s === store.state().size">{{ s }}</option>
          }
        </select>
      </label>
      <span>{{ from() }}–{{ to() }} of {{ store.total() }}</span>
      <span class="pages">
        <button type="button" class="sq-btn icon wide" [disabled]="page() === 0" aria-label="First page" (click)="go(0)">«</button>
        <button type="button" class="sq-btn icon" [disabled]="page() === 0" aria-label="Previous page" (click)="go(page() - 1)">‹</button>
        <span class="wide">Page {{ page() + 1 }} of {{ pages() }}</span>
        <button type="button" class="sq-btn icon" [disabled]="page() >= pages() - 1" aria-label="Next page" (click)="go(page() + 1)">›</button>
        <button type="button" class="sq-btn icon wide" [disabled]="page() >= pages() - 1" aria-label="Last page" (click)="go(pages() - 1)">»</button>
      </span>
    </footer>
  `,
  styles: `
    /* Phone first; the wide layout is added at 901px. The look of the parts (header, menus, pills, table, cards,
       badges, notices, pager) is the shared component set; what is here is this page's own layout. */
    :host { display: block; }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .quiet { color: var(--sq-ink-500); font-weight: 400; }
    .loading { opacity: 0.55; }

    /* The one bar: find and where, as two halves of one field. */
    .onebar { position: relative; display: grid; gap: 8px; margin: 0 0 8px; }
    .combo { display: grid; border: 2px solid var(--sq-brand-600); border-radius: var(--sq-radius-md); background: var(--sq-paper-0); overflow: hidden; }
    .combo.bad { border-color: var(--sq-danger); }
    .combo label { display: flex; align-items: center; gap: 8px; padding: 0 12px; min-width: 0; }
    .combo .cond { border-top: 1px solid var(--sq-line); }
    .combo span { font-weight: 600; font-size: var(--sq-text-sm); color: var(--sq-brand-700); }
    .combo input { flex: 1; min-width: 0; min-height: 40px; border: 0 !important; box-shadow: none !important; background: transparent; padding: 0; }
    .combo .cond input { font-family: var(--sq-font-mono); }
    .clear { border: 0 !important; background: none !important; font-size: 18px; padding: 0 8px; }
    /* On phones the popovers hang from the whole row, not from one narrow button, so none is cut off at the screen edge. */
    .acts { position: relative; display: flex; gap: 8px; align-items: center; }
    .acts .sq-menu { position: static; flex: 1; min-width: 0; }
    .acts .sq-menu > summary { display: block; padding: 0 8px; line-height: 38px; text-align: center; overflow: hidden; text-overflow: ellipsis; }
    .sq-pop { max-height: 60vh; overflow: auto; }
    .sq-pop.rail { display: block; width: min(320px, 88vw); padding: 4px 12px; }
    .acts .sq-menu:nth-of-type(n + 2) .sq-pop { left: auto; right: 0; }
    .rel-head { margin: 8px 0 0; padding: 8px 8px 0; border-top: 1px solid var(--sq-line); font-size: var(--sq-text-sm); font-weight: 600; }
    .rel-via { margin: 4px 0 0; padding: 0 8px; font-size: var(--sq-text-xs); color: var(--sq-ink-500); }
    /* The filters popover: one section per field. */
    section { padding: 12px 0; border-top: 1px solid var(--sq-line); }
    section:first-child { border-top: 0; }
    h4 { margin: 0 0 8px; display: flex; align-items: center; justify-content: space-between; font-size: var(--sq-text-sm); }
    .bucket { display: grid; grid-template-columns: 20px 1fr 56px 28px; align-items: center; gap: 8px; font-size: var(--sq-text-md); padding: 4px 0; }
    .meter { height: 6px; background: var(--sq-paper-200); border-radius: 3px; overflow: hidden; }
    .meter i { display: block; height: 100%; background: var(--sq-brand-600); }
    .bucket small { text-align: right; color: var(--sq-ink-500); }
    .pair { display: flex; gap: 8px; align-items: center; }
    .pair span { flex: none; }
    .pair input, section select, section input[type='text'] { width: 100%; min-width: 0; box-sizing: border-box; padding: 8px; }
    /* What may come next while typing a condition. */
    .suggest { list-style: none; margin: 4px 0 0; padding: 4px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); box-shadow: var(--sq-shadow-2); background: var(--sq-paper-0); max-height: 44vh; overflow: auto; position: absolute; top: 100%; left: 0; right: 0; z-index: 25; }
    .suggest li { display: flex; justify-content: space-between; gap: 12px; padding: 8px 12px; border-radius: var(--sq-radius-sm); cursor: pointer; }
    .suggest li.active { background: var(--sq-brand-100); }
    .suggest .expect { font: 600 var(--sq-text-xs) / 1.5 var(--sq-font-body); text-transform: uppercase; letter-spacing: 0.05em; color: var(--sq-ink-500); padding: 4px 12px; cursor: default; }
    .suggest span { color: var(--sq-ink-500); font-size: var(--sq-text-sm); }

    .strip { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin-bottom: 12px; }
    .strip .sq-pills { flex: 1 1 100%; }
    .groupby { display: inline-flex; align-items: center; gap: 8px; min-width: 0; font-size: var(--sq-text-sm); color: var(--sq-ink-700); white-space: nowrap; }
    .groupby select { width: auto; max-width: 180px; }
    .found { font-size: var(--sq-text-md); white-space: nowrap; }

    /* Table: the twisty column, joined columns, group rows and the row opened in place. */
    th.sortable { cursor: pointer; }
    .arrow { color: var(--sq-brand-600); }
    .tw { border: 0 !important; background: none !important; min-height: 0 !important; padding: 4px 8px; font-size: 14px; color: var(--sq-brand-700); }
    .sq-table th.x, .sq-table td.x { width: 32px; padding: 4px 0 4px 8px; }
    th.joined, td.joined { background: var(--sq-paper-50); }
    th.joined { cursor: help; }
    tr.grp td { background: var(--sq-paper-100); padding: 8px 12px 8px 4px; white-space: normal; }
    .sq-table.pick tr.grp:hover { background: none; }
    .gfact, .facts span { display: inline-block; margin-left: 12px; font-size: var(--sq-text-sm); color: var(--sq-ink-700); }
    .gfact i, .facts i { font-style: normal; font-size: var(--sq-text-xs); color: var(--sq-ink-500); }
    .count { margin-left: 12px; }
    .open { margin-left: 12px; white-space: nowrap; }
    .sq-table.pick tr.exp, .sq-table.pick tr.exp:hover { background: var(--sq-paper-50); cursor: default; }
    tr.exp td { white-space: normal; padding: 12px 16px 16px 48px; }

    /* One row's related objects, in the table and on a card. */
    .rel { display: grid; gap: 12px; }
    .rel-block { min-width: 0; }
    .rel h5 { margin: 0 0 4px; }
    .rel h5 small { margin-left: 8px; font-weight: 400; text-transform: none; letter-spacing: 0; }
    .rcard { padding: 8px 12px; border-left: 3px solid var(--sq-brand-600); border-radius: var(--sq-radius-sm); margin-bottom: 8px; font-size: var(--sq-text-sm); overflow-wrap: anywhere; }
    .rcard small { display: inline-block; margin-left: 8px; color: var(--sq-ink-500); font-size: var(--sq-text-xs); }
    .rcard .facts { margin: 4px 0 0; }
    .rcard .facts span { margin: 0 12px 0 0; }
    .rcard .sib { margin: 8px 0 0; padding-top: 8px; border-top: 1px solid var(--sq-line); color: var(--sq-ink-700); }
    .rcard ul { margin: 4px 0 0; padding-left: 16px; line-height: 1.7; }

    /* Cards, and the heading of a group of them. */
    .cards { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
    .cards.grouped { margin-bottom: 16px; }
    .card { overflow-wrap: anywhere; }
    .card .sq-badge.state { float: right; }
    .card dl { margin-top: 12px; }
    .ctitle { color: inherit !important; text-decoration: none; }
    .jline { grid-column: 1 / -1; }
    .relbtn { margin-top: 12px; justify-content: flex-start; color: var(--sq-brand-700); }
    .card .rel { margin-top: 12px; }
    .ghead { display: flex; align-items: center; gap: 8px; margin: 12px 0 8px; padding: 4px 12px 4px 0; background: var(--sq-paper-100); border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); }
    .ghead button { flex: 1; min-width: 0; display: flex; align-items: center; gap: 4px; border: 0; background: none; text-align: left; padding: 4px 0; }
    .ghead .gtext { flex: 1; min-width: 0; display: grid; gap: 2px; overflow-wrap: anywhere; }
    .ghead .facts span { margin: 0 12px 0 0; }
    .ghead .count, .ghead .open { margin-left: 0; flex: none; }

    /* Pinned: sticks to the bottom of the scrolling mat-sidenav-content while the results pass under it, and
       comes to rest in its own place after the last row. Below the popovers (30) and the suggestions (25). */
    .pager { position: sticky; bottom: 0; z-index: 20; flex-wrap: nowrap; margin-top: 12px; padding: 8px 0; background: var(--sq-paper-50); border-top: 1px solid var(--sq-line); box-shadow: 0 -6px 12px -8px rgb(from var(--sq-ink-900) r g b / 0.25); }
    .pager .wide { display: none; }
    @media (min-width: 901px) {
      .onebar { grid-template-columns: minmax(0, 1fr) auto; align-items: stretch; }
      .combo { grid-template-columns: minmax(180px, 1fr) minmax(0, 2.4fr); }
      .combo .cond { border-top: 0; border-left: 1px solid var(--sq-line); }
      .acts .sq-menu { position: relative; flex: none; }
      .acts .sq-menu > summary { padding: 0 16px; line-height: 34px; }
      .strip .sq-pills { flex: 1 1 auto; }
      .suggest { right: auto; min-width: 440px; }
      .cards { grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); }
      .pager .wide { display: revert; }
      .pager .sq-btn.wide { display: inline-flex; }
      .rel { grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; align-items: start; }
      /* The table can be wider than the page; the opened row stays in view instead of stretching with it. */
      tr.exp .rel { position: sticky; left: 48px; width: min(880px, calc(100vw - 380px)); }
      .jline { grid-column: auto; }
    }
  `,
})
export class ProtoBrowseF extends ProtoBrowseE {
  protected readonly join = inject(ProtoJoin);
  /** Remembers this list's URL (type, filters, sort, page) so the object page opened from it can come back. */
  private readonly remembered = (() => {
    const router = inject(Router);
    const save = () => {
      const [path, query = ''] = router.url.split('?');
      const parts = path.split('/');
      if (parts.length === 3 && parts[1] === 'objects' && resolveVariant(new URLSearchParams(query).get('variant'), 'F') === 'F') {
        sessionStorage.setItem(RESULTS_KEY + decodeURIComponent(parts[2]), router.url);
      }
    };
    save();
    return router.events.pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed()).subscribe(save);
  })();
  protected readonly why = WHY;
  protected readonly issue = JOIN_ISSUE_URL;
  protected readonly none: ReadonlySet<string> = new Set();

  // 1. Related columns
  protected readonly chosen = signal<ReadonlySet<string>>(this.none);
  protected readonly paths = computed(() => this.join.paths(this.store.typeName()));
  protected readonly joinedColumns = computed(() => this.paths().filter((p) => this.chosen().has(p.key)));
  protected readonly pathGroups = computed(() => {
    const groups = new Map<string, JoinPath[]>();
    for (const p of this.paths()) {
      groups.set(p.via, [...(groups.get(p.via) ?? []), p]);
    }
    return [...groups].map(([via, paths]) => ({ via, paths }));
  });
  protected readonly span = computed(() => 1 + this.shown().length + this.joinedColumns().length);

  // 2. Group by
  protected readonly groupBy = signal('');
  private sizeBeforeGrouping: number | null = null;
  protected readonly collapsed = signal<ReadonlySet<string>>(this.none);
  protected readonly groupOptions = computed<PropertyResponse[]>(() => {
    const facet = this.tabFacet();
    return [
      ...this.store.columns().filter((c) => isRelationshipProperty(c) && c.cardinalityMax === 1),
      ...this.store.columns().filter((c) => c.name === facet),
    ];
  });
  protected readonly sections = computed<Section[]>(() => {
    const rows = this.store.rows();
    const property = this.store.property(this.groupBy());
    if (!property) {
      return rows.length ? [{ key: '', group: null, rows }] : [];
    }
    const byKey = new Map<string, BusinessObjectResponse[]>();
    for (const row of rows) {
      const key = idsOf(row.properties[property.name])[0] ?? '';
      byKey.set(key, [...(byKey.get(key) ?? []), row]);
    }
    return [...byKey]
      .map(([key, members]) => ({ key: key || '(none)', group: this.groupHead(property, key), rows: members }))
      .sort((a, b) => Number(a.group.quiet) - Number(b.group.quiet) || a.group.title.localeCompare(b.group.title));
  });

  // 3. Expandable rows
  protected readonly expanded = signal<ReadonlySet<string>>(this.none);

  /** True when anything on the page was joined in the browser, so the explanation shows once. */
  protected readonly joinedShown = computed(() => {
    const grouped = this.store.property(this.groupBy());
    return this.joinedColumns().length > 0 || this.expanded().size > 0 || (grouped !== undefined && isRelationshipProperty(grouped));
  });

  protected togglePath(key: string): void {
    this.chosen.update((set) => flip(set, key));
  }

  protected toggleGroup(key: string): void {
    this.collapsed.update((set) => flip(set, key));
  }

  protected toggleRow(id: string): void {
    this.expanded.update((set) => flip(set, id));
  }

  /** Grouping happens over the rows loaded, so it asks for as many as the API gives in one page. */
  protected setGroup(name: string): void {
    this.groupBy.set(name);
    this.collapsed.set(this.none);
    const size = this.store.state().size;
    if (name && size < 200) {
      this.sizeBeforeGrouping = size;
      this.store.update({ size: 200, page: 0 });
    } else if (!name && this.sizeBeforeGrouping !== null) {
      this.store.update({ size: this.sizeBeforeGrouping, page: 0 });
      this.sizeBeforeGrouping = null;
    }
  }

  private groupHead(property: PropertyResponse, key: string): Group {
    if (key === '') {
      return { title: `No ${property.label}`, facts: [], link: null, quiet: true };
    }
    if (!isRelationshipProperty(property)) {
      return { title: readable(key), facts: [], link: null, quiet: false };
    }
    const type = targetName(property.targetTypeIri);
    const object = this.join.peek(type, key);
    if (object === 'loading') {
      return { title: 'Loading…', facts: [], link: null, quiet: true };
    }
    if (object === 'missing') {
      return { title: `A ${type} that no longer exists`, facts: [], link: null, quiet: true };
    }
    return { title: displayLabel(object), facts: this.join.facts(object), link: ['/objects', object.type, object.id], quiet: false };
  }

  /** What one row is related to. Reads the join cache; whatever is missing starts loading and the page re-renders. */
  protected related(row: BusinessObjectResponse): RelatedBlock[] {
    const own = this.store.typeName();
    const ownLabel = this.store.type()?.label ?? own;
    return this.store.columns().filter(isRelationshipProperty).map((p) => {
      const type = targetName(p.targetTypeIri);
      const ids = idsOf(row.properties[p.name]);
      const block: RelatedBlock = { label: p.label, loading: false, derived: false, cards: [], more: null, rest: 0 };
      if (p.cardinalityMax === 1) {
        return { ...block, cards: ids.slice(0, 1).map((id) => this.card(type, id, this.siblings(own, ownLabel, p, id, row.id))) };
      }
      // Many values. When the row holds none but the relationship has an inverse, look from the other side.
      const inverse = p.inverseIri ? this.join.type(type)?.properties.find((q) => q.iri === p.inverseIri) : undefined;
      if (ids.length === 0 && inverse) {
        const found = this.join.peekWhere(type, inverse, row.id);
        if (found === 'loading') {
          return { ...block, loading: true };
        }
        const cards = found.items.slice(0, LISTED).map((o) => this.card(o.type, o.id, null));
        const count = found.total - cards.length;
        const linkable = inverse.cardinalityMax === 1;
        return {
          ...block,
          derived: found.total > 0,
          cards,
          more: count > 0 && linkable ? { type, query: { [`filter[${inverse.name}][eq]`]: row.id }, count } : null,
          rest: count > 0 && !linkable ? count : 0,
        };
      }
      return { ...block, cards: ids.slice(0, LISTED).map((id) => this.card(type, id, null)), rest: Math.max(0, ids.length - LISTED) };
    });
  }

  private card(type: string, id: string, siblings: RelatedCard['siblings']): RelatedCard {
    const object = this.join.peek(type, id);
    if (object === 'loading' || object === 'missing') {
      return { state: object, type, id, title: '', facts: [], siblings: null };
    }
    return { state: 'ok', type: object.type, id, title: displayLabel(object), facts: this.join.facts(object), siblings };
  }

  private siblings(own: string, ownLabel: string, p: PropertyResponse, targetId: string, rowId: string): RelatedCard['siblings'] {
    const found = this.join.peekWhere(own, p, targetId);
    if (found === 'loading' || !isRelationshipProperty(p)) {
      return null;
    }
    const count = Math.max(0, found.total - 1);
    const target = this.join.type(targetName(p.targetTypeIri))?.label ?? targetName(p.targetTypeIri);
    const items = found.items.filter((o) => o.id !== rowId).slice(0, LISTED).map((o) => ({ type: o.type, id: o.id, title: displayLabel(o) }));
    return {
      text: count === 0 ? `No other ${ownLabel} is linked to this ${target}.` : `${count} other ${ownLabel}${count === 1 ? '' : 's'} linked to this ${target}${items.length < count ? `, first ${items.length} listed` : ''}:`,
      count,
      items,
      type: own,
      query: { [`filter[${p.name}][eq]`]: targetId },
    };
  }
}

function flip(set: ReadonlySet<string>, key: string): ReadonlySet<string> {
  const next = new Set(set);
  if (!next.delete(key)) {
    next.add(key);
  }
  return next;
}
