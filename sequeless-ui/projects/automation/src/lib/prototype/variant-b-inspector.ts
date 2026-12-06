/**
 * PROTOTYPE, throwaway. Automation editor variant B, "Diagram + inspector": the state machine drawn live
 * from the unsaved edits with clickable arrows, a transition list under it, and an inspector with Trigger / Condition / Actions /
 * Try it / Runs tabs for the selected transition. "Try it" asks the server which user actions an existing
 * object may take where the server keeps a state for it, and works the rest out in the browser, tagged mock.
 *
 * Below 901px it is master-detail: the list is the page, and choosing a transition opens the inspector as a
 * sheet over it (under the app's top bar). Closing the sheet returns to the same place in the list. Nothing
 * is selected there until a transition is tapped; the wide layout selects the first one, because its
 * inspector column is always showing.
 */
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { BusinessObjectResponse, TransitionResponse } from '@sequeless/core-api';
import { SqImportBar } from '@sequeless/ontology';

import { ACTIONS, automationEditing, humanize, joinDuration, splitDuration, TRIGGERS } from './automation-editing';
import type { ActionKind, Rule } from './automation-editing';
import { demoData } from './demo-data';
import type { DemoCheck } from './demo-data';

/** One line of the "Try it" result, with where the verdict came from. */
type TryCheck = DemoCheck & { label: string; source: 'server' | 'mock' };

type Tab = 'trigger' | 'condition' | 'actions' | 'try' | 'runs';

