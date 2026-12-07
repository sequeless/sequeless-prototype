import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';

import { SqDialog, openConfirm } from '../components/dialog';
import { SqField } from '../components/field';
import { SqDurationField } from '../duration-field/duration-field';
import { SqDynamicField } from '../dynamic-field/dynamic-field';
import { SqProblemBanner } from '../problem-banner/problem-banner';
import { RELATIONSHIP_LOOKUP } from '../relationship-picker/relationship-lookup';
import { SqRelationshipPicker } from '../relationship-picker/relationship-picker';
import { controlFor } from '../util/validators';
import { DS_DEMO_STYLES } from './ds-demo-styles';
import {
  SAMPLE_ERRORS,
  SAMPLE_PERSON_IDS,
  SAMPLE_PROPERTIES,
  SAMPLE_RELATIONSHIP_LOOKUP,
  SAMPLE_WARNINGS,
} from './ds-sample-data';

@Component({
  selector: 'sq-ds-forms',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    ReactiveFormsModule,
    SqDialog,
    SqDurationField,
    SqDynamicField,
    SqField,
    SqProblemBanner,
    SqRelationshipPicker,
  ],
  // The pickers look up people in memory: the sample lookup is the only one this page provides.
  providers: [{ provide: RELATIONSHIP_LOOKUP, useValue: SAMPLE_RELATIONSHIP_LOOKUP }],
  template: `
    <section class="ds-section">
      <h2 class="sq-h2">Forms and dialogs</h2>
      <p class="lede">The parts of a form, live. Every field, picker and dialog in the app is one of these.</p>

      <article class="demo">
        <header>
          <h3>Form field</h3>
          <code>&lt;sq-field label note hint error required [group] [control]&gt;</code> <code>label.sq-field</code>
          <p>
            Every field on every form: the label, a <b>*</b> when a value is required, the control, the error in words, then a
            hint. The label is tied to the control by id, and the control carries <code>aria-invalid</code> and
            <code>aria-describedby</code>.
          </p>
        </header>
        <div class="stage grid">
          <sq-field label="Title" hint="Empty: the hint says what goes here.">
            <input placeholder="A few words" />
          </sq-field>
          <sq-field label="Title" [required]="true"><input value="Draft invoice template" /></sq-field>
          <sq-field label="Title" [required]="true" error="A value is required."><input /></sq-field>
          <sq-field label="Title" hint="Disabled: read only, or worked out by the server.">
            <input value="Draft invoice template" disabled />
          </sq-field>
        </div>
        <p class="also">The same four states for each kind of control:</p>
        <div class="stage grid">
          <sq-field label="Status" note="(select)">
            <select><option value="">Choose…</option><option>Open</option><option>Done</option></select>
          </sq-field>
          <sq-field label="Status"><select><option>Open</option><option selected>Done</option></select></sq-field>
          <sq-field label="Status" error="A value is required."><select><option value="">Choose…</option></select></sq-field>
          <sq-field label="Status"><select disabled><option>Done</option></select></sq-field>

          <sq-field label="Due date" note="(date)"><input type="date" /></sq-field>
          <sq-field label="Due date"><input type="date" value="2026-12-18" /></sq-field>
          <sq-field label="Due date" error="A value is required."><input type="date" /></sq-field>
          <sq-field label="Due date"><input type="date" value="2026-12-18" disabled /></sq-field>

          <sq-field label="Starts" note="(date and time)" [group]="true">
            <span class="sq-field-row"><input type="date" aria-label="Starts, date" /><input type="time" step="1" aria-label="Starts, time" /></span>
          </sq-field>
          <sq-field label="Starts" [group]="true">
            <span class="sq-field-row">
              <input type="date" value="2026-12-18" aria-label="Starts, date" />
              <input type="time" step="1" value="09:30:00" aria-label="Starts, time" />
            </span>
          </sq-field>
          <sq-field label="Starts" [group]="true" error="A value is required.">
            <span class="sq-field-row"><input type="date" aria-label="Starts, date" /><input type="time" step="1" aria-label="Starts, time" /></span>
          </sq-field>
          <sq-field label="Starts" [group]="true">
            <span class="sq-field-row">
              <input type="date" value="2026-12-18" disabled aria-label="Starts, date" />
              <input type="time" step="1" value="09:30:00" disabled aria-label="Starts, time" />
            </span>
          </sq-field>

          <sq-field label="Priority" note="(number)"><input type="number" inputmode="numeric" /></sq-field>
          <sq-field label="Priority"><input type="number" value="3" /></sq-field>
          <sq-field label="Priority" error="Enter a whole number."><input type="number" value="2.5" /></sq-field>
          <sq-field label="Priority"><input type="number" value="3" disabled /></sq-field>

          <sq-field label="Notes" note="(long text)"><textarea rows="2"></textarea></sq-field>
          <sq-field label="Notes"><textarea rows="2">Ask the owner before closing.</textarea></sq-field>
          <sq-field label="Notes" error="A value is required."><textarea rows="2"></textarea></sq-field>
          <sq-field label="Notes"><textarea rows="2" disabled>Read only.</textarea></sq-field>
          <sq-field label="Allowed only if" note="(JEXL)" hint="Code is set in the mono face.">
            <textarea rows="2">self.openTaskCount == 0</textarea>
          </sq-field>
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Duration</h3>
          <code>&lt;sq-duration-field&gt;</code> <code>.sq-duration</code>
          <p>Days, hours, minutes and seconds as four number boxes under one label. The value is an ISO 8601 duration.</p>
        </header>
        <div class="stage grid">
          <sq-field label="Remind after" [group]="true" hint="Empty."><sq-duration-field [value]="null" /></sq-field>
          <sq-field label="Remind after" [group]="true" hint="Filled: P2DT4H."><sq-duration-field value="P2DT4H" /></sq-field>
          <sq-field label="Remind after" [group]="true" error="A value is required."><sq-duration-field [value]="null" /></sq-field>
          <sq-field label="Remind after" [group]="true" hint="Disabled."><sq-duration-field [formControl]="offDuration" /></sq-field>
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Checkbox and choice</h3>
          <code>label.sq-check</code> <code>.sq-check.boxed</code>
          <p>
            A yes or no value is a checkbox with its words, never a switch. Boxed when the choices are the main thing on the
            panel.
          </p>
        </header>
        <div class="stage grid">
          <div>
            <label class="sq-check"><input type="checkbox" /><span><b>Billable</b></span></label>
            <label class="sq-check"><input type="checkbox" checked /><span><b>Billable</b></span></label>
            <label class="sq-check"><input type="checkbox" checked disabled /><span><b>Billable</b> Disabled.</span></label>
            <label class="sq-check"><input type="checkbox" checked /><span><b>Facet</b> Offered as a quick filter with counts beside the list.</span></label>
          </div>
          <div>
            <label class="sq-check boxed on"><input type="radio" name="sq-ds-kind" checked /><span><b>When a person does it</b> A button on the object.</span></label>
            <label class="sq-check boxed"><input type="radio" name="sq-ds-kind" /><span><b>When a timer runs out</b> By itself, after a time in the state.</span></label>
          </div>
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Relationship picker</h3>
          <code>&lt;sq-relationship-picker [property] [control]&gt;</code> <code>.sq-chip &gt; button</code>
          <p>
            A field whose value is another object. What is chosen shows as chips; typing searches, and the matches list under the
            box. A single value that is required can only be replaced by choosing another.
          </p>
        </header>
        <div class="stage grid">
          <sq-relationship-picker [property]="properties.assignedTo" [control]="assignedTo" />
          <sq-relationship-picker [property]="properties.watchers" [control]="watchers" />
          <sq-relationship-picker [property]="properties.owner" [control]="owner" />
          <sq-relationship-picker [property]="properties.assignedTo" [control]="cleared" />
          <sq-relationship-picker [property]="properties.assignedTo" [control]="locked" />
        </div>
        <p class="also">
          Empty, several values, a required value left empty, one value that can be cleared, and a disabled field.
        </p>
      </article>

      <article class="demo">
        <header>
          <h3>List of values</h3>
          <code>&lt;sq-dynamic-field&gt;</code> <code>.sq-multi &gt; .item</code>
          <p>
            A field that holds several values. The label appears once with a count, a row per value with its remove button,
            then Add.
          </p>
        </header>
        <div class="stage grid">
          <sq-dynamic-field [property]="properties.tags" [control]="emptyTags" />
          <sq-dynamic-field [property]="properties.tags" [control]="filledTags" />
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Form, groups and the actions bar</h3>
          <code>.sq-form</code> <code>fieldset.sq-form-group</code> <code>.sq-form-actions</code>
          <p>
            Fields one under the other, no wider than 720px. A named group is a fieldset under a hairline. The form ends with its
            buttons: the primary one first, then the way out, and anything destructive last.
          </p>
        </header>
        <div class="stage">
          <form class="sq-card" (submit)="$event.preventDefault()">
            <div class="sq-form">
              <sq-field label="Title" [required]="true"><input value="Draft invoice template" /></sq-field>
              <fieldset class="sq-form-group">
                <legend>Planning</legend>
                <sq-field label="Due date"><input type="date" value="2026-12-18" /></sq-field>
                <label class="sq-check"><input type="checkbox" checked /><span><b>Billable</b></span></label>
              </fieldset>
              <div class="sq-form-actions">
                <button type="button" class="sq-btn primary">Save</button>
                <button type="button" class="sq-btn">Cancel</button>
                <button type="button" class="sq-btn danger">Delete</button>
              </div>
            </div>
          </form>
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Validation summary</h3>
          <code>&lt;sq-problem-banner [problems]&gt;</code>
          <p>
            Everything the server said was wrong, in one box above the form. Each field it names also shows its own error. The box
            takes the colour of the worst thing in it.
          </p>
        </header>
        <div class="stage grid">
          <sq-problem-banner [problems]="errors" />
          <sq-problem-banner [problems]="warnings" />
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Dialog and sheet</h3>
          <code>&lt;sq-dialog title [closable] (dismiss)&gt;</code> <code>sqDialogActions</code> <code>openConfirm(dialog, data)</code>
          <p>
            One frame for every dialog: title, content, buttons at the foot with the primary one first. On a phone it is a full
            sheet with a Back bar. A question with a yes or no answer is <code>openConfirm</code>, never the browser's own box.
          </p>
        </header>
        <div class="stage grid">
          <div class="sq-card flush frame">
            <sq-dialog title="Add attribute">
              <div class="sq-form">
                <sq-field label="Name" [required]="true" hint="The name in the API and in Turtle."><input value="dueDate" /></sq-field>
                <sq-field label="Datatype"><select><option>DATE</option></select></sq-field>
              </div>
              <ng-container sqDialogActions>
                <button type="button" class="sq-btn primary">Add</button>
                <button type="button" class="sq-btn">Cancel</button>
              </ng-container>
            </sq-dialog>
          </div>
          <div>
            <button type="button" class="sq-btn" (click)="askConfirm()">Open a confirm dialog</button>
            <button type="button" class="sq-btn danger" (click)="askConfirm(true)">Open a destructive one</button>
            <p class="sq-hint">{{ answer() }}</p>
          </div>
        </div>
      </article>

      <article class="demo">
        <header>
          <h3>Loading, empty and error</h3>
          <code>p.sq-hint</code> <code>.sq-empty</code> <code>.sq-error</code>
          <p>
            While a page loads it says so in a line of secondary text. Nothing to show is an empty state that says what would put
            something there. One line that failed beside a control is <code>.sq-error</code>.
          </p>
        </header>
        <div class="stage grid">
          <p class="sq-hint">Loading…</p>
          <p class="sq-empty"><strong>No types yet.</strong>Types are defined in the ontology; once one exists its objects are listed here.</p>
          <p class="sq-error" role="alert">Close is not available: 2 tasks are still open.</p>
        </div>
      </article>
    </section>
  `,
  styles: [
    DS_DEMO_STYLES,
    `
    .frame { overflow: hidden; }
    .frame sq-dialog { height: auto; }
    .stage .sq-hint { margin-top: var(--sq-space-2); }
    `,
  ],
})
export class DsForms {
  private readonly dialog = inject(MatDialog);

