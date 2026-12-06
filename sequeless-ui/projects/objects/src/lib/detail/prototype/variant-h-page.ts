/**
 * PROTOTYPE, throwaway. Variant H, "Object page": a designed read view of one object. The object's own name
 * is the title, actions sit at the top, fields are label and value pairs grouped under headings, and the
 * related objects (variant G's content) are part of the page.
 *
 * Nothing about editing is rewritten: the class extends the real SqObjectDetail, so Edit, Save, Cancel,
 * Delete and the conflict dialog are its own methods, and the form is the real SqObjectForm. The transition
 * buttons extend the real SqTransitionsPanel the same way. Only the templates are new.
 */
import { NgComponentOutlet } from '@angular/common';
import { afterNextRender, Component, computed, effect, ElementRef, inject, Injector, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import type { UrlTree } from '@angular/router';
import { isAttributeProperty, isRelationshipProperty } from '@sequeless/core-api';
import type { BusinessObjectResponse, Datatype, PropertyResponse } from '@sequeless/core-api';
import { landingCrumb, scrollPageToTop, SqPageHeader, SqProblemBanner } from '@sequeless/ui-kit';

import { visibleColumns } from '../../browse/browse-columns';
import { displayLabel, idsOf, ProtoJoin, RESULTS_KEY, targetName } from '../../browse/prototype/proto-join';
import type { Neighbours } from '../../browse/prototype/proto-join';
import { SqObjectDetail } from '../object-detail.component';
import { ObjectDetailStore } from '../object-detail.store';
import { SqObjectForm } from '../object-form';
import { SqTransitionsPanel } from '../transitions-panel';
import { ProtoRelated } from './variant-g-related';

const CHIPS = 6;

interface Chip {
  type: string;
  id: string;
  text: string;
  state: 'ok' | 'loading' | 'missing';
}

interface Cell {
  name: string;
  label: string;
  marker: string | null;
  markerTitle: string;
  kind: 'empty' | 'text' | 'long' | 'chips';
  texts: readonly string[];
  chips: readonly Chip[];
  more: number;
  numeric: boolean;
}

interface Section {
  title: string;
  cells: readonly Cell[];
}

/** The real transitions panel with a template that fits the action row: unavailable ones say why. */
@Component({
  selector: 'sq-proto-h-transitions',
  template: `
    @for (t of transitions(); track t.name) {
      <button type="button" class="sq-btn" [disabled]="!t.available" [attr.data-transition]="t.name" (click)="fire(t.name)">{{ words(t.name) }}</button>
    }
    @for (t of transitions(); track t.name) {
      @if (!t.available) {
        <p class="sq-hint why"><strong>{{ words(t.name) }}</strong> is not available{{ t.reason ? ': ' + t.reason : ' from this state.' }}</p>
      }
    }
    @if (transitionError(); as detail) {
      <p class="sq-hint why bad" role="alert" data-transition-error>{{ detail }}</p>
    }
  `,
  styles: `
    :host { display: contents; }
    .why { flex: 1 1 100%; }
    .why.bad { color: var(--sq-danger); }
  `,
})
export class ProtoTransitionsH extends SqTransitionsPanel {
  protected words(name: string): string {
    const spaced = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');
    return spaced.charAt(0).toUpperCase() + spaced.slice(1);
  }
}

@Component({
  selector: 'sq-proto-object-page',
  imports: [MatButtonModule, NgComponentOutlet, RouterLink, SqObjectForm, SqProblemBanner, ProtoTransitionsH, ProtoRelated, SqPageHeader],
  providers: [ObjectDetailStore],
  template: `
    @if (store.error(); as error) {
      <sq-problem-banner [problems]="error" />
    }
    @if (store.object(); as object) {
      @if (store.type(); as type) {
        <sq-page-header [title]="title()" [crumbs]="crumbs()">
          @if (stateLabel(); as s) {
            <span sqTitleExtra class="sq-badge state" title="Current state">{{ s }}</span>
          }
          <p class="sq-hint audit">
            <span>Created {{ when(object.audit.createdAt) }} by {{ object.audit.createdBy }}</span>
            @if (object.audit.updatedAt !== object.audit.createdAt) {
              <span>Updated {{ when(object.audit.updatedAt) }} by {{ object.audit.updatedBy }}</span>
            }
            <span>Version {{ object.version }}</span>
          </p>
        </sq-page-header>

        <div class="sq-actions actions">
          @if (editing()) {
            <button type="button" class="sq-btn primary" data-action="save" (click)="save()">Save</button>
            <button type="button" class="sq-btn" data-action="cancel" (click)="cancel()">Cancel</button>
            <span class="sq-hint mode">Editing: nothing is stored until you save.</span>
          } @else {
            <button type="button" class="sq-btn primary" data-action="edit" (click)="startEdit()">Edit</button>
            <sq-proto-h-transitions />
          }
        </div>

        @if (editing()) {
          <section class="sq-card panel editing">
            <h3 class="sq-h3">Edit {{ type.label }}</h3>
            <sq-object-form [type]="type" [form]="form()" />
            <div class="sq-actions formacts">
              <button type="button" class="sq-btn primary" data-action="save" (click)="save()">Save</button>
              <button type="button" class="sq-btn" data-action="cancel" (click)="cancel()">Cancel</button>
            </div>
          </section>
        } @else {
          @for (s of sections(); track s.title) {
            <section class="sq-card panel">
              <h3 class="sq-h3">{{ s.title }}</h3>
              <dl class="sq-kv rows">
                @for (c of s.cells; track c.name) {
                  <div class="cell" [class.long]="c.kind === 'long'" [class.wide]="c.kind === 'chips' && c.chips.length > 2">
                    <dt>
                      {{ c.label }}
                      @if (c.marker) {
                        <span class="sq-badge" [attr.title]="c.markerTitle">{{ c.marker }}</span>
                      }
                    </dt>
                    <dd [class.num]="c.numeric">
                      @switch (c.kind) {
                        @case ('empty') {
                          <span class="dash" aria-label="No value">—</span>
                        }
                        @case ('chips') {
                          <span class="sq-chips">
                            @for (chip of c.chips; track chip.id) {
                              @if (chip.state === 'ok') {
                                <a class="sq-chip" [routerLink]="['/objects', chip.type, chip.id]">{{ chip.text }}<i aria-hidden="true">›</i></a>
                              } @else {
                                <span class="sq-chip quiet">{{ chip.text }}</span>
                              }
                            }
                            @if (c.more) {
                              <a class="sq-link morechip" href="#" (click)="$event.preventDefault(); toRelated()">+ {{ c.more }} more below</a>
                            }
                          </span>
                        }
                        @default {
                          @for (t of c.texts; track $index) {
                            <span class="value">{{ t }}</span>
                          }
                        }
                      }
                    </dd>
                  </div>
                }
              </dl>
            </section>
          }
        }

        <sq-proto-related id="sq-h-related" [typeName]="typeName()" [objectId]="object.id" variant="H" [embedded]="true" />

        <details class="sq-card sq-more more">
          <summary>More <small>signals, refresh, delete</small></summary>
          <h4 class="sq-label">Signals</h4>
          <p class="sq-hint">Send this object a signal its type listens for in its current state. Refresh reads the object again.</p>
          <div class="signals"><ng-container *ngComponentOutlet="signalsPanel" /></div>
          <h4 class="sq-label">Delete</h4>
          <p class="sq-hint">Removes this {{ type.label }} for good. You are asked to confirm.</p>
          <button type="button" class="sq-btn danger" data-action="delete" (click)="delete()">Delete this {{ type.label }}</button>
        </details>
      }
    } @else if (!store.error()) {
      <p class="sq-hint">Loading…</p>
    }
  `,
  styles: `
    /* Phone first; the wide layout is added at 901px. The look of the parts is the shared component set. */
    :host { display: block; padding-bottom: 48px; }
    .audit { display: flex; flex-wrap: wrap; gap: 0 16px; margin-top: 8px; }
    .actions { margin-bottom: 16px; }
    .mode { flex: 1 1 100%; }
    .panel { margin-bottom: 16px; }
    .panel .sq-h3 { margin-bottom: 4px; }
    dl.sq-kv > .cell.long, dl.sq-kv > .cell.wide { grid-template-columns: minmax(0, 1fr); gap: 4px; }
    dt .sq-badge { margin-left: 4px; }
    .value { display: block; white-space: pre-line; }
    .value + .value { margin-top: 4px; }
    .dash { color: var(--sq-ink-300); }
    .morechip { align-self: center; }

    .formacts { margin-top: 16px; }
    .editing .sq-h3 { margin-bottom: 16px; }
    /* The real form, only widened to the panel so it stops being a half-width column. */
    .editing ::ng-deep mat-form-field { width: 100%; }
    .editing ::ng-deep mat-expansion-panel { margin-bottom: 8px; }

    .more { margin-bottom: 16px; }
    .more .sq-label { margin: 0 0 4px; }
    .more .sq-hint { margin-bottom: 12px; }
    .signals { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 24px; font-size: var(--sq-text-sm); color: var(--sq-ink-700); }
    .signals ::ng-deep textarea { max-width: 100%; box-sizing: border-box; }

    @media (min-width: 901px) {
      .panel .sq-h3 { margin-bottom: 16px; }
      /* Wide: the rows become a three-column grid, label over value. */
      dl.sq-kv.rows { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
      dl.sq-kv > .cell, dl.sq-kv > .cell:last-child { display: block; padding: 0; border: 0; }
      dl.sq-kv > .cell.long { grid-column: 1 / -1; max-width: 80ch; }
      dl.sq-kv > .cell.wide { grid-column: 1 / -1; }
      dt { margin-bottom: 4px; }
      .editing { max-width: 720px; }
    }
  `,
})
export class ProtoObjectPage extends SqObjectDetail {
  private readonly join = inject(ProtoJoin);
  private readonly pageRouter = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** The related objects, as the Related section collects them; used for relationships that are kept on the other side. */
  private readonly around = signal<readonly Neighbours[]>([]);

  constructor() {
    super();
    // Re-centring on a related object makes a new page of this one; it starts at the top.
    scrollPageToTop();
    effect(() => {
      const object = this.store.object();
      if (object) {
        void this.join.neighbourhood(object.type, object.id).then((groups) => this.around.set(groups));
      }
    });
  }

  /** The first visible field, as the cards in the results list use; then the usual name fields; then the id. */
  protected readonly title = computed(() => {
    const [type, object] = [this.store.type(), this.store.object()];
    if (!type || !object) {
      return '';
    }
    const first = visibleColumns(type)[0];
    const own = first && isAttributeProperty(first) ? idsOf(object.properties[first.name])[0] : undefined;
    return own || displayLabel(object);
  });

  protected readonly stateLabel = computed(() => {
    const [type, object] = [this.store.type(), this.store.object()];
    if (!type?.stateMachine || !object?.state) {
      return null;
    }
    return type.stateMachine.states.find((s) => s.name === object.state)?.label ?? object.state;
  });

  /** Fields in display order, under their group; a group sits where its first field does. */
  protected readonly sections = computed<Section[]>(() => {
    const [type, object] = [this.store.type(), this.store.object()];
    if (!type || !object) {
      return [];
    }
    const sections = new Map<string, Cell[]>();
    for (const p of visibleColumns(type)) {
      const cell = this.cell(p, object);
      // The field that is already the page title is not said twice.
      if (cell.kind === 'text' && cell.texts.length === 1 && cell.texts[0] === this.title() && p === visibleColumns(type)[0]) {
        continue;
      }
      const key = p.group ?? 'Details';
      sections.set(key, [...(sections.get(key) ?? []), cell]);
    }
    return [...sections].map(([title, cells]) => ({ title, cells }));
  });

  /** Back to browse variant F with the query it had, when F was where the visit started. */
  protected readonly results = computed<UrlTree>(() => {
    const saved = sessionStorage.getItem(RESULTS_KEY + this.typeName());
    return this.pageRouter.parseUrl(saved ?? `/objects/${encodeURIComponent(this.typeName())}`);
  });

  protected readonly crumbs = computed(() => [landingCrumb('objects'), { label: this.store.type()?.label ?? this.typeName(), link: this.results() }, { label: this.title() }]);

  protected startEdit(): void {
    this.edit();
    // The real form keeps its groups in closed accordions; open them so no field hides while editing.
    afterNextRender(
      () => this.host.nativeElement.querySelectorAll<HTMLElement>('mat-expansion-panel-header[aria-expanded="false"]').forEach((h) => h.click()),
      { injector: this.injector },
    );
  }

  protected toRelated(): void {
    this.host.nativeElement.querySelector('#sq-h-related')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected when(iso: string): string {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? iso : DATE_TIME.format(date);
  }

  private cell(p: PropertyResponse, object: BusinessObjectResponse): Cell {
    const raw = idsOf(object.properties[p.name]).filter((v) => v !== '');
    const base = {
      name: p.name,
      label: p.label,
      marker: p.derivation ? 'computed' : p.readOnly ? 'read-only' : null,
      markerTitle: p.derivation ? `Worked out by the system: ${p.derivation.summary}` : 'Set by the system; it cannot be edited here.',
      texts: [] as string[],
      chips: [] as Chip[],
      more: 0,
      numeric: false,
    };
    // A relationship kept on the other object (a project's tasks point to it): empty here, but not really empty.
    const derived = raw.length === 0 ? this.around().find((g) => g.key === `out:${p.name}` && g.derived) : undefined;
    if (derived) {
      const chips = derived.items.slice(0, CHIPS).map((o): Chip => ({ type: o.type, id: o.id, text: displayLabel(o), state: 'ok' }));
      return { ...base, kind: 'chips', chips, more: derived.total - chips.length, marker: 'from the other side', markerTitle: 'Empty on this object; these point to it through the other side of the relationship.' };
    }
    if (raw.length === 0) {
      return { ...base, kind: 'empty' };
    }
    if (isRelationshipProperty(p)) {
      const type = targetName(p.targetTypeIri);
      const chips = raw.slice(0, CHIPS).map((id): Chip => {
        const found = this.join.peek(type, id);
        return found === 'loading'
          ? { type, id, text: 'Loading…', state: 'loading' }
          : found === 'missing'
            ? { type, id, text: `${type} no longer exists`, state: 'missing' }
            : { type: found.type, id, text: displayLabel(found), state: 'ok' };
      });
      return { ...base, kind: 'chips', chips, more: raw.length - chips.length };
    }
    const texts = raw.map((v) => format(p.datatype, v));
    const long = texts.some((t) => t.length > 48 || t.includes('\n')) || (p.datatype === 'STRING' && p.name === 'description');
    return { ...base, kind: long ? 'long' : 'text', texts, numeric: NUMERIC.has(p.datatype) };
  }
}

const NUMERIC: ReadonlySet<Datatype> = new Set<Datatype>(['INTEGER', 'LONG', 'DECIMAL', 'DOUBLE']);
const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const DATE_TIME = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const NUMBER = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });

function format(datatype: Datatype, value: string): string {
  switch (datatype) {
    case 'BOOLEAN':
      return value === 'true' ? 'Yes' : value === 'false' ? 'No' : value;
    case 'INTEGER':
    case 'LONG':
    case 'DECIMAL':
    case 'DOUBLE': {
      const n = Number(value);
      return Number.isFinite(n) ? NUMBER.format(n) : value;
    }
    case 'DATE': {
      // A plain date has no time zone: build it in local time so it does not slip a day.
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
      return m ? DATE.format(new Date(+m[1], +m[2] - 1, +m[3])) : value;
    }
    case 'DATE_TIME': {
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? value : DATE_TIME.format(date);
    }
    default:
      return value;
  }
}
