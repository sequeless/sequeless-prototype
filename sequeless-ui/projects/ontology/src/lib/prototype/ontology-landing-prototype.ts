/**
 * PROTOTYPE, throwaway. Question: what should the page behind "Ontology" in the menu look like?
 * With no `?variant=` the route shows today's SqOntologyTypeList, untouched. `?variant=A` is an overview: the
 * types as cards in their hierarchy (a sub-type sits under its super-type), each with what it is a kind of, how
 * many fields it has, whether it has a state machine and how many objects exist, and named ways in.
 * The types come from the ontology session, so unsaved edits show; only the object counts come from the API
 * (GET `/api/objects/{type}?size=1`), which knows nothing of unsaved edits.
 * No search box: with five types it would be one more control than the list needs.
 */
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ObjectsClient } from '@sequeless/core-api';
import { readClasses, readProperties, readStateMachine } from '@sequeless/rdf';
import { injectVariant, PROTO_LANDING_STYLES, rememberLanding, SqPrototypeSwitcher } from '@sequeless/ui-kit';
import type { PrototypeVariant } from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

import { SqImportBar } from '../import-result/import-bar';
import { OntologySession } from '../session/ontology-session';
import { SqOntologyTypeList } from '../type-list/type-list';

const VARIANTS: readonly PrototypeVariant[] = [
  { key: '', name: 'Current page' },
  { key: 'A', name: 'Overview' },
];

interface TypeCard {
  iri: string;
  name: string;
  label: string;
  abstract: boolean;
  depth: number;
  parents: { name: string; label: string }[];
  children: number;
  own: number;
  inherited: number;
  states: number | null;
}

function localName(iri: string): string {
  return iri.slice(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1);
}

@Component({
  selector: 'sq-proto-ontology-landing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SqImportBar],
  template: `
    <header class="lead">
      <h2>Ontology</h2>
      <p>
        Define the kinds of object your organisation works with: their fields, how they relate, and the rules they follow.
        Changes stay in this browser until you press "Review &amp; import".
      </p>
    </header>

    <div class="pending" [class.dirty]="session.dirty()">
      <strong>{{ session.dirty() ? 'You have changes that are not imported yet.' : 'No pending changes.' }}</strong>
      <sq-import-bar />
    </div>

    @if (cards(); as all) {
      <h3 class="sub">Types</h3>
      <p class="subnote">{{ all.length }} types. A type placed under another is a kind of it and has all its fields.</p>
      <div class="tree">
        @for (c of all; track c.iri) {
          <article class="card" [attr.data-type]="c.name" [style.--depth]="c.depth" [class.nested]="c.depth > 0">
            <div class="chead">
              <h3><a [routerLink]="['/ontology', c.name]" [queryParams]="{ variant: 'A' }">{{ c.label }}</a></h3>
              <span class="api">{{ c.name }}</span>
              @if (c.abstract) {
                <span class="badge" title="No objects of this type can be created, only of the types under it.">abstract</span>
              }
            </div>
            <p class="line">
              @if (c.parents.length) {
                A kind of
                @for (p of c.parents; track p.name; let last = $last) {
                  <a [routerLink]="['/ontology', p.name]" [queryParams]="{ variant: 'A' }">{{ p.label }}</a>{{ last ? '.' : ', ' }}
                }
              } @else {
                A type of its own.
              }
              @if (c.abstract) {
                <span class="dim">Abstract: a shared set of fields; objects are created from the {{ c.children }} {{ c.children === 1 ? 'type' : 'types' }} under it.</span>
              }
            </p>
            <dl class="stats">
              <div>
                <dt>Fields</dt>
                <dd>{{ c.own + c.inherited }} <small>{{ c.inherited ? c.own + ' own, ' + c.inherited + ' inherited' : 'all its own' }}</small></dd>
              </div>
              <div>
                <dt>State machine</dt>
                <dd>@if (c.states !== null) { {{ c.states }} <small>states</small> } @else { <small>none</small> }</dd>
              </div>
              @if (!c.abstract) {
                <div>
                  <dt>Objects</dt>
                  <dd>{{ counts()[c.name] ?? '…' }}</dd>
                </div>
              }
            </dl>
            <ul class="ways">
              <li>
                <a [routerLink]="['/ontology', c.name]" [queryParams]="{ variant: 'A' }" data-way="fields">
                  <strong>Fields and settings</strong><span>Labels, field order, how many values, what is searchable.</span><i aria-hidden="true">›</i>
                </a>
              </li>
              @if (!c.abstract) {
                <li>
                  <a [routerLink]="['/automation', c.name]" [queryParams]="{ variant: 'B' }" data-way="rules">
                    <strong>Rules</strong><span>States and transitions: what may happen to one, and when.</span><i aria-hidden="true">›</i>
                  </a>
                </li>
                <li>
                  <a [routerLink]="['/objects', c.name]" [queryParams]="{ variant: 'F' }" data-way="objects">
                    <strong>Objects</strong><span>Look through the {{ c.label }} objects that exist.</span><i aria-hidden="true">›</i>
                  </a>
                </li>
              }
            </ul>
          </article>
        }
      </div>

      <h3 class="sub">The whole schema</h3>
      <p class="subnote">For what the pages above do not cover, or to see everything at once.</p>
      <div class="grid">
        <a class="card way" [routerLink]="['/ontology/raw']" [queryParams]="{ variant: 'B' }" data-way="statements">
          <strong>All statements <i aria-hidden="true">›</i></strong>
          <span>Every type, field and rule as plain statements you can read and change one at a time. Use it to find a setting the type pages do not show.</span>
        </a>
        <a class="card way" [routerLink]="['/ontology/raw']" [queryParams]="{ variant: 'A' }" data-way="turtle">
          <strong>Edit as Turtle <i aria-hidden="true">›</i></strong>
          <span>The schema as one text document. Use it to paste a schema, add a new type or make many changes at once, if you know Turtle.</span>
        </a>
      </div>
    } @else {
      <p class="wait">{{ session.loadError() ? 'The ontology could not be read.' : 'Loading the ontology…' }}</p>
    }
  `,
  styles: [
    PROTO_LANDING_STYLES,
    `
    .pending { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; padding: 8px 16px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-0); font-size: var(--sq-text-sm); }
    .pending.dirty { border-color: var(--sq-warning); background: var(--sq-warning-container); }
    .pending strong { flex: 1 1 auto; font-weight: 600; }
    .tree { display: grid; gap: 12px; }
    /* A sub-type is set in from its super-type, with a rule down the side that ties the family together. */
    .tree .card { margin-left: calc(var(--depth, 0) * 16px); }
    .tree .card.nested { border-left: 3px solid var(--sq-brand-200); }
    .line a { color: var(--sq-brand-700); font-weight: 500; }
    .dim { color: var(--sq-ink-500); }
    .way { gap: 4px; text-decoration: none; color: inherit; }
    .way:hover { border-color: var(--sq-brand-600); }
    .way strong { font-size: var(--sq-text-md); font-weight: 600; color: var(--sq-brand-700); }
    .way strong i { font-style: normal; color: var(--sq-ink-300); }
    .way span { font-size: var(--sq-text-sm); line-height: 1.5; color: var(--sq-ink-700); }
    @media (min-width: 901px) {
      .tree { max-width: 880px; gap: 16px; }
      .tree .card { margin-left: calc(var(--depth, 0) * 32px); }
      .ways { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .ways a { border-top: 1px solid var(--sq-line); height: 100%; box-sizing: border-box; align-items: start; }
      .grid { max-width: 880px; }
    }
    `,
  ],
})
export class ProtoOntologyLanding {
  protected readonly session = inject(OntologySession);
  private readonly objects = inject(ObjectsClient);
  protected readonly counts = signal<Record<string, number | string>>({});
  private readonly asked = new Set<string>();

