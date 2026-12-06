/**
 * PROTOTYPE, throwaway. Question: how should the admin (ontology) settings explain themselves?
 * Two variants of the type editor, switchable via `?variant=`, on the existing `/ontology/:type` route.
 * A is the chosen one and what the route shows with no `variant` parameter; the current SqTypeEditor, untouched, is `?variant=current`. Edits stay in the browser
 * session exactly as they do today; nothing is sent until "Review & import".
 */
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { readClasses } from '@sequeless/rdf';
import { injectVariant, landingCrumb, SqPageHeader, SqPrototypeSwitcher } from '@sequeless/ui-kit';
import type { PrototypeVariant } from '@sequeless/ui-kit';
import { map } from 'rxjs';

import { OntologySession } from '../session/ontology-session';
import { SqTypeEditor } from '../type-editor/type-editor';
import { ProtoTypeA } from './type-variant-a-guided';
import { ProtoTypeB } from './type-variant-b-explain';

const VARIANTS: readonly PrototypeVariant[] = [
  { key: '', name: 'Original' },
  { key: 'A', name: 'Inline guidance' },
  { key: 'B', name: 'Settings table + explain panel' },
];

@Component({
  selector: 'sq-type-editor-prototype',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqTypeEditor, ProtoTypeA, ProtoTypeB, SqPrototypeSwitcher, SqPageHeader],
  template: `
    @if (!variant()) {
      <sq-type-editor />
    } @else if (typeIri(); as iri) {
      <sq-page-header [title]="label()" [crumbs]="crumbs()" lead="The fields of this type and how each one behaves for the people using its objects." />
      @if (variant() === 'A') {
        <sq-proto-type-a [typeIri]="iri" />
      } @else {
        <sq-proto-type-b [typeIri]="iri" />
      }
    } @else {
      <p class="sq-hint">Loading the ontology…</p>
    }
    <div style="height: 48px"></div>
    <sq-prototype-switcher [variants]="variants" winner="A" question="Admin settings hints" />
  `,
})
export class SqTypeEditorPrototype {
  protected readonly variants = VARIANTS;
  protected readonly variant = injectVariant('A');
  private readonly session = inject(OntologySession);
  private readonly name = toSignal(inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('type') ?? '')), {
    initialValue: '',
  });

  protected readonly typeIri = computed(() => {
    this.session.revision();
    const store = this.session.store();
    const name = this.name();
    return store ? (readClasses(store).find((c) => c.iri === name || c.iri.endsWith('#' + name) || c.iri.endsWith('/' + name))?.iri ?? null) : null;
  });

  protected readonly label = computed(() => {
    this.session.revision();
    const store = this.session.store();
    return (store ? readClasses(store).find((c) => c.iri === this.typeIri())?.label : null) ?? this.name();
  });
  protected readonly crumbs = computed(() => [landingCrumb('ontology'), { label: this.label() }]);

  constructor() {
    void this.session.ensureLoaded();
  }
}
