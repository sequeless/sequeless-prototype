/**
 * Pure layout for the related-objects graph: one hop around a centre object. One node per item and one "more" node
 * per group with a rest, each with one edge from the pointing end to the pointed end. Nodes sit on an arc beside
 * the centre, one per row so labels never overlap: on both sides when wide, on the right side only on a phone,
 * where the centre moves to the left edge. No DOM: the component draws what this returns.
 */
import type { RelatedGroup, RelatedItem, RelatedMore } from './related-groups';

/** The id of the centre; `from` or `to` on every edge that touches the centre object. */
export const GRAPH_CENTRE_ID = 'centre';
/** Radii the component draws circles with; the edges stop short of them by the same gap used here. */
export const GRAPH_CENTRE_RADIUS = 22;
export const GRAPH_NODE_RADIUS = 7;

const ROW_GAP = 30;
const EDGE_GAP = 3;
const HEIGHT_PADDING = 60;
const WIDE_WIDTH = 960;
const NARROW_WIDTH = 350;
const WIDE_MIN_HEIGHT = 260;
const NARROW_MIN_HEIGHT = 200;
const NARROW_CENTRE_X = 44;
/** The arc: `near` is the distance from the centre column, `bulge` how far the middle rows reach out. */
const WIDE_ARC = { near: 170, bulge: 100 };
const NARROW_ARC = { near: 70, bulge: 50 };
const NODE_TEXT_LENGTH = 28;
const EDGE_TEXT_LENGTH_WIDE = 32;
const EDGE_TEXT_LENGTH_NARROW = 16;
const CENTRE_TEXT_LENGTH_WIDE = 30;
const CENTRE_TEXT_LENGTH_NARROW = 13;
const NODE_TEXT_GAP = 12;
const NODE_TEXT_BASELINE = 4;
const EDGE_LABEL_SCALE = 0.56;
const EDGE_LABEL_DROP = 3;
const CENTRE_TEXT_DROP = 16;
const NARROW_CENTRE_TEXT_X = 4;
const ID_PREFIX_LENGTH = 8;

export interface GraphNode {
  readonly id: string;
  readonly kind: 'object' | 'more';
  /** Display text, shortened to fit beside the node. */
  readonly label: string;
  /** The full label and type, for the native tooltip; the group label on a "more" node. */
  readonly title: string;
  readonly x: number;
  readonly y: number;
  /** Where the label is drawn; it runs away from the centre. */
  readonly textX: number;
  readonly textY: number;
  readonly textAnchor: 'start' | 'end';
  readonly groupKey: string;
  readonly item: RelatedItem | null;
  readonly more: RelatedMore | null;
}

export interface GraphEdge {
  /** The pointing node id (the centre for an outgoing group). */
  readonly from: string;
  /** The pointed node id (the centre for an incoming group). */
  readonly to: string;
  /** The group label, on the one edge per relationship and side that carries it; '' on the others. */
  readonly label: string;
  /** Where the label is drawn; null on the edges that carry no label. */
  readonly labelAt: { readonly x: number; readonly y: number } | null;
  readonly groupKey: string;
  /** SVG path data from the pointing end to the pointed end, stopping short of both circles. */
  readonly path: string;
}

export interface GraphLayout {
  readonly width: number;
  readonly height: number;
  readonly centre: {
    readonly x: number;
    readonly y: number;
    /** The centre label, shortened to fit. */
    readonly label: string;
    readonly labelX: number;
    readonly labelY: number;
    readonly labelAnchor: 'start' | 'middle';
  };
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
}

/** A node before its place on the arc is known. */
interface Pending {
  readonly id: string;
  readonly groupKey: string;
  readonly direction: 'out' | 'in';
  readonly kind: 'object' | 'more';
  /** Full display text. */
  readonly text: string;
  readonly title: string;
  readonly item: RelatedItem | null;
  readonly more: RelatedMore | null;
}

interface EdgeLabel {
  readonly text: string;
  readonly x: number;
  readonly y: number;
}

/**
 * Lays out the graph for the groups around a centre. `centreLabel` is the centre's full label, chosen by the caller.
 * Wide: nodes on both sides of the centre. Narrow (a phone): every node on the right side.
 */