@Component({
  selector: 'sq-proto-automation-b',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqImportBar],
  host: { '[class.sheet-open]': 'sheetOpen()' },
  template: `
    <div class="left" [attr.inert]="sheetOpen() ? '' : null">
      <sq-import-bar />
      @if (diagram(); as d) {
        <div class="diagram"><svg [attr.viewBox]="'0 0 ' + d.width + ' 320'">
          <defs>
            <marker id="sq-proto-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" /></marker>
          </defs>
          @for (e of d.edges; track e.key) {
            <g class="edge" [class.sel]="e.key === selectedKey()" [class.auto]="e.auto" (click)="open(e.key)">
              <path [attr.d]="e.path" marker-end="url(#sq-proto-arrow)" />
              <text [attr.x]="e.x" [attr.y]="e.y">{{ e.glyph }} {{ e.label }}</text>
            </g>
          }
          @for (n of d.nodes; track n.iri) {
            <g class="node" [class.initial]="n.initial">
              <rect [attr.x]="n.x" y="140" width="120" height="40" rx="8" />
              <text [attr.x]="n.x + 60" y="160">{{ n.label }}</text>
              <text class="count" [attr.x]="n.x + 60" y="174">{{ demo.count(n.iri) }} {{ demo.count(n.iri) === 1 ? 'object' : 'objects' }}</text>
            </g>
          }
        </svg></div>
        <p class="legend">Drawn from your unsaved edits; click an arrow to edit it. Dashed = automatic · 🔒 condition · ⏱ timer · 📡 signal · ↻ on change. Bold box = initial state. Object counts are {{ demo.statesMocked() ? 'mock (derived from each task’s status)' : 'from the server' }}.</p>
      }
      <table>
        <thead><tr><th>Transition</th><th>From → To</th><th>Runs when</th><th>If</th><th>Actions</th></tr></thead>
        <tbody>
          @for (rule of edit.rules(); track rule.key) {
            <tr tabindex="0" [class.sel]="rule.key === selectedKey()" (click)="open(rule.key)" (keydown.enter)="open(rule.key)">
              <td><strong>{{ rule.label }}</strong></td>
              <td>{{ rule.fromLabel }} → {{ rule.toLabel }}</td>
              <td>{{ label(rule) }}</td>
              <td>{{ rule.guard ? '🔒' : '—' }}</td>
              <td>{{ rule.actions.length || '—' }}</td>
            </tr>
          }
        </tbody>
      </table>
      <button type="button" (click)="edit.addRule()">+ New transition</button>
    </div>
    <aside
      [attr.role]="sheetOpen() ? 'dialog' : null"
      [attr.aria-modal]="sheetOpen() ? 'true' : null"
      [attr.aria-label]="sheetOpen() ? 'Edit transition ' + (selected()?.label ?? '') : null"
      [style.--sheet-top.px]="sheetTop()"
      (keydown.escape)="close()"
    >
      @if (selected(); as rule) {
        <header class="sheet-head">
          <button #back type="button" (click)="close()">‹ Transitions</button>
          <strong>{{ rule.label }}</strong>
        </header>
        <h3 class="title">{{ rule.label }}</h3>
        <div class="basics" [class.off]="tab() !== 'trigger'">
        <label class="api">
          Name
          <input class="name" [value]="rule.name ?? ''" (change)="edit.rename(rule, $any($event.target).value); selectedKey.set($any($event.target).value)" />
          <small>Used in the API and on the button. The label above is derived from it: a transition cannot carry its own label yet.</small>
        </label>
        <p class="route">
          <select (change)="edit.setFrom(rule, $any($event.target).value)">
            @for (s of edit.machine()!.states; track s.iri) {
              <option [value]="s.iri" [selected]="s.iri === rule.fromIri">{{ s.label }}</option>
            }
          </select>
          →
          <select (change)="edit.setTo(rule, $any($event.target).value)">
            @for (s of edit.machine()!.states; track s.iri) {
              <option [value]="s.iri" [selected]="s.iri === rule.toIri">{{ s.label }}</option>
            }
          </select>
        </p>
        </div>
        <nav>
          @for (t of tabs; track t[0]) {
            <button type="button" [class.on]="tab() === t[0]" (click)="tab.set(t[0])">{{ t[1] }}</button>
          }
        </nav>
        <div class="pane">
        @switch (tab()) {
          @case ('trigger') {
            @for (t of triggers; track t.kind) {
              <label class="radio" [class.on]="t.kind === rule.trigger.kind">
                <input type="radio" name="kind" [checked]="t.kind === rule.trigger.kind" (change)="edit.setKind(rule, t.kind)" />
                <span><b>When {{ t.label }}</b>{{ t.help }}</span>
              </label>
            }
            @switch (rule.trigger.kind) {
              @case ('TIMER') {
                <p class="inline">
                  After <input #n class="num" type="number" min="1" [value]="duration(rule).amount" (change)="edit.setTrigger(rule, { kind: 'TIMER', after: join(+n.value, u.value) })" />
                  <select #u (change)="edit.setTrigger(rule, { kind: 'TIMER', after: join(+n.value, u.value) })">
                    <option value="M" [selected]="duration(rule).unit === 'M'">minutes</option>
                    <option value="H" [selected]="duration(rule).unit === 'H'">hours</option>
                    <option value="D" [selected]="duration(rule).unit === 'D'">days</option>
                  </select>
                  in {{ rule.fromLabel }} <code>{{ rule.trigger.after }}</code>
                </p>
              }
              @case ('ON_CHANGE') {
                <p class="inline">
                  Watch
                  <select (change)="edit.setTrigger(rule, { kind: 'ON_CHANGE', watchIris: $any($event.target).value ? [$any($event.target).value] : [] })">
                    <option value="">this object itself</option>
                    @for (p of edit.watchable(); track p.iri) {
                      <option [value]="p.iri" [selected]="rule.trigger.watchIris.includes(p.iri)">any {{ edit.labelOf(p.domainIri) }} linked by “{{ edit.labelOf(p.iri) }}”</option>
                    }
                  </select>
                </p>
              }
              @case ('EXTERNAL_SIGNAL') {
                <p class="inline">Signal name <input class="grow" [value]="rule.trigger.signalName" (change)="edit.setTrigger(rule, { kind: 'EXTERNAL_SIGNAL', signalName: $any($event.target).value })" /></p>
                <pre>POST /api/objects/{{ typeName() }}/&#123;id&#125;/signals/{{ rule.trigger.signalName }}</pre>
              }
            }
          }
          @case ('condition') {
            <label>Allowed only if (JEXL)
              <textarea #g rows="3" placeholder="Leave empty to always allow" [value]="rule.guard ?? ''" (change)="edit.setGuard(rule, g.value, m.value)"></textarea>
            </label>
            <label>Message when it is not allowed
              <input #m [value]="rule.guardMessage ?? ''" (change)="edit.setGuard(rule, g.value, m.value)" />
            </label>
            <h5>Values you can read</h5>
            <ul class="props">
              @for (p of edit.properties(); track p.iri) {
                <li (click)="g.value = g.value + 'self.' + edit.local(p.iri); g.focus()">
                  <span>{{ p.label ?? edit.local(p.iri) }}</span>
                  <code>self.{{ edit.local(p.iri) }}</code>
                  <small>{{ p.kind === 'attribute' ? p.datatype.toLowerCase() : 'link' }}{{ p.derivation && !p.derivation.materialised ? ' · computed on read, may be stale in a guard' : '' }}</small>
                </li>
              }
            </ul>
          }
          @case ('actions') {
            <ol>
              @for (a of rule.actions; track $index) {
                <li>
                  <b>{{ a.label }}</b>
                  <button type="button" class="x" (click)="edit.removeAction(rule, $index)">remove</button>
                  <dl>
                    @for (f of a.fields; track f[0]) {
                      <dt>{{ f[0] }}</dt><dd>{{ f[1] }}</dd>
                    }
                  </dl>
                </li>
              } @empty {
                <li class="none">No actions. The object only changes state.</li>
              }
            </ol>
            <form (submit)="$event.preventDefault(); add(rule, $any($event.target))">
              <select [value]="kind()" (change)="kind.set($any($event.target).value)">
                @for (a of actions; track a.kind) {
                  <option [value]="a.kind">{{ a.label }}</option>
                }
              </select>
              @for (f of fields(); track f.key) {
                <label>{{ f.label }} <input [name]="f.key" [placeholder]="f.hint" /></label>
              }
              <button type="submit">Add action</button>
            </form>
            <p class="note">Actions run in order after the state change commits. Creating an object with assignments still needs the Turtle tab.</p>
          }
          @case ('try') {
            @if (demo.statesReal()) {
              <p class="note">
                <span class="servertag">server</span>
                Pick an object: the server says which user actions it may take right now. That answer follows the
                imported rules, not your unsaved edits, and lists user actions only. Transitions the server does not
                list (automatic ones) are checked in this browser instead and tagged <span class="mocktag">mock</span>.
              </p>
            } @else {
              <p class="note">
                <span class="mocktag">mock</span>
                Pick an object to see whether <b>{{ rule.label }}</b> would be allowed for it, with your unsaved edits. The
                server keeps no state for these objects, so every check is worked out in this browser; the server has no dry run yet.
              </p>
            }
            <select (change)="tryId.set($any($event.target).value)">
              <option value="">Pick a {{ typeName() }}…</option>
              @for (o of demo.inState(rule.fromIri); track o.id) {
                <option [value]="o.id" [selected]="o.id === tryId()">{{ demo.title(o) }} · {{ rule.fromLabel }}</option>
              }
              @for (o of others(rule); track o.id) {
                <option [value]="o.id" [selected]="o.id === tryId()">{{ demo.title(o) }} · other state</option>
              }
            </select>
            @if (tried(); as t) {
              <dl class="facts">
                @for (f of t.facts; track f[0]) {
                  <dt>{{ f[0] }}</dt><dd>{{ f[1] }}</dd>
                }
              </dl>
              @if (t.status) {
                <p class="note">{{ t.status }}</p>
              }
              <ul class="try">
                @for (c of t.checks; track c.source + c.rule) {
                  <li [class.ok]="c.available" [class.me]="c.rule === rule.key">
                    <span>{{ c.available ? '✓' : '✗' }}</span> <b>{{ c.label }}</b> <span>{{ c.reason || 'Allowed' }}</span>
                    <span [class]="c.source === 'server' ? 'servertag' : 'mocktag'">{{ c.source }}</span>
                  </li>
                }
              </ul>
            }
          }
          @case ('runs') {
            <p class="note">
              <span class="mocktag">mock</span> {{ demo.runSummary(rule) }}
              @if (demo.waiting(rule); as n) {
                · {{ n }} waiting on this timer
              }
              . The API has no run history or timer list yet (issue #281), so these are made up, on every type.
            </p>
            <ul class="runs">
              @for (r of demo.runs(rule); track $index) {
                <li [class]="r.outcome"><time>{{ r.ago }}</time><b>{{ r.object }}</b><span>{{ r.detail }}</span></li>
              }
            </ul>
          }
        }
        </div>
        <button type="button" class="x del" (click)="edit.removeRule(rule); close()">Delete this transition</button>
      } @else {
        <p class="note">Select a transition to edit it.</p>
      }
    </aside>
  `,
  styles: `
    .node text.count { font-size: 9px; fill: var(--sq-ink-500); }
    .mocktag, .servertag { border-radius: 4px; padding: 1px 6px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; }
    .mocktag { background: var(--sq-warning-container); color: var(--sq-warning); }
    .servertag { background: var(--sq-paper-200); color: var(--sq-ink-700); }
    .runs { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; font-size: 12px; }
    .runs li { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 0 12px; padding: 8px 12px; border-radius: var(--sq-radius-sm); border-left: 3px solid var(--sq-success); background: var(--sq-paper-100); }
    .runs li.refused { border-left-color: var(--sq-warning); }
    .runs li.failed { border-left-color: var(--sq-danger); }
    .runs li span { grid-column: 2; color: var(--sq-ink-500); }
    .runs time { color: var(--sq-ink-500); grid-row: span 2; }
    svg { width: 100%; max-height: 340px; }
    .node rect { fill: var(--mat-sys-surface-container-high); stroke: var(--mat-sys-outline); }
    .node.initial rect { stroke-width: 3; }
    .node text { text-anchor: middle; font-size: 13px; }
    .edge { cursor: pointer; }
    .edge path { fill: none; stroke: var(--mat-sys-outline); stroke-width: 1.5; }
    .edge.auto path { stroke-dasharray: 5 4; }
    .edge text { text-anchor: middle; font-size: 11px; fill: var(--mat-sys-on-surface-variant); }
    .edge.sel path { stroke: var(--mat-sys-primary); stroke-width: 3; }
    .edge.sel text { fill: var(--mat-sys-primary); font-weight: 700; }
    /* One spacing scale throughout: 4 / 8 / 12 / 16 / 24. */
    :host { display: grid; grid-template-columns: minmax(0, 1fr) 420px; gap: 24px; align-items: start; }
    .diagram { border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-0); padding: 8px; margin-top: 12px; }
    .legend, .note { font-size: 12px; line-height: 1.5; color: var(--sq-ink-500); margin: 8px 0 16px; }
    .note { margin: 0; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin: 0 0 12px; }
    th { text-align: left; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--sq-ink-500); padding: 8px 12px; }
    td { padding: 10px 12px; border-top: 1px solid var(--sq-line); }
    tbody tr { cursor: pointer; }
    tbody tr:hover { background: var(--sq-brand-50); }
    tr.sel, tr.sel:hover { background: var(--sq-brand-100); }
    aside { border: 1px solid var(--sq-line); border-radius: var(--sq-radius-lg); background: var(--sq-paper-0); padding: 16px; position: sticky; top: 8px; font-size: 13px; display: grid; gap: 12px; }
    .title { margin: 0; font-size: 20px; }
    /* Name and route: plain children of the inspector on a wide screen, one block on the Trigger tab of the phone sheet. */
    .basics { display: contents; }
    .sheet-head { display: none; }
    .api { display: grid; gap: 4px; font-size: 12px; color: var(--sq-ink-500); margin: 0; }
    .api small { font-size: 11px; line-height: 1.4; }
    .name { font-family: var(--sq-font-mono); font-size: 13px; padding: 8px; }
    .route { margin: 0; display: flex; align-items: center; gap: 8px; }
    .route select { flex: 1; min-width: 0; }
    nav { display: flex; border-bottom: 1px solid var(--sq-line); margin: 0; }
    nav button { flex: 1; border: 0; background: none; border-radius: 0; padding: 10px 0; cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; }
    nav button.on { border-color: var(--sq-brand-600); color: var(--sq-brand-700); font-weight: 600; }
    .pane { display: grid; gap: 12px; }
    .pane p { margin: 0; line-height: 1.6; }
    /* A sentence with controls in it: everything on one line where it fits, wrapping as whole items. */
    .inline { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .inline input, .inline select { height: 40px; box-sizing: border-box; }
    .inline .num { width: 88px; flex: none; }
    .inline select, .inline .grow { flex: 1 1 140px; min-width: 0; }
    .inline .num + select { flex: 0 1 120px; }
    .radio { display: grid; grid-template-columns: 20px 1fr; gap: 8px; padding: 12px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); margin: 0; cursor: pointer; }
    .radio.on { border-color: var(--sq-brand-600); background: var(--sq-brand-50); }
    .radio b { display: block; color: var(--sq-ink-900); font-size: 13px; margin-bottom: 2px; }
    .radio span { color: var(--sq-ink-500); font-size: 12px; line-height: 1.5; }
    label { display: grid; gap: 4px; margin: 0; font-size: 12px; color: var(--sq-ink-700); }
    textarea, input:not([type='radio']):not([type='checkbox']), select { padding: 8px; font-size: 13px; }
    textarea { font-family: var(--sq-font-mono); }
    h5 { margin: 4px 0 0; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--sq-ink-500); }
    .props { list-style: none; padding: 0; margin: 0; max-height: 240px; overflow: auto; display: grid; gap: 2px; }
    .props li { display: grid; grid-template-columns: 1fr auto; gap: 0 8px; padding: 6px 8px; cursor: pointer; border-radius: var(--sq-radius-sm); }
    .props li small { grid-column: 1 / -1; color: var(--sq-ink-500); font-size: 11px; }
    .props li:hover { background: var(--sq-brand-50); }
    ol { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; counter-reset: step; }
    ol li { counter-increment: step; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); padding: 12px; display: grid; grid-template-columns: 1fr auto; gap: 8px; }
    ol li b::before { content: counter(step) '. '; color: var(--sq-ink-500); }
    ol li.none { display: block; color: var(--sq-ink-500); }
    ol li.none::before { content: none; }
    dl { grid-column: 1 / -1; display: grid; grid-template-columns: 96px 1fr; gap: 4px 12px; margin: 0; font-size: 12px; }
    dt { color: var(--sq-ink-500); }
    dd { margin: 0; word-break: break-word; }
    form { display: grid; gap: 8px; background: var(--sq-paper-100); padding: 12px; border-radius: var(--sq-radius-md); }
    pre { background: var(--sq-code-bg); color: var(--sq-code-fg); padding: 8px 12px; border-radius: var(--sq-radius-sm); font-size: 11px; white-space: pre-wrap; margin: 0; }
    .x { border: 0 !important; background: none !important; color: var(--sq-danger) !important; cursor: pointer; font-size: 12px; padding: 0; min-height: 0 !important; }
    .del { justify-self: start; padding: 8px 0; }
    .try { list-style: none; padding: 0; margin: 0; display: grid; gap: 4px; }
    .try li { display: grid; grid-template-columns: 16px auto 1fr auto; align-items: baseline; gap: 8px; padding: 8px; border-radius: var(--sq-radius-sm); color: var(--sq-ink-500); }
    .try li b { color: var(--sq-danger); font-weight: 600; }
    .try li.ok b, .try li.ok span:first-child { color: var(--sq-success); }
    .try li.me { background: var(--sq-brand-50); outline: 1px solid var(--sq-brand-200); }
    .facts { grid-template-columns: 120px 1fr; background: var(--sq-paper-100); border-radius: var(--sq-radius-md); padding: 12px; }
    code { background: var(--sq-paper-200); padding: 1px 6px; border-radius: 4px; font-size: 12px; }
    @media (max-width: 900px) {
      :host { display: block; }
      .diagram { overflow-x: auto; }
      svg { min-width: 600px; }
      thead { display: none; }
      tbody tr { display: grid; grid-template-columns: 1fr auto auto; gap: 2px 10px; padding: 10px 8px; border-top: 1px solid var(--mat-sys-outline-variant); border-radius: 8px; }
      td { border: 0; padding: 0; }
      td:nth-child(2) { grid-column: 1; grid-row: 2; }
      td:nth-child(3) { grid-column: 1 / -1; grid-row: 3; font-size: 12px; color: var(--mat-sys-on-surface-variant); }
      td:nth-child(4) { grid-column: 2; grid-row: 1; }
      td:nth-child(5) { grid-column: 3; grid-row: 1; }
      tbody tr:hover { background: none; }
      /* The inspector is a sheet over the page, under the app's top bar, and scrolls on its own. The bottom
         padding keeps the last control clear of the floating variant switcher. */
      aside { display: none; }
      :host(.sheet-open) aside { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; position: fixed; inset: var(--sheet-top, 0px) 0 0 0; z-index: 20; border: 0; border-radius: 0; padding: 0 16px 88px; overflow-y: auto; overscroll-behavior: contain; }
      .sheet-head, nav { position: sticky; z-index: 1; margin: 0 -16px; background: var(--sq-paper-0); }
      .sheet-head { order: -2; top: 0; display: flex; align-items: center; gap: 12px; height: 48px; box-sizing: border-box; padding: 0 16px 0 8px; border-bottom: 1px solid var(--sq-line); }
      .sheet-head button { flex: none; border: 0; background: none; color: var(--sq-brand-700); font-weight: 600; padding: 8px; cursor: pointer; }
      .sheet-head strong { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 16px; }
      nav { order: -1; top: 48px; margin-top: -12px; padding: 0 8px; }
      .title { display: none; }
      .basics { display: grid; gap: 12px; }
      .basics.off { display: none; }
    }
  `,
})
export class ProtoAutomationB {
  readonly typeIri = input.required<string>();
  readonly typeName = input.required<string>();
  protected readonly edit = automationEditing(() => this.typeIri());
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly back = viewChild<ElementRef<HTMLElement>>('back');
  private readonly phone = matchMedia('(max-width: 900px)');
  private readonly narrow = signal(this.phone.matches);
  /** Whether the current selection was made by the user, as opposed to the wide layout choosing the first transition. */
  private picked = false;
  /** Phones only: the inspector is showing as a sheet over the page. */
  protected readonly sheetOpen = signal(false);
  /** Where the sheet starts: the bottom edge of the app's top bar, measured when it opens. */
  protected readonly sheetTop = signal(0);
  /** Undoes the scroll lock on the page behind the sheet. */
  private unlock: (() => void) | null = null;

