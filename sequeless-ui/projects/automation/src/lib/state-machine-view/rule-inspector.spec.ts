/**
 * Contract (state-machine-view/rule-inspector.ts): the inspector has the tabs Trigger, Condition and Actions, then any
 * extra tabs of the seam, whose component gets `rule`, `typeName` and `descriptor`. The guard check component renders
 * under the guard when one is given, else the server hint shows. The add form is built from the vocabulary and never
 * offers CREATE_OBJECT; without a vocabulary it is replaced by a notice. A derived property is marked as possibly
 * stale. Every change is one emitted RuleEdit, and a refused edit shows as an alert.
 */
import { Component, input } from '@angular/core';
import type { Type } from '@angular/core';
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import type {
  ActionKind,
  TypeDetailResponse,
  VocabularyParameterResponse,
  VocabularyResponse,
} from '@sequeless/core-api';
import { readStateMachine } from '@sequeless/rdf';
import type { AttributePropertyView, PropertyView } from '@sequeless/rdf';
import { SqDurationField } from '@sequeless/ui-kit';

import { ruleStore } from '../testing/rules-fixture';
import type { GuardCheckContract, InspectorTab } from './extension-slots';
import { readableProperties, watchableProperties } from './rule-edits';
import type { RuleEdit } from './rule-edits';
import { SqRuleInspector } from './rule-inspector';
import { localName, orderedStates, readRules } from './rule-model';
import type { Rule, RuleReadOptions } from './rule-model';

const EX = 'http://ex.org/';
const TASK = `${EX}Task`;
const VOCAB = 'http://sequeless.org/vocab/';

const VOCABULARY: VocabularyResponse = {
  datatypes: [],
  propertyFlags: [],
  criterionOperators: [],
  derivations: [],
  triggerKinds: [
    {
      kind: 'USER_ACTION',
      label: 'Someone presses the button',
      description: 'A person presses the button on the object.',
      parameters: [],
    },
    {
      kind: 'ON_CHANGE',
      label: 'A linked object changes',
      description: 'Something changes on a linked object.',
      parameters: [
        { name: 'watch', iri: `${VOCAB}watch`, label: 'Linked through', description: 'The relationship to watch.', valueType: 'property', required: false },
      ],
    },
    {
      kind: 'TIMER',
      label: 'Time passes',
      description: 'A set time passes in the from state.',
      parameters: [
        { name: 'after', iri: `${VOCAB}after`, label: 'Wait for', description: 'How long to wait.', valueType: 'iso-duration', required: true },
      ],
    },
    {
      kind: 'EXTERNAL_SIGNAL',
      label: 'A signal arrives',
      description: 'Another system sends a signal.',
      parameters: [
        { name: 'signalName', iri: `${VOCAB}signalName`, label: 'Signal', description: 'The name the other system sends.', valueType: 'text', required: true },
      ],
    },
  ],
  actionKinds: [
    {
      kind: 'SET_PROPERTY',
      label: 'Set a property',
      description: 'Sets one property.',
      parameters: [
        { name: 'property', iri: `${VOCAB}property`, label: 'Property', description: 'The property to set.', valueType: 'property', required: true },
        { name: 'expression', iri: `${VOCAB}expression`, label: 'Value', description: 'A JEXL expression.', valueType: 'expression', required: true },
      ],
    },
    {
      kind: 'WEBHOOK',
      label: 'Call a web address',
      description: 'Posts to a URL.',
      parameters: [
        { name: 'url', iri: `${VOCAB}url`, label: 'URL', description: 'Where to post.', valueType: 'text', required: true },
        {
          name: 'method',
          iri: `${VOCAB}method`,
          label: 'Method',
          description: 'The HTTP method.',
          valueType: 'choice',
          required: false,
          choices: [{ value: 'POST', label: 'POST' }, { value: 'PUT', label: 'PUT' }],
        },
      ],
    },
    {
      kind: 'LOG',
      label: 'Write a log line',
      description: 'Writes a message to the log.',
      parameters: [
        { name: 'message', iri: `${VOCAB}message`, label: 'Message', description: 'The text to write.', valueType: 'text', required: true },
      ],
    },
    {
      kind: 'CREATE_OBJECT',
      label: 'Create an object',
      description: 'Creates an object of a type.',
      parameters: [
        { name: 'type', iri: `${VOCAB}type`, label: 'Type', description: 'The type to create.', valueType: 'type', required: true },
      ],
    },
  ],
};

