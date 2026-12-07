/**
 * The state diagram of the automation editor: the states of the type in one row, each transition drawn as an arc
 * from its from state to its to state. Forward arcs (and self-loops) go above the row, backward arcs below it. A
 * dashed arc is automatic (any trigger but a user action). The glyphs mark a condition, a timer, a signal and an
 * on-change trigger; the initial state has a bold box; the selected transition is drawn in the brand colour. Every
 * arc is a button: a click, Enter or Space selects it.
 */
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { TriggerKind } from '@sequeless/core-api';
import type { StateMachineView } from '@sequeless/rdf';

import { localName, orderedStates, type Rule } from './rule-model';

/** Horizontal distance between two neighbouring state centres. */
const STEP = 170;
/** Centre of the first state. */
const FIRST_CENTRE = 80;
const NODE_WIDTH = 120;
const NODE_HEIGHT = 40;
/** Top edge of the row of states. Forward arcs start here, backward arcs start at its bottom edge. */
const ROW_TOP = 140;
/** Margin around the drawing, so strokes at the edge are not cut. */
const MARGIN = 12;
/** The glyph of each trigger kind. A user action has none. */
const TRIGGER_GLYPHS: Readonly<Record<TriggerKind, string>> = {
  USER_ACTION: '',
  ON_CHANGE: '↻',
  TIMER: '⏱',
  EXTERNAL_SIGNAL: '📡',
};
/** The glyph of a transition with a condition. */
const CONDITION_GLYPH = '🔒';

export interface DiagramNode {
  readonly iri: string;
  readonly label: string;
  /** Left and top edge of the box. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly initial: boolean;
}

export interface DiagramEdge {
  /** Unique within the drawing: the rule name, or a position for a transition without one. */
  readonly key: string;
  /** The rule name that the component emits on select; empty for a transition without a name. */
  readonly name: string;
  /** The glyphs and the label, e.g. `🔒⏱ Expire Hold`. */
  readonly text: string;
  /** `<label>: <from> to <to>`. */
  readonly ariaLabel: string;
  readonly automatic: boolean;
  readonly path: string;
  readonly labelX: number;
  readonly labelY: number;
}

export interface DiagramLayout {
  /** The view box that holds every state and every arc. `0 0 0 0` when there are no states. */
  readonly viewBox: string;
  readonly nodes: readonly DiagramNode[];
  readonly edges: readonly DiagramEdge[];
}

/**
 * Places the states and the arcs. Pure: the same machine and rules give the same layout. A transition whose from or
 * to state is not in the machine is left out of the drawing; the table still lists it.
 */
export function layoutDiagram(machine: StateMachineView, rules: readonly Rule[]): DiagramLayout {
  const states = orderedStates(machine);
  const position = new Map(states.map((state, index): [string, number] => [state.iri, index]));
  const centre = (index: number): number => FIRST_CENTRE + index * STEP;
  const nodes: DiagramNode[] = states.map((state, index) => ({
    iri: state.iri,
    label: state.label || localName(state.iri),
    x: centre(index) - NODE_WIDTH / 2,
    y: ROW_TOP,
    width: NODE_WIDTH,
    height: NODE_HEIGHT,
    initial: state.iri === machine.initialStateIri,
  }));
  if (!nodes.length) {
    return { viewBox: '0 0 0 0', nodes, edges: [] };
  }

  const stacked = new Map<string, number>();
  const edges: DiagramEdge[] = [];
  // The vertical extent grows with every arc, so the view box is taken from the arcs and their labels.
  let top = ROW_TOP;
  let bottom = ROW_TOP + NODE_HEIGHT;
  rules.forEach((rule, index) => {
    const from = position.get(rule.fromIri);
    const to = position.get(rule.toIri);
    if (from === undefined || to === undefined) {
      return;
    }
    // Arcs between the same two states stack: each one is taller than the one before it.
    const pair = `${from}>${to}`;
    const nth = stacked.get(pair) ?? 0;
    stacked.set(pair, nth + 1);

    const forward = from <= to;
    const height = 50 + 34 * Math.abs(to - from) + 30 * nth;
    const endY = forward ? ROW_TOP : ROW_TOP + NODE_HEIGHT;
    const peakY = forward ? endY - height : endY + height;
    const offset = forward ? -18 : 18;
    const startX = centre(from) + offset;
    const endX = centre(to) - offset;
    const midX = (centre(from) + centre(to)) / 2;
    // A quadratic curve reaches halfway to its control point, so the arc's highest point is the midpoint.
    const apexY = (endY + peakY) / 2;
    const labelY = apexY + (forward ? -4 : 12);
    top = Math.min(top, apexY, labelY - 12);
    bottom = Math.max(bottom, apexY, labelY + 4);

    const glyphs = (rule.guard ? CONDITION_GLYPH : '') + TRIGGER_GLYPHS[rule.trigger.kind];
    edges.push({
      key: rule.name ?? `transition-${index}`,
      name: rule.name ?? '',
      text: [glyphs, rule.label].filter(Boolean).join(' '),
      ariaLabel: `${rule.label}: ${rule.fromLabel} to ${rule.toLabel}`,
      automatic: rule.trigger.kind !== 'USER_ACTION',
      path: `M ${startX} ${endY} Q ${midX} ${peakY} ${endX} ${endY}`,
      labelX: midX,
      labelY,
    });
  });

  const left = nodes[0].x;
  const right = nodes[nodes.length - 1].x + NODE_WIDTH;
  const viewBox = [
    left - MARGIN,
    top - MARGIN,
    right - left + 2 * MARGIN,
    bottom - top + 2 * MARGIN,
  ].join(' ');
  return { viewBox, nodes, edges };
}

