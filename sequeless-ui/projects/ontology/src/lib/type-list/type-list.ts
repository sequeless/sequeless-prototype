import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ObjectsClient } from '@sequeless/core-api';
import { readClasses, readProperties, readStateMachine } from '@sequeless/rdf';
import { scrollPageToTop, SqLandingCard, SqLandingGrid, SqPageHeader } from '@sequeless/ui-kit';
import { firstValueFrom } from 'rxjs';

import { OntologySession } from '../session/ontology-session';
import { SqChangeCard } from '../shared/change-card';

/** One card of the overview: a type, what it is a kind of, its field and state counts, and its depth. */
interface TypeCard {
  iri: string;
  name: string;
  label: string;
  abstract: boolean;
  depth: number;
  parents: { name: string; label: string }[];
  /** Every type under this one, directly or not. */
  children: number;
  own: number;
  inherited: number;
  /** The number of states, or null when the type has no state machine. */
  states: number | null;
}

function localName(iri: string): string {
  return iri.slice(Math.max(iri.lastIndexOf('#'), iri.lastIndexOf('/')) + 1);
}

/**
 * The overview of /ontology: the types as cards in their hierarchy, each with what it is a kind of, its
 * field and state counts, its object count and named ways into the editor, the rules and the objects. Types
 * come from the ontology session, so unsaved edits show; only the object counts come from the API.
 */
@Component({
  selector: 'sq-ontology-type-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, SqChangeCard, SqLandingCard, SqLandingGrid, SqPageHeader],
  template: `
    <sq-page-header
      title="Ontology"
      lead="Define the kinds of object your organisation works with: their fields, how they relate, and the rules they follow."
    />
    <sq-change-card />

    @if (cards(); as all) {
      <h2 class="sq-h2">Types</h2>
      <p class="sq-hint">{{ all.length }} types. A type placed under another is a kind of it and has all its fields.</p>
      <sq-landing-grid class="tree">
        @for (c of all; track c.iri) {
          <div class="node" [style.--depth]="c.depth" [class.nested]="c.depth > 0">
            <sq-landing-card
              [title]="c.label"
              [link]="['/ontology', c.name]"
              [attr.data-type]="c.name"
              [class.nested]="c.depth > 0"
            >
              <code sqCardBadge class="sq-code bare">{{ c.name }}</code>
              @if (c.abstract) {
                <span
                  sqCardBadge
                  class="sq-badge"
                  title="No objects of this type can be created, only of the types under it."
                >abstract</span>
              }
              <p class="sq-line">
                @if (c.parents.length) {
                  A kind of
                  @for (p of c.parents; track p.name; let last = $last) {
                    <a [routerLink]="['/ontology', p.name]">{{ p.label }}</a>{{ last ? '.' : ', ' }}
                  }
                } @else {
                  A type of its own.
                }
                @if (c.abstract) {
                  <span class="sq-dim">Abstract: a shared set of fields; objects are created from the {{ c.children }} {{ c.children === 1 ? 'type' : 'types' }} under it.</span>
                }
              </p>
              <dl class="sq-stats">
                <div>
                  <dt>Fields</dt>
                  <dd>{{ c.own + c.inherited }} <small>{{ c.inherited ? c.own + ' own, ' + c.inherited + ' inherited' : 'all its own' }}</small></dd>
                </div>
                <div>
                  <dt>State machine</dt>
                  <dd>
                    @if (c.states !== null) {
                      {{ c.states }} <small>states</small>
                    } @else {
                      <small>none</small>
                    }
                  </dd>
                </div>
                @if (!c.abstract) {
                  <div>
                    <dt>Objects</dt>
                    <dd>{{ counts()[c.name] ?? '…' }}</dd>
                  </div>
                }
              </dl>
              <ul class="sq-ways">
                <li>
                  <a [routerLink]="['/ontology', c.name]" data-way="fields">
                    <strong>Fields and settings</strong>
                    <span>Labels, field order, how many values, what is searchable.</span>
                    <i aria-hidden="true">›</i>
                  </a>
                </li>
                @if (!c.abstract) {
                  <li>
                    <a [routerLink]="['/automation', c.name]" data-way="rules">
                      <strong>Rules</strong>
                      <span>States and transitions: what may happen to one, and when.</span>
                      <i aria-hidden="true">›</i>
                    </a>
                  </li>
                  <li>
                    <a [routerLink]="['/objects', c.name]" data-way="objects">
                      <strong>Objects</strong>
                      <span>Look through the {{ c.label }} objects that exist.</span>
                      <i aria-hidden="true">›</i>
                    </a>
                  </li>
                }
              </ul>
            </sq-landing-card>
          </div>
        }
      </sq-landing-grid>

      <h2 class="sq-h2">The whole schema</h2>
      <p class="sq-hint">For what the pages above do not cover, or to see everything at once.</p>
      <sq-landing-grid>
        <sq-landing-card title="All statements">
          <p class="sq-line">
            Every type, field and rule as plain statements you can read and change one at a time. Use it to find a
            setting the type pages do not show.
          </p>
          <div class="sq-actions">
            <a class="sq-btn" [routerLink]="['/ontology/raw']" data-way="statements">Open all statements</a>
          </div>
        </sq-landing-card>
        <sq-landing-card title="Edit as Turtle">
          <p class="sq-line">
            The schema as one text document. Use it to paste a schema, add a new type or make many changes at once,
            if you know Turtle.
          </p>
          <div class="sq-actions">
            <a
              class="sq-btn"
              [routerLink]="['/ontology/raw']"
              [queryParams]="{ view: 'code' }"
              data-way="turtle"
            >Open Edit as Turtle</a>
          </div>
        </sq-landing-card>
      </sq-landing-grid>
    } @else {
      <p class="sq-hint">{{ session.loadError() ? 'The ontology could not be read.' : 'Loading the ontology…' }}</p>
    }
  `,
  styles: `
    :host { display: block; padding-bottom: 48px; }

    sq-landing-grid.tree {
      grid-template-columns: minmax(0, 1fr);
    }

    /* A sub-type is set in from its super-type, with a rule down the side that ties the family together. */
    .node {
      min-width: 0;
      margin-left: calc(var(--depth, 0) * 16px);
    }

    /* The rule sits on the card's own box, the one with the rounded border. The host around it has no radius, so a
       rule on the host would stand out square past the corners. The box is inside sq-landing-card's template. */
    sq-landing-card.nested ::ng-deep article {
      border-left: 3px solid var(--sq-brand-200);
    }

    @media (min-width: 901px) {
      sq-landing-grid.tree {
        max-width: 880px;
        gap: 16px;
      }

      .node {
        margin-left: calc(var(--depth, 0) * 32px);
      }
    }
  `,
})
export class SqOntologyTypeList implements OnInit {
  protected readonly session = inject(OntologySession);
  private readonly objects = inject(ObjectsClient);