  protected readonly triggers = TRIGGERS;
  protected readonly actions = ACTIONS;
  protected readonly tabs: readonly [Tab, string][] = [['trigger', 'Trigger'], ['condition', 'Condition'], ['actions', 'Actions'], ['try', 'Try it'], ['runs', 'Runs']];
  protected readonly tab = signal<Tab>('trigger');
  protected readonly selectedKey = signal('');
  protected readonly kind = signal<ActionKind>('Log');
  protected readonly demo = demoData(() => this.typeName(), this.edit);
  protected readonly tryId = signal('');
  private readonly tryObject = computed(() => this.demo.objects().find((x) => x.id === this.tryId()) ?? null);
  /** What the server said about the chosen object's transitions; null while nothing was asked (the object has no server state). */
  private readonly asked = signal<{ id: string; list: readonly TransitionResponse[] | null; failed: boolean } | null>(null);
  /**
   * The chosen object's relevant values and a verdict for every rule, the selected one included. Where the
   * server listed the transition the verdict is the server's; everything else is the in-browser check.
   */
  protected readonly tried = computed<{ facts: [string, string][]; status: string; checks: TryCheck[] } | null>(() => {
    const o = this.tryObject();
    if (!o) {
      return null;
    }
    const state = this.edit.machine()?.states.find((s) => s.iri === this.demo.stateOf(o));
    const facts: [string, string][] = [[o.state === null ? 'State (mock, from status)' : 'State (from the server)', state?.label ?? o.state ?? '—']];
    for (const p of this.edit.properties()) {
      const name = this.edit.local(p.iri);
      if (this.edit.rules().some((r) => r.guard?.includes('self.' + name))) {
        const v = o.properties[name];
        facts.push([p.label ?? name, v === undefined || v === null ? 'empty' : String(v)]);
      }
    }
    const asked = this.asked()?.id === o.id ? this.asked() : null;
    const listed = new Map((asked?.list ?? []).map((t) => [t.name, t]));
    const checks = this.edit.rules().map((r): TryCheck => {
      const real = r.name ? listed.get(r.name) : undefined;
      if (real) {
        listed.delete(real.name);
        return { rule: r.key, label: r.label, available: real.available, reason: real.reason ?? '', source: 'server' };
      }
      return { ...this.demo.check(r, o), label: r.label, source: 'mock' };
    });
    // Imported transitions the unsaved edits no longer have under that name: the server still answers for them.
    for (const t of listed.values()) {
      checks.push({ rule: t.name, label: `${humanize(t.name)} (imported, not in your edits)`, available: t.available, reason: t.reason ?? '', source: 'server' });
    }
    const status = o.state === null ? '' : asked?.failed ? 'The server did not answer, so every check below is the in-browser one.' : asked?.list ? '' : 'Asking the server…';
    return { facts, status, checks };
  });
  protected readonly join = joinDuration;

