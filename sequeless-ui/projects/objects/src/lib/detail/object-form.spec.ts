/**
 * Contract under test (lib/detail/object-form.ts, [OBJ-FORM]): pure helpers plus a host
 * component built on top of `controlFor`/`toWireValue` from `@sequeless/ui-kit`.
 *
 * `editableProperties(type)` keeps only properties that are visible (`!hidden`), not `readOnly`,
 * and not derived (`derivation === null`). On `PROJECT_TYPE_DETAIL` that is `title`, `hasTask`,
 * `status`, `owner`, `description`, in their original order; `createdAt` is dropped for being
 * hidden, `openTaskCount`/`totalEstimatedHours` for being readOnly-and-derived.
 *
 * `groupProperties(type)` only drops `hidden` properties. Readonly and derived properties stay.
 * The rest are bucketed by `group`: the `null` bucket comes first, then one bucket per named group.
 * Each group sits in the order its first member appears among the type's properties, which are
 * already sorted by displayOrder. Properties within a bucket keep that same relative order.
 *
 * `buildObjectForm(type, initial?)` builds a `FormGroup` with one control per visible property
 * (via `controlFor`), seeded from `initial` when given; non-editable (readOnly) controls come
 * back disabled. `formToProperties(type, form)` is the inverse projection restricted to
 * `editableProperties`, running each control's raw value through `toWireValue`.
 *
 * `SqObjectForm` (selector `sq-object-form`) takes `type` and `form` as required signal inputs.
 * It renders the ungrouped properties as a flat list of `sq-dynamic-field`.
 * Then one open `fieldset.sq-form-group[data-group]` per named group, with a `legend` and its fields.
 * No group is collapsed: every field is visible in the form.
 */
import { TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import type { TypeDetailResponse } from '@sequeless/core-api';
import { provideUiKit } from '@sequeless/ui-kit';
import { PROJECT_TYPE_DETAIL } from '@sequeless/testing';

import {
  buildObjectForm,
  editableProperties,
  formToProperties,
  groupProperties,
  SqObjectForm,
} from './object-form';

const TYPE: TypeDetailResponse = PROJECT_TYPE_DETAIL;

describe('editableProperties', () => {
  it('returns visible, non-readOnly, non-derived properties in their original order', () => {
    const names = editableProperties(TYPE).map((p) => p.name);
    expect(names).toEqual(['title', 'hasTask', 'status', 'owner', 'description']);
  });

  it('excludes hidden properties', () => {
    expect(editableProperties(TYPE).some((p) => p.name === 'createdAt')).toBe(false);
  });

  it('excludes readOnly derived properties', () => {
    const names = editableProperties(TYPE).map((p) => p.name);
    expect(names).not.toContain('openTaskCount');
    expect(names).not.toContain('totalEstimatedHours');
  });
});

describe('groupProperties', () => {
  it('puts the ungrouped bucket first', () => {
    const groups = groupProperties(TYPE);
    expect(groups[0]!.group).toBeNull();
  });

  it('lists ungrouped properties, including readOnly/derived ones, before any named group', () => {
    const groups = groupProperties(TYPE);
    const ungrouped = groups[0]!.properties.map((p) => p.name);
    expect(ungrouped).toEqual(['hasTask', 'status', 'openTaskCount', 'totalEstimatedHours', 'owner']);
  });

  it('buckets named groups after the ungrouped bucket, preserving property order within', () => {
    const groups = groupProperties(TYPE);
    const general = groups.find((g) => g.group === 'General');
    expect(general?.properties.map((p) => p.name)).toEqual(['title', 'description']);
  });

  it('excludes hidden properties from every bucket', () => {
    const groups = groupProperties(TYPE);
    const allNames = groups.flatMap((g) => g.properties.map((p) => p.name));
    expect(allNames).not.toContain('createdAt');
  });
});

describe('buildObjectForm', () => {
  it('has one control per visible property', () => {
    const form = buildObjectForm(TYPE);
    const visibleNames = TYPE.properties.filter((p) => !p.hidden).map((p) => p.name);
    expect(Object.keys(form.controls).sort()).toEqual([...visibleNames].sort());
  });

  it('omits a control for hidden properties', () => {
    const form = buildObjectForm(TYPE);
    expect(form.contains('createdAt')).toBe(false);
  });

  it('disables non-editable (readOnly) controls', () => {
    const form = buildObjectForm(TYPE);
    expect(form.get('openTaskCount')!.disabled).toBe(true);
    expect(form.get('totalEstimatedHours')!.disabled).toBe(true);
  });

  it('leaves editable controls enabled', () => {
    const form = buildObjectForm(TYPE);
    expect(form.get('title')!.enabled).toBe(true);
    expect(form.get('status')!.enabled).toBe(true);
  });

  it('seeds controls from the initial values when given', () => {
    const form = buildObjectForm(TYPE, { status: 'active' });
    expect(form.get('status')!.value).toBe('active');
    expect(form.get('status')!.value).toBe('active');
  });

  it('seeds an unspecified property to its controlFor default', () => {
    const form = buildObjectForm(TYPE, { status: 'active' });
    expect(form.get('owner')!.value).toBeNull();
  });
});

describe('formToProperties', () => {
  it('returns only editable properties, each run through toWireValue', () => {
    const form = buildObjectForm(TYPE, { status: 'active', owner: 'person-1' });
    const result = formToProperties(TYPE, form);
    expect(result).toEqual({
      title: [],
      hasTask: [],
      status: 'active',
      owner: 'person-1',
      description: [],
    });
  });

  it('excludes readOnly/derived properties even though their controls exist on the form', () => {
    const form = buildObjectForm(TYPE);
    const result = formToProperties(TYPE, form);
    expect(result).not.toHaveProperty('openTaskCount');
    expect(result).not.toHaveProperty('totalEstimatedHours');
  });

  it('excludes hidden properties', () => {
    const form = buildObjectForm(TYPE);
    const result = formToProperties(TYPE, form);
    expect(result).not.toHaveProperty('createdAt');
  });

  it('coerces an empty-string control value to null via toWireValue', () => {
    const form = buildObjectForm(TYPE, { status: '' });
    const result = formToProperties(TYPE, form);
    expect(result['status']).toBeNull();
  });
});

describe('SqObjectForm', () => {
  function createFixture(type: TypeDetailResponse, form: FormGroup) {
    TestBed.configureTestingModule({ providers: [provideUiKit(), provideNoopAnimations()] });
    const fixture = TestBed.createComponent(SqObjectForm);
    fixture.componentRef.setInput('type', type);
    fixture.componentRef.setInput('form', form);
    return fixture;
  }

  it('renders one sq-dynamic-field per visible property', async () => {
    const form = buildObjectForm(TYPE);
    const fixture = createFixture(TYPE, form);
    await fixture.whenStable();

    const fields = fixture.nativeElement.querySelectorAll('sq-dynamic-field');
    const visibleCount = TYPE.properties.filter((p) => !p.hidden).length;
    expect(fields.length).toBe(visibleCount);
  });

  it('renders one fieldset per named group, labelled with the group name', async () => {
    const form = buildObjectForm(TYPE);
    const fixture = createFixture(TYPE, form);
    await fixture.whenStable();

    const fieldsets: HTMLFieldSetElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('fieldset.sq-form-group[data-group]'),
    );
    const namedGroups = [
      ...new Set(TYPE.properties.filter((p) => !p.hidden && p.group !== null).map((p) => p.group)),
    ];
    expect(fieldsets.map((fieldset) => fieldset.dataset['group'])).toEqual(namedGroups);
    expect(fieldsets.every((fieldset) => fieldset.querySelector('legend') !== null)).toBe(true);
  });

  it('splits fields between the ungrouped list and the group fieldsets, matching the groupProperties split', async () => {
    const form = buildObjectForm(TYPE);
    const fixture = createFixture(TYPE, form);
    await fixture.whenStable();

    const host: HTMLElement = fixture.nativeElement;
    const fieldsets: HTMLElement[] = Array.from(host.querySelectorAll('fieldset[data-group]'));
    const fieldsInGroups = fieldsets.reduce(
      (total, fieldset) => total + fieldset.querySelectorAll('sq-dynamic-field').length,
      0,
    );
    const totalFields = host.querySelectorAll('sq-dynamic-field').length;
    const groups = groupProperties(TYPE);
    const ungroupedCount = groups.find((g) => g.group === null)?.properties.length ?? 0;

    expect(totalFields - fieldsInGroups).toBe(ungroupedCount);
  });
});