  protected readonly counts = signal<Record<string, number | string>>({});
  /** The import round the counts belong to; each accepted import starts a new round. */
  private countedRound = -1;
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
    scrollPageToTop();
    effect(() => {
      const cards = this.cards() ?? [];
      const round = this.session.importRevision();
      untracked(() => this.countObjects(cards, round));
    });
  }

  ngOnInit(): void {
    void this.session.ensureLoaded();
  }

  /**
   * Asks each concrete type for its count once per round. An accepted import starts a new round, so a type
   * that was an unsaved edit gets its real count.
   */
  private countObjects(cards: readonly TypeCard[], round: number): void {
    if (round !== this.countedRound) {
      this.countedRound = round;
      this.asked.clear();
      this.counts.set({});
    }
    for (const card of cards) {
      if (!card.abstract && !this.asked.has(card.name)) {
        this.asked.add(card.name);
        void this.count(card.name, round);
      }
    }
  }

  private async count(name: string, round: number): Promise<void> {
    let value: number | string = 'not available';
    try {
      const result = await firstValueFrom(
        this.objects.browse(name, { page: 0, size: 1, sort: [], facets: [], filters: [] }),
      );
      value = result.totalItems;
    } catch {
      // A type that only exists as an unsaved edit has no objects to count.
    }
    if (round === this.countedRound) {
      this.counts.update((all) => ({ ...all, [name]: value }));
    }
  }
}
