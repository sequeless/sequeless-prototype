/**
 * Contract (state-machine-view/rule-sentences.ts): the reading view shows one card per transition: When (the trigger
 * phrase), Only if (the condition), Otherwise (its message), Then (the to state, the from state as context) and the
 * Side effects in order, with a manual or automatic badge. It has no form controls; each card links to the editor with
 * that transition selected. With no rules it shows the empty state.
 */
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DataFactory } from 'n3';

import type { ActionView, Rule } from './rule-model';
import { SqRuleSentences } from './rule-sentences';

function rule(name: string, patch: Partial<Rule> = {}): Rule {
  return {
    node: DataFactory.namedNode(`urn:transition:${name}`),
    name,
    fromIri: 'urn:state:Open',
    toIri: 'urn:state:Done',
    trigger: { kind: 'USER_ACTION' },
    guard: null,
    guardMessage: null,
    label: name,
    fromLabel: 'Open',
    toLabel: 'Done',
    actions: [],
    ...patch,
  };
}

function action(label: string, summary: string): ActionView {
  return { node: DataFactory.blankNode(), kind: 'LOG', label, summary, fields: [], editable: true };
}

describe('SqRuleSentences', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [SqRuleSentences], providers: [provideRouter([])] });
  });

  function render(rules: Rule[], counts: ReadonlyMap<string, number> | null = null) {
    const fixture = TestBed.createComponent(SqRuleSentences);
    fixture.componentRef.setInput('rules', rules);
    fixture.componentRef.setInput('counts', counts);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function card(root: HTMLElement, label: string): HTMLElement {
    const found = Array.from(root.querySelectorAll<HTMLElement>('article')).find((a) => a.querySelector('h3')?.textContent?.trim() === label);
    if (!found) {
      throw new Error(`no card for ${label}`);
    }
    return found;
  }

  it('writes a sentence for each trigger kind, with a manual or automatic badge', () => {
    const root = render([
      rule('press', { trigger: { kind: 'USER_ACTION' } }),
      rule('change', { trigger: { kind: 'ON_CHANGE', watchIris: [] } }),
      rule('wait', { trigger: { kind: 'TIMER', after: 'PT72H' } }),
      rule('signal', { trigger: { kind: 'EXTERNAL_SIGNAL', signalName: 'paid' } }),
    ]);
    const expected: [string, string, string][] = [
      ['press', 'someone presses the button', 'manual'],
      ['change', 'the object or a linked object changes', 'automatic'],
      ['wait', 'time has passed in this state (72h)', 'automatic'],
      ['signal', 'another system sends a signal', 'automatic'],
    ];
    for (const [label, phrase, badge] of expected) {
      const el = card(root, label);
      expect(el.querySelector('dd')?.textContent).toContain(phrase);
      expect(el.querySelector('.sq-badge')?.textContent?.trim()).toBe(badge);
    }
  });

  it('shows the condition and the otherwise message only when they are set', () => {
    const root = render([
      rule('guarded', { guard: 'self.total > 0', guardMessage: 'Add a total first.' }),
      rule('plain'),
    ]);
    const guarded = card(root, 'guarded');
    expect(guarded.querySelector('code')?.textContent).toBe('self.total > 0');
    expect(guarded.textContent).toContain('Otherwise');
    expect(guarded.textContent).toContain('Add a total first.');
    const plain = card(root, 'plain');
    expect(plain.querySelector('code')).toBeNull();
    expect(plain.textContent).not.toContain('Otherwise');
    expect(plain.textContent).toContain('do nothing else');
  });

  it('lists the Side effects in their order', () => {
    const root = render([
      rule('finish', { actions: [action('Set property', 'status = done'), action('Log', 'written to the log')] }),
    ]);
    const items = Array.from(card(root, 'finish').querySelectorAll('ol li'), (li) => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(items).toEqual(['Set property status = done', 'Log written to the log']);
  });

  it('links each card to the editor with that transition and no view', () => {
    const root = render([rule('finish')]);
    const href = card(root, 'finish').querySelector('a')?.getAttribute('href') ?? '';
    expect(href).toContain('transition=finish');
    expect(href).not.toContain('view=');
  });

  it('has no form controls', () => {
    const root = render([rule('finish', { guard: 'self.total > 0', actions: [action('Log', 'written')] })]);
    expect(root.querySelector('input, select, textarea, button')).toBeNull();
  });

  it('shows the object count of the from state only when counts are given', () => {
    const counts = new Map([['urn:state:Open', 3]]);
    expect(card(render([rule('finish')], counts), 'finish').textContent).toContain('3 objects in Open');
    expect(card(render([rule('finish')], null), 'finish').textContent).not.toContain('objects in');
  });

  it('shows the empty state when there are no rules, with a link back to the editor', () => {
    const root = render([]);
    expect(root.querySelector('article')).toBeNull();
    expect(root.textContent).toContain('No transitions yet.');
    expect(root.textContent).not.toContain('Turtle');
    const back = Array.from(root.querySelectorAll('a')).find((a) => a.textContent?.trim() === 'Open the editor');
    expect(back?.getAttribute('href')).not.toContain('view=');
  });
});
