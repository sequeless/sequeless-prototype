/**
 * PROTOTYPE, throwaway. Automation editor variant A, "Rule sentences": every transition is one card that
 * reads top to bottom as When / Only if / Then, with each blank an inline control.
 */
import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { SqChangeCard } from '@sequeless/ontology';

import { ACTIONS, automationEditing, joinDuration, splitDuration, TRIGGERS } from './automation-editing';
import type { ActionKind, Rule } from './automation-editing';
import { demoData } from './demo-data';

@Component({
  selector: 'sq-proto-automation-a',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqChangeCard],
  template: `
    <sq-change-card />
    @if (edit.machine(); as m) {
      <div class="states">
        @for (s of m.states; track s.iri) {
          <span class="sq-badge outline" [class.brand]="s.iri === m.initialStateIri">
            {{ s.label }} <b>{{ demo.count(s.iri) }}</b>
          </span>
        }
        <small class="sq-hint">{{ typeName() }} objects in each state{{ demo.statesMocked() ? ' (mock: derived from each task’s status)' : ' (from the server)' }}</small>
      </div>
      @for (rule of edit.rules(); track rule.key) {
        <article class="sq-card" [class.auto]="rule.trigger.kind !== 'USER_ACTION'">
          <header>
            <input class="name" [value]="rule.name ?? ''" (change)="edit.rename(rule, $any($event.target).value)" title="The name shown on the button and used in the API" />
            <span class="sq-badge" [class.accent]="rule.trigger.kind !== 'USER_ACTION'">{{ rule.trigger.kind === 'USER_ACTION' ? 'manual' : 'automatic' }}</span>
            <button type="button" class="sq-btn quiet danger x" title="Delete this rule" (click)="edit.removeRule(rule)">Delete</button>
          </header>

          <p>
            <b>When</b> a {{ typeName() }} is
            <select [value]="rule.fromIri" (change)="edit.setFrom(rule, $any($event.target).value)">
              @for (s of m.states; track s.iri) {
                <option [value]="s.iri" [selected]="s.iri === rule.fromIri">{{ s.label }}</option>
              }
            </select>
            and
            <select (change)="edit.setKind(rule, $any($event.target).value)">
              @for (t of triggers; track t.kind) {
                <option [value]="t.kind" [selected]="t.kind === rule.trigger.kind">{{ t.label }}</option>
              }
            </select>
            @switch (rule.trigger.kind) {
              @case ('TIMER') {
                : after
                <input #n type="number" min="1" class="num" [value]="duration(rule).amount" (change)="edit.setTrigger(rule, { kind: 'TIMER', after: join(+n.value, u.value) })" />
                <select #u (change)="edit.setTrigger(rule, { kind: 'TIMER', after: join(+n.value, u.value) })">
                  <option value="M" [selected]="duration(rule).unit === 'M'">minutes</option>
                  <option value="H" [selected]="duration(rule).unit === 'H'">hours</option>
                  <option value="D" [selected]="duration(rule).unit === 'D'">days</option>
                </select>
              }
              @case ('ON_CHANGE') {
                : watching
                <select (change)="edit.setTrigger(rule, { kind: 'ON_CHANGE', watchIris: $any($event.target).value ? [$any($event.target).value] : [] })">
                  <option value="">this {{ typeName() }} itself</option>
                  @for (p of edit.watchable(); track p.iri) {
                    <option [value]="p.iri" [selected]="rule.trigger.watchIris.includes(p.iri)">
                      any {{ edit.labelOf(p.domainIri) }} linked by “{{ edit.labelOf(p.iri) }}”
                    </option>
                  }
                </select>
              }
              @case ('EXTERNAL_SIGNAL') {
                : named
                <input [value]="rule.trigger.signalName" (change)="edit.setTrigger(rule, { kind: 'EXTERNAL_SIGNAL', signalName: $any($event.target).value })" />
              }
            }
          </p>
          <small class="sq-hint help">{{ help(rule) }}</small>

          <p>
            <b>Only if</b>
            <input #g class="wide mono" placeholder="always (no condition)" [value]="rule.guard ?? ''" (change)="edit.setGuard(rule, g.value, msg.value)" />
          </p>
          <div class="chips">
            Insert:
            @for (p of edit.properties(); track p.iri) {
              <button type="button" (click)="g.value = g.value + 'self.' + edit.local(p.iri); g.focus()">self.{{ edit.local(p.iri) }}</button>
            }
            @for (op of ['==', '!=', '>', '<', '&&', '||', 'null']; track op) {
              <button type="button" class="op" (click)="g.value = g.value + ' ' + op + ' '; g.focus()">{{ op }}</button>
            }
          </div>
          <p [hidden]="!rule.guard">
            <b>Otherwise say</b>
            <input #msg class="wide" placeholder="The message people see when the condition is not met" [value]="rule.guardMessage ?? ''" (change)="edit.setGuard(rule, g.value, msg.value)" />
          </p>
          <small class="sq-hint help">A JEXL expression. It is checked by the server when the rule runs, not here; a typo shows up only then.</small>

          <p>
            <b>Then</b> move it to
            <select (change)="edit.setTo(rule, $any($event.target).value)">
              @for (s of m.states; track s.iri) {
                <option [value]="s.iri" [selected]="s.iri === rule.toIri">{{ s.label }}</option>
              }
            </select>
            {{ rule.actions.length ? 'and, in this order:' : 'and do nothing else.' }}
          </p>
          <ol>
            @for (a of rule.actions; track $index) {
              <li>
                <span class="sq-badge">{{ a.label }}</span> {{ a.summary }}
                <button type="button" class="sq-btn quiet danger x" (click)="edit.removeAction(rule, $index)">Remove</button>
              </li>
            }
          </ol>
          @if (adding() === rule.key) {
            <form class="add" (submit)="$event.preventDefault(); add(rule, $any($event.target))">
              <select class="sq-input" name="kind" aria-label="Kind of action" [value]="kind()" (change)="kind.set($any($event.target).value)">
                @for (a of actions; track a.kind) {
                  <option [value]="a.kind">{{ a.label }}</option>
                }
              </select>
              @for (f of fields(); track f.key) {
                <label class="sq-field"><span>{{ f.label }}</span><input [name]="f.key" [placeholder]="f.hint" /></label>
              }
              <div class="sq-actions">
                <button type="submit" class="sq-btn primary">Add action</button>
                <button type="button" class="sq-btn" (click)="adding.set('')">Cancel</button>
              </div>
            </form>
          } @else {
            <button type="button" class="sq-btn plus" (click)="adding.set(rule.key)">+ Add an action</button>
          }
          <details class="runs">
            <summary>
              <span class="sq-badge mock">mock</span> {{ demo.runSummary(rule) }}
              @if (demo.waiting(rule); as n) {
                · {{ n }} waiting on this timer
              }
            </summary>
            <p class="sq-hint madeup">The API has no run history or timer list yet (issue #281), so these are made up, on every type.</p>
            <ul>
              @for (r of demo.runs(rule); track $index) {
                <li [class]="r.outcome"><time>{{ r.ago }}</time><b>{{ r.object }}</b><span>{{ r.detail }}</span></li>
              }
            </ul>
          </details>
        </article>
      }
      <button type="button" class="sq-btn big" (click)="edit.addRule()">+ New rule</button>
    } @else {
      <p class="sq-empty">This type has no state machine yet. One has to be declared in Turtle first (sq:StateMachine with sq:appliesTo).</p>
    }
  `,
  styles: `
    /* Every rule is a card that reads When / Only if / Then. The look of the parts is the shared component set. */
    :host { display: block; max-width: 900px; }
    .states { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 0 0 4px; }
    .states .sq-badge b { margin-left: 4px; }
    .states .sq-badge.brand { border-color: var(--sq-brand-600); }
    .states small { flex-basis: 100%; }
    article { margin: 12px 0; border-left: 4px solid var(--sq-ink-300); }
    article.auto { border-left-color: var(--sq-accent-600); }
    header { display: flex; align-items: center; gap: 8px; }
    .name { width: 200px; padding: 4px 0; border: 0; border-bottom: 1px dashed var(--sq-ink-300); border-radius: 0; background: transparent; font: 600 var(--sq-text-h3) / 1.3 var(--sq-font-brand); }
    .x { margin-left: auto; }
    p { margin: 12px 0 4px; line-height: 2; }
    p > b { display: inline-block; min-width: 96px; color: var(--sq-brand-700); }
    .help { display: block; margin-left: 100px; }
    p select, p input { padding: 4px 8px; font-size: var(--sq-text-md); }
    .num { width: 64px; }
    .wide { width: calc(100% - 120px); box-sizing: border-box; }
    .mono { font-family: var(--sq-font-mono); }
    /* Names and operators to drop into the condition. */
    .chips { margin-left: 100px; display: flex; flex-wrap: wrap; gap: 4px; align-items: center; font-size: var(--sq-text-xs); color: var(--sq-ink-500); }
    .chips button { min-height: 24px; padding: 0 8px; border: 0; border-radius: var(--sq-radius-pill); background: var(--sq-brand-100); color: var(--sq-brand-700); font: 11px var(--sq-font-mono); font-variant-ligatures: none; cursor: pointer; }
    .chips .op { background: var(--sq-paper-200); color: var(--sq-ink-700); }
    ol { margin: 4px 0 4px 100px; padding-left: 16px; }
    ol li { padding: 4px 0; }
    ol li .x { vertical-align: middle; }
    .plus { margin-left: 100px; }
    .big { margin: 8px 0; }
    .add { margin-left: 100px; display: grid; gap: 12px; max-width: 520px; padding: 12px; border-radius: var(--sq-radius-md); background: var(--sq-paper-100); }
    .runs { margin-top: 12px; border-top: 1px solid var(--sq-line); padding-top: 8px; font-size: var(--sq-text-sm); color: var(--sq-ink-700); }
    .runs summary { cursor: pointer; }
    .runs .madeup { margin: 8px 0 0; }
    .runs ul { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 4px; }
    .runs li { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 0 12px; padding: 8px 12px; border-radius: var(--sq-radius-sm); border-left: 3px solid var(--sq-success); background: var(--sq-paper-100); }
    .runs li.refused { border-left-color: var(--sq-warning); }
    .runs li.failed { border-left-color: var(--sq-danger); }
    .runs li b { color: var(--sq-ink-900); }
    .runs li span { grid-column: 2; color: var(--sq-ink-500); }
    .runs time { color: var(--sq-ink-500); grid-row: span 2; }
    @media (max-width: 900px) {
      header { flex-wrap: wrap; }
      .name { width: auto; flex: 1; min-width: 0; }
      p { line-height: 1.5; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
      p > b { min-width: 0; flex-basis: 100%; font: 600 var(--sq-text-xs) / 1.5 var(--sq-font-body); text-transform: uppercase; letter-spacing: 0.05em; }
      .help, .chips, ol, .plus, .add { margin-left: 0; }
      p select, p input { max-width: 100%; min-height: 40px; }
      .wide { width: 100%; }
      .num { width: 88px; flex: none; }
      .chips { flex-wrap: nowrap; overflow-x: auto; padding: 4px 0; white-space: nowrap; }
      .chips button { flex: none; min-height: 32px; padding: 0 12px; }
    }
  `,
})
export class ProtoAutomationA {
  readonly typeIri = input.required<string>();
  readonly typeName = input.required<string>();
  protected readonly edit = automationEditing(() => this.typeIri());
  protected readonly demo = demoData(() => this.typeName(), this.edit);
  protected readonly triggers = TRIGGERS;
  protected readonly actions = ACTIONS;
  protected readonly adding = signal('');
  protected readonly kind = signal<ActionKind>('Log');
  protected readonly join = joinDuration;

  protected fields() {
    return ACTIONS.find((a) => a.kind === this.kind())?.fields ?? [];
  }

  protected duration(rule: Rule) {
    return splitDuration(rule.trigger.kind === 'TIMER' ? rule.trigger.after : '');
  }

  protected help(rule: Rule): string {
    return TRIGGERS.find((t) => t.kind === rule.trigger.kind)?.help ?? '';
  }

  protected add(rule: Rule, form: HTMLFormElement): void {
    const values: Record<string, string> = {};
    new FormData(form).forEach((value, key) => key !== 'kind' && (values[key] = String(value)));
    this.edit.addAction(rule, this.kind(), values);
    this.adding.set('');
  }
}
