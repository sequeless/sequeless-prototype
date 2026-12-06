/**
 * PROTOTYPE, throwaway. Question: what should an automation editor look like?
 * Two variants on the existing `/automation/:type` route, switchable via `?variant=`. With no `variant`
 * parameter the page is the current read-only SqStateMachineView, untouched. The variants edit the ontology
 * session in the browser; "Review & import" is the only call that changes the server.
 */
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { ControlRegistry, ImportFlow, OntologySession } from '@sequeless/ontology';
import { readClasses, readStateMachine } from '@sequeless/rdf';
import { injectVariant, landingCrumb, SqPrototypeCrumbs, SqPrototypeSwitcher } from '@sequeless/ui-kit';
import type { PrototypeVariant } from '@sequeless/ui-kit';
import { map } from 'rxjs';

import { SqStateMachineView } from '../state-machine-view/state-machine-view';
import { addMockTaskLifecycle } from './mock-task-lifecycle';
import { ProtoAutomationA } from './variant-a-rules';
import { ProtoAutomationB } from './variant-b-inspector';

const VARIANTS: readonly PrototypeVariant[] = [
  { key: '', name: 'Current page (read-only)' },
  { key: 'A', name: 'Rule sentences' },
  { key: 'B', name: 'Diagram + inspector' },
];

@Component({
  selector: 'sq-automation-prototype',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqStateMachineView, ProtoAutomationA, ProtoAutomationB, SqPrototypeSwitcher, SqPrototypeCrumbs],
  providers: [OntologySession, ControlRegistry, ImportFlow],
  template: `
    @if (!variant()) {
      <sq-state-machine-view />
    } @else if (typeIri(); as iri) {
      <sq-proto-crumbs [crumbs]="crumbs()" />
      <h2>{{ name() }} automation</h2>
      <p class="runtime">
        Automatic rules (change, timer, signal) run only when the server is started with an automation adapter.
        The API does not report whether it is, and has no run history, so this page cannot show if a rule fired.
      </p>
      @if (mocked()) {
        <p class="mock">
          <strong>Mock state machine.</strong> {{ name() }} has no state machine on the server, so a made-up one was added
          here as an unsaved edit, in this browser tab only. The objects are real; their states are mock, derived from each
          one's status, because the server keeps none.
          @if (variant() === 'B') {
            For the same reason "Try it" is worked out in this browser.
          }
          Run history and waiting timers are mock too: the API has no endpoint for them (issue #281). "Review &amp; import"
          would save the state machine for real; leave that alone unless you want it kept.
        </p>
      } @else if (hasMachine()) {
        <p class="mock">
          <strong>Mostly real.</strong> The state machine, the objects and their states come from the server.
          @if (variant() === 'B') {
            "Try it" asks the server which user actions an object may take; only automatic transitions, which the server
            does not list, are checked in this browser and tagged mock.
          }
          Run history and waiting timers are mock: the API has no endpoint for them (issue #281).
        </p>
      }
      @if (variant() === 'A') {
        <sq-proto-automation-a [typeIri]="iri" [typeName]="name()" />
      } @else {
        <sq-proto-automation-b [typeIri]="iri" [typeName]="name()" />
      }
    } @else {
      <p>Loading the ontology…</p>
    }
    <div style="height: 72px"></div>
    <sq-prototype-switcher [variants]="variants" question="Automation editor" />
  `,
  styles: `
    .mock { background: var(--sq-warning-container); color: var(--sq-warning); border-radius: 8px; padding: 8px 12px; font-size: 12px; max-width: 900px; }
    .runtime { background: var(--sq-brand-100); color: var(--sq-brand-700); border-radius: 8px; padding: 8px 12px; font-size: 12px; max-width: 900px; }
    @media (max-width: 900px) {
      .mock, .runtime { font-size: 11px; }
    }
  `,
})
export class SqAutomationPrototype {
  protected readonly variants = VARIANTS;
  protected readonly variant = injectVariant();
  private readonly session = inject(OntologySession);
  protected readonly name = toSignal(inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('type') ?? '')), {
    initialValue: '',
  });

  protected readonly typeIri = computed(() => {
    this.session.revision();
    const store = this.session.store();
    const name = this.name();
    return store ? (readClasses(store).find((c) => c.iri.endsWith('#' + name) || c.iri.endsWith('/' + name))?.iri ?? null) : null;
  });

  protected readonly crumbs = computed(() => [landingCrumb('automation'), { label: this.name() }]);

  /** The type the mock state machine was added to, if any. The component outlives a change of type in the route. */
  private readonly mockedIri = signal('');
  protected readonly mocked = computed(() => this.mockedIri() !== '' && this.mockedIri() === this.typeIri());
  protected readonly hasMachine = computed(() => {
    this.session.revision();
    const store = this.session.store();
    const iri = this.typeIri();
    return !!store && !!iri && readStateMachine(store, iri) !== null;
  });

  constructor() {
    void this.session.ensureLoaded();
    // PROTOTYPE: give Task something to look at. Only when a variant is showing, never on the current page.
    effect(() => {
      const iri = this.typeIri();
      if (iri && this.variant()) {
        untracked(() => {
          if (addMockTaskLifecycle(this.session, iri)) {
            this.mockedIri.set(iri);
          }
        });
      }
    });
  }
}