let diagramCount = 0;

/** The diagram of a type's transitions. Emits the rule name when an arc is chosen. */
@Component({
  selector: 'sq-rule-diagram',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (layout(); as d) {
      @if (d.nodes.length) {
        <div class="scroll">
          <svg class="graph" role="group" aria-label="State diagram" [attr.viewBox]="d.viewBox">
            <defs>
              <marker [attr.id]="arrowId" class="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M0 0L10 5L0 10z" />
              </marker>
              <marker [attr.id]="selectedArrowId" class="arrow selected" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M0 0L10 5L0 10z" />
              </marker>
            </defs>
            @for (e of d.edges; track e.key) {
              <g
                class="edge"
                role="button"
                tabindex="0"
                [class.auto]="e.automatic"
                [class.sel]="isSelected(e)"
                [attr.aria-current]="isSelected(e) ? 'true' : null"
                [attr.aria-label]="e.ariaLabel"
                (click)="pick(e)"
                (keydown.enter)="pick(e)"
                (keydown.space)="$event.preventDefault(); pick(e)"
              >
                <path [attr.d]="e.path" [attr.marker-end]="markerUrl(e)" />
                <text [attr.x]="e.labelX" [attr.y]="e.labelY">{{ e.text }}</text>
              </g>
            }
            @for (n of d.nodes; track n.iri) {
              <g class="node" [class.initial]="n.initial">
                <rect [attr.x]="n.x" [attr.y]="n.y" [attr.width]="n.width" [attr.height]="n.height" rx="8" />
                <text [attr.x]="n.x + n.width / 2" [attr.y]="n.y + 20">{{ n.label }}</text>
                @if (countText(n.iri); as count) {
                  <text class="count" [attr.x]="n.x + n.width / 2" [attr.y]="n.y + 34">{{ count }}</text>
                }
              </g>
            }
          </svg>
        </div>
        <p class="legend">Dashed = automatic · 🔒 condition · ⏱ timer · 📡 signal · ↻ on change. Bold box = initial state.</p>
      }
    }
  `,
  styles: `
    .scroll { overflow-x: auto; }
    .graph { display: block; width: 100%; height: auto; }
    .node rect { fill: var(--sq-paper-100); stroke: var(--sq-ink-300); }
    .node.initial rect { stroke-width: 3; }
    .node text { text-anchor: middle; font-size: 13px; fill: var(--sq-ink-900); }
    .node text.count { font-size: 9px; fill: var(--sq-ink-500); }
    .edge { cursor: pointer; }
    .edge:focus { outline: none; }
    .edge path { fill: none; stroke: var(--sq-ink-300); stroke-width: 1.5; }
    .edge.auto path { stroke-dasharray: 5 4; }
    .edge text { text-anchor: middle; font-size: 11px; fill: var(--sq-ink-500); }
    .edge.sel path,
    .edge:focus-visible path { stroke: var(--sq-brand-600); stroke-width: 3; }
    .edge.sel text,
    .edge:focus-visible text { fill: var(--sq-brand-700); font-weight: 700; }
    .arrow path { fill: var(--sq-ink-500); }
    .arrow.selected path { fill: var(--sq-brand-600); }
    .legend { margin: 8px 0 0; font-size: var(--sq-text-sm); color: var(--sq-ink-500); }
    @media (max-width: 900px) {
      .graph { min-width: 600px; }
    }
  `,
})
export class SqRuleDiagram {
  readonly machine = input.required<StateMachineView>();
  readonly rules = input.required<readonly Rule[]>();
  /** The selected rule's name, drawn highlighted. */
  readonly selected = input<string | null>(null);
  /** Objects per state, keyed by state IRI. Null hides the count lines. */
  readonly counts = input<ReadonlyMap<string, number> | null>(null);
  /** The rule name of the arc that was chosen. */
  readonly ruleSelect = output<string>();

  protected readonly layout = computed(() => layoutDiagram(this.machine(), this.rules()));
  protected readonly arrowId = `sq-rule-arrow-${++diagramCount}`;
  protected readonly selectedArrowId = `${this.arrowId}-selected`;

  protected isSelected(edge: DiagramEdge): boolean {
    return edge.name !== '' && edge.name === this.selected();
  }

  protected markerUrl(edge: DiagramEdge): string {
    return `url(#${this.isSelected(edge) ? this.selectedArrowId : this.arrowId})`;
  }

  protected countText(stateIri: string): string | null {
    const count = this.counts()?.get(stateIri);
    if (count === undefined) {
      return null;
    }
    return `${count} ${count === 1 ? 'object' : 'objects'}`;
  }

  protected pick(edge: DiagramEdge): void {
    this.ruleSelect.emit(edge.name);
  }
}
