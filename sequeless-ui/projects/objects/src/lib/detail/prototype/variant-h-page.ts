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
import { landingCrumb, scrollPageToTop, SqProblemBanner, SqPrototypeCrumbs } from '@sequeless/ui-kit';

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
      <button type="button" class="btn" [disabled]="!t.available" [attr.data-transition]="t.name" (click)="fire(t.name)">{{ words(t.name) }}</button>
    }
    @for (t of transitions(); track t.name) {
      @if (!t.available) {
        <p class="why"><strong>{{ words(t.name) }}</strong> is not available{{ t.reason ? ': ' + t.reason : ' from this state.' }}</p>
      }
    }
    @if (transitionError(); as detail) {
      <p class="why bad" role="alert" data-transition-error>{{ detail }}</p>
    }
  `,
  styles: `
    :host { display: contents; }
    .btn { min-height: 40px; padding: 0 16px; border: 1px solid var(--sq-ink-300); border-radius: var(--sq-radius-pill); background: var(--sq-paper-0); color: var(--sq-ink-900); font: 600 var(--sq-text-sm) var(--sq-font-body); cursor: pointer; }
    .btn:hover:not(:disabled) { border-color: var(--sq-brand-600); color: var(--sq-brand-700); }
    .btn:disabled { color: var(--sq-ink-500); background: var(--sq-paper-100); border-style: dashed; cursor: not-allowed; }
    .why { flex: 1 1 100%; margin: 0; font-size: 12px; line-height: 1.4; color: var(--sq-ink-500); }
    .why strong { color: var(--sq-ink-700); font-weight: 600; }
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
  imports: [MatButtonModule, NgComponentOutlet, RouterLink, SqObjectForm, SqProblemBanner, ProtoTransitionsH, ProtoRelated, SqPrototypeCrumbs],
  providers: [ObjectDetailStore],
  template: `
    @if (store.error(); as error) {
      <sq-problem-banner [problems]="error" />
    }
    @if (store.object(); as object) {
      @if (store.type(); as type) {
        <header class="hero">
          <sq-proto-crumbs [crumbs]="crumbs()" />
          <div class="titleline">
            <h2>{{ title() }}</h2>
            @if (stateLabel(); as s) {
              <span class="state" title="Current state">{{ s }}</span>
            }
          </div>
          <p class="audit">
            <span>Created {{ when(object.audit.createdAt) }} by {{ object.audit.createdBy }}</span>
            @if (object.audit.updatedAt !== object.audit.createdAt) {
              <span>Updated {{ when(object.audit.updatedAt) }} by {{ object.audit.updatedBy }}</span>
            }
            <span>Version {{ object.version }}</span>
          </p>
        </header>

        <div class="actions">
          @if (editing()) {
            <button type="button" class="btn primary" data-action="save" (click)="save()">Save</button>
            <button type="button" class="btn" data-action="cancel" (click)="cancel()">Cancel</button>
            <span class="mode">Editing: nothing is stored until you save.</span>
          } @else {
            <button type="button" class="btn primary" data-action="edit" (click)="startEdit()">Edit</button>
            <sq-proto-h-transitions />
          }
        </div>

        @if (editing()) {
          <section class="panel editing">
            <h3>Edit {{ type.label }}</h3>
            <sq-object-form [type]="type" [form]="form()" />
            <div class="formacts">
              <button type="button" class="btn primary" data-action="save" (click)="save()">Save</button>
              <button type="button" class="btn" data-action="cancel" (click)="cancel()">Cancel</button>
            </div>
          </section>
        } @else {
          @for (s of sections(); track s.title) {
            <section class="panel">
              <h3>{{ s.title }}</h3>
              <dl>
                @for (c of s.cells; track c.name) {
                  <div class="cell" [class.long]="c.kind === 'long'" [class.wide]="c.kind === 'chips' && c.chips.length > 2">
                    <dt>
                      {{ c.label }}
                      @if (c.marker) {
                        <span class="marker" [attr.title]="c.markerTitle">{{ c.marker }}</span>
                      }
                    </dt>
                    <dd [class.num]="c.numeric">
                      @switch (c.kind) {
                        @case ('empty') {
                          <span class="dash" aria-label="No value">—</span>
                        }
                        @case ('chips') {
                          <span class="chips">
                            @for (chip of c.chips; track chip.id) {
                              @if (chip.state === 'ok') {
                                <a class="chip" [routerLink]="['/objects', chip.type, chip.id]" [queryParams]="{ variant: 'H' }">{{ chip.text }}<i aria-hidden="true">›</i></a>
                              } @else {
                                <span class="chip quiet">{{ chip.text }}</span>
                              }
                            }
                            @if (c.more) {
                              <a class="morechip" href="#" (click)="$event.preventDefault(); toRelated()">+ {{ c.more }} more below</a>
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

        <details class="panel more">
          <summary>More <small>signals, refresh, delete</small></summary>
          <h4>Signals</h4>
          <p class="hint">Send this object a signal its type listens for in its current state. Refresh reads the object again.</p>
          <div class="signals"><ng-container *ngComponentOutlet="signalsPanel" /></div>
          <h4>Delete</h4>
          <p class="hint">Removes this {{ type.label }} for good. You are asked to confirm.</p>
          <button type="button" class="btn danger" data-action="delete" (click)="delete()">Delete this {{ type.label }}</button>
        </details>
      }
    } @else if (!store.error()) {
      <p class="loading">Loading…</p>
    }
  `,
  styles: `
    /* Phone first; the wide layout is added at 901px. One spacing scale: 4 / 8 / 12 / 16 / 24. */
    :host { display: block; padding-bottom: 88px; }
    .loading { color: var(--sq-ink-500); }
    .hero { margin-bottom: 16px; }
    .titleline { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
    h2 { margin: 0; font-family: var(--sq-font-brand); font-size: var(--sq-text-xl); line-height: 1.2; overflow-wrap: anywhere; }
    .state { flex: none; background: var(--sq-accent-100); color: var(--sq-accent-700); border-radius: var(--sq-radius-pill); padding: 2px 12px; font-size: 12px; font-weight: 600; }
    .audit { display: flex; flex-wrap: wrap; gap: 0 16px; margin: 8px 0 0; font-size: 12px; line-height: 1.6; color: var(--sq-ink-500); }

    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 16px; }
    .btn { min-height: 40px; padding: 0 16px; border: 1px solid var(--sq-ink-300); border-radius: var(--sq-radius-pill); background: var(--sq-paper-0); color: var(--sq-ink-900); font: 600 var(--sq-text-sm) var(--sq-font-body); cursor: pointer; }
    .btn:hover { border-color: var(--sq-brand-600); }
    .btn.primary { border-color: var(--mat-sys-primary); background: var(--mat-sys-primary); color: var(--mat-sys-on-primary); padding: 0 24px; }
    .btn.danger { color: var(--sq-danger); border-color: var(--sq-danger); }
    .mode { flex: 1 1 100%; font-size: 12px; color: var(--sq-ink-500); }

    .panel { border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-0); padding: 16px; margin-bottom: 16px; }
    h3 { margin: 0 0 4px; font-size: var(--sq-text-sm); font-weight: 600; letter-spacing: 0.02em; color: var(--sq-ink-700); }
    dl { margin: 0; }
    /* On a phone a field is one row: label on the left, value on the right, a hairline between rows. */
    .cell { display: grid; grid-template-columns: minmax(96px, 36%) minmax(0, 1fr); gap: 12px; align-items: baseline; padding: 12px 0; border-top: 1px solid var(--sq-line); }
    .cell:first-child { border-top: 0; }
    .cell:last-child { padding-bottom: 0; }
    .cell.long, .cell.wide { grid-template-columns: minmax(0, 1fr); gap: 4px; }
    dt { font-size: 12px; color: var(--sq-ink-500); line-height: 1.4; }
    dd { margin: 0; font-size: var(--sq-text-md); line-height: 1.4; color: var(--sq-ink-900); overflow-wrap: anywhere; min-width: 0; }
    .value { display: block; white-space: pre-line; }
    .value + .value { margin-top: 4px; }
    .dash { color: var(--sq-ink-300); }
    .marker { display: inline-block; margin-left: 4px; padding: 0 6px; border-radius: var(--sq-radius-pill); background: var(--sq-paper-200); color: var(--sq-ink-700); font-size: 10px; line-height: 16px; white-space: nowrap; vertical-align: 1px; }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; padding: 4px 12px; border: 1px solid var(--sq-brand-200); border-radius: var(--sq-radius-pill); background: var(--sq-brand-50); color: var(--sq-brand-700); font-size: var(--sq-text-sm); font-weight: 500; text-decoration: none; }
    .chip i { font-style: normal; opacity: 0.7; }
    .chip:hover { border-color: var(--sq-brand-600); }
    .chip.quiet { border-style: dashed; border-color: var(--sq-ink-300); background: none; color: var(--sq-ink-500); font-weight: 400; }
    .morechip { align-self: center; font-size: 12px; color: var(--sq-brand-700); }

    .formacts { display: flex; gap: 8px; margin-top: 16px; }
    .editing h3 { margin-bottom: 16px; }
    /* The real form, only widened to the panel so it stops being a half-width column. */
    .editing ::ng-deep mat-form-field { width: 100%; }
    .editing ::ng-deep mat-expansion-panel { margin-bottom: 8px; }

    .more { padding: 0 16px; }
    .more summary { cursor: pointer; padding: 16px 0; font-size: var(--sq-text-sm); font-weight: 600; color: var(--sq-ink-700); }
    .more summary small { margin-left: 8px; font-weight: 400; color: var(--sq-ink-500); }
    .more h4 { margin: 0 0 4px; font-size: var(--sq-text-sm); }
    .more .hint { margin: 0 0 12px; font-size: 12px; color: var(--sq-ink-500); }
    .signals { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 24px; font-size: 12px; color: var(--sq-ink-700); }
    .signals ::ng-deep textarea { max-width: 100%; box-sizing: border-box; }
    .more .btn.danger { margin-bottom: 16px; }

    @media (min-width: 901px) {
      h2 { font-size: var(--sq-text-2xl); }
      .panel { padding: 24px; }
      .more { padding: 0 24px; }
      h3 { margin-bottom: 16px; }
      dl { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
      .cell, .cell:last-child { display: block; padding: 0; border: 0; }
      .cell.long { grid-column: 1 / -1; max-width: 80ch; }
      .cell.wide { grid-column: 1 / -1; }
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
    return this.pageRouter.parseUrl(saved ?? `/objects/${encodeURIComponent(this.typeName())}?variant=F`);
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
