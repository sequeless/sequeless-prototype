# U-GRAPH: fix the shared state graph (side fix, issue #283)

- Repository: sequeless-prototype (`sequeless-ui`, project `ui-kit`).
- Issues: `Closes #283`.
- Wave: 1.
- Depends on: none. The fix uses only Material system variables, which main already defines, so it does not wait for U-TOKENS.
- Can run in parallel with: every wave 1 unit (U-CORE, U-TOKENS, U-E2E, libraries, A-BOM1). It shares no file with them.

Nothing was built, run or served while specifying this unit. Labels: `[C]` opened by the author, `[R]` reported by an explorer, `[I]` inferred.
Line numbers refer to `origin/main` (72f3656). `KIT/` is `sequeless-ui/projects/ui-kit/src/lib/`.

## Goal

The state graph of `sq-state-machine-graph` draws readable boxes and arrows on main: each box sits where the layout put it, has a fill and an outline, shows its label in the middle, and each edge ends in an arrowhead with its label at the middle of the line. The component stays in `@sequeless/ui-kit` as a shared component; U-DESIGN shows it on `/design-system`. Serves D8 (`marker-end` appears in `state-machine-graph.ts`) and D4.

Diagnosis [C, `state-machine-graph.ts` on main], by reading, not by a render:
1. The `<rect>` (line 52) has no `fill`, so SVG paints it black.
2. No `<text>` has `x` or `y` (lines 41, 44, 46, 53), so every label sits at (0, 0).
3. The rect uses `n.x` and `n.y` as its top-left corner (line 52). Dagre returns node centres, so each box is shifted half a width right and half a height down. `dagre-graph-layout.spec.ts:15-18` defines the box as `[x - width/2, x + width/2]` [C].
4. The marker `sq-state-machine-arrow` is defined (lines 22-25) but no path uses `marker-end` (lines 31-36), so there are no arrowheads.
5. The styles (lines 59-75) cover only `svg` and `.sq-edge-double`; `svg { color: currentColor }` does nothing.

No test pins fill, `x`, `y` or markers today: the 17 tests of `state-machine-graph.spec.ts` check structure only [C].

## Owned files

- edit `KIT/state-machine-graph/state-machine-graph.ts`.
- edit `KIT/state-machine-graph/state-machine-graph.spec.ts`.
- new `KIT/state-machine-graph/edge-geometry.ts` and `edge-geometry.spec.ts`.

Reads only: `KIT/util/edge-style.ts` (`edgeStyle`, `pointsToPath`; not edited, it belongs to no other unit but the exported pin in `public-api.spec.ts` lists its names), `KIT/state-machine-graph/dagre-graph-layout.ts` (not edited; layout stays as is), `sequeless-ui/projects/core-api/src/lib/ui-contracts.ts` (`GraphPoint`, `GraphNode`, `GraphEdge`).

Do not export `edge-geometry.ts` from `public-api.ts`: U-TOKENS owns that file and its pinned list.

## Contract

### New helper `edge-geometry.ts`

```ts
import type { GraphPoint } from '@sequeless/core-api';
/** The point halfway along a polyline by length; null for an empty list; the point itself for a single point. */
export function edgeMidpoint(points: readonly GraphPoint[]): GraphPoint | null;
```
Walk the segments, sum their lengths, and return the point at half the total length. Zero total length returns the first point.

### Template changes in `state-machine-graph.ts` (line numbers of main)

Colours are presentation attributes with `var()`, so a unit test can read them, and they resolve through the Material system variables. These exist on main (`styles.scss` `mat.theme`) and U-TOKENS bridges them to the `--sq-*` brand tokens, so the graph follows the theme [C].

