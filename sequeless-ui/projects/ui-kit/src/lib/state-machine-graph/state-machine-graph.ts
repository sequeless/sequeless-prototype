import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { GRAPH_LAYOUT } from '@sequeless/core-api';
import type { GraphLayoutResult, StateMachineResponse } from '@sequeless/core-api';
import { edgeStyle, pointsToPath } from '../util/edge-style';
import { DagreGraphLayout } from './dagre-graph-layout';
import { edgeMidpoint } from './edge-geometry';

@Component({
  selector: 'sq-state-machine-graph',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (result(); as r) {
      <svg [attr.viewBox]="'0 0 ' + r.width + ' ' + r.height" overflow="visible">
        <defs>
          <marker id="sq-state-machine-arrow" viewBox="0 0 10 10" refX="10" refY="5"
            markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
          </marker>
        </defs>

        @for (e of r.edges; track e.id) {
          @let s = edgeStyle(e.trigger);
          @let m = midpoint(e.points);
          <g [attr.data-edge]="e.id" [attr.data-trigger]="e.trigger">
            <path
              [attr.d]="pointsToPath(e.points)"
              [attr.stroke-dasharray]="s.dash"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              marker-end="url(#sq-state-machine-arrow)"
            />
            @if (s.double) {
              <path class="sq-edge-double" [attr.d]="pointsToPath(e.points)" />
            }
            @if (m) {
              @if (s.glyph) {
                <text
                  [attr.data-glyph]="s.glyph"
                  [attr.x]="m.x - (e.hasGuard ? 10 : 0)"
                  [attr.y]="m.y + 14"
                  text-anchor="middle"
                  fill="currentColor"
                  font-size="12"
                >{{ s.glyph === 'clock' ? '⏱' : '📡' }}</text>
              }
              @if (e.hasGuard) {
                <text
                  data-glyph="lock"
                  [attr.x]="m.x + (s.glyph ? 10 : 0)"
                  [attr.y]="m.y + 14"
                  text-anchor="middle"
                  fill="currentColor"
                  font-size="12"
                >🔒</text>
              }
              <text
                class="sq-edge-label"
                [attr.x]="m.x"
                [attr.y]="m.y - 6"
                text-anchor="middle"
                fill="var(--mat-sys-on-surface)"
                font-size="11"
              >{{ e.label }}</text>
            }
          </g>
        }

        @for (n of r.nodes; track n.id) {
          <g [attr.data-state]="n.id" [class.sq-initial]="n.initial">
            <!-- Dagre returns node centres, so each rect starts at its centre minus half its size. -->
            <rect
              [attr.x]="n.x - n.width / 2"
              [attr.y]="n.y - n.height / 2"
              [attr.width]="n.width"
              [attr.height]="n.height"
              rx="8"
              fill="var(--mat-sys-primary-container)"
              stroke="var(--mat-sys-primary)"
              [attr.stroke-width]="n.initial ? 3 : 1.5"
            />
            <text
              [attr.x]="n.x"
              [attr.y]="n.y"
              text-anchor="middle"
              dominant-baseline="central"
              fill="var(--mat-sys-on-primary-container)"
              font-size="13"
              font-weight="600"
            >{{ n.label }}</text>
          </g>
        }
      </svg>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    svg {
      width: 100%;
      height: auto;
      color: var(--mat-sys-on-surface-variant);
      font-family: inherit;
    }

    .sq-edge-double {
      fill: none;
      stroke: currentColor;
      stroke-dasharray: 2 4;
    }

    .sq-edge-label {
      paint-order: stroke;
      stroke: var(--mat-sys-surface);
      stroke-width: 4px;
      stroke-linejoin: round;
    }
  `,
})
export class SqStateMachineGraph {
  readonly stateMachine = input.required<StateMachineResponse>();

  readonly layout = inject(GRAPH_LAYOUT, { optional: true }) ?? new DagreGraphLayout();

  readonly result = signal<GraphLayoutResult | null>(null);

  protected readonly edgeStyle = edgeStyle;
  protected readonly pointsToPath = pointsToPath;
  protected readonly midpoint = edgeMidpoint;

  constructor() {
    effect((onCleanup) => {
      const sm = this.stateMachine();
      let stale = false;
      this.layout.layout(sm).then(r => {
        if (!stale) {
          this.result.set(r);
        }
      });
      onCleanup(() => {
        stale = true;
      });
    });
  }
}
