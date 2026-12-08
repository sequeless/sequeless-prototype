/**
 * Contract [OBJ-DETAIL-409] (lib/detail/object-detail.component.ts, `SqObjectDetail`):
 * - 409 stale-object on save opens the conflict dialog exactly once and never re-PUTs on its own.
 * - Dismissing that dialog leaves the user's edited values in the form.
 * - A successful save refetches the object (new ETag) rather than trusting the PUT response.
 * - Delete asks through openConfirm, never a browser prompt, and proceeds only on a confirmed answer.
 * - The title is the first visible attribute; relationships show labels as chips.
 * - Another id on the same route reloads the object. A 400 marks the controls it names.
 * - The page has the related slot after the fields and the folded More part with signals and delete.
 */
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import type {
  ApiError,
  BusinessObjectResponse,
  NeighbourhoodResponse,
  TransitionResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';
import { isRelationshipProperty, ObjectsClient, TypesClient } from '@sequeless/core-api';
import { provideUiKit, SqConfirmDialog } from '@sequeless/ui-kit';
import { PROJECT_TYPE_DETAIL } from '@sequeless/testing';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { OBJECT_SIGNALS_PANEL } from '../signals/object-signals';
import { OTHER_SIDE_MARKER } from './object-cells';
import { SqObjectDetail } from './object-detail.component';

@Component({ selector: 'sq-stub-panel', template: 'stub' })
class StubPanel {}

const OBJECT_ID = '0b6f5c1e-7a0d-4d3e-9a51-2f8e4c6b9d10';

const TYPE: TypeDetailResponse = PROJECT_TYPE_DETAIL;

/** The Task side of the Project's `hasTask`, as the fixture declares it (`belongsToProject`). */
const BELONGS_TO_PROJECT_IRI = TYPE.properties
  .filter(isRelationshipProperty)
  .find((property) => property.name === 'hasTask')!.inverseIri!;

function objectBody(version: number, status = 'Open'): BusinessObjectResponse {
  return {
    id: OBJECT_ID,
    type: 'Project',
    typeIri: TYPE.iri,
    version,
    state: 'Open',
    properties: { title: ['Apollo'], status },
    audit: {
      createdAt: '2026-09-01T10:00:00Z',
      createdBy: 'anonymous',
      updatedAt: '2026-09-02T10:00:00Z',
      updatedBy: 'anonymous',
    },
  };
}

function problem(slug: string, extra: Partial<ApiError> = {}): ApiError {
  return {
    status: 409,
    kind: 'problem',
    title: 'Conflict',
    detail: null,
    slug,
    violations: [],
    issues: [],
    expectedVersion: null,
    transitionName: null,
    typeIri: null,
    signalName: null,
    raw: null,
    ...extra,
  };
}

const START: TransitionResponse = { name: 'close', available: true, reason: null };

/** The neighbourhood of the object with nothing related to it: the section renders its "no relationships" line. */
const EMPTY: NeighbourhoodResponse = {
  object: { id: OBJECT_ID, type: 'Project', label: 'Apollo', state: 'Open' },
  outgoing: [],
  incoming: [],
};

/** One task on the inverse of `hasTask`, with `hasTask` itself empty: the task shows on that field from the other side. */
const TASK_FROM_OTHER_SIDE: NeighbourhoodResponse = {
  ...EMPTY,
  incoming: [
    {
      relationship: 'belongsToProject',
      relationshipIri: BELONGS_TO_PROJECT_IRI,
      sourceType: 'Task',
      label: 'Belongs to project',
      total: 1,
      complete: true,
      items: [{ id: 't-9', type: 'Task', label: 'Write spec', state: 'Open' }],
    },
  ],
};

/** Answers each dialog by its component: the confirm dialog with `confirmAnswer`, the conflict dialog with `dialogResult`. */
function setup(dialogResult: unknown = undefined, confirmAnswer = false) {
  const objects = {
    get: vi.fn(() => of(objectBody(1))),
    update: vi.fn(() => of(objectBody(2, 'Closed'))),
    transitions: vi.fn(() => of([START])),
    fireTransition: vi.fn(() => of(objectBody(2))),
    delete: vi.fn(() => of(undefined)),
    neighbourhood: vi.fn(() => of(EMPTY)),
  };
  const dialog = {
    open: vi.fn((component: unknown) => ({
      afterClosed: () => of(component === SqConfirmDialog ? confirmAnswer : dialogResult),
    })),
  };
  const params = new BehaviorSubject(convertToParamMap({ type: 'Project', id: OBJECT_ID }));

  TestBed.configureTestingModule({
    providers: [
      provideUiKit(),
      provideNoopAnimations(),
      provideRouter([]),
      { provide: ObjectsClient, useValue: objects },
      { provide: TypesClient, useValue: { describe: vi.fn(() => of(TYPE)) } },
      { provide: MatDialog, useValue: dialog },
      { provide: ActivatedRoute, useValue: { paramMap: params } },
    ],
  });

  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(SqObjectDetail);
  return { fixture, component: fixture.componentInstance, objects, dialog, navigate, params };
}

async function loaded(setupResult: ReturnType<typeof setup>) {
  setupResult.fixture.detectChanges();
  await setupResult.fixture.whenStable();
  // The params effect loads the object; let that load and the transitions load settle before asserting.
  await new Promise((resolve) => setTimeout(resolve));
  // The transitions panel is created once the object loads, and its buttons render only after its own async load.
  for (let attempt = 0; attempt < 50; attempt++) {
    if (setupResult.fixture.nativeElement.querySelector('[data-transition]')) {
      return setupResult;
    }
    await new Promise((resolve) => setTimeout(resolve));
    setupResult.fixture.detectChanges();
  }
  throw new Error('transitions panel never rendered a button');
}

function queryButton(ctx: ReturnType<typeof setup>, selector: string): HTMLButtonElement | null {
  ctx.fixture.detectChanges();
  return ctx.fixture.nativeElement.querySelector(selector);
}

async function clickEdit(ctx: ReturnType<typeof setup>): Promise<void> {
  queryButton(ctx, '[data-action="edit"]')!.click();
  ctx.fixture.detectChanges();
  await ctx.fixture.whenStable();
}

describe('SqObjectDetail', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('on 409 stale-object opens the conflict dialog once and does not re-PUT on its own', async () => {
    const ctx = await loaded(setup());
    await clickEdit(ctx);
    ctx.objects.update.mockReturnValueOnce(throwError(() => problem('stale-object')));

    await ctx.component.save();

    expect(ctx.dialog.open).toHaveBeenCalledTimes(1);
    expect(ctx.objects.update).toHaveBeenCalledTimes(1);
  });

  it('keeps the edited values in the form when the conflict dialog is dismissed', async () => {
    const ctx = await loaded(setup(undefined));
    await clickEdit(ctx);
    ctx.objects.update.mockReturnValueOnce(throwError(() => problem('stale-object')));
    ctx.component.form().get('status')!.setValue('Closed');

    await ctx.component.save();

    expect(ctx.component.form().get('status')!.value).toBe('Closed');
  });

  it('refetches the object after a successful save instead of trusting the PUT body', async () => {
    const ctx = await loaded(setup());
    await clickEdit(ctx);
    const getCallsBefore = ctx.objects.get.mock.calls.length;

    await ctx.component.save();

    expect(ctx.objects.get.mock.calls.length).toBe(getCallsBefore + 1);
    expect(ctx.dialog.open).not.toHaveBeenCalled();
  });

  it('asks for confirmation before deleting, through a danger confirm dialog', async () => {
    const ctx = await loaded(setup(undefined, true));

    await ctx.component.delete();

    expect(ctx.dialog.open).toHaveBeenCalledWith(
      SqConfirmDialog,
      expect.objectContaining({ data: expect.objectContaining({ danger: true }) }),
    );
    expect(ctx.objects.delete).toHaveBeenCalledWith('Project', OBJECT_ID);
  });

  it('navigates up after a confirmed delete', async () => {
    const ctx = await loaded(setup(undefined, true));

    await ctx.component.delete();

    expect(ctx.navigate).toHaveBeenCalledTimes(1);
    expect(ctx.navigate.mock.calls[0][0]).toEqual(['..']);
  });

  it('does nothing when the delete confirmation is declined', async () => {
    const ctx = await loaded(setup(undefined, false));

    await ctx.component.delete();

    expect(ctx.objects.delete).not.toHaveBeenCalled();
    expect(ctx.navigate).not.toHaveBeenCalled();
  });

  it('keeps the user on the page and surfaces the error when delete fails', async () => {
    const ctx = await loaded(setup(undefined, true));
    const failure = problem('object-in-use');
    ctx.objects.delete.mockReturnValueOnce(throwError(() => failure));

    await ctx.component.delete();

    expect(ctx.navigate).not.toHaveBeenCalled();
    expect(ctx.component.store.error()).toBe(failure);
  });

  it('renders the signals panel once loaded', async () => {
    const ctx = await loaded(setup());
    ctx.fixture.detectChanges();

    const host: HTMLElement = ctx.fixture.nativeElement;
    expect(host.querySelectorAll('sq-object-signals')).toHaveLength(1);
  });

  it('renders the panel bound to OBJECT_SIGNALS_PANEL instead of the default', async () => {
    TestBed.overrideProvider(OBJECT_SIGNALS_PANEL, { useValue: StubPanel });
    const ctx = await loaded(setup());
    ctx.fixture.detectChanges();

    const host: HTMLElement = ctx.fixture.nativeElement;
    expect(host.querySelectorAll('sq-stub-panel')).toHaveLength(1);
    expect(host.querySelectorAll('sq-object-signals')).toHaveLength(0);
  });

  it('opens in view mode with every control disabled and no Save button', async () => {
    const ctx = await loaded(setup());
    ctx.fixture.detectChanges();

    const controls = Object.values(ctx.component.form().controls);
    expect(controls.length).toBeGreaterThan(0);
    expect(controls.every((control) => control.disabled)).toBe(true);
    expect(queryButton(ctx, '[data-action="save"]')).toBeNull();
    expect(queryButton(ctx, '[data-action="cancel"]')).toBeNull();
  });

  it('Edit enables the editable controls and keeps read-only controls disabled', async () => {
    const ctx = await loaded(setup());
    await clickEdit(ctx);

    const form = ctx.component.form();
    expect(form.get('title')!.enabled).toBe(true);
    expect(form.get('status')!.enabled).toBe(true);
    expect(form.get('openTaskCount')!.disabled).toBe(true);
    expect(queryButton(ctx, '[data-action="save"]')).not.toBeNull();
    expect(queryButton(ctx, '[data-action="cancel"]')).not.toBeNull();
  });

  it('Cancel discards the edits and returns to view mode', async () => {
    const ctx = await loaded(setup());
    await clickEdit(ctx);
    ctx.component.form().get('status')!.setValue('Closed');

    queryButton(ctx, '[data-action="cancel"]')!.click();
    ctx.fixture.detectChanges();

    expect(ctx.component.form().get('status')!.value).toBe('Open');
    expect(ctx.component.form().disabled).toBe(true);
    expect(queryButton(ctx, '[data-action="save"]')).toBeNull();
  });

  it('a successful save returns to view mode', async () => {
    const ctx = await loaded(setup());
    await clickEdit(ctx);
    ctx.component.form().get('status')!.setValue('Closed');

    await ctx.component.save();
    ctx.fixture.detectChanges();

    expect(ctx.component.form().disabled).toBe(true);
    expect(queryButton(ctx, '[data-action="save"]')).toBeNull();
  });

  it('renders the transitions panel once loaded', async () => {
    const ctx = await loaded(setup());
    ctx.fixture.detectChanges();

    expect(ctx.fixture.nativeElement.querySelectorAll('sq-transitions-panel')).toHaveLength(1);
  });

  it('Delete and the transition buttons are available in view mode', async () => {
    const ctx = await loaded(setup());
    ctx.fixture.detectChanges();

    expect(queryButton(ctx, '[data-action="delete"]')!.disabled).toBe(false);
    expect(queryButton(ctx, '[data-transition="close"]')!.disabled).toBe(false);
  });

  it('shows the title from the first visible attribute, and does not repeat it in the fields', async () => {
    const ctx = await loaded(setup());
    ctx.fixture.detectChanges();

    const host: HTMLElement = ctx.fixture.nativeElement;
    expect(host.querySelector('h1')?.textContent?.trim()).toBe('Apollo');
    const labels = Array.from(host.querySelectorAll('dt'), (dt) => dt.textContent ?? '');
    expect(labels.some((label) => label.includes('Title'))).toBe(false);
  });

  it('shows reference labels as chips that link to the target object', async () => {
    const ctx = setup();
    ctx.objects.get.mockReturnValue(
      of({
        ...objectBody(1),
        properties: { title: ['Apollo'], owner: ['p-1'] },
        references: { owner: { id: 'p-1', type: 'Person', label: 'Ada' } },
      }),
    );
    await loaded(ctx);
    ctx.fixture.detectChanges();

    const chip = ctx.fixture.nativeElement.querySelector('a.sq-chip') as HTMLAnchorElement;
    expect(chip.textContent).toContain('Ada');
    expect(chip.getAttribute('href')).toBe('/objects/Person/p-1');
  });

  it('shows six chips and a Show all button for a longer list, and shows them all on click', async () => {
    const many = Array.from({ length: 7 }, (_, i) => ({ id: `p-${i}`, type: 'Person', label: `Person ${i}` }));
    const ctx = setup();
    ctx.objects.get.mockReturnValue(
      of({
        ...objectBody(1),
        properties: { title: ['Apollo'], owner: many.map((r) => r.id) },
        references: { owner: many },
      }),
    );
    await loaded(ctx);
    ctx.fixture.detectChanges();
    const host: HTMLElement = ctx.fixture.nativeElement;
    expect(host.querySelectorAll('a.sq-chip')).toHaveLength(6);

    (host.querySelector('[data-action="show-all"]') as HTMLButtonElement).click();
    ctx.fixture.detectChanges();

    expect(host.querySelectorAll('a.sq-chip')).toHaveLength(7);
  });

  it('opening another id reloads that object and starts in view mode', async () => {
    const ctx = await loaded(setup());
    await clickEdit(ctx);
    const OTHER_ID = '7c1d2e3f-0000-4000-8000-000000000002';

    ctx.params.next(convertToParamMap({ type: 'Project', id: OTHER_ID }));
    ctx.fixture.detectChanges();
    await ctx.fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));

    expect(ctx.objects.get).toHaveBeenLastCalledWith('Project', OTHER_ID);
    expect(ctx.component.editing()).toBe(false);
  });

  it('a 400 marks the controls it names and keeps the problem banner', async () => {
    const ctx = await loaded(setup());
    await clickEdit(ctx);
    ctx.objects.update.mockReturnValueOnce(
      throwError(() =>
        problem('validation', {
          status: 400,
          violations: [{ property: 'status', propertyIri: null, message: 'not allowed' }],
        }),
      ),
    );

    await ctx.component.save();

    expect(ctx.component.form().get('status')!.errors).toEqual({ server: 'not allowed' });
    expect(ctx.component.store.error()?.status).toBe(400);
  });

  it('renders the related slot after the fields and before the More part', async () => {
    const ctx = await loaded(setup());
    ctx.fixture.detectChanges();

    const host: HTMLElement = ctx.fixture.nativeElement;
    const sections = host.querySelectorAll('section.sq-card.panel');
    const lastSection = sections[sections.length - 1];
    const slot = host.querySelector('sq-object-related#sq-object-related') as HTMLElement;
    const more = host.querySelector('details.more') as HTMLElement;
    expect(sections.length).toBeGreaterThan(0);
    expect(slot).not.toBeNull();
    expect(lastSection.compareDocumentPosition(slot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(slot.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('the More part holds signals and delete', async () => {
    const ctx = await loaded(setup());
    ctx.fixture.detectChanges();

    const more = ctx.fixture.nativeElement.querySelector('details.more') as HTMLElement;
    expect(more.querySelector('sq-object-signals')).not.toBeNull();
    expect(more.querySelector('[data-action="delete"]')).not.toBeNull();
  });

  it('the related slot hosts sq-object-related', async () => {
    const ctx = await loaded(setup());
    ctx.fixture.detectChanges();

    const host: HTMLElement = ctx.fixture.nativeElement;
    expect(host.querySelector('sq-object-related#sq-object-related')).not.toBeNull();
    expect(ctx.objects.neighbourhood).toHaveBeenCalledWith('Project', OBJECT_ID, { limit: 12 });
  });

  it('derived values render as chips marked from the other side', async () => {
    const ctx = setup();
    ctx.objects.neighbourhood.mockReturnValue(of(TASK_FROM_OTHER_SIDE));
    await loaded(ctx);
    // The related section loads the neighbourhood once it is on the page, and writes the derived values the fields read.
    for (let attempt = 0; attempt < 50; attempt++) {
      ctx.fixture.detectChanges();
      await ctx.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      if (ctx.fixture.nativeElement.querySelector('a.sq-chip')) {
        break;
      }
    }

    const host: HTMLElement = ctx.fixture.nativeElement;
    const marked = Array.from(host.querySelectorAll('dt')).find((dt) => dt.textContent?.includes(OTHER_SIDE_MARKER));
    expect(marked).toBeDefined();
    const chip = marked!.closest('.cell')!.querySelector('a.sq-chip') as HTMLAnchorElement | null;
    expect(chip).not.toBeNull();
    expect(chip!.textContent).toContain('Write spec');
    expect(chip!.getAttribute('href')).toBe('/objects/Task/t-9');
  });
});