| Lines | Change |
|---|---|
| 11-12 (imports) | add `import { edgeMidpoint } from './edge-geometry';` |
| 20 `<svg ...>` | unchanged, except add `overflow="visible"` so a long label near the edge is not clipped |
| 22-25 marker | unchanged |
| 28-30 | after `@let s = edgeStyle(e.trigger);` add `@let m = midpoint(e.points);` |
| 31-36 first `<path>` | add `stroke-width="1.5"` and `marker-end="url(#sq-state-machine-arrow)"` |
| 37-39 double path | unchanged (no marker) |
| 40-42 trigger glyph `<text>` | wrap lines 40-46 in `@if (m) { ... }`. Glyph: add `[attr.x]="m.x - (e.hasGuard ? 10 : 0)"`, `[attr.y]="m.y + 14"`, `text-anchor="middle"`, `fill="currentColor"`, `font-size="12"` |
| 43-45 lock `<text>` | add `[attr.x]="m.x + (s.glyph ? 10 : 0)"`, `[attr.y]="m.y + 14"`, `text-anchor="middle"`, `fill="currentColor"`, `font-size="12"` |
| 46 label `<text class="sq-edge-label">` | add `[attr.x]="m.x"`, `[attr.y]="m.y - 6"`, `text-anchor="middle"`, `fill="var(--mat-sys-on-surface)"`, `font-size="11"` |
| 52 `<rect>` | `[attr.x]="n.x - n.width / 2"`, `[attr.y]="n.y - n.height / 2"`, keep width, height, `rx="8"`, add `fill="var(--mat-sys-primary-container)"`, `stroke="var(--mat-sys-primary)"`, `[attr.stroke-width]="n.initial ? 3 : 1.5"` |
| 53 node `<text>` | add `[attr.x]="n.x"`, `[attr.y]="n.y"`, `text-anchor="middle"`, `dominant-baseline="central"`, `fill="var(--mat-sys-on-primary-container)"`, `font-size="13"`, `font-weight="600"` |
| 84-85 | add `protected readonly midpoint = edgeMidpoint;` next to `edgeStyle` and `pointsToPath` |

Style block (lines 59-75): in `svg` replace `color: currentColor;` with `color: var(--mat-sys-on-surface-variant); font-family: inherit;`. Add `.sq-edge-label { paint-order: stroke; stroke: var(--mat-sys-surface); stroke-width: 4px; stroke-linejoin: round; }` so a label stays readable over a line. Keep `.sq-edge-double`. Keep the component style under the 4 kB warning (the 8 kB error is the gate) [C: budget in `angular.json:48-51`].

An edge without points renders its group and path but no label or glyph (the `@if (m)` guard).

### Behaviour that must not change

Every attribute and class that the 17 existing tests read stays: `g[data-state]`, `g[data-edge]`, `data-trigger`, `sq-initial` on the initial node, `path.sq-edge-double` only for `EXTERNAL_SIGNAL`, `text[data-glyph="clock"|"antenna"|"lock"]`, `text.sq-edge-label`, the `d` of the first path, `stroke-dasharray`. The first `text` in a node group is the label.

## Steps

1. Add `edge-geometry.ts` and its spec. Check: `edge-geometry.spec.ts`.
2. Apply the template and style changes above. Check: the new assertions in `state-machine-graph.spec.ts`; D8 (`git grep -n "marker-end" -- sequeless-ui/projects/ui-kit/src/lib/state-machine-graph/state-machine-graph.ts` exits 0).
3. Keep the layout code and `edge-style.ts` untouched. Check: `git diff --stat` lists only the four files above.
4. Run the D4 gate. Check: exit 0; the shell build has no new component style warning.

## Tests required