  protected readonly selected = computed(() => this.edit.rules().find((r) => r.key === this.selectedKey()) ?? null);
  /** A small clickable drawing of the unsaved state machine: states in a row, forward arrows above, backward below. */
  protected readonly diagram = computed(() => {
    const m = this.edit.machine();
    if (!m) {
      return null;
    }
    const index = new Map(m.states.map((s, i) => [s.iri, i]));
    const cx = (i: number) => i * 170 + 80;
    const used = new Map<string, number>();
    const glyphs = { USER_ACTION: '', ON_CHANGE: '↻', TIMER: '⏱', EXTERNAL_SIGNAL: '📡' };
    return {
      width: m.states.length * 170,
      nodes: m.states.map((s, i) => ({ iri: s.iri, label: s.label ?? this.edit.local(s.iri), x: cx(i) - 60, initial: s.iri === m.initialStateIri })),
      edges: this.edit.rules().map((r) => {
        const from = index.get(r.fromIri) ?? 0;
        const to = index.get(r.toIri) ?? 0;
        const pair = `${from}>${to}`;
        const nth = used.get(pair) ?? 0;
        used.set(pair, nth + 1);
        const forward = from <= to;
        const height = 50 + 34 * Math.abs(to - from) + 30 * nth;
        const y0 = forward ? 140 : 180;
        const peak = forward ? y0 - height : y0 + height;
        const offset = forward ? -18 : 18;
        return {
          key: r.key,
          label: r.label,
          auto: r.trigger.kind !== 'USER_ACTION',
          glyph: (r.guard ? '🔒' : '') + glyphs[r.trigger.kind],
          path: `M ${cx(from) + offset} ${y0} Q ${(cx(from) + cx(to)) / 2} ${peak} ${cx(to) - offset} ${y0}`,
          x: (cx(from) + cx(to)) / 2,
          y: (y0 + peak) / 2 + (forward ? -4 : 12),
        };
      }),
    };
  });

