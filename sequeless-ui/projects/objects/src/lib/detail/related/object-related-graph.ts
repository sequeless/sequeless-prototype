/**
 * The graph of one hop around the centre object (layout in related-graph.ts). A node opens what it stands for: an
 * object, or the filtered list behind a "more" node that has one. A "more" node with no filtered list opens nothing.
 * The list beside the graph holds the same content.
 */
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import type { GraphNode } from './related-graph';
import { GRAPH_CENTRE_ID, GRAPH_CENTRE_RADIUS, GRAPH_NODE_RADIUS, layoutGraph } from './related-graph';
import type { RelatedGroup, RelatedMore } from './related-groups';

/** What a node opens: an object, or the filtered list behind a "more" node. */
export type GraphPick = { kind: 'object'; type: string; id: string } | { kind: 'more'; more: RelatedMore };

/** What the node opens, or null when it opens nothing. */
function pickFor(node: GraphNode): GraphPick | null {
  if (node.kind === 'more') {
    return node.more ? { kind: 'more', more: node.more } : null;
  }
  return node.item ? { kind: 'object', type: node.item.type, id: node.item.id } : null;
}

@Component({
  selector: 'sq-object-related-graph',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      role="group"
      aria-label="Graph of the objects related to {{ centreLabel() }}. The list holds the same content."
      [attr.viewBox]="'0 0 ' + layout().width + ' ' + layout().height"
      [style.max-width.px]="layout().width"
    >
      <defs>
        <marker id="sq-g-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" class="head" />
        </marker>
      </defs>
      @for (line of lines(); track $index) {
        <path [attr.d]="line.edge.path" marker-end="url(#sq-g-arrow)" [class.in]="line.incoming" [class.more]="line.more" />
      }
      @for (line of lines(); track $index) {
        @if (line.edge.labelAt; as at) {
          <text class="edge" [attr.x]="at.x" [attr.y]="at.y" text-anchor="middle">{{ line.edge.label }}</text>
        }
      }
      <circle class="centre" [attr.cx]="layout().centre.x" [attr.cy]="layout().centre.y" [attr.r]="centreRadius" />
      <text
        class="centre-label"
        [attr.x]="layout().centre.labelX"
        [attr.y]="layout().centre.labelY"
        [attr.text-anchor]="layout().centre.labelAnchor"
      >{{ layout().centre.label }}</text>
      @for (node of layout().nodes; track node.id) {
        <g
          class="node"
          [class.in]="pointing().has(node.id)"
          [class.more]="node.kind === 'more'"
          [attr.role]="opens(node) ? 'link' : null"
          [attr.tabindex]="opens(node) ? 0 : null"
          [attr.aria-label]="nodeName(node)"
          (click)="activate(node)"
          (keydown.enter)="activate(node, $event)"
          (keydown.space)="activate(node, $event)"
        >
          <title>{{ node.title }}</title>
          <circle [attr.cx]="node.x" [attr.cy]="node.y" [attr.r]="nodeRadius" />
          <text [attr.x]="node.textX" [attr.y]="node.textY" [attr.text-anchor]="node.textAnchor">{{ node.label }}</text>
        </g>
      }
    </svg>
  `,
  styles: `
    :host { display: block; }
    svg { display: block; width: 100%; height: auto; margin: 0 auto; }
    path { fill: none; stroke: var(--sq-brand-600); stroke-width: 1.2; opacity: 0.7; }
    path.in { stroke: var(--sq-accent-700); }
    path.more { stroke-dasharray: 4 3; }
    .head { fill: var(--sq-ink-500); }
    .centre { fill: var(--sq-brand-600); }
    .centre-label { font-size: 12px; font-weight: 600; fill: var(--sq-ink-900); paint-order: stroke; stroke: var(--sq-paper-0); stroke-width: 4px; stroke-linejoin: round; }
    .edge { font-size: 10px; fill: var(--sq-ink-700); paint-order: stroke; stroke: var(--sq-paper-0); stroke-width: 4px; stroke-linejoin: round; }
    .node { cursor: pointer; outline: none; }
    .node:not([role]) { cursor: default; }
    .node circle { fill: var(--sq-brand-600); }
    .node.in circle { fill: var(--sq-accent-700); }
    .node.more circle { fill: var(--sq-paper-0); stroke: var(--sq-ink-500); stroke-width: 1.5; stroke-dasharray: 3 2; }
    .node:focus-visible circle { stroke: var(--sq-ink-900); stroke-width: 2; }
    .node text { font-size: 12px; fill: var(--sq-ink-900); }
    .node.more text { fill: var(--sq-brand-700); }
    .node[role]:hover text, .node[role]:focus-visible text { text-decoration: underline; }
  `,
})
export class SqObjectRelatedGraph {
  readonly groups = input.required<readonly RelatedGroup[]>();
  readonly centreLabel = input.required<string>();
  readonly wide = input<boolean>(true);
  readonly pick = output<GraphPick>();

  protected readonly centreRadius = GRAPH_CENTRE_RADIUS;
  protected readonly nodeRadius = GRAPH_NODE_RADIUS;

  protected readonly layout = computed(() => layoutGraph(this.groups(), this.centreLabel(), { wide: this.wide() }));

  /** Each edge with what the template draws: an incoming edge runs into the centre; a dashed one ends at a "more" node. */
  protected readonly lines = computed(() => {
    const { nodes, edges } = this.layout();
    const kinds = new Map(nodes.map((node) => [node.id, node.kind]));
    return edges.map((edge) => {
      const incoming = edge.to === GRAPH_CENTRE_ID;
      return { edge, incoming, more: kinds.get(incoming ? edge.from : edge.to) === 'more' };
    });
  });

  /** The ids of the nodes that point at the centre. */
  protected readonly pointing = computed(
    () => new Set(this.lines().filter((line) => line.incoming).map((line) => line.edge.from)),
  );

  protected opens(node: GraphNode): boolean {
    return pickFor(node) !== null;
  }

  /** The accessible name: the full title, and for a "more" node the group it belongs to. */
  protected nodeName(node: GraphNode): string {
    return node.kind === 'more' ? `${node.title}: ${node.label}` : node.title;
  }

  protected activate(node: GraphNode, event?: Event): void {
    const target = pickFor(node);
    if (target) {
      event?.preventDefault();
      this.pick.emit(target);
    }
  }
}