Gate: from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`; D4). The visual proof is the Playwright journey in U-DESIGN (`E2E/design-system.spec.ts`), edited by reading and not run in CI. Say so in the PR. Unit tests read attributes, not computed styles, because jsdom does not resolve `var()` [I].

`edge-geometry.spec.ts`: `returns null for no points`; `returns the point for one point`; `returns the middle of a straight segment` ((70,40) and (70,100) give (70,70)); `walks a bent polyline by length` ((0,0), (10,0), (10,10) gives (10,0)); `handles unequal segments` ((0,0), (2,0), (2,10): total 12, half 6, gives (2,4)); `returns the first point when all points are equal`.

`state-machine-graph.spec.ts`, new `it`s (use the existing `RESULT` and `createFixture`; the existing 17 tests stay unchanged):
1. `places each rect by its centre`: rect of `n-draft` has `x="0"`, `y="0"`; `n-active` has `x="0"`, `y="100"`; width 140 and height 40.
2. `keeps every rect inside the viewBox`: for each node, `x`, `y`, `x + width`, `y + height` of the rect lie in `[0, 400] x [0, 300]`.
3. `gives every rect a fill and a stroke`: `fill` equals `var(--mat-sys-primary-container)`; `stroke` is set; neither is `none`, `black` or `#000`.
4. `draws the initial rect with the thicker outline`: `stroke-width` is `3` for `n-draft`, `1.5` for `n-active`.
5. `centres each node label in its rect`: text `x="70"`, `y="20"` for `n-draft`, `text-anchor="middle"`, and a non-empty `fill`.
6. `ends every edge path in an arrowhead`: the first `path` of each of the five edges has `marker-end="url(#sq-state-machine-arrow)"`.
7. `adds no arrowhead to the double path`: `path.sq-edge-double` of `e-signal` has no `marker-end`.
8. `defines the arrow marker once`: one `marker#sq-state-machine-arrow` in the svg.
9. `puts the edge label at the midpoint`: `e-user` label has `x="70"`, `y="64"`; `e-onchange` label has `x="60"`, `y="64"`; `text-anchor="middle"`.
10. `puts the glyphs under the label`: `e-timer` clock glyph has `x="50"`, `y="84"`; `e-guarded` lock has `x="90"`, `y="84"`.
11. `separates the glyph and the lock on one edge`: with a local layout holding one TIMER edge that has a guard and points (100,0) and (100,100): the clock has `x="90"`, the lock `x="110"`.
12. `draws no label for an edge without points`: a local layout with `points: []` has the group but no `text.sq-edge-label`.

## Acceptance checks

- `git grep -n "marker-end" -- sequeless-ui/projects/ui-kit/src/lib/state-machine-graph/state-machine-graph.ts`: pass exit 0 (D8). EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -nE "n\.x - n\.width / 2|n\.y - n\.height / 2" -- sequeless-ui/projects/ui-kit/src/lib/state-machine-graph/state-machine-graph.ts`: pass two matches. EXPECTED TO FAIL BEFORE CHANGE.
- `git grep -n "fill=\"var(--mat-sys-primary-container)\"" -- sequeless-ui/projects/ui-kit/src/lib/state-machine-graph/state-machine-graph.ts`: pass exit 0 (the rect fill). EXPECTED TO FAIL BEFORE CHANGE. (A bare `fill=` already matches on main: `fill="currentColor"` and `fill="none"`.)
- `git diff --name-only origin/main -- sequeless-ui | grep -v state-machine-graph`: pass no output. Fail: another file changed.
- D4 passes.

## Not in this unit

- The Playwright geometry journey (computed fill is not black, labels inside boxes, boxes inside the svg): U-DESIGN, `E2E/design-system.spec.ts`.
- Showing the graph on `/design-system`: U-DESIGN.
- Automation editor B draws its own diagram and does not use this component (decision 18): U-AUTO-EDIT. The old callers of this component (the automation diagram and the ontology state editor) are deleted by U-AUTO-EDIT and U-TYPE (decision 24).
- A new layout engine, label collision handling or edge routing: none planned.
- Theme tokens: U-TOKENS (the graph reads Material variables so it works with or without them).

## Rollback

Revert the PR. No published artifact.

## If blocked

- A layout with a very long label overflows the viewBox: leave `overflow="visible"`; do not change the dagre sizes.
- A test reads a style through `getComputedStyle`: switch it to the attribute; jsdom does not resolve `var()`.
- The existing test `renders each node as a rect plus a text label` fails because the first `text` changed: keep the label as the first `text` of the node group.
- `@let` with an `@if` around it is rejected by the template compiler: compute `midpoint(e.points)` once in a small `protected edgeViews = computed(...)` and iterate it; keep every attribute name above.