export function layoutGraph(
  groups: readonly RelatedGroup[],
  centreLabel: string,
  options: { readonly wide: boolean },
): GraphLayout {
  const { wide } = options;
  const pending = groups.flatMap(pendingNodes);
  const half = Math.ceil(pending.length / 2);
  const sides = wide ? [pending.slice(0, half), pending.slice(half)] : [pending];
  const tallest = Math.max(...sides.map((side) => side.length));
  const width = wide ? WIDE_WIDTH : NARROW_WIDTH;
  const minHeight = wide ? WIDE_MIN_HEIGHT : NARROW_MIN_HEIGHT;
  const height = Math.max(minHeight, tallest * ROW_GAP + HEIGHT_PADDING);
  const cx = wide ? width / 2 : NARROW_CENTRE_X;
  const cy = height / 2;
  const arc = wide ? WIDE_ARC : NARROW_ARC;
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];

  sides.forEach((side, s) => {
    const sign = s === 0 ? 1 : -1;
    const placed = side.map((p, k) => {
      const y = cy + (k - (side.length - 1) / 2) * ROW_GAP;
      const reach = Math.sqrt(Math.max(0, 1 - ((y - cy) / (height / 2)) ** 2));
      const x = cx + sign * (arc.near + arc.bulge * reach);
      return { p, x, y };
    });

    // One label per relationship on this side: on the middle edge of its run of nodes.
    const labelled = new Map<Pending, EdgeLabel>();
    for (const group of groups) {
      const run = placed.filter((q) => q.p.groupKey === group.key);
      if (run.length > 0) {
        const mid = run[Math.floor((run.length - 1) / 2)];
        labelled.set(mid.p, {
          text: shorten(group.label, wide ? EDGE_TEXT_LENGTH_WIDE : EDGE_TEXT_LENGTH_NARROW),
          x: cx + (mid.x - cx) * EDGE_LABEL_SCALE,
          y: cy + (mid.y - cy) * EDGE_LABEL_SCALE + EDGE_LABEL_DROP,
        });
      }
    }

    for (const { p, x, y } of placed) {
      const length = Math.hypot(x - cx, y - cy);
      const ux = (x - cx) / length;
      const uy = (y - cy) / length;
      const nearCentre = {
        x: cx + ux * (GRAPH_CENTRE_RADIUS + EDGE_GAP),
        y: cy + uy * (GRAPH_CENTRE_RADIUS + EDGE_GAP),
      };
      const nodeGap = GRAPH_NODE_RADIUS + EDGE_GAP;
      const nearNode = { x: x - ux * nodeGap, y: y - uy * nodeGap };
      const [from, to] = p.direction === 'out' ? [nearCentre, nearNode] : [nearNode, nearCentre];
      const label = labelled.get(p);

      nodes.push({
        id: p.id,
        kind: p.kind,
        label: shorten(p.text, NODE_TEXT_LENGTH),
        title: p.title,
        x,
        y,
        textX: x + sign * NODE_TEXT_GAP,
        textY: y + NODE_TEXT_BASELINE,
        textAnchor: sign === 1 ? 'start' : 'end',
        groupKey: p.groupKey,
        item: p.item,
        more: p.more,
      });
      edges.push({
        from: p.direction === 'out' ? GRAPH_CENTRE_ID : p.id,
        to: p.direction === 'out' ? p.id : GRAPH_CENTRE_ID,
        label: label?.text ?? '',
        labelAt: label ? { x: label.x, y: label.y } : null,
        groupKey: p.groupKey,
        path: `M ${from.x} ${from.y} L ${to.x} ${to.y}`,
      });
    }
  });

  return {
    width,
    height,
    centre: {
      x: cx,
      y: cy,
      label: shorten(centreLabel, wide ? CENTRE_TEXT_LENGTH_WIDE : CENTRE_TEXT_LENGTH_NARROW),
      labelX: wide ? cx : NARROW_CENTRE_TEXT_X,
      labelY: cy + GRAPH_CENTRE_RADIUS + CENTRE_TEXT_DROP,
      labelAnchor: wide ? 'middle' : 'start',
    },
    nodes,
    edges,
  };
}

/** The nodes of one group, in order: its items, then a "more" node when the total is greater than the items shown. */
function pendingNodes(group: RelatedGroup): Pending[] {
  const objects = group.items.map(
    (item): Pending => ({
      id: `${group.key}|${item.id}`,
      groupKey: group.key,
      direction: group.direction,
      kind: 'object',
      text: itemLabel(item),
      title: `${itemLabel(item)} (${item.type})`,
      item,
      more: null,
    }),
  );
  const rest = group.total - group.items.length;
  if (rest <= 0) {
    return objects;
  }
  const more: Pending = {
    id: `${group.key}|more`,
    groupKey: group.key,
    direction: group.direction,
    kind: 'more',
    text: `+ ${rest} more`,
    title: group.label,
    item: null,
    more: group.more,
  };
  return [...objects, more];
}

/** The item's label, or its type and the first eight characters of its id when it has none. */
function itemLabel(item: RelatedItem): string {
  return item.label ?? `${item.type} ${item.id.slice(0, ID_PREFIX_LENGTH)}`;
}

function shorten(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
