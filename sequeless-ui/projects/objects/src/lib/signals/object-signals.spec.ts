/**
 * Contract [OBJ-SIGNALS] (lib/signals/object-signals.ts, `SqObjectSignals`): offers one button per
 * EXTERNAL_SIGNAL transition that applies from the object's current state. Firing posts the signal
 * with no body and reports it as dispatched. The server applies the transition in the request.
 * It answers 202 only once the transition is applied. The panel refetches the object after a delay
 * (OBJECTS_SIGNAL_REFETCH_DELAY_MS). The panel never claims more than the dispatch.
 */
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import type {
  ApiError,
  BusinessObjectResponse,
  TypeDetailResponse,
} from '@sequeless/core-api';
import { ObjectsClient } from '@sequeless/core-api';
import { PROJECT_TYPE_DETAIL } from '@sequeless/testing';
import { provideUiKit } from '@sequeless/ui-kit';
import { of, throwError } from 'rxjs';

import { ObjectDetailStore } from '../detail/object-detail.store';
import {
  OBJECT_SIGNALS_PANEL,
  OBJECTS_SIGNAL_REFETCH_DELAY_MS,
  SqObjectSignals,
} from './object-signals';

const OBJECT_ID = '0b6f5c1e-7a0d-4d3e-9a51-2f8e4c6b9d10';

const TYPE: TypeDetailResponse = {
  ...PROJECT_TYPE_DETAIL,
  stateMachine: {
    iri: `${PROJECT_TYPE_DETAIL.iri}#lifecycle`,
    states: [],
    initialState: 'Open',
    transitions: [
      { name: 'approve', from: 'Open', to: 'Closed', hasGuard: false, trigger: 'EXTERNAL_SIGNAL', after: null, signalName: 'approved', watch: [] },
      { name: 'reopen', from: 'Closed', to: 'Open', hasGuard: false, trigger: 'EXTERNAL_SIGNAL', after: null, signalName: 'reopened', watch: [] },
      { name: 'close', from: 'Open', to: 'Closed', hasGuard: false, trigger: 'USER_ACTION', after: null, signalName: null, watch: [] },
    ],
  },
};

const OBJECT: BusinessObjectResponse = {
  id: OBJECT_ID,
  type: 'Project',
  typeIri: TYPE.iri,
  version: 1,
  state: 'Open',
  properties: {},
  audit: {
    createdAt: '2026-09-01T10:00:00Z',
    createdBy: 'anonymous',
    updatedAt: '2026-09-01T10:00:00Z',
    updatedBy: 'anonymous',
  },
};

function setup(delayMs?: number) {
  const objects = { signal: vi.fn(() => of(undefined)) };
  const store = {
    type: signal<TypeDetailResponse | null>(TYPE),
    object: signal<BusinessObjectResponse | null>(OBJECT),
    refetch: vi.fn(() => Promise.resolve(OBJECT)),
  };

  TestBed.configureTestingModule({
    providers: [
      provideUiKit(),
      provideNoopAnimations(),
      { provide: ObjectsClient, useValue: objects },
      { provide: ObjectDetailStore, useValue: store },
      ...(delayMs === undefined
        ? []
        : [{ provide: OBJECTS_SIGNAL_REFETCH_DELAY_MS, useValue: delayMs }]),
    ],
  });

  const fixture = TestBed.createComponent(SqObjectSignals);
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement, objects, store };
}

async function click(ctx: ReturnType<typeof setup>, name: string) {
  (ctx.host.querySelector(`[data-signal="${name}"]`) as HTMLButtonElement).click();
  await ctx.fixture.whenStable();
  ctx.fixture.detectChanges();
}

async function clickWithFakeTimers(ctx: ReturnType<typeof setup>, name: string) {
  (ctx.host.querySelector(`[data-signal="${name}"]`) as HTMLButtonElement).click();
  await vi.advanceTimersByTimeAsync(0);
  ctx.fixture.detectChanges();
}

