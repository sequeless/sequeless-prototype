import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { readClasses } from '@sequeless/rdf';
import type { SqCrumb } from '@sequeless/ui-kit';
import { scrollPageToTop, SqPageHeader, SqProblemBanner } from '@sequeless/ui-kit';

import { ControlRegistry } from '../issues/control-registry';
import { OntologySession } from '../session/ontology-session';
import { SqTypeGuided } from './type-guided';

/**
 * The page for one type, reached by the route's `:type` parameter: a type name, a full IRI, or a type that
 * exists only as an unsaved edit. The body is the guided editor; this host shows the header and the load state.
 */
@Component({
  selector: 'sq-type-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqPageHeader, SqProblemBanner, SqTypeGuided],
  template: `
    @if (session.loadError(); as loadError) {
      <sq-problem-banner [problems]="loadError" />
    } @else if (!session.store()) {
      <p class="sq-hint">Loading the ontology…</p>
    } @else if (typeIri(); as iri) {
      <sq-page-header
        [title]="label()"
        [crumbs]="crumbs()"
        lead="The fields of this type and how each one behaves for the people using its objects."
      />
      <sq-type-guided [typeIri]="iri" />
    } @else {
      <p>Unknown type "{{ name() }}".</p>
    }
  `,
})
export class SqTypeEditor {
  /** Overrides the route's `:type` parameter; the shell does not bind route params to inputs. */
  readonly type = input<string>();

  private readonly params = inject(ActivatedRoute, { optional: true })?.paramMap;
  private readonly routeType = this.params ? toSignal(this.params) : signal(null);
  protected readonly name = computed(() => this.type() ?? this.routeType()?.get('type') ?? '');

  protected readonly session = inject(OntologySession);
  private readonly registry = inject(ControlRegistry);

  /** The IRI of the type named by the route, found in the session: an exact IRI, or an IRI ending in `#name` or `/name`. */
  protected readonly typeIri = computed<string | null>(() => {
    this.session.revision();
    const store = this.session.store();
    const name = this.name();
    if (!store) {
      return null;
    }
    const found = readClasses(store).find(
      (c) => c.iri === name || c.iri.endsWith('#' + name) || c.iri.endsWith('/' + name),
    );
    return found?.iri ?? null;
  });

  protected readonly label = computed(() => {
    this.session.revision();
    const store = this.session.store();
    const iri = this.typeIri();
    const found = store && iri ? readClasses(store).find((c) => c.iri === iri) : undefined;
    return found?.label ?? this.name();
  });

  protected readonly crumbs = computed<SqCrumb[]>(() => [{ label: 'Ontology', link: ['/ontology'] }, { label: this.label() }]);

  constructor() {
    scrollPageToTop();
    void this.session.ensureLoaded();
    // Server issues are registered per type; a different type starts with an empty registry. A new name for the
    // same type keeps the registrations the children made.
    effect(() => {
      this.typeIri();
      untracked(() => this.registry.clear());
    });
    inject(DestroyRef).onDestroy(() => this.registry.clear());
  }
}