  protected readonly properties = SAMPLE_PROPERTIES;
  protected readonly errors = SAMPLE_ERRORS;
  protected readonly warnings = SAMPLE_WARNINGS;
  protected readonly answer = signal('Nothing asked yet.');

  protected readonly offDuration = new FormControl<string | null>({ value: 'PT30M', disabled: true });

  protected readonly assignedTo = new FormControl<unknown>(null);
  protected readonly watchers = new FormControl<unknown>([SAMPLE_PERSON_IDS.grace, SAMPLE_PERSON_IDS.alan]);
  protected readonly owner = new FormControl<unknown>(null, Validators.required);
  protected readonly cleared = new FormControl<unknown>(SAMPLE_PERSON_IDS.ada);
  protected readonly locked = new FormControl<unknown>({ value: SAMPLE_PERSON_IDS.alice, disabled: true });

  protected readonly emptyTags = controlFor(SAMPLE_PROPERTIES.tags);
  protected readonly filledTags = controlFor(SAMPLE_PROPERTIES.tags, ['billing', 'template']);

  constructor() {
    // A required picker that was left empty shows its error, as it does after a visit to the field.
    this.owner.markAsTouched();
  }

  protected askConfirm(danger = false): void {
    openConfirm(this.dialog, {
      title: danger ? 'Delete this Task?' : 'Import the changes?',
      message: danger
        ? 'It is removed for good, along with its links to other objects. This cannot be undone.'
        : 'Three statements are added and one is removed on the server.',
      confirm: danger ? 'Delete this Task' : 'Import',
      danger,
    }).subscribe((yes) => this.answer.set(yes ? 'Answered: go ahead.' : 'Answered: cancel.'));
  }
}