describe('SqObjectSignals', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders one button per EXTERNAL_SIGNAL that applies from the current state', () => {
    const ctx = setup();

    const names = [...ctx.host.querySelectorAll('[data-signal]')].map((el) =>
      el.getAttribute('data-signal'),
    );

    expect(names).toEqual(['approved']);
  });

  it('on 202 reports the signal as dispatched without claiming the transition completed', async () => {
    const ctx = setup();

    await click(ctx, 'approved');

    const text = ctx.host.textContent ?? '';
    expect(text).toContain('dispatched. The transition is applied when the request is accepted.');
    expect(text).not.toMatch(/completed|transitioned|now closed/i);
  });

  it('posts the signal with no body, addressed by type, id and name', async () => {
    const ctx = setup();

    await click(ctx, 'approved');

    expect(ctx.objects.signal).toHaveBeenCalledWith('Project', OBJECT_ID, 'approved');
  });

  it('on failure reports the error and claims nothing was dispatched', async () => {
    const ctx = setup();
    const failure: ApiError = {
      status: 500,
      kind: 'unknown',
      title: 'Server error',
      detail: null,
      slug: null,
      violations: [],
      issues: [],
      expectedVersion: null,
      transitionName: null,
      typeIri: null,
      signalName: null,
      raw: null,
    };
    ctx.objects.signal.mockReturnValueOnce(throwError(() => failure));

    await click(ctx, 'approved');

    expect(ctx.host.textContent ?? '').not.toContain('dispatched');
    expect(ctx.fixture.componentInstance.error()?.status).toBe(500);
  });

  it('resolves OBJECT_SIGNALS_PANEL to SqObjectSignals by default', () => {
    expect(TestBed.inject(OBJECT_SIGNALS_PANEL)).toBe(SqObjectSignals);
  });

  it('renders no buttons while the store has no object or type', () => {
    const ctx = setup();
    ctx.store.object.set(null);
    ctx.fixture.detectChanges();
    expect(ctx.host.querySelectorAll('[data-signal]')).toHaveLength(0);

    ctx.store.object.set(OBJECT);
    ctx.store.type.set(null);
    ctx.fixture.detectChanges();
    expect(ctx.host.querySelectorAll('[data-signal]')).toHaveLength(0);
  });

  it('the Refresh button refetches immediately', () => {
    const ctx = setup();
    const refresh = [...ctx.host.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Refresh',
    );
    refresh?.click();
    expect(ctx.store.refetch).toHaveBeenCalledTimes(1);
  });

  describe('refetch after dispatch', () => {
    const problem = (overrides: Partial<ApiError>): ApiError => ({
      status: 500,
      kind: 'unknown',
      title: 'Server error',
      detail: null,
      slug: null,
      violations: [],
      issues: [],
      expectedVersion: null,
      transitionName: null,
      typeIri: null,
      signalName: null,
      raw: null,
      ...overrides,
    });

    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('defaults the refetch delay to 1500 ms', () => {
      expect(TestBed.inject(OBJECTS_SIGNAL_REFETCH_DELAY_MS)).toBe(1500);
    });

    it('refetches the store once after the configured delay following a successful dispatch', async () => {
      const ctx = setup(1500);
      const spy = ctx.store.refetch;

      await clickWithFakeTimers(ctx, 'approved');
      vi.advanceTimersByTime(1499);
      expect(spy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);
      expect(spy).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(5000);
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('does not refetch when the dispatch fails', async () => {
      const ctx = setup(1500);
      const spy = ctx.store.refetch;
      ctx.objects.signal.mockReturnValueOnce(throwError(() => problem({})));

      await clickWithFakeTimers(ctx, 'approved');
      vi.advanceTimersByTime(10000);

      expect(spy).not.toHaveBeenCalled();
    });

    it('cancels the pending refetch when the component is destroyed', async () => {
      const ctx = setup(1500);
      const spy = ctx.store.refetch;

      await clickWithFakeTimers(ctx, 'approved');
      ctx.fixture.destroy();
      vi.advanceTimersByTime(10000);

      expect(spy).not.toHaveBeenCalled();
    });

    it('shows the detail of an unknown-signal 400 inline', async () => {
      const ctx = setup(1500);
      ctx.objects.signal.mockReturnValueOnce(
        throwError(() =>
          problem({ status: 400, kind: 'problem', slug: 'unknown-signal', detail: 'No such signal' }),
        ),
      );

      await clickWithFakeTimers(ctx, 'approved');

      const inline = ctx.host.querySelector('[data-signal-error]');
      expect(inline?.textContent).toContain('No such signal');
      expect(inline?.getAttribute('role')).toBe('alert');
    });
  });
});
