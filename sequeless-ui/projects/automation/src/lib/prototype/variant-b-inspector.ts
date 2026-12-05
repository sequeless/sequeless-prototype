/**
 * PROTOTYPE, throwaway. Automation editor variant B, "Diagram + inspector": the state machine drawn live
 * from the unsaved edits with clickable arrows, a transition list under it, and an inspector with Trigger / Condition / Actions /
 * Try it tabs for the selected transition. "Try it" asks the real API which transitions an existing object
 * may take right now.
 */
import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, input, signal, viewChild } from '@angular/core';
import type { BusinessObjectResponse } from '@sequeless/core-api';
import { SqImportBar } from '@sequeless/ontology';

import { ACTIONS, automationEditing, joinDuration, splitDuration, TRIGGERS } from './automation-editing';
import type { ActionKind, Rule } from './automation-editing';
import { demoData } from './demo-data';
import type { DemoCheck } from './demo-data';

type Tab = 'trigger' | 'condition' | 'actions' | 'try' | 'runs';

@Component({
  selector: 'sq-proto-automation-b',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqImportBar],
  template: `
    <div class="left">
      <sq-import-bar />
      @if (diagram(); as d) {
        <div class="diagram"><svg [attr.viewBox]="'0 0 ' + d.width + ' 320'">
          <defs>
            <marker id="sq-proto-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" /></marker>
          </defs>
          @for (e of d.edges; track e.key) {
            <g class="edge" [class.sel]="e.key === selectedKey()" [class.auto]="e.auto" (click)="select(e.key)">
              <path [attr.d]="e.path" marker-end="url(#sq-proto-arrow)" />
              <text [attr.x]="e.x" [attr.y]="e.y">{{ e.glyph }} {{ e.key }}</text>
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
            <tr [class.sel]="rule.key === selectedKey()" (click)="select(rule.key)">
              <td><strong>{{ rule.name }}</strong></td>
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
    <aside #inspector>
      @if (selected(); as rule) {
        <input class="name" [value]="rule.name ?? ''" (change)="edit.rename(rule, $any($event.target).value); selectedKey.set($any($event.target).value)" />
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
        <nav>
          @for (t of tabs; track t[0]) {
            <button type="button" [class.on]="tab() === t[0]" (click)="tab.set(t[0])">{{ t[1] }}</button>
          }
        </nav>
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
                <p>
                  After <input #n type="number" min="1" [value]="duration(rule).amount" (change)="edit.setTrigger(rule, { kind: 'TIMER', after: join(+n.value, u.value) })" />
                  <select #u (change)="edit.setTrigger(rule, { kind: 'TIMER', after: join(+n.value, u.value) })">
                    <option value="M" [selected]="duration(rule).unit === 'M'">minutes</option>
                    <option value="H" [selected]="duration(rule).unit === 'H'">hours</option>
                    <option value="D" [selected]="duration(rule).unit === 'D'">days</option>
                  </select>
                  in {{ rule.fromLabel }} <code>{{ rule.trigger.after }}</code>
                </p>
              }
              @case ('ON_CHANGE') {
                <p>
                  Watch
                  <select (change)="edit.setTrigger(rule, { kind: 'ON_CHANGE', watchIris: $any($event.target).value ? [$any($event.target).value] : [] })">
                    <option value="">this object itself</option>
                    @for (p of edit.watchable(); track p.iri) {
                      <option [value]="p.iri" [selected]="rule.trigger.watchIris.includes(p.iri)">{{ edit.local(p.domainIri) }} via {{ edit.local(p.iri) }}</option>
                    }
                  </select>
                </p>
              }
              @case ('EXTERNAL_SIGNAL') {
                <p>Signal name <input [value]="rule.trigger.signalName" (change)="edit.setTrigger(rule, { kind: 'EXTERNAL_SIGNAL', signalName: $any($event.target).value })" /></p>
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
                  <b>{{ a.kind }}</b>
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
            <p class="note">
              <span class="mocktag">mock</span>
              Pick an object to see whether <b>{{ rule.name }}</b> would be allowed for it, with your unsaved edits. The
              check is worked out in this browser; the server has no dry run yet.
            </p>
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
              <ul class="try">
                @for (c of t.checks; track c.rule) {
                  <li [class.ok]="c.available" [class.me]="c.rule === rule.key">
                    {{ c.available ? '✓' : '✗' }} <b>{{ c.rule }}</b> {{ c.reason }}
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
              . The API has no run history yet, so these are made up.
            </p>
            <ul class="runs">
              @for (r of demo.runs(rule); track $index) {
                <li [class]="r.outcome"><time>{{ r.ago }}</time><b>{{ r.object }}</b><span>{{ r.detail }}</span></li>
              }
            </ul>
          }
        }
        <button type="button" class="x del" (click)="edit.removeRule(rule)">Delete this transition</button>
      } @else {
        <p class="note">Select a transition to edit it.</p>
      }
    </aside>
  `,
  styles: `
    .node text.count { font-size: 9px; fill: var(--sq-ink-500); }
    .mocktag { background: var(--sq-warning-container); color: var(--sq-warning); border-radius: 4px; padding: 1px 6px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; }
    .facts { grid-template-columns: 110px 1fr; background: var(--sq-paper-100); border-radius: 8px; padding: 8px; }
    .runs { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; font-size: 12px; }
    .runs li { display: grid; grid-template-columns: 70px minmax(0, 1fr); gap: 0 10px; padding: 6px 8px; border-radius: 6px; border-left: 3px solid var(--sq-success); background: var(--sq-paper-100); }
    .runs li.refused { border-left-color: var(--sq-amber-500); }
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
    :host { display: grid; grid-template-columns: minmax(0, 1fr) 400px; gap: 20px; align-items: start; }
    .legend, .note { font-size: 12px; color: var(--mat-sys-on-surface-variant); }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin: 8px 0; }
    th { text-align: left; font-size: 11px; color: var(--mat-sys-on-surface-variant); padding: 4px 6px; }
    td { padding: 6px; border-top: 1px solid var(--mat-sys-outline-variant); }
    tbody tr { cursor: pointer; }
    tr.sel { background: var(--mat-sys-secondary-container); }
    aside { border: 1px solid var(--mat-sys-outline-variant); border-radius: 12px; padding: 14px; position: sticky; top: 8px; font-size: 13px; }
    .name { font-size: 18px; font-weight: 600; border: 0; border-bottom: 1px dashed var(--mat-sys-outline); background: transparent; width: 100%; }
    nav { display: flex; border-bottom: 1px solid var(--mat-sys-outline-variant); margin: 8px 0 12px; }
    nav button { flex: 1; border: 0; background: none; padding: 8px 0; cursor: pointer; border-bottom: 2px solid transparent; }
    nav button.on { border-color: var(--mat-sys-primary); color: var(--mat-sys-primary); font-weight: 600; }
    .radio { display: grid; grid-template-columns: 20px 1fr; gap: 6px; padding: 8px; border: 1px solid var(--mat-sys-outline-variant); border-radius: 8px; margin-bottom: 6px; cursor: pointer; }
    .radio.on { border-color: var(--mat-sys-primary); background: var(--mat-sys-surface-container-low); }
    .radio b { display: block; }
    .radio span { color: var(--mat-sys-on-surface-variant); font-size: 12px; }
    .radio b { color: var(--mat-sys-on-surface); font-size: 13px; }
    label { display: grid; gap: 3px; margin-bottom: 8px; font-size: 12px; }
    textarea, input, select { padding: 5px; font-size: 13px; }
    textarea { font-family: var(--sq-font-mono); }
    h5 { margin: 10px 0 4px; font-size: 11px; text-transform: uppercase; color: var(--mat-sys-on-surface-variant); }
    .props { list-style: none; padding: 0; margin: 0; max-height: 220px; overflow: auto; }
    .props li { display: flex; justify-content: space-between; padding: 3px 4px; cursor: pointer; border-radius: 4px; }
    .props li:hover { background: var(--mat-sys-secondary-container); }
    ol { padding-left: 18px; }
    dl { display: grid; grid-template-columns: 80px 1fr; gap: 2px 8px; margin: 4px 0 8px; font-size: 12px; }
    dt { color: var(--mat-sys-on-surface-variant); }
    dd { margin: 0; word-break: break-all; }
    form { display: grid; gap: 6px; background: var(--mat-sys-surface-container-low); padding: 8px; border-radius: 8px; }
    pre { background: var(--sq-code-bg); color: var(--sq-code-fg); padding: 6px 8px; border-radius: 6px; font-size: 11px; white-space: pre-wrap; }
    .x { border: 0; background: none; color: var(--mat-sys-error); cursor: pointer; font-size: 12px; }
    .del { margin-top: 16px; }
    .try { list-style: none; padding: 0; }
    .try li { padding: 4px 6px; border-radius: 6px; color: var(--mat-sys-error); }
    .try li.ok { color: var(--sq-success); }
    .try li.me { background: var(--mat-sys-surface-container); }
    code { background: var(--mat-sys-surface-container); padding: 1px 4px; border-radius: 4px; }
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
      aside { position: static; margin-top: 16px; scroll-margin-top: 64px; }
      dl { grid-template-columns: 70px 1fr; }
    }
  `,
})
export class ProtoAutomationB {
  readonly typeIri = input.required<string>();
  readonly typeName = input.required<string>();
  protected readonly edit = automationEditing(() => this.typeIri());
  private readonly inspector = viewChild.required<ElementRef<HTMLElement>>('inspector');

