/*
 * Contract under test (related/object-related-graph.ts, `SqObjectRelatedGraph`): a node opens what it stands for.
 * Click, Enter or Space on an object node emits an object pick; on a "more" node with a filtered list, a more pick;
 * a "more" node with no filtered list emits nothing. Every edge points at the arrow marker, and the svg is named
 * after the centre label.
 */
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import type { GraphPick } from './object-related-graph';
import { SqObjectRelatedGraph } from './object-related-graph';
import type { RelatedGroup, RelatedMore } from './related-groups';

const CENTRE = 'Project Atlas';
const LONG_TASK = 'Write the detailed specification for the release';
const OWNER_MORE: RelatedMore = { typeName: 'Project', filterName: 'owner', objectId: 'project-1' };

const TASKS: RelatedGroup = {
  key: 'out:https://example.test/relationships/tasks',
  direction: 'out',
  relationship: 'tasks',
  relationshipIri: 'https://example.test/relationships/tasks',
  label: 'Tasks',
  otherType: 'Task',
  sentence: 'this Project points to',
  total: 1,
  complete: true,
  items: [{ id: 'task-1', type: 'Task', label: LONG_TASK, state: 'Open' }],
  more: null,
  derived: false,
};

const OWNERS: RelatedGroup = {
  key: 'in:https://example.test/relationships/owner',
  direction: 'in',
  relationship: 'owner',
  relationshipIri: 'https://example.test/relationships/owner',
  label: 'Owners',
  otherType: 'Project',
  sentence: 'Project objects that point to this',
  total: 2,
  complete: true,
  items: [{ id: 'project-2', type: 'Project', label: 'Sibling project', state: null }],
  more: OWNER_MORE,
  derived: false,
};

const BLOCKERS: RelatedGroup = {
  key: 'out:https://example.test/relationships/blockers',
  direction: 'out',
  relationship: 'blockers',
  relationshipIri: 'https://example.test/relationships/blockers',
  label: 'Blockers',
  otherType: 'Task',
  sentence: 'this Project points to',
  total: 3,
  complete: true,
  items: [{ id: 'task-2', type: 'Task', label: 'Fix the build', state: null }],
  more: null,
  derived: false,
};

/** One node per item and one "more" node per group with a rest: five nodes, so five edges. */
const GROUPS: readonly RelatedGroup[] = [TASKS, OWNERS, BLOCKERS];

function render(): ComponentFixture<SqObjectRelatedGraph> {
  const fixture = TestBed.createComponent(SqObjectRelatedGraph);
  fixture.componentRef.setInput('groups', GROUPS);
  fixture.componentRef.setInput('centreLabel', CENTRE);
  fixture.detectChanges();
  return fixture;
}

function nodeNamed(fixture: ComponentFixture<SqObjectRelatedGraph>, name: string): Element {
  const found = Array.from<Element>(fixture.nativeElement.querySelectorAll('g.node')).find(
    (node) => node.getAttribute('aria-label')?.startsWith(name) === true,
  );
  if (!found) {
    throw new Error(`no node named ${name}`);
  }
  return found;
}

function click(element: Element): void {
  element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

function press(element: Element, key: string): void {
  element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
}

describe('SqObjectRelatedGraph', () => {
  it('a node click emits an object pick with type and id', () => {
    const fixture = render();
    const picks: GraphPick[] = [];
    fixture.componentInstance.pick.subscribe((pick) => picks.push(pick));

    click(nodeNamed(fixture, LONG_TASK));

    expect(picks).toEqual([{ kind: 'object', type: 'Task', id: 'task-1' }]);
  });

  it('Enter on a more node emits a more pick', () => {
    const fixture = render();
    const picks: GraphPick[] = [];
    fixture.componentInstance.pick.subscribe((pick) => picks.push(pick));

    press(nodeNamed(fixture, 'Owners: + 1 more'), 'Enter');

    expect(picks).toEqual([{ kind: 'more', more: OWNER_MORE }]);
  });

  it('a more node with null more emits nothing', () => {
    const fixture = render();
    const picks: GraphPick[] = [];
    fixture.componentInstance.pick.subscribe((pick) => picks.push(pick));
    const blockers = nodeNamed(fixture, 'Blockers: + 2 more');

    click(blockers);
    press(blockers, 'Enter');
    press(blockers, ' ');

    expect(picks).toEqual([]);
    expect(blockers.getAttribute('role')).toBeNull();
    expect(blockers.getAttribute('tabindex')).toBeNull();
  });

  it('Space on a node emits the same pick as Enter, and other keys emit nothing', () => {
    const fixture = render();
    const picks: GraphPick[] = [];
    fixture.componentInstance.pick.subscribe((pick) => picks.push(pick));
    const task = nodeNamed(fixture, LONG_TASK);

    press(task, 'a');
    press(task, 'Escape');
    press(task, ' ');

    expect(picks).toEqual([{ kind: 'object', type: 'Task', id: 'task-1' }]);
  });

  it('every edge has marker-end url(#sq-g-arrow)', () => {
    const fixture = render();
    const edges: Element[] = Array.from(fixture.nativeElement.querySelectorAll('svg > path'));

    expect(edges).toHaveLength(5);
    for (const edge of edges) {
      expect(edge.getAttribute('marker-end')).toBe('url(#sq-g-arrow)');
    }
  });

  it('the svg aria-label names the centre label', () => {
    const fixture = render();
    const svg: Element = fixture.nativeElement.querySelector('svg');

    expect(svg.getAttribute('role')).toBe('group');
    expect(svg.getAttribute('aria-label')).toBe(
      'Graph of the objects related to Project Atlas. The list holds the same content.',
    );
  });

  it('a node carries a title with the full label while its text is shortened', () => {
    const fixture = render();
    const task = nodeNamed(fixture, LONG_TASK);

    expect(task.querySelector('title')?.textContent).toBe(`${LONG_TASK} (Task)`);
    expect(task.querySelector('text')?.textContent).not.toBe(LONG_TASK);
  });
});