  constructor() {
    // Wide: the inspector column is always showing, so it gets the first transition when none is chosen.
    // Phone: nothing is chosen until the user taps one, and a selection the wide layout made by itself is
    // dropped when the window shrinks into the phone layout; one the user made is kept either way.
    effect(() => {
      const rules = this.edit.rules();
      if (this.narrow()) {
        if (!this.picked) {
          this.selectedKey.set('');
        }
      } else if (!this.selected() && rules.length) {
        this.picked = false;
        this.selectedKey.set(rules[0].key);
      }
    });
    // `?transition=name` (a link from the statements editor) opens that transition once the rules are read.
    const wanted = inject(ActivatedRoute).snapshot.queryParamMap.get('transition');
    let opened = false;
    effect(() => {
      const rule = wanted && !opened ? this.edit.rules().find((r) => r.name === wanted || r.key === wanted) : undefined;
      if (rule) {
        opened = true;
        untracked(() => setTimeout(() => this.open(rule.key)));
      }
    });
    // Real data where there is some: an object with a state on the server is checked by the server.
    effect(() => {
      const o = this.tryObject();
      untracked(() => {
        if (!o || o.state === null) {
          this.asked.set(null);
          return;
        }
        this.asked.set({ id: o.id, list: null, failed: false });
        this.demo.serverTransitions(o).then(
          (list) => this.tryId() === o.id && this.asked.set({ id: o.id, list, failed: false }),
          () => this.tryId() === o.id && this.asked.set({ id: o.id, list: null, failed: true }),
        );
      });
    });
    // The browser's Back button closes the sheet; so does growing the window into the wide layout.
    const dismiss = () => this.dismiss();
    const widened = () => {
      this.narrow.set(this.phone.matches);
      if (!this.phone.matches) {
        this.close();
      }
    };
    addEventListener('popstate', dismiss);
    this.phone.addEventListener('change', widened);
    inject(DestroyRef).onDestroy(() => {
      removeEventListener('popstate', dismiss);
      this.phone.removeEventListener('change', widened);
      this.unlock?.();
    });
  }