  protected readonly triggers = TRIGGERS;
  protected readonly actions = ACTIONS;
  protected readonly tabs: readonly [Tab, string][] = [['trigger', 'Trigger'], ['condition', 'Condition'], ['actions', 'Actions'], ['try', 'Try it'], ['runs', 'Runs']];
  protected readonly tab = signal<Tab>('trigger');
  protected readonly selectedKey = signal('');
  protected readonly kind = signal<ActionKind>('Log');
  protected readonly demo = demoData(() => this.typeName(), this.edit);
  protected readonly tryId = signal('');
  /** The chosen object's relevant values and the verdict for every rule, the selected one included. */
  protected readonly tried = computed<{ facts: [string, string][]; checks: DemoCheck[] } | null>(() => {
    const o = this.demo.objects().find((x) => x.id === this.tryId());
    if (!o) {
      return null;
    }
    const state = this.edit.machine()?.states.find((s) => s.iri === this.demo.stateOf(o));
    const facts: [string, string][] = [['state', state?.label ?? '—']];
    for (const p of this.edit.properties()) {
      const name = this.edit.local(p.iri);
      if (this.edit.rules().some((r) => r.guard?.includes('self.' + name))) {
        const v = o.properties[name];
        facts.push([name, v === undefined || v === null ? 'empty' : String(v)]);
      }
    }
    return { facts, checks: this.edit.rules().map((r) => this.demo.check(r, o)) };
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
    effect(() => {
      if (!this.selectedKey() && this.edit.rules().length) {
        this.selectedKey.set(this.edit.rules()[0].key);
      }
    });
  }

  /** On a phone the inspector sits under the list, so choosing a transition brings it into view. */
  protected select(key: string): void {
    this.selectedKey.set(key);
    if (matchMedia('(max-width: 900px)').matches) {
      setTimeout(() => this.inspector().nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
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
