/**
 * PROTOTYPE, throwaway. Variant G, "Related objects" on the object page: the object's neighbourhood, one hop
 * in both directions (what it points to, and what points to it), drawn twice: as a graph and as a plain list
 * grouped by relationship. Tapping a node or a list entry re-centres on that object, variant kept.
 * The API has no such read today, so ProtoJoin collects it in the browser as a stand-in for issue #287.
 * On phones the list comes first and the graph waits behind a control.
 */
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { BusinessObjectResponse } from '@sequeless/core-api';

import { displayLabel, JOIN_ISSUE_URL, ProtoJoin } from '../../browse/prototype/proto-join';
import type { Fact, Neighbours } from '../../browse/prototype/proto-join';

interface Node {
  key: string;
  kind: 'object' | 'more';
  direction: 'out' | 'in';
  text: string;
  full: string;
  x: number;
  y: number;
  /** Where the label sits and which way it runs. */
  tx: number;
  anchor: 'start' | 'end';
  /** The edge, trimmed so it stops at the two circles, drawn from the pointing object to the one pointed at. */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  go: () => void;
}

interface Graph {
  width: number;
  height: number;
  cx: number;
  cy: number;
  centre: string;
  nodes: Node[];
  labels: { key: string; text: string; x: number; y: number }[];
}

const ROW = 30;
const CENTRE_R = 22;
const NODE_R = 7;