const OPTIONS: RuleReadOptions = {
  labelOf: localName,
  kindLabel: (kind) => VOCABULARY.actionKinds.find((k) => k.kind === kind)?.label ?? kind,
};

@Component({
  selector: 'sq-probe-tab',
  template: `<p class="probe">{{ rule().name }} of {{ typeName() }}</p>`,
})
class ProbeTab {
  readonly rule = input.required<Rule>();
  readonly typeName = input.required<string>();
  readonly descriptor = input<TypeDetailResponse | null>(null);
}

@Component({
  selector: 'sq-probe-guard',
  template: `<p class="probe">Checks {{ expression() }} for {{ typeName() }}</p>`,
})
class ProbeGuard implements GuardCheckContract {
  readonly expression = input.required<string>();
  readonly typeName = input.required<string>();
}

interface Setup {
  /** The transition to edit; `activate` when not given. */
  readonly rule?: string;
  readonly vocabulary?: VocabularyResponse | null;
  readonly extraTabs?: readonly InspectorTab[];
  readonly guardCheck?: Type<GuardCheckContract> | null;
  readonly readable?: readonly PropertyView[];
  readonly rules?: readonly Rule[];
  readonly editError?: string | null;
}

function setup(options: Setup = {}): { fixture: ComponentFixture<SqRuleInspector>; edits: RuleEdit[] } {
  const store = ruleStore();
  const machine = readStateMachine(store, TASK);
  if (!machine) {
    throw new Error('the fixture has no state machine');
  }
  const rules = readRules(store, machine, OPTIONS);
  const name = options.rule ?? 'activate';
  const rule = rules.find((r) => r.name === name);
  if (!rule) {
    throw new Error(`the fixture has no rule ${name}`);
  }
  TestBed.configureTestingModule({ imports: [SqRuleInspector], providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(SqRuleInspector);
  fixture.componentRef.setInput('rule', rule);
  fixture.componentRef.setInput('typeName', 'Task');
  fixture.componentRef.setInput('states', orderedStates(machine));
  fixture.componentRef.setInput('rules', options.rules ?? rules);
  fixture.componentRef.setInput('vocabulary', options.vocabulary === undefined ? VOCABULARY : options.vocabulary);
  fixture.componentRef.setInput('readable', options.readable ?? readableProperties(store, TASK));
  fixture.componentRef.setInput('watchable', watchableProperties(store, TASK));
  fixture.componentRef.setInput('editError', options.editError ?? null);
  fixture.componentRef.setInput('extraTabs', options.extraTabs ?? []);
  fixture.componentRef.setInput('guardCheck', options.guardCheck ?? null);
  const edits: RuleEdit[] = [];
  fixture.componentInstance.edit.subscribe((edit) => edits.push(edit));
  fixture.detectChanges();
  return { fixture, edits };
}

function text(el: Element): string {
  return el.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function tabLabels(fixture: ComponentFixture<SqRuleInspector>): string[] {
  return [...(fixture.nativeElement as HTMLElement).querySelectorAll('[role="tab"]')].map((b) => text(b));
}

/** The first element of `selector` whose text holds `contains`, or throws. */
function find<T extends Element = HTMLElement>(
  fixture: ComponentFixture<SqRuleInspector>,
  selector: string,
  contains = '',
): T {
  const hit = [...(fixture.nativeElement as HTMLElement).querySelectorAll<T>(selector)].find((el) =>
    text(el).includes(contains),
  );
  if (!hit) {
    throw new Error(`no ${selector} containing "${contains}"`);
  }
  return hit;
}

function openTab(fixture: ComponentFixture<SqRuleInspector>, label: string): void {
  find<HTMLButtonElement>(fixture, '[role="tab"]', label).click();
  fixture.detectChanges();
}

function pickRadio(fixture: ComponentFixture<SqRuleInspector>, label: string): void {
  const input = find<HTMLLabelElement>(fixture, 'label.sq-check', label).querySelector('input') as HTMLInputElement;
  input.checked = true;
  input.dispatchEvent(new Event('change'));
  fixture.detectChanges();
}

function optionTexts(select: HTMLSelectElement): string[] {
  return [...select.options].map((o) => o.textContent?.trim() ?? '');
}

/** The tab button at `index`, or throws. */
function tabAt(fixture: ComponentFixture<SqRuleInspector>, index: number): HTMLButtonElement {
  const tab = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="tab"]').item(index);
  if (!tab) {
    throw new Error(`no tab ${index}`);
  }
  return tab;
}

function durationField(fixture: ComponentFixture<SqRuleInspector>): SqDurationField {
  return fixture.debugElement.query(By.directive(SqDurationField)).componentInstance as SqDurationField;
}

/** The fixture vocabulary with the parameters of one Side effect kind replaced. */
function withParameters(kind: ActionKind, parameters: readonly VocabularyParameterResponse[]): VocabularyResponse {
  return {
    ...VOCABULARY,
    actionKinds: VOCABULARY.actionKinds.map((k) => (k.kind === kind ? { ...k, parameters: [...parameters] } : k)),
  };
}

describe('SqRuleInspector', () => {
  describe('tabs and seams', () => {
    it('shows three tabs when no extra tab is given', () => {
      const { fixture } = setup();

      expect(tabLabels(fixture)).toEqual(['Trigger', 'Condition', 'Actions']);
    });

    it('renders an extra tab after the three, with the rule and type name as inputs', () => {
      const extra: InspectorTab = { id: 'runs', label: 'Runs', component: ProbeTab };
      const { fixture } = setup({ extraTabs: [extra] });

      expect(tabLabels(fixture)).toEqual(['Trigger', 'Condition', 'Actions', 'Runs']);
      openTab(fixture, 'Runs');
      expect(text(find(fixture, '.probe'))).toBe('activate of Task');
    });

    it('renders the guard check under the guard and drops the server hint', () => {
      const { fixture } = setup({ guardCheck: ProbeGuard });

      openTab(fixture, 'Condition');
      expect(text(find(fixture, '.probe'))).toBe('Checks self.title != null for Task');
      expect(fixture.nativeElement.textContent).not.toContain('Checked by the server when the transition runs.');
    });

    it('shows the server hint instead of a guard check when none is given', () => {
      const { fixture } = setup();

      openTab(fixture, 'Condition');
      expect(fixture.nativeElement.textContent).toContain('Checked by the server when the transition runs.');
    });

    it('moves selection and focus with the arrow keys, Home and End, and keeps one tab in the tab order', () => {
      const { fixture } = setup();
      const press = (index: number, key: string): void => {
        tabAt(fixture, index).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        fixture.detectChanges();
      };
      const state = (): string[] =>
        [0, 1, 2].map((i) => `${tabAt(fixture, i).getAttribute('aria-selected')} ${tabAt(fixture, i).getAttribute('tabindex')}`);
      expect(state()).toEqual(['true 0', 'false -1', 'false -1']);

      press(0, 'ArrowRight');
      expect(state()).toEqual(['false -1', 'true 0', 'false -1']);
      expect(document.activeElement).toBe(tabAt(fixture, 1));

      press(1, 'End');
      expect(document.activeElement).toBe(tabAt(fixture, 2));
      press(2, 'ArrowRight');
      expect(document.activeElement).toBe(tabAt(fixture, 0));
      press(0, 'ArrowLeft');
      expect(document.activeElement).toBe(tabAt(fixture, 2));
      press(2, 'Home');
      expect(state()).toEqual(['true 0', 'false -1', 'false -1']);
    });
  });

  describe('trigger', () => {
    it('labels the four kinds from the vocabulary', () => {
      const { fixture } = setup();

      const labels = [...fixture.nativeElement.querySelectorAll('fieldset.kinds label')].map((l: Element) => text(l));
      expect(labels).toEqual([
        'Someone presses the button A person presses the button on the object.',
        'A linked object changes Something changes on a linked object.',
        'Time passes A set time passes in the from state.',
        'A signal arrives Another system sends a signal.',
      ]);
    });

    it('keeps all four radios when the vocabulary lists only some kinds', () => {
      const vocabulary: VocabularyResponse = {
        ...VOCABULARY,
        triggerKinds: VOCABULARY.triggerKinds.filter((k) => k.kind === 'TIMER'),
      };
      const { fixture } = setup({ vocabulary });

      const labels = [...fixture.nativeElement.querySelectorAll('fieldset.kinds label')].map((l: Element) => text(l));
      expect(labels).toEqual([
        'someone presses the button',
        'the object or a linked object changes',
        'Time passes A set time passes in the from state.',
        'another system sends a signal',
      ]);
    });

    it('keeps the four fixed trigger phrases when the vocabulary is missing', () => {
      const { fixture } = setup({ vocabulary: null });

      const labels = [...fixture.nativeElement.querySelectorAll('fieldset.kinds label')].map((l: Element) => text(l));
      expect(labels).toEqual([
        'someone presses the button',
        'the object or a linked object changes',
        'time has passed in this state',
        'another system sends a signal',
      ]);
    });

    it('emits the default trigger of the new kind when the kind changes', () => {
      const { fixture, edits } = setup();

      pickRadio(fixture, 'Time passes');

      expect(edits).toEqual([{ type: 'trigger', trigger: { kind: 'TIMER', after: 'PT24H' } }]);
    });

    it('saves the timer once, when focus leaves it, and shows no refusal while it is typed', () => {
      const { fixture, edits } = setup({ rule: 'expire_hold' });

      durationField(fixture).valueChange.emit('PT0S');
      durationField(fixture).valueChange.emit('PT3H');
      fixture.detectChanges();
      expect(edits).toEqual([]);
      expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();

      find(fixture, '.timer').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));

      expect(edits).toEqual([{ type: 'trigger', trigger: { kind: 'TIMER', after: 'PT3H' } }]);
    });

    it('does not save an unchanged timer, or when focus only moves between its boxes', () => {
      const { fixture, edits } = setup({ rule: 'expire_hold' });
      const timer = find(fixture, '.timer');

      timer.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      durationField(fixture).valueChange.emit('PT3H');
      timer.dispatchEvent(
        new FocusEvent('focusout', { bubbles: true, relatedTarget: find(fixture, 'input[data-part="minutes"]') }),
      );

      expect(edits).toEqual([]);
    });

    it('shows the signal endpoint line and warns, without blocking, when another rule uses the name', () => {
      const store = ruleStore();
      const machine = readStateMachine(store, TASK);
      if (!machine) {
        throw new Error('the fixture has no state machine');
      }
      const rules = readRules(store, machine, OPTIONS);
      const reopen = rules.find((r) => r.name === 'reopen');
      if (!reopen) {
        throw new Error('the fixture has no reopen rule');
      }
      const twin: Rule = { ...reopen, name: 'reopenToo' };
      const { fixture, edits } = setup({ rule: 'reopen', rules: [...rules, twin] });

      expect(text(find(fixture, 'sq-notice'))).toContain('also used by reopenToo');
      expect(text(find(fixture, 'pre'))).toBe('POST /api/objects/Task/{id}/signals/reopen');
      expect(edits).toEqual([]);
    });
  });

  describe('condition', () => {
    it('appends a readable value to the guard on click, and saves it', () => {
      const { fixture, edits } = setup({ rule: 'reopen' });

      openTab(fixture, 'Condition');
      find<HTMLButtonElement>(fixture, 'ul.props button', 'Title').click();
      fixture.detectChanges();

      expect(edits).toEqual([{ type: 'guard', guard: 'self.title', message: '' }]);
    });

    it('marks a derived property as possibly stale in a guard', () => {
      const derived: AttributePropertyView = {
        kind: 'attribute',
        iri: `${EX}total`,
        label: 'Total',
        domainIri: TASK,
        datatype: 'INTEGER',
        order: null,
        group: null,
        hidden: false,
        facet: false,
        indexed: false,
        searchable: false,
        readOnly: true,
        derivation: { kind: 'rollup', function: 'SUM', overIri: null, viaIri: null, ofIri: null, filter: null, materialised: false },
      };
      const { fixture } = setup({ readable: [derived] });

      openTab(fixture, 'Condition');
      expect(find(fixture, 'ul.props button', 'Total').textContent).toContain('may be stale');
    });
  });

  describe('actions', () => {
    it('builds the add form from the vocabulary, offering the editable kinds in vocabulary order', () => {
      const { fixture } = setup();

      openTab(fixture, 'Actions');
      const kinds = find<HTMLSelectElement>(fixture, 'form.add select');
      expect(optionTexts(kinds)).toEqual(['Set a property', 'Call a web address', 'Write a log line']);
    });

    it('never offers CREATE_OBJECT, but lists the one a rule has with an Edit as Turtle link', () => {
      const { fixture } = setup({ rule: 'expire_hold' });

      openTab(fixture, 'Actions');
      const kinds = find<HTMLSelectElement>(fixture, 'form.add select');
      expect(optionTexts(kinds)).not.toContain('Create an object');
      const link = find<HTMLAnchorElement>(fixture, 'ol.actions li a', 'Edit as Turtle');
      expect(link.getAttribute('href')).toBe('/ontology/raw?view=code');
    });

    it('never offers CREATE_OBJECT, even when every one of its parameters can be drawn', () => {
      const vocabulary = withParameters('CREATE_OBJECT', [
        { name: 'label', iri: `${VOCAB}label`, label: 'Label', description: 'The label.', valueType: 'text', required: true },
      ]);
      const { fixture } = setup({ vocabulary });

      openTab(fixture, 'Actions');
      expect(optionTexts(find<HTMLSelectElement>(fixture, 'form.add select'))).toEqual([
        'Set a property',
        'Call a web address',
        'Write a log line',
      ]);
    });

    it('leaves an optional boolean parameter out of the add form', () => {
      const vocabulary = withParameters('SET_PROPERTY', [
        { name: 'property', iri: `${VOCAB}property`, label: 'Property', description: 'The property to set.', valueType: 'property', required: true },
        { name: 'quiet', iri: `${VOCAB}quiet`, label: 'Quiet', description: 'Sets it without a log line.', valueType: 'boolean', required: false },
      ]);
      const { fixture } = setup({ vocabulary });

      openTab(fixture, 'Actions');
      expect(fixture.nativeElement.querySelector('form.add input[name="quiet"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('form.add input[name="property"]')).not.toBeNull();
    });

    it('does not offer a kind with a required boolean parameter', () => {
      const vocabulary = withParameters('WEBHOOK', [
        { name: 'secure', iri: `${VOCAB}secure`, label: 'Secure', description: 'Requires TLS.', valueType: 'boolean', required: true },
      ]);
      const { fixture } = setup({ vocabulary });

      openTab(fixture, 'Actions');
      expect(optionTexts(find<HTMLSelectElement>(fixture, 'form.add select'))).toEqual([
        'Set a property',
        'Write a log line',
      ]);
    });

    it('offers an empty choice for an optional choice and leaves the parameter out when it is chosen', () => {
      const { fixture, edits } = setup();

      openTab(fixture, 'Actions');
      const kinds = find<HTMLSelectElement>(fixture, 'form.add select');
      kinds.value = 'WEBHOOK';
      kinds.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(optionTexts(find<HTMLSelectElement>(fixture, 'form.add select[name="method"]'))).toEqual(['(none)', 'POST', 'PUT']);
      find<HTMLInputElement>(fixture, 'form.add input[name="url"]').value = 'https://example.org/hook';
      find<HTMLFormElement>(fixture, 'form.add').dispatchEvent(new Event('submit', { cancelable: true }));

      expect(edits).toEqual([
        {
          type: 'addAction',
          kind: 'WEBHOOK',
          values: [{ predicate: `${VOCAB}url`, kind: 'literal', value: 'https://example.org/hook' }],
        },
      ]);
    });

    it('replaces the add form with a notice when the vocabulary is missing', () => {
      const { fixture } = setup({ vocabulary: null });

      openTab(fixture, 'Actions');
      expect(fixture.nativeElement.querySelector('form.add')).toBeNull();
      expect(text(find(fixture, 'sq-notice'))).toContain('Actions cannot be added right now');
    });

    it('emits the added action with its values, as literals for text values', () => {
      const { fixture, edits } = setup();

      openTab(fixture, 'Actions');
      const kinds = find<HTMLSelectElement>(fixture, 'form.add select');
      kinds.value = 'LOG';
      kinds.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      find<HTMLInputElement>(fixture, 'form.add input[name="message"]').value = 'Hello';
      find<HTMLFormElement>(fixture, 'form.add').dispatchEvent(new Event('submit', { cancelable: true }));

      expect(edits).toEqual([
        {
          type: 'addAction',
          kind: 'LOG',
          values: [{ predicate: `${VOCAB}message`, kind: 'literal', value: 'Hello' }],
        },
      ]);
    });

    it('refuses an add with a blank required value and emits nothing', () => {
      const { fixture, edits } = setup();

      openTab(fixture, 'Actions');
      find<HTMLFormElement>(fixture, 'form.add').dispatchEvent(new Event('submit', { cancelable: true }));
      fixture.detectChanges();

      expect(edits).toEqual([]);
      expect(text(find(fixture, '[role="alert"]'))).toBe('Enter a value for Property.');
    });

    it('emits removeAction with the index of the item, and removeTransition with no confirmation', () => {
      const { fixture, edits } = setup({ rule: 'activate' });

      openTab(fixture, 'Actions');
      find<HTMLButtonElement>(fixture, 'ol.actions button', 'Remove').click();
      find<HTMLButtonElement>(fixture, 'button.del').click();

      expect(edits).toEqual([
        { type: 'removeAction', index: 0 },
        { type: 'removeTransition' },
      ]);
    });
  });

  describe('basics and errors', () => {
    it('shows an edit error as an alert at the top', () => {
      const { fixture } = setup({ editError: 'A timer needs a positive duration.' });

      expect(text(find(fixture, '[role="alert"]'))).toContain('A timer needs a positive duration.');
    });

    it('shows a refused rename under the Name field as well as at the top', () => {
      const { fixture } = setup();

      const name = find<HTMLInputElement>(fixture, 'input.name');
      name.value = '';
      name.dispatchEvent(new Event('change'));
      fixture.componentRef.setInput('editError', 'A rule needs a name.');
      fixture.detectChanges();

      expect(text(find(fixture, '[data-field-error]'))).toBe('A rule needs a name.');
      expect(text(find(fixture, 'sq-notice'))).toContain('A rule needs a name.');
    });

    it('does not show another refusal under the Name field', () => {
      const { fixture } = setup({ editError: 'A timer needs a positive duration.' });

      expect(fixture.nativeElement.querySelector('[data-field-error]')).toBeNull();
    });

    it('emits the from state chosen in the select', () => {
      const { fixture, edits } = setup();

      const from = find<HTMLSelectElement>(fixture, 'select');
      from.value = `${EX}Review`;
      from.dispatchEvent(new Event('change'));

      expect(edits).toEqual([{ type: 'from', stateIri: `${EX}Review` }]);
    });
  });
});
