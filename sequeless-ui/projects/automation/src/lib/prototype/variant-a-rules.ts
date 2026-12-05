/**
 * PROTOTYPE, throwaway. Automation editor variant A, "Rule sentences": every transition is one card that
 * reads top to bottom as When / Only if / Then, with each blank an inline control.
 */
import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { SqImportBar } from '@sequeless/ontology';

import { ACTIONS, automationEditing, joinDuration, splitDuration, TRIGGERS } from './automation-editing';
import type { ActionKind, Rule } from './automation-editing';

@Component({
  selector: 'sq-proto-automation-a',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SqImportBar],
  template: `
    <sq-import-bar />
    @if (edit.machine(); as m) {
      @for (rule of edit.rules(); track rule.key) {
        <article [class.auto]="rule.trigger.kind !== 'USER_ACTION'">
          <header>
            <input class="name" [value]="rule.name ?? ''" (change)="edit.rename(rule, $any($event.target).value)" title="The name shown on the button and used in the API" />
            <span class="tag">{{ rule.trigger.kind === 'USER_ACTION' ? 'manual' : 'automatic' }}</span>
            <button type="button" class="x" title="Delete this rule" (click)="edit.removeRule(rule)">Delete</button>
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
                      any {{ edit.local(p.domainIri) }} linked by {{ edit.local(p.iri) }}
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
          <small>{{ help(rule) }}</small>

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
          <small>A JEXL expression. It is checked by the server when the rule runs, not here; a typo shows up only then.</small>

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
                <span class="kind">{{ a.kind }}</span> {{ a.summary }}
                <button type="button" class="x" (click)="edit.removeAction(rule, $index)">remove</button>
              </li>
            }
          </ol>
          @if (adding() === rule.key) {
            <form class="add" (submit)="$event.preventDefault(); add(rule, $any($event.target))">
              <select name="kind" [value]="kind()" (change)="kind.set($any($event.target).value)">
                @for (a of actions; track a.kind) {
                  <option [value]="a.kind">{{ a.label }}</option>
                }
              </select>
              @for (f of fields(); track f.key) {
                <label>{{ f.label }} <input [name]="f.key" [placeholder]="f.hint" /></label>
              }
              <button type="submit">Add</button>
              <button type="button" (click)="adding.set('')">Cancel</button>
            </form>
          } @else {
            <button type="button" class="plus" (click)="adding.set(rule.key)">+ Add an action</button>
          }
        </article>
      }
      <button type="button" class="plus big" (click)="edit.addRule()">+ New rule</button>
    } @else {
      <p>This type has no state machine yet. One has to be declared in Turtle first (sq:StateMachine with sq:appliesTo).</p>
    }
  `,
  styles: `
    :host { display: block; max-width: 900px; }
    article { border: 1px solid var(--mat-sys-outline-variant); border-left: 5px solid var(--mat-sys-outline); border-radius: 10px; padding: 12px 16px; margin: 12px 0; }
    article.auto { border-left-color: var(--mat-sys-tertiary); }
    header { display: flex; align-items: center; gap: 10px; }
    .name { font-size: 17px; font-weight: 600; border: 0; border-bottom: 1px dashed var(--mat-sys-outline); background: transparent; width: 200px; }
    .tag { font-size: 11px; background: var(--mat-sys-surface-container); border-radius: 999px; padding: 2px 8px; }
    .auto .tag { background: var(--mat-sys-tertiary-container); }
    .x { margin-left: auto; border: 0; background: none; color: var(--mat-sys-error); cursor: pointer; font-size: 12px; }
    p { margin: 10px 0 2px; line-height: 2; }
    b { display: inline-block; min-width: 96px; color: var(--mat-sys-primary); }
    small { display: block; margin-left: 100px; color: var(--mat-sys-on-surface-variant); font-size: 12px; }
    select, input { padding: 4px 6px; font-size: 14px; border: 1px solid var(--mat-sys-outline); border-radius: 6px; background: var(--mat-sys-surface-container-lowest); }
    .num { width: 64px; }
    .wide { width: calc(100% - 120px); box-sizing: border-box; }
    .mono { font-family: var(--sq-font-mono); }
    .chips { margin-left: 100px; display: flex; flex-wrap: wrap; gap: 4px; font-size: 11px; align-items: center; color: var(--mat-sys-on-surface-variant); }
    .chips button { border: 0; background: var(--mat-sys-secondary-container); border-radius: 999px; padding: 2px 8px; cursor: pointer; font: 11px var(--sq-font-mono); }
    .chips .op { background: var(--mat-sys-surface-container-high); }
    ol { margin: 4px 0 4px 100px; padding-left: 18px; }
    li { padding: 2px 0; display: flex; gap: 8px; align-items: baseline; }
    .kind { font-size: 11px; background: var(--mat-sys-surface-container-high); border-radius: 4px; padding: 1px 6px; }
    .plus { margin-left: 100px; border: 1px dashed var(--mat-sys-outline); background: none; border-radius: 6px; padding: 4px 10px; cursor: pointer; }
    .plus.big { margin: 8px 0; padding: 10px 16px; }
    .add { margin-left: 100px; display: grid; gap: 6px; max-width: 520px; background: var(--mat-sys-surface-container-low); padding: 10px; border-radius: 8px; }
    .add label { display: grid; font-size: 12px; gap: 2px; }
    @media (max-width: 900px) {
      article { padding: 12px; }
      header { flex-wrap: wrap; }
      .name { width: auto; flex: 1; min-width: 0; }
      p { line-height: 1.5; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
      b { min-width: 0; flex-basis: 100%; font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; }
      small, .chips, ol, .plus, .add { margin-left: 0; }
      select, input { max-width: 100%; }
      .wide { width: 100%; }
      .chips { flex-wrap: nowrap; overflow-x: auto; padding: 4px 0; white-space: nowrap; }
      .chips button { flex: none; padding: 6px 10px; }
      li { flex-wrap: wrap; }
    }
  `,
})
export class ProtoAutomationA {
  readonly typeIri = input.required<string>();
  readonly typeName = input.required<string>();
  protected readonly edit = automationEditing(() => this.typeIri());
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
