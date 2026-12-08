/*
 * Contract under test (related/related-graph.ts, pure): `layoutGraph` lays out one hop around a centre. One node per
 * item and one "more" node per group with a rest, on an arc beside the centre: both sides when wide, the right side
 * only on a phone. Each edge runs from the pointing end to the pointed end. No DOM.
 */
import { describe, expect, it } from 'vitest';

import { GRAPH_CENTRE_ID, layoutGraph } from './related-graph';
import type { RelatedGroup, RelatedItem } from './related-groups';

const CENTRE = 'Project Atlas';

function item(id: string, label: string | null = `Task ${id}`): RelatedItem {
  return { id, type: 'Task', label, state: null };
}

function group(
  direction: 'out' | 'in',
  relationship: string,
  items: readonly RelatedItem[],
  total = items.length,
): RelatedGroup {
  const relationshipIri = `https://example.test/relationships/${relationship}`;
  const more =
    total > items.length
      ? { typeName: 'Task', filterName: relationship, objectId: 'centre-id' }
      : null;
  return {
    key: `${direction}:${relationshipIri}`,
    direction,
    relationship,
    relationshipIri,
    label: `${relationship} label`,
    otherType: 'Task',
    sentence: '',
    total,
    complete: true,
    items,
    more,
    derived: false,
  };
}

const FOUR_ITEMS = [item('a'), item('b'), item('c'), item('d')];

describe('layoutGraph', () => {
  it('one side on a phone, two sides when wide', () => {
    const layout = layoutGraph([group('out', 'owner', FOUR_ITEMS)], CENTRE, { wide: false });

    expect(layout.nodes).toHaveLength(4);
    for (const node of layout.nodes) {
      expect(node.x).toBeGreaterThan(layout.centre.x);
    }

    const wide = layoutGraph([group('out', 'owner', FOUR_ITEMS)], CENTRE, { wide: true });
    const xs = wide.nodes.map((node) => node.x);

    expect(xs.some((x) => x < wide.centre.x)).toBe(true);
    expect(xs.some((x) => x > wide.centre.x)).toBe(true);
  });

  it('a rest gives a more node', () => {
    const owners = group('out', 'owner', [item('a'), item('b')], 5);
    const complete = group('out', 'member', [item('c')]);

    const layout = layoutGraph([owners, complete], CENTRE, { wide: false });
    const more = layout.nodes.filter((node) => node.kind === 'more');

    expect(more).toHaveLength(1);
    expect(more[0]).toMatchObject({
      id: `${owners.key}|more`,
      label: '+ 3 more',
      title: 'owner label',
      groupKey: owners.key,
      item: null,
      more: owners.more,
    });
  });

  it('edge direction follows the group', () => {
    const sent = group('out', 'sent', [item('a')]);
    const received = group('in', 'received', [item('b')]);

    const layout = layoutGraph([sent, received], CENTRE, { wide: true });
    const outgoing = layout.edges.find((edge) => edge.groupKey === sent.key);
    const incoming = layout.edges.find((edge) => edge.groupKey === received.key);

    expect(outgoing).toMatchObject({ from: GRAPH_CENTRE_ID, to: `${sent.key}|a` });
    expect(incoming).toMatchObject({ from: `${received.key}|b`, to: GRAPH_CENTRE_ID });
  });

  it('gives a layout with only the centre for an empty list of groups', () => {
    const layout = layoutGraph([], CENTRE, { wide: true });

    expect(layout.nodes).toEqual([]);
    expect(layout.edges).toEqual([]);
    expect(layout.centre.label).toBe(CENTRE);
  });

  it('gives every node a unique id, also when one object is in both directions', () => {
    const out = group('out', 'owner', [item('a'), item('b')], 3);
    const inbound = group('in', 'owner', [item('a')], 2);

    const layout = layoutGraph([out, inbound], CENTRE, { wide: true });
    const ids = layout.nodes.map((node) => node.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  it('joins every edge to a node or to the centre', () => {
    const out = group('out', 'owner', [item('a'), item('b')], 3);
    const inbound = group('in', 'owner', [item('a')], 2);

    const layout = layoutGraph([out, inbound], CENTRE, { wide: true });
    const ids = new Set([GRAPH_CENTRE_ID, ...layout.nodes.map((node) => node.id)]);

    expect(layout.edges).toHaveLength(layout.nodes.length);
    for (const edge of layout.edges) {
      expect(ids.has(edge.from)).toBe(true);
      expect(ids.has(edge.to)).toBe(true);
    }
  });

  it('labels each relationship once on a phone', () => {
    const owners = group('out', 'owner', [item('a'), item('b'), item('c')]);

    const layout = layoutGraph([owners], CENTRE, { wide: false });
    const labelled = layout.edges.filter((edge) => edge.label !== '');

    expect(labelled).toHaveLength(1);
    expect(labelled[0]).toMatchObject({ label: 'owner label', groupKey: owners.key });
    expect(labelled[0].labelAt).not.toBeNull();
  });

  it('labels a node without a label with its type and the first eight characters of its id', () => {
    const unlabelled = group('out', 'owner', [item('0123456789abcdef', null)]);

    const layout = layoutGraph([unlabelled], CENTRE, { wide: true });

    expect(layout.nodes[0]).toMatchObject({ label: 'Task 01234567', title: 'Task 01234567 (Task)' });
  });
});