  /** Chooses a transition. On a phone that also opens the inspector as a sheet, with a history entry so Back closes it. */
  protected open(key: string): void {
    this.picked = true;
    this.selectedKey.set(key);
    if (!this.phone.matches || this.sheetOpen()) {
      return;
    }
    this.sheetTop.set(Math.max(0, document.querySelector('header.topbar')?.getBoundingClientRect().bottom ?? 0));
    let el = this.host.nativeElement.parentElement;
    while (el && !/auto|scroll/.test(getComputedStyle(el).overflowY)) {
      el = el.parentElement;
    }
    const scroller = el ?? document.documentElement;
    const top = scroller.scrollTop;
    const overflow = scroller.style.overflow;
    scroller.style.overflow = 'hidden';
    this.unlock = () => {
      scroller.style.overflow = overflow;
      scroller.scrollTop = top;
    };
    // A sheet starts at its first tab, where the name and the from/to states are.
    this.tab.set('trigger');
    history.pushState({ ...history.state, sqSheet: true }, '');
    this.sheetOpen.set(true);
    setTimeout(() => this.back()?.nativeElement.focus());
  }

  /** Closes the sheet by going back over its history entry, or directly when that entry is no longer the current one. */
  protected close(): void {
    if (!this.sheetOpen()) {
      return;
    }
    if (history.state?.sqSheet) {
      history.back();
    } else {
      this.dismiss();
    }
  }