@Component({
  selector: 'sq-proto-related',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="related" [class.embedded]="embedded()">
      <h3>Related@if (embedded() && groups(); as all) { <small>{{ all.length }} {{ all.length === 1 ? 'relationship' : 'relationships' }}</small> }</h3>
      <p class="jnote">
        <span class="jtag">joined</span>
        Collected in the browser, a stand-in until the API can return an object's related objects
        (<a [href]="issue" target="_blank" rel="noopener">issue #287</a>): at most {{ cap }} are read per relationship, and
        it took {{ join.requests() }} extra GET requests since this page opened.
      </p>

      @if (groups(); as all) {
        <div class="both">
          <div class="list">
            <h4 class="part">As a list</h4>
            @for (g of all; track g.key) {
              <div class="group">
                <h5>
                  <span class="dot" [class.in]="g.direction === 'in'"></span>
                  {{ g.label }}
                  <small>{{ g.direction === 'out' ? 'this ' + typeName() + ' points to' : g.typeName + ' objects that point to this' }}</small>
                  <span class="count">{{ g.total }}</span>
                </h5>
                @if (g.derived) {
                  <p class="quiet">Empty on this object; found from the other side of the relationship.</p>
                }
                @if (!g.total) {
                  <p class="quiet">—</p>
                }
                <ul>
                  @for (o of g.items; track o.id) {
                    <li>
                      <a [routerLink]="['/objects', o.type, o.id]" [queryParams]="linkQuery()">{{ label(o) }}</a>
                      @for (f of facts(o); track f.label) {
                        <span class="fact"><i>{{ f.label }}</i> {{ f.text }}</span>
                      }
                    </li>
                  }
                  @if (g.missing) {
                    <li class="quiet">{{ g.missing }} no longer {{ g.missing === 1 ? 'exists' : 'exist' }}</li>
                  }
                  @if (g.total > g.items.length + g.missing) {
                    <li>
                      @if (g.filter; as f) {
                        <a [routerLink]="['/objects', f.type]" [queryParams]="moreQuery(g)">+ {{ g.total - g.items.length - g.missing }} more →</a>
                      } @else {
                        <span class="quiet">+ {{ g.total - g.items.length - g.missing }} more</span>
                      }
                    </li>
                  }
                </ul>
                @if (!g.exact) {
                  <p class="quiet">Counted over the objects fetched; there may be more.</p>
                }
              </div>
            } @empty {
              <p class="quiet">This object has no relationships.</p>
            }
          </div>

          <details class="graph" [open]="wide">
            <summary>As a graph <small>{{ graph().nodes.length }} around this {{ typeName() }}</small></summary>
            <svg [attr.viewBox]="'0 0 ' + graph().width + ' ' + graph().height" [style.max-width.px]="graph().width" role="img" [attr.aria-label]="'Graph of the objects related to ' + graph().centre + '. The list holds the same content.'">
              <defs>
                <marker id="sq-g-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M0 0 L10 5 L0 10 z" class="head" />
                </marker>
              </defs>
              @for (n of graph().nodes; track n.key) {
                <line [attr.x1]="n.x1" [attr.y1]="n.y1" [attr.x2]="n.x2" [attr.y2]="n.y2" [class.in]="n.direction === 'in'" [class.more]="n.kind === 'more'" marker-end="url(#sq-g-arrow)" />
              }
              @for (l of graph().labels; track l.key) {
                <text class="edge" [attr.x]="l.x" [attr.y]="l.y" text-anchor="middle">{{ l.text }}</text>
              }
              <circle class="centre" [attr.cx]="graph().cx" [attr.cy]="graph().cy" [attr.r]="centreR" />
              <text class="centre-label" [attr.x]="wide ? graph().cx : 4" [attr.y]="graph().cy + centreR + 16" [attr.text-anchor]="wide ? 'middle' : 'start'">{{ short(graph().centre, wide ? 30 : 13) }}</text>
              @for (n of graph().nodes; track n.key) {
                <g class="node" tabindex="0" role="link" [class.in]="n.direction === 'in'" [class.more]="n.kind === 'more'" (click)="n.go()" (keydown.enter)="n.go()">
                  <title>{{ n.full }}</title>
                  <rect [attr.x]="n.anchor === 'start' ? n.x - 12 : n.tx - 190" [attr.y]="n.y - 13" width="212" height="26" class="hit" />
                  <circle [attr.cx]="n.x" [attr.cy]="n.y" [attr.r]="nodeR" />
                  <text [attr.x]="n.tx" [attr.y]="n.y + 4" [attr.text-anchor]="n.anchor">{{ n.text }}</text>
                </g>
              }
            </svg>
            <p class="legend">
              <span class="dot"></span> this object points to it
              <span class="dot in"></span> it points to this object
              <span class="dot more"></span> more, opens the filtered list
            </p>
          </details>
        </div>
      } @else {
        <p class="quiet">Looking for related objects…</p>
      }
    </section>
  `,
  styles: `
    /* Phone first; the wide layout is added at 901px. */
    :host { display: block; }
    .related { margin: 24px 0 88px; padding-top: 16px; border-top: 1px solid var(--sq-line); }
    h3 { margin: 0 0 8px; }
    .quiet { color: var(--sq-ink-500); font-size: 13px; margin: 4px 0; }
    .jtag { display: inline-block; border: 1px dashed var(--sq-accent-700); color: var(--sq-accent-700); border-radius: var(--sq-radius-pill); padding: 0 6px; font-size: 10px; font-weight: 600; line-height: 16px; vertical-align: middle; }
    .jnote { margin: 0 0 16px; padding: 8px 12px; border: 1px dashed var(--sq-accent-700); border-radius: var(--sq-radius-md); background: var(--sq-accent-100); color: var(--sq-ink-900); font-size: 12px; line-height: 1.5; }
    .both { display: flex; flex-direction: column; gap: 16px; }
    .part { margin: 0 0 8px; font-size: 13px; color: var(--sq-ink-700); }
    .group { border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-0); padding: 12px; margin-bottom: 12px; overflow-wrap: anywhere; }
    h5 { margin: 0 0 4px; font-size: 14px; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
    h5 small { font-weight: 400; font-size: 12px; color: var(--sq-ink-500); }
    .count { margin-left: auto; background: var(--sq-paper-200); border-radius: var(--sq-radius-pill); padding: 2px 8px; font-size: 12px; font-weight: 500; color: var(--sq-ink-700); }
    .dot { display: inline-block; flex: none; width: 10px; height: 10px; border-radius: 50%; background: var(--sq-brand-600); }
    .dot.in { background: var(--sq-accent-700); }
    .dot.more { background: var(--sq-paper-0); border: 2px dashed var(--sq-ink-500); box-sizing: border-box; }
    ul { list-style: none; margin: 0; padding: 0; }
    li { padding: 8px 0; border-top: 1px solid var(--sq-line); font-size: 14px; }
    li:first-child { border-top: 0; }
    li a { display: block; margin-bottom: 2px; }
    .fact { display: inline-block; margin-right: 12px; font-size: 12px; color: var(--sq-ink-700); }
    .fact i { font-style: normal; font-size: 11px; color: var(--sq-ink-500); }
    .graph { border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-0); padding: 0 12px; }
    .graph summary { cursor: pointer; padding: 12px 0; font-size: 13px; font-weight: 600; color: var(--sq-ink-700); }
    .graph summary small { font-weight: 400; color: var(--sq-ink-500); margin-left: 8px; }
    svg { display: block; width: 100%; height: auto; margin: 0 auto; }
    line { stroke: var(--sq-brand-600); stroke-width: 1.2; opacity: 0.7; }
    line.in { stroke: var(--sq-accent-700); }
    line.more { stroke-dasharray: 4 3; }
    .head { fill: var(--sq-ink-500); }
    .centre { fill: var(--sq-brand-600); }
    .centre-label { font-size: 12px; font-weight: 600; fill: var(--sq-ink-900); paint-order: stroke; stroke: var(--sq-paper-0); stroke-width: 4px; stroke-linejoin: round; }
    .edge { font-size: 10px; fill: var(--sq-ink-700); paint-order: stroke; stroke: var(--sq-paper-0); stroke-width: 4px; stroke-linejoin: round; }
    .node { cursor: pointer; outline: none; }
    .node .hit { fill: transparent; }
    .node:hover .hit, .node:focus-visible .hit { fill: var(--sq-brand-50); }
    .node circle { fill: var(--sq-brand-600); }
    .node.in circle { fill: var(--sq-accent-700); }
    .node.more circle { fill: var(--sq-paper-0); stroke: var(--sq-ink-500); stroke-width: 1.5; stroke-dasharray: 3 2; }
    .node text { font-size: 12px; fill: var(--sq-ink-900); }
    .node.more text { fill: var(--sq-brand-700); }
    .legend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font-size: 11px; color: var(--sq-ink-500); margin: 8px 0 12px; }
    .legend .dot:not(:first-child) { margin-left: 8px; }
    /* Inside variant H: same content, dressed as that page's panels. */
    .embedded { margin: 0 0 16px; padding-top: 8px; border-top: 0; }
    .embedded h3 { margin: 0 0 12px; font-size: var(--sq-text-lg); }
    .embedded h3 small { margin-left: 8px; font-size: 12px; font-weight: 400; color: var(--sq-ink-500); }
    .embedded .jnote { order: 3; margin: 0; background: none; border-color: var(--sq-line); color: var(--sq-ink-500); font-size: 11px; }
    .embedded .part { display: none; }
    .embedded .group { padding: 16px; margin-bottom: 12px; }
    .embedded .list .group:last-child { margin-bottom: 0; }
    .embedded.related { display: flex; flex-direction: column; }
    .embedded .both { margin-bottom: 12px; gap: 12px; }
    .embedded li { padding: 12px 0; }
    .embedded li:last-child { padding-bottom: 0; }
    .embedded li a { font-weight: 500; text-decoration: none; margin-bottom: 4px; }
    .embedded .graph { padding: 0 16px; }
    @media (min-width: 901px) {
      .graph { order: -1; }
      .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 0 16px; align-items: start; }
      .part { grid-column: 1 / -1; }
    }
  `,
})
export class ProtoRelated {
  readonly typeName = input.required<string>();
  readonly objectId = input.required<string>();
  /** The object page variant that links to other objects keep. */
  readonly variant = input('G');
  /** Links to another object keep this variant; H is the winner and needs no parameter. */
  protected readonly linkQuery = computed(() => {
    const query: Record<string, string> = {};
    if (this.variant() !== 'H') {
      query['variant'] = this.variant();
    }
    return query;
  });
  /** True inside variant H: the section is one more panel of that page, not an appendix under a rule. */
  readonly embedded = input(false);

  protected readonly join = inject(ProtoJoin);
  private readonly router = inject(Router);
  protected readonly issue = JOIN_ISSUE_URL;
  protected readonly cap = 12;
  protected readonly centreR = CENTRE_R;
  protected readonly nodeR = NODE_R;
  protected readonly wide = matchMedia('(min-width: 901px)').matches;
  protected readonly label = displayLabel;

  protected readonly groups = signal<readonly Neighbours[] | null>(null);
  private readonly centre = signal<BusinessObjectResponse | null>(null);
  protected readonly graph = computed(() => this.layout(this.groups() ?? []));

  constructor() {
    effect(() => {
      const [type, id] = [this.typeName(), this.objectId()];
      void this.join.fetch(type, id).then((o) => this.centre.set(o));
      void this.join.neighbourhood(type, id).then((groups) => this.groups.set(groups));
    });
  }

  /** A related object's own fields, minus the one that only says it is related to this object. */
  protected facts(o: BusinessObjectResponse): Fact[] {
    const centre = this.centre();
    const here = centre ? displayLabel(centre) : '';
    return this.join.facts(o, 4).filter((f) => f.text !== here).slice(0, 3);
  }

  protected moreQuery(g: Neighbours): Record<string, string> {
    return g.filter ? { [`filter[${g.filter.property}][eq]`]: this.objectId() } : {};
  }

  protected short(text: string, max: number): string {
    return text.length > max ? text.slice(0, max - 1) + '…' : text;
  }

  /**
   * One hop, laid out by hand. Nodes sit on an arc beside the centre, one per line so labels never overlap:
   * both sides when the screen is wide, the right side only on a phone, where the centre moves to the left edge.
   */
  private layout(groups: readonly Neighbours[]): Graph {
    const flat = groups.flatMap((g) => {
      const rest = g.total - g.items.length - g.missing;
      const nodes = g.items.map((o) => ({ g, key: `${g.key}/${o.id}`, kind: 'object' as const, full: `${displayLabel(o)} (${o.type})`, go: () => this.open(o) }));
      return rest > 0 ? [...nodes, { g, key: `${g.key}/more`, kind: 'more' as const, full: `+ ${rest} more`, go: () => this.more(g) }] : nodes;
    });
    const sides = this.wide ? [flat.slice(0, Math.ceil(flat.length / 2)), flat.slice(Math.ceil(flat.length / 2))] : [flat];
    const height = Math.max(this.wide ? 260 : 200, Math.max(...sides.map((s) => s.length)) * ROW + 60);
    const width = this.wide ? 960 : 350;
    const cx = this.wide ? width / 2 : 44;
    const cy = height / 2;
    const [near, bulge] = this.wide ? [170, 100] : [70, 50];
    const nodes: Node[] = [];
    const labels: Graph['labels'] = [];
    sides.forEach((side, s) => {
      const sign = s === 0 ? 1 : -1;
      side.forEach((n, k) => {
        const y = cy + (k - (side.length - 1) / 2) * ROW;
        const x = cx + sign * (near + bulge * Math.sqrt(Math.max(0, 1 - ((y - cy) / (height / 2)) ** 2)));
        const length = Math.hypot(x - cx, y - cy);
        const [ux, uy] = [(x - cx) / length, (y - cy) / length];
        const a = { x: cx + ux * (CENTRE_R + 3), y: cy + uy * (CENTRE_R + 3) };
        const b = { x: x - ux * (NODE_R + 3), y: y - uy * (NODE_R + 3) };
        const [from, to] = n.g.direction === 'out' ? [a, b] : [b, a];
        nodes.push({
          key: n.key,
          kind: n.kind,
          direction: n.g.direction,
          text: this.short(n.full.replace(/ \([^)]*\)$/, ''), 28),
          full: n.full,
          x,
          y,
          tx: x + sign * 12,
          anchor: sign === 1 ? 'start' : 'end',
          x1: from.x,
          y1: from.y,
          x2: to.x,
          y2: to.y,
          go: n.go,
        });
      });
      // One label per relationship, on the edge of the middle node of its run on this side.
      for (const g of groups) {
        const run = nodes.filter((n) => n.key.startsWith(g.key + '/') && (n.anchor === 'start') === (sign === 1));
        const mid = run[Math.floor((run.length - 1) / 2)];
        if (mid) {
          labels.push({ key: `${g.key}/${s}`, text: this.short(g.label, this.wide ? 32 : 16), x: cx + (mid.x - cx) * 0.56, y: cy + (mid.y - cy) * 0.56 + 3 });
        }
      }
    });
    const centre = this.centre();
    return { width, height, cx, cy, centre: centre ? displayLabel(centre) : '', nodes, labels };
  }

  private open(o: BusinessObjectResponse): void {
    void this.router.navigate(['/objects', o.type, o.id], { queryParams: this.linkQuery() });
  }

  private more(g: Neighbours): void {
    void this.router.navigate(['/objects', g.filter?.type ?? g.typeName], { queryParams: this.moreQuery(g) });
  }
}