  /** The types depth first: each super-type followed by the types that are directly a kind of it. */
  protected readonly cards = computed<TypeCard[] | null>(() => {
    this.session.revision();
    const store = this.session.store();
    if (!store) {
      return null;
    }
    const classes = readClasses(store);
    const byIri = new Map(classes.map((c) => [c.iri, c]));
    const label = (iri: string) => byIri.get(iri)?.label ?? localName(iri);
    const ancestors = (iri: string, seen = new Set<string>()): Set<string> => {
      for (const up of byIri.get(iri)?.superClassIris ?? []) {
        if (byIri.has(up) && !seen.has(up)) {
          seen.add(up);
          ancestors(up, seen);
        }
      }
      return seen;
    };
    /** The super-types that are not already implied by another one: Task is under Work Item, not also under Deliverable. */
    const direct = (iri: string) => {
      const ups = (byIri.get(iri)?.superClassIris ?? []).filter((u) => byIri.has(u));
      return ups.filter((u) => !ups.some((other) => other !== u && ancestors(other).has(u)));
    };
    const properties = readProperties(store);
    const ownCount = (iri: string) => properties.filter((p) => p.domainIri === iri).length;
    const sorted = [...classes].sort((a, b) => label(a.iri).localeCompare(label(b.iri)));
    const result: TypeCard[] = [];
    const placed = new Set<string>();
    const place = (iri: string, depth: number) => {
      if (placed.has(iri)) {
        return;
      }
      placed.add(iri);
      const ups = [...ancestors(iri)];
      const kids = sorted.filter((c) => direct(c.iri).includes(iri));
      result.push({
        iri,
        name: localName(iri),
        label: label(iri),
        abstract: byIri.get(iri)?.abstract ?? false,
        depth,
        parents: direct(iri).map((u) => ({ name: localName(u), label: label(u) })),
        children: sorted.filter((c) => ancestors(c.iri).has(iri)).length,
        own: ownCount(iri),
        inherited: ups.reduce((n, u) => n + ownCount(u), 0),
        states: readStateMachine(store, iri)?.states.length ?? null,
      });
      kids.forEach((k) => place(k.iri, depth + 1));
    };
    sorted.filter((c) => direct(c.iri).length === 0).forEach((c) => place(c.iri, 0));
    sorted.forEach((c) => place(c.iri, 0));
    return result;
  });

  constructor() {
    void this.session.ensureLoaded();
    effect(() => {
      for (const c of this.cards() ?? []) {
        if (!c.abstract && !this.asked.has(c.name)) {
          this.asked.add(c.name);
          void this.count(c.name);
        }
      }
    });
  }

  private async count(name: string): Promise<void> {
    let value: number | string = 'not available';
    try {
      value = (await firstValueFrom(this.objects.browse(name, { page: 0, size: 1, sort: [], facets: [], filters: [] }))).totalItems;
    } catch {
      // A type that only exists as an unsaved edit has no objects to count.
    }
    this.counts.update((all) => ({ ...all, [name]: value }));
  }
}

@Component({
  selector: 'sq-ontology-landing-prototype',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqOntologyTypeList, ProtoOntologyLanding, SqPrototypeSwitcher],
  template: `
    @if (variant() === 'A') {
      <sq-proto-ontology-landing />
    } @else {
      <sq-ontology-type-list />
    }
    <sq-prototype-switcher [variants]="variants" question="Ontology landing" />
  `,
})
export class SqOntologyLandingPrototype {
  protected readonly variants = VARIANTS;
  protected readonly variant = injectVariant();

  constructor() {
    effect(() => rememberLanding('ontology', this.variant() === 'A' ? 'A' : ''));
  }
}
