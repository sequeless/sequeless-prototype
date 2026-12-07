/**
 * Contract under test (lib/relationship-picker/relationship-picker.ts): `SqRelationshipPicker`
 * (selector `sq-relationship-picker`) takes a `RelationshipPropertyResponse` and a `FormControl<unknown>` as
 * required signal inputs and renders them on `sq-field`: the chosen objects as chips, then a native
 * `input[type=search]` (`data-field="{{ property().name }}"`), then a `ul[role=listbox]` of the matches.
 * Typing is debounced 300ms before `lookup.search(property().targetTypeIri, term)`; the matches are labelled via
 * `pickLabel` from `../util/labels`, using the target type that `lookup.targetType` resolves once on init.
 *
 * Cardinality (via `isRepeatable` from `../util/validators`) decides the control shape. A single-valued
 * relationship's `control.value` is the bare target id string: `select()` overwrites it, and a non-required one can
 * be cleared. A repeatable relationship's `control.value` is a `string[]`: `select()` appends the id without a
 * duplicate, and each chip (`span.sq-chip[data-id]`) has a remove button. The control only ever holds bare id
 * string(s), never the `BusinessObjectResponse` itself.
 *
 * A chip's label is the chosen option's label (kept by `select()`), else `lookup.labelFor(targetTypeIri, id)` (asked
 * once per id; `null` marks the chip `data-missing`), else the raw id. `labelFor` is optional on the lookup.
 */
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import type {
  BusinessObjectResponse,
  RelationshipPropertyResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';
import { isRelationshipProperty } from '@sequeless/core-api';
import { PROJECT_TYPE_DETAIL } from '@sequeless/testing';
import { NEVER, type Observable, of } from 'rxjs';
import { RELATIONSHIP_LOOKUP, type RelationshipLookup } from './relationship-lookup';
import { SqRelationshipPicker } from './relationship-picker';

const detail: TypeDetailResponse = PROJECT_TYPE_DETAIL;
const findRelationship = (name: string): RelationshipPropertyResponse => {
  const property = detail.properties.find((p) => p.name === name);
  if (!property || !isRelationshipProperty(property)) {
    throw new Error(`fixture has no relationship property named "${name}"`);
  }
  return property;
};

// owner: relationship, cardinalityMax 1 (single-valued), targetTypeIri Person
// hasTask: relationship, cardinalityMax null (repeatable), targetTypeIri Task
const OWNER = findRelationship('owner');
const HAS_TASK = findRelationship('hasTask');

const PERSON_TYPE_DETAIL: TypeDetailResponse = {
  iri: OWNER.targetTypeIri,
  name: 'Person',
  label: 'Person',
  abstract: false,
  superTypes: [],
  group: null,
  hidden: false,
  properties: [
    {
      kind: 'attribute',
      iri: `${OWNER.targetTypeIri}#name`,
      name: 'name',
      label: 'Name',
      order: 1,
      group: null,
      hidden: false,
      facet: false,
      indexed: false,
      searchable: true,
      readOnly: false,
      cardinalityMin: 0,
      cardinalityMax: 1,
      datatype: 'STRING',
      derivation: null,
    },
  ],
  stateMachine: null,
};

// Task has no non-hidden STRING attribute property, so pickLabel always falls back to the id.
const TASK_TYPE_DETAIL: TypeDetailResponse = {
  iri: HAS_TASK.targetTypeIri,
  name: 'Task',
  label: 'Task',
  abstract: false,
  superTypes: [],
  group: null,
  hidden: false,
  properties: [
    {
      kind: 'attribute',
      iri: `${HAS_TASK.targetTypeIri}#priority`,
      name: 'priority',
      label: 'Priority',
      order: 1,
      group: null,
      hidden: false,
      facet: false,
      indexed: false,
      searchable: false,
      readOnly: false,
      cardinalityMin: 0,
      cardinalityMax: 1,
      datatype: 'INTEGER',
      derivation: null,
    },
  ],
  stateMachine: null,
};

function makePerson(id: string, name: string): BusinessObjectResponse {
  return {
    id,
    type: 'Person',
    typeIri: PERSON_TYPE_DETAIL.iri,
    version: 0,
    state: null,
    properties: { name },
    audit: {
      createdAt: '2026-09-28T10:15:30Z',
      createdBy: 'anonymous',
      updatedAt: '2026-09-28T10:15:30Z',
      updatedBy: 'anonymous',
    },
  };
}

function makeTask(id: string): BusinessObjectResponse {
  return {
    id,
    type: 'Task',
    typeIri: TASK_TYPE_DETAIL.iri,
    version: 0,
    state: null,
    properties: { priority: 1 },
    audit: {
      createdAt: '2026-09-28T10:15:30Z',
      createdBy: 'anonymous',
      updatedAt: '2026-09-28T10:15:30Z',
      updatedBy: 'anonymous',
    },
  };
}

const ALICE = makePerson('person-1', 'Alice');
const BOB = makePerson('person-2', 'Bob');
const TASK_A = makeTask('task-1');
const TASK_B = makeTask('task-2');

function inputEl(fixture: { nativeElement: HTMLElement }, name: string): HTMLInputElement {
  const el = fixture.nativeElement.querySelector<HTMLInputElement>(`input[data-field="${name}"]`);
  if (!el) {
    throw new Error(`no input found for data-field="${name}"`);
  }
  return el;
}

function typeInto(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

function chipEl(fixture: { nativeElement: HTMLElement }, id: string): HTMLElement | null {
  return fixture.nativeElement.querySelector<HTMLElement>(`span.sq-chip[data-id="${id}"]`);
}

function optionEl(fixture: { nativeElement: HTMLElement }, id: string): HTMLButtonElement | null {
  return fixture.nativeElement.querySelector<HTMLButtonElement>(`button[role="option"][data-option="${id}"]`);
}

describe('SqRelationshipPicker', () => {
  let searchFn: ReturnType<typeof vi.fn<(targetTypeIri: string, term: string) => Observable<readonly BusinessObjectResponse[]>>>;
  let targetTypeFn: ReturnType<typeof vi.fn<(targetTypeIri: string) => Observable<TypeDetailResponse>>>;
  let lookup: RelationshipLookup;

  function createFixture(property: RelationshipPropertyResponse, control: FormControl<unknown>) {
    TestBed.configureTestingModule({
      providers: [{ provide: RELATIONSHIP_LOOKUP, useValue: lookup }],
    });
    const fixture = TestBed.createComponent(SqRelationshipPicker);
    fixture.componentRef.setInput('property', property);
    fixture.componentRef.setInput('control', control);
    return fixture;
  }

  /** Types a term, lets the 300ms debounce pass and renders the matches. */
  async function searchFor(fixture: ReturnType<typeof createFixture>, propertyName: string, term: string) {
    typeInto(inputEl(fixture, propertyName), term);
    await vi.advanceTimersByTimeAsync(300);
    fixture.detectChanges();
  }

  beforeEach(() => {
    targetTypeFn = vi.fn<(targetTypeIri: string) => Observable<TypeDetailResponse>>((iri: string) =>
      of(iri === OWNER.targetTypeIri ? PERSON_TYPE_DETAIL : TASK_TYPE_DETAIL),
    );
    searchFn = vi.fn<(targetTypeIri: string, term: string) => Observable<readonly BusinessObjectResponse[]>>((iri: string) =>
      of(iri === OWNER.targetTypeIri ? [ALICE, BOB] : [TASK_A, TASK_B]),
    );
    lookup = { targetType: targetTypeFn, search: searchFn };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads the target type once on init to resolve labels', async () => {
    const fixture = createFixture(OWNER, new FormControl<unknown>(null));
    await fixture.whenStable();

    expect(targetTypeFn).toHaveBeenCalledTimes(1);
    expect(targetTypeFn).toHaveBeenCalledWith(OWNER.targetTypeIri);
  });

  describe('search debouncing', () => {
    it('does not call search before 300ms have elapsed', async () => {
      const fixture = createFixture(OWNER, new FormControl<unknown>(null));
      await fixture.whenStable();
      vi.useFakeTimers();

      typeInto(inputEl(fixture, 'owner'), 'ap');
      vi.advanceTimersByTime(200);

      expect(searchFn).not.toHaveBeenCalled();
    });

    it('calls search exactly once with the settled term after rapid typing within the debounce window', async () => {
      const fixture = createFixture(OWNER, new FormControl<unknown>(null));
      await fixture.whenStable();
      vi.useFakeTimers();

      const input = inputEl(fixture, 'owner');
      typeInto(input, 'ap');
      vi.advanceTimersByTime(200);
      typeInto(input, 'apo');
      vi.advanceTimersByTime(200);
      expect(searchFn).not.toHaveBeenCalled();

      vi.advanceTimersByTime(100);

      expect(searchFn).toHaveBeenCalledTimes(1);
      expect(searchFn).toHaveBeenCalledWith(OWNER.targetTypeIri, 'apo');
    });

    it('renders the matches as options labelled via pickLabel once search resolves', async () => {
      const fixture = createFixture(OWNER, new FormControl<unknown>(null));
      await fixture.whenStable();
      vi.useFakeTimers();

      await searchFor(fixture, 'owner', 'a');

      expect(optionEl(fixture, 'person-1')?.textContent?.trim()).toBe('Alice');
      expect(optionEl(fixture, 'person-2')?.textContent?.trim()).toBe('Bob');
    });

    it('options are direct children of the listbox, each inside its own presentational li', async () => {
      const fixture = createFixture(OWNER, new FormControl<unknown>(null));
      await fixture.whenStable();
      vi.useFakeTimers();

      await searchFor(fixture, 'owner', 'a');

      const host: HTMLElement = fixture.nativeElement;
      const listbox = host.querySelector<HTMLElement>('ul[role="listbox"]');
      expect(listbox).not.toBeNull();
      expect(listbox!.querySelectorAll(':scope > li[role="presentation"] > button[role="option"][data-option]')).toHaveLength(2);
    });

    it('choosing an option drops a search still waiting on the debounce', async () => {
      const control = new FormControl<unknown>(null);
      const fixture = createFixture(OWNER, control);
      await fixture.whenStable();
      vi.useFakeTimers();

      typeInto(inputEl(fixture, 'owner'), 'a');
      fixture.componentInstance.select(BOB);
      await vi.advanceTimersByTimeAsync(300);

      expect(searchFn).not.toHaveBeenCalled();
      expect(control.value).toBe('person-2');
    });
  });

  describe('single-valued relationship (owner)', () => {
    it('select() sets the control value to the bare target id string, not the object', async () => {
      const control = new FormControl<unknown>(null);
      const fixture = createFixture(OWNER, control);
      await fixture.whenStable();

      fixture.componentInstance.select(ALICE);
      await fixture.whenStable();

      expect(control.value).toBe('person-1');
      expect(typeof control.value).toBe('string');
    });

    it('select() overwrites a previous single-valued selection with the new id', async () => {
      const control = new FormControl<unknown>(null);
      const fixture = createFixture(OWNER, control);
      await fixture.whenStable();

      fixture.componentInstance.select(ALICE);
      await fixture.whenStable();
      fixture.componentInstance.select(BOB);
      await fixture.whenStable();

      expect(control.value).toBe('person-2');
    });

    it('shows the label of a single id set before any interaction', async () => {
      const labelFor = vi.fn<(targetTypeIri: string, id: string) => Observable<string | null>>(() => of('Alice'));
      lookup = { ...lookup, labelFor };
      const fixture = createFixture(OWNER, new FormControl<unknown>('person-1'));
      await fixture.whenStable();
      fixture.detectChanges();

      expect(labelFor).toHaveBeenCalledWith(OWNER.targetTypeIri, 'person-1');
      expect(chipEl(fixture, 'person-1')?.textContent).toContain('Alice');
      expect(chipEl(fixture, 'person-1')?.hasAttribute('data-missing')).toBe(false);
    });

    it('clicking a match sets control.value to the chosen id', async () => {
      const control = new FormControl<unknown>(null);
      const fixture = createFixture(OWNER, control);
      await fixture.whenStable();
      vi.useFakeTimers();

      await searchFor(fixture, 'owner', 'a');
      optionEl(fixture, 'person-1')!.click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();

      expect(control.value).toBe('person-1');
    });

    it('clear() empties a non-required single value and marks it dirty', async () => {
      const control = new FormControl<unknown>('person-1');
      const fixture = createFixture(OWNER, control);
      await fixture.whenStable();
      fixture.detectChanges();

      const clearButton = chipEl(fixture, 'person-1')?.querySelector<HTMLButtonElement>('[data-action="clear"]');
      expect(clearButton).not.toBeNull();

      clearButton!.click();
      fixture.detectChanges();

      expect(control.value).toBeNull();
      expect(control.dirty).toBe(true);
      expect(chipEl(fixture, 'person-1')).toBeNull();
    });

    it('a required single value has no clear button', async () => {
      const required: RelationshipPropertyResponse = { ...OWNER, cardinalityMin: 1 };
      const control = new FormControl<unknown>('person-1');
      const fixture = createFixture(required, control);
      await fixture.whenStable();
      fixture.detectChanges();

      expect(chipEl(fixture, 'person-1')).not.toBeNull();
      expect(chipEl(fixture, 'person-1')?.querySelector('[data-action="clear"]')).toBeNull();

      expect(control.value).toBe('person-1');
    });
  });

  describe('selection', () => {
    it('repeatable: choosing two matches yields an array of both ids', async () => {
      const control = new FormControl<unknown>([]);
      const fixture = createFixture(HAS_TASK, control);
      await fixture.whenStable();
      vi.useFakeTimers();

      await searchFor(fixture, 'hasTask', 'x');
      optionEl(fixture, 'task-1')!.click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();

      await searchFor(fixture, 'hasTask', 'x');
      optionEl(fixture, 'task-2')!.click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();

      expect(control.value).toEqual(['task-1', 'task-2']);
    });

    it('each chip has a remove button; clicking it removes that id from control.value', async () => {
      const control = new FormControl<unknown>(['task-1', 'task-2']);
      const fixture = createFixture(HAS_TASK, control);
      await fixture.whenStable();
      fixture.detectChanges();

      const chip1 = chipEl(fixture, 'task-1');
      expect(chip1).not.toBeNull();

      const removeBtn = chip1!.querySelector<HTMLButtonElement>('[data-action="remove-chip"]');
      expect(removeBtn).not.toBeNull();
      expect(removeBtn!.getAttribute('aria-label')).toBe('Remove task-1');

      removeBtn!.click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(control.value).toEqual(['task-2']);
    });
  });

  describe('repeatable relationship (hasTask)', () => {
    it('select() appends the id to the control array value', async () => {
      const control = new FormControl<unknown>([]);
      const fixture = createFixture(HAS_TASK, control);
      await fixture.whenStable();

      fixture.componentInstance.select(TASK_A);
      await fixture.whenStable();
      fixture.componentInstance.select(TASK_B);
      await fixture.whenStable();

      expect(control.value).toEqual(['task-1', 'task-2']);
    });

    it('select() does not duplicate an id already present in the array', async () => {
      const control = new FormControl<unknown>(['task-1']);
      const fixture = createFixture(HAS_TASK, control);
      await fixture.whenStable();

      fixture.componentInstance.select(TASK_A);
      await fixture.whenStable();

      expect(control.value).toEqual(['task-1']);
    });

    it('renders a span.sq-chip per selected id, labelled with the raw id since Task has no STRING property', async () => {
      const control = new FormControl<unknown>(['task-1', 'task-2']);
      const fixture = createFixture(HAS_TASK, control);
      await fixture.whenStable();

      expect(chipEl(fixture, 'task-1')?.textContent).toContain('task-1');
      expect(chipEl(fixture, 'task-2')?.textContent).toContain('task-2');
    });

    it('remove(id) removes just that id from the control array value', async () => {
      const control = new FormControl<unknown>(['task-1', 'task-2']);
      const fixture = createFixture(HAS_TASK, control);
      await fixture.whenStable();

      fixture.componentInstance.remove('task-1');
      await fixture.whenStable();

      expect(control.value).toEqual(['task-2']);
    });

    it('remove(id) triggers no further lookup calls and leaves the other chip label intact', async () => {
      const control = new FormControl<unknown>(['task-1', 'task-2']);
      const fixture = createFixture(HAS_TASK, control);
      await fixture.whenStable();
      searchFn.mockClear();

      fixture.componentInstance.remove('task-1');
      await fixture.whenStable();

      expect(searchFn).not.toHaveBeenCalled();
      expect(chipEl(fixture, 'task-1')).toBeNull();
      expect(chipEl(fixture, 'task-2')?.textContent).toContain('task-2');
    });
  });

  describe('labels from lookup.labelFor', () => {
    /** A labelFor that answers from a table by id; an id not in the table is not found (null). */
    function labelForTable(table: Record<string, string>) {
      return vi.fn<(targetTypeIri: string, id: string) => Observable<string | null>>((_iri: string, id: string) =>
        of(table[id] ?? null),
      );
    }

    it('shows the labels of a repeatable value set before any interaction', async () => {
      lookup = { ...lookup, labelFor: labelForTable({ 'task-1': 'First task', 'task-2': 'Second task' }) };
      const fixture = createFixture(HAS_TASK, new FormControl<unknown>(['task-1', 'task-2']));
      await fixture.whenStable();
      fixture.detectChanges();

      expect(chipEl(fixture, 'task-1')?.textContent).toContain('First task');
      expect(chipEl(fixture, 'task-2')?.textContent).toContain('Second task');
    });

    it('asks labelFor once per id', async () => {
      const labelFor = labelForTable({ 'task-1': 'First task', 'task-2': 'Second task' });
      lookup = { ...lookup, labelFor };
      const fixture = createFixture(HAS_TASK, new FormControl<unknown>(['task-1', 'task-2']));
      await fixture.whenStable();
      fixture.detectChanges();
      fixture.detectChanges();

      expect(labelFor).toHaveBeenCalledTimes(2);
      expect(labelFor).toHaveBeenCalledWith(HAS_TASK.targetTypeIri, 'task-1');
      expect(labelFor).toHaveBeenCalledWith(HAS_TASK.targetTypeIri, 'task-2');
    });

    it('asks labelFor once per id, also for an id not found or still pending', async () => {
      // task-1 has a label, task-2 is not found (null), task-3 is still pending (never answers).
      const labelFor = vi.fn<(targetTypeIri: string, id: string) => Observable<string | null>>((_iri: string, id: string) => {
        if (id === 'task-3') {
          return NEVER;
        }
        return of(id === 'task-1' ? 'First task' : null);
      });
      lookup = { ...lookup, labelFor };
      const control = new FormControl<unknown>(['task-1', 'task-2']);
      const fixture = createFixture(HAS_TASK, control);
      await fixture.whenStable();
      fixture.detectChanges();

      control.setValue(['task-1', 'task-2', 'task-3']);
      fixture.detectChanges();
      control.setValue(['task-1', 'task-2', 'task-3']);
      fixture.detectChanges();

      expect(labelFor).toHaveBeenCalledTimes(3);
      expect(labelFor.mock.calls.map(([, id]) => id).sort()).toEqual(['task-1', 'task-2', 'task-3']);
    });

    it('does not ask labelFor for an id chosen from the options', async () => {
      const labelFor = labelForTable({});
      lookup = { ...lookup, labelFor };
      const control = new FormControl<unknown>(null);
      const fixture = createFixture(OWNER, control);
      await fixture.whenStable();
      vi.useFakeTimers();

      await searchFor(fixture, 'owner', 'a');
      optionEl(fixture, 'person-1')!.click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();

      expect(labelFor).not.toHaveBeenCalled();
      expect(chipEl(fixture, 'person-1')?.textContent).toContain('Alice');
    });

    it('falls back to the id and marks data-missing when labelFor emits null', async () => {
      lookup = { ...lookup, labelFor: labelForTable({}) };
      const fixture = createFixture(HAS_TASK, new FormControl<unknown>(['task-1']));
      await fixture.whenStable();
      fixture.detectChanges();

      expect(chipEl(fixture, 'task-1')?.textContent).toContain('task-1');
      expect(chipEl(fixture, 'task-1')?.hasAttribute('data-missing')).toBe(true);
    });

    it('marks an id that is not found and leaves the found one unmarked', async () => {
      lookup = { ...lookup, labelFor: labelForTable({ 'task-1': 'First task' }) };
      const fixture = createFixture(HAS_TASK, new FormControl<unknown>(['task-1', 'task-2']));
      await fixture.whenStable();
      fixture.detectChanges();

      expect(chipEl(fixture, 'task-1')?.textContent).toContain('First task');
      expect(chipEl(fixture, 'task-1')?.hasAttribute('data-missing')).toBe(false);
      expect(chipEl(fixture, 'task-2')?.textContent).toContain('task-2');
      expect(chipEl(fixture, 'task-2')?.hasAttribute('data-missing')).toBe(true);
    });

    it('works when the lookup has no labelFor: the chip shows the id', async () => {
      const fixture = createFixture(HAS_TASK, new FormControl<unknown>(['task-1']));
      await fixture.whenStable();
      fixture.detectChanges();

      expect(chipEl(fixture, 'task-1')?.textContent).toContain('task-1');
      expect(chipEl(fixture, 'task-1')?.hasAttribute('data-missing')).toBe(false);
    });
  });

  describe('without a RELATIONSHIP_LOOKUP', () => {
    it('renders the chips and cannot search', async () => {
      vi.useFakeTimers();
      TestBed.configureTestingModule({});
      const fixture = TestBed.createComponent(SqRelationshipPicker);
      fixture.componentRef.setInput('property', HAS_TASK);
      fixture.componentRef.setInput('control', new FormControl<unknown>(['task-1']));
      fixture.detectChanges();

      expect(chipEl(fixture, 'task-1')?.textContent).toContain('task-1');

      await searchFor(fixture, 'hasTask', 'x');

      expect(searchFn).not.toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('ul[role="listbox"]')).toBeNull();
    });
  });

  describe('label rule and disabled state', () => {
    it('clicking the field label focuses the search box and removes no chip', async () => {
      const control = new FormControl<unknown>(['task-1', 'task-2']);
      const fixture = createFixture(HAS_TASK, control);
      await fixture.whenStable();
      fixture.detectChanges();

      const host: HTMLElement = fixture.nativeElement;
      const label = host.querySelector<HTMLLabelElement>('label.sq-field-label');
      const input = inputEl(fixture, 'hasTask');
      expect(label).not.toBeNull();
      expect(label!.querySelector('button')).toBeNull();
      expect(label!.htmlFor).toBe(input.id);

      // jsdom does not move focus on a label click, but it does send the click on to the labelled control.
      const onInputClick = vi.fn();
      input.addEventListener('click', onInputClick);
      label!.click();
      fixture.detectChanges();

      expect(onInputClick).toHaveBeenCalledTimes(1);
      expect(host.querySelectorAll('span.sq-chip')).toHaveLength(2);
      expect(control.value).toEqual(['task-1', 'task-2']);
    });

    it('the search box and chips are disabled when the control is disabled', async () => {
      const control = new FormControl<unknown>(['task-1']);
      control.disable();
      const fixture = createFixture(HAS_TASK, control);
      await fixture.whenStable();
      fixture.detectChanges();

      expect(inputEl(fixture, 'hasTask').disabled).toBe(true);
      expect(chipEl(fixture, 'task-1')?.querySelector<HTMLButtonElement>('[data-action="remove-chip"]')?.disabled).toBe(true);
    });

    it('the search box and chips follow disable() and enable() after the first render', async () => {
      const control = new FormControl<unknown>(['task-1']);
      const fixture = createFixture(HAS_TASK, control);
      await fixture.whenStable();
      fixture.detectChanges();

      const input = inputEl(fixture, 'hasTask');
      const removeButton = () => chipEl(fixture, 'task-1')!.querySelector<HTMLButtonElement>('[data-action="remove-chip"]')!;
      expect(input.disabled).toBe(false);
      expect(removeButton().disabled).toBe(false);

      control.disable();
      fixture.detectChanges();
      expect(input.disabled).toBe(true);
      expect(removeButton().disabled).toBe(true);

      control.enable();
      fixture.detectChanges();
      expect(input.disabled).toBe(false);
      expect(removeButton().disabled).toBe(false);
    });
  });
});
