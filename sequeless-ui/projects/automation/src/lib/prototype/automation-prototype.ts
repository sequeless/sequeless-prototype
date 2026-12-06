/**
 * PROTOTYPE, throwaway. Question: what should an automation editor look like?
 * Two variants on the existing `/automation/:type` route. B, diagram and inspector, is the editor and what
 * the route shows; A, rule sentences, is offered from it as "Read all rules" (`?variant=A`). The read-only
 * SqStateMachineView the route had before is `?variant=current`. The variants edit the ontology
 * session in the browser; "Review & import" is the only call that changes the server.
 */
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ControlRegistry, ImportFlow, OntologySession } from '@sequeless/ontology';
import { readClasses, readStateMachine } from '@sequeless/rdf';
import { injectVariant, landingCrumb, SqNotice, SqPageHeader, SqPrototypeSwitcher } from '@sequeless/ui-kit';
import type { PrototypeVariant } from '@sequeless/ui-kit';
import { map } from 'rxjs';

import { SqStateMachineView } from '../state-machine-view/state-machine-view';
import { addMockTaskLifecycle } from './mock-task-lifecycle';
import { ProtoAutomationA } from './variant-a-rules';
import { ProtoAutomationB } from './variant-b-inspector';

const VARIANTS: readonly PrototypeVariant[] = [
  { key: '', name: 'Original' },
  { key: 'A', name: 'Read all rules' },
  { key: 'B', name: 'Diagram + inspector' },
];

@Component({
  selector: 'sq-automation-prototype',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqStateMachineView, ProtoAutomationA, ProtoAutomationB, SqPrototypeSwitcher, SqPageHeader, SqNotice, RouterLink],
  providers: [OntologySession, ControlRegistry, ImportFlow],
  template: `
    @if (!variant()) {
      <sq-state-machine-view />
    } @else if (typeIri(); as iri) {
      <sq-page-header [title]="name() + ' rules'" [crumbs]="crumbs()" lead="The states a {{ name() }} moves through, and what moves it: a person, a timer, a change or a signal.">
        <!-- Two views of the same rules: a segmented control, as on the statements editor. -->
        <span sqActions class="sq-seg" role="group" aria-label="View">
          <a [routerLink]="[]" [class.on]="variant() !== 'A'" data-view="editor">Editor</a>
          <a [routerLink]="[]" [queryParams]="{ variant: 'A' }" [class.on]="variant() === 'A'" data-view="rules">Read all rules</a>
        </span>
      </sq-page-header>
      <sq-notice kind="info" summary="Automatic rules (change, timer, signal) run only when the server is started with an automation adapter.">
        The API does not report whether it is, and has no run history, so this page cannot show if a rule fired.
      </sq-notice>
      @if (mocked()) {
        <sq-notice kind="mock" tag="demo" [summary]="name() + ' has no state machine on the server, so a made-up one was added here as an unsaved edit.'">
          It is in this browser tab only. The objects are real; their states are mock, derived from each one's status, because
          the server keeps none.
          @if (variant() === 'B') {
            For the same reason "Try it" is worked out in this browser.
          }
          Run history and waiting timers are mock too: the API has no endpoint for them (issue #281). "Review &amp; import"
          would save the state machine for real; leave that alone unless you want it kept.
        </sq-notice>
      } @else if (hasMachine()) {
        <sq-notice kind="mock" summary="Run history and waiting timers are made up: the API has no endpoint for them (issue #281).">
          The state machine, the objects and their states come from the server.
          @if (variant() === 'B') {
            "Try it" asks the server which user actions an object may take; only automatic transitions, which the server
            does not list, are checked in this browser and tagged mock.
          }
        </sq-notice>
      }
      @if (variant() === 'A') {
        <sq-proto-automation-a [typeIri]="iri" [typeName]="name()" />
      } @else {
        <sq-proto-automation-b [typeIri]="iri" [typeName]="name()" />
      }
    } @else {
      <p class="sq-hint">Loading the ontology…</p>
    }
    <div style="height: 48px"></div>
    <sq-prototype-switcher [variants]="variants" winner="B" question="Automation editor" />
  `,
  styles: `
    sq-notice { max-width: 900px; }
  `,
})
export class SqAutomationPrototype {
  protected readonly variants = VARIANTS;
  protected readonly variant = injectVariant('B');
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