  private dismiss(): void {
    if (!this.sheetOpen()) {
      return;
    }
    this.sheetOpen.set(false);
    this.unlock?.();
    this.unlock = null;
    // After the list is no longer inert: focus goes back to the chosen row, without moving the page.
    setTimeout(() => {
      const root = this.host.nativeElement;
      (root.querySelector<HTMLElement>('tr.sel') ?? root.querySelector<HTMLElement>('.left > button'))?.focus({ preventScroll: true });
    });
  }

  protected fields() {
    return ACTIONS.find((a) => a.kind === this.kind())?.fields ?? [];
  }

  protected duration(rule: Rule) {
    return splitDuration(rule.trigger.kind === 'TIMER' ? rule.trigger.after : '');
  }

  protected label(rule: Rule): string {
    return TRIGGERS.find((t) => t.kind === rule.trigger.kind)?.label ?? '';
  }

  protected others(rule: Rule): BusinessObjectResponse[] {
    return this.demo.objects().filter((o) => this.demo.stateOf(o) !== rule.fromIri).slice(0, 12);
  }

  protected add(rule: Rule, form: HTMLFormElement): void {
    const values: Record<string, string> = {};
    new FormData(form).forEach((value, key) => (values[key] = String(value)));
    this.edit.addAction(rule, this.kind(), values);
    form.reset();
  }

}
