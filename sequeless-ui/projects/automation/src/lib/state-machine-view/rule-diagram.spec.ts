/**
 * Contract (state-machine-view/rule-diagram.ts): `layoutDiagram` puts the states in one row in their order,
 * forward and self arcs above the row and backward arcs below it, and grows the view box to hold every arc.
 * `SqRuleDiagram` draws each transition as a keyboard-operable button that emits its rule name on click, Enter or Space,
 * and shows object counts only when they are given.
 */
import { TestBed } from '@angular/core/testing';
import type { StateMachineView } from '@sequeless/rdf';
import { DataFactory } from 'n3';

import { layoutDiagram, SqRuleDiagram } from './rule-diagram';
import type { Rule } from './rule-model';

function machine(names: readonly string[]): StateMachineView {
  return {
    iri: 'urn:machine:Task',
    appliesToIri: 'urn:type:Task',
    initialStateIri: `urn:state:${names[0]}`,
    states: names.map((name, order) => ({ iri: `urn:state:${name}`, label: null, order })),
    transitions: [],
  };
}

function rule(name: string, from: string, to: string, patch: Partial<Rule> = {}): Rule {
  return {
    node: DataFactory.namedNode(`urn:transition:${name}`),
    name,
    fromIri: `urn:state:${from}`,
    toIri: `urn:state:${to}`,
    trigger: { kind: 'USER_ACTION' },
    guard: null,
    guardMessage: null,
    label: name,
    fromLabel: from,
    toLabel: to,
    actions: [],
    ...patch,
  };
}

/** The numbers of a path written by the layout: `M x y Q cx cy x y`. */
function numbers(path: string): number[] {
  return (path.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
}

/** The highest point of a quadratic arc (halfway to its control point). */
function apex(path: string): number {
  const [, startY, , controlY] = numbers(path);
  return (startY + controlY) / 2;
}

function viewBox(box: string): number[] {
  return box.split(' ').map(Number);
}

describe('layoutDiagram', () => {
  it('draws forward arcs above the row and backward arcs below it', () => {
    const names = ['A', 'B', 'C'];
    const layout = layoutDiagram(machine(names), [rule('forward', 'A', 'B'), rule('backward', 'B', 'A')]);
    const forward = layout.edges.find((e) => e.name === 'forward');
    const backward = layout.edges.find((e) => e.name === 'backward');
    if (!forward || !backward) {
      throw new Error('both arcs are drawn');
    }
    const [, forwardStart, , forwardControl] = numbers(forward.path);
    const [, backwardStart, , backwardControl] = numbers(backward.path);
    expect(forwardStart).toBe(140);
    expect(forwardControl).toBeLessThan(140);
    expect(forward.labelY).toBeLessThan(140);
    expect(backwardStart).toBe(180);
    expect(backwardControl).toBeGreaterThan(180);
    expect(backward.labelY).toBeGreaterThan(180);
  });

  it('grows the view box to hold a 4-hop arc and a long backward arc', () => {
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const layout = layoutDiagram(machine(names), [rule('long', 'A', 'E'), rule('back', 'G', 'A')]);
    const [x, y, , height] = viewBox(layout.viewBox);
    for (const edge of layout.edges) {
      const top = apex(edge.path);
      expect(top).toBeGreaterThanOrEqual(y);
      expect(top).toBeLessThanOrEqual(y + height);
      expect(edge.labelY).toBeGreaterThanOrEqual(y);
      expect(edge.labelY).toBeLessThanOrEqual(y + height);
    }
    const back = layout.edges.find((e) => e.name === 'back');
    expect(back).toBeDefined();
    expect(numbers(back?.path ?? '')[0]).toBeGreaterThanOrEqual(x);
    expect(y + height).toBeGreaterThan(apex(back?.path ?? '') + 20);
  });

  it('draws two transitions between one pair of states differently', () => {
    const layout = layoutDiagram(machine(['A', 'B']), [rule('first', 'A', 'B'), rule('second', 'A', 'B')]);
    const [first, second] = layout.edges;
    expect(first.key).not.toBe(second.key);
    expect(first.path).not.toBe(second.path);
  });

  it('places the states in their order and marks only the initial state', () => {
    const layout = layoutDiagram(machine(['A', 'B', 'C']), []);
    expect(layout.nodes.map((n) => n.iri)).toEqual(['urn:state:A', 'urn:state:B', 'urn:state:C']);
    expect(layout.nodes.map((n) => n.initial)).toEqual([true, false, false]);
    expect(layout.nodes[0].x).toBeLessThan(layout.nodes[1].x);
  });

  it('leaves out a transition whose state is not in the machine', () => {
    const layout = layoutDiagram(machine(['A', 'B']), [rule('ghost', 'A', 'Z')]);
    expect(layout.edges).toEqual([]);
  });
});

describe('SqRuleDiagram', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [SqRuleDiagram] });
  });

  function render(options: { rules: Rule[]; counts?: ReadonlyMap<string, number> | null; selected?: string | null }) {
    const fixture = TestBed.createComponent(SqRuleDiagram);
    fixture.componentRef.setInput('machine', machine(['Open', 'Done']));
    fixture.componentRef.setInput('rules', options.rules);
    fixture.componentRef.setInput('selected', options.selected ?? null);
    fixture.componentRef.setInput('counts', options.counts ?? null);
    fixture.detectChanges();
    return fixture;
  }

  function edge(fixture: { nativeElement: HTMLElement }, label: string): SVGGElement {
    const found = fixture.nativeElement.querySelector<SVGGElement>(`g.edge[aria-label="${label}"]`);
    if (!found) {
      throw new Error(`no edge labelled ${label}`);
    }
    return found;
  }

  it('gives every path a marker-end', () => {
    const fixture = render({ rules: [rule('finish', 'Open', 'Done'), rule('reopen', 'Done', 'Open')] });
    const paths = fixture.nativeElement.querySelectorAll('g.edge path');
    expect(paths.length).toBe(2);
    paths.forEach((path: Element) => {
      expect(path.getAttribute('marker-end')).toMatch(/^url\(#sq-rule-arrow-\d+(-selected)?\)$/);
    });
  });

  it('emits the rule name on click, Enter and Space', () => {
    const fixture = render({ rules: [rule('finish', 'Open', 'Done')] });
    const emitted: string[] = [];
    fixture.componentInstance.ruleSelect.subscribe((name) => emitted.push(name));
    const target = edge(fixture, 'finish: Open to Done');

    target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    target.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));

    expect(emitted).toEqual(['finish', 'finish', 'finish']);
  });

  it('shows object counts only when they are given', () => {
    const rules = [rule('finish', 'Open', 'Done')];
    const without = render({ rules, counts: null });
    expect(without.nativeElement.querySelectorAll('text.count').length).toBe(0);

    const counts = new Map([
      ['urn:state:Open', 3],
      ['urn:state:Done', 1],
    ]);
    const withCounts = render({ rules, counts });
    const lines = Array.from(withCounts.nativeElement.querySelectorAll('text.count'), (el) => (el as Element).textContent);
    expect(lines).toEqual(['3 objects', '1 object']);
  });

  it('highlights the selected edge', () => {
    const fixture = render({ rules: [rule('finish', 'Open', 'Done'), rule('reopen', 'Done', 'Open')], selected: 'reopen' });
    expect(edge(fixture, 'reopen: Done to Open').classList).toContain('sel');
    expect(edge(fixture, 'finish: Open to Done').classList).not.toContain('sel');
  });
});
