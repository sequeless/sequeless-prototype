/**
 * PROTOTYPE, throwaway. Question: what should an automation editor look like?
 * Two variants on the existing `/automation/:type` route, switchable via `?variant=`. With no `variant`
 * parameter the page is the current read-only SqStateMachineView, untouched. The variants edit the ontology
 * session in the browser; "Review & import" is the only call that changes the server.
 */
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { ControlRegistry, ImportFlow, OntologySession } from '@sequeless/ontology';
import { readClasses } from '@sequeless/rdf';
import { injectVariant, SqPrototypeSwitcher } from '@sequeless/ui-kit';
import type { PrototypeVariant } from '@sequeless/ui-kit';
import { map } from 'rxjs';

import { SqStateMachineView } from '../state-machine-view/state-machine-view';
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
  imports: [SqStateMachineView, ProtoAutomationA, ProtoAutomationB, SqPrototypeSwitcher],
  providers: [OntologySession, ControlRegistry, ImportFlow],
  template: `
    @if (!variant()) {
      <sq-state-machine-view />
    } @else if (typeIri(); as iri) {
      <h2>{{ name() }} automation</h2>
      <p class="runtime">
        Automatic rules (change, timer, signal) run only when the server is started with an automation adapter.
        The API does not report whether it is, and has no run history, so this page cannot show if a rule fired.
      </p>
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
    .runtime { background: var(--sq-brand-100); color: var(--sq-brand-700); border-radius: 8px; padding: 8px 12px; font-size: 12px; max-width: 900px; }
    @media (max-width: 900px) {
      .runtime { font-size: 11px; }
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

  constructor() {
    void this.session.ensureLoaded();
  }
}
