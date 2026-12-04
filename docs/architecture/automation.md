# Automation: outbox, relay, and durable actions

Status: class and module references checked against the code at ab89665 (sequeless-prototype), c1e8c23 (sequeless-store), 15468e0 (sequeless-automation) and 5354979 (sequeless-ontology). Behaviour not re-checked.

DR-09 makes a type's `sq:StateMachine` fire actions when a transition succeeds. This
document describes what actually landed. It covers the outbox contract, the relay that drains it, and the two
`AutomationPort` adapters (`inprocess`, `temporal`). The document also covers the idempotency mechanisms that make a
retried or redispatched action safe, and how to run Temporal locally for development and tests.
It does not restate the vocabulary (see `sq-vocabulary.md`'s "Terms in use (phase 5)" section for
`sq:StateMachine`/`sq:State`/`sq:Transition`/action-kind terms) or the guard/interpreter design.
This document starts where a transition is already decided available and is fired.

## 1. Overview

`DefaultTransitionService.fire` (`sequeless-store`, module `store-core`, `org.sequeless.store.core.usecase`) moves an object's
`state` and, in the same `ChangeSet`/`ObjectStorePort#commit` call, writes one `TransitionFired`
outbox event. The event names the fired transition and its ontology version. The adapters apply its actions by index. The state change and the event commit atomically. So there is no window where the state has moved
but the record of what happens next has not been durably written (or vice versa). `sq_outbox`
is the same transactional-outbox table `ObjectCreated`/`ObjectUpdated`/`ObjectDeleted` events have
used since DR-12; Phase 5 adds two new `kind` values to it and a `processed_at` marker column.
Phase 6 (DR-12) adds three more `kind` values (§2). The relay claims four kinds for dispatch (§2's
"dispatchable set"), `TransitionFired` included, and both automation adapters apply the actions of a
`TransitionFired` row.

The flowchart below traces a fired transition from commit to the adapters.

```mermaid
flowchart LR
    F["DefaultTransitionService.fire"] --> C["One ChangeSet with TransitionFired row"]
    C --> R["OutboxRelay ingests the row"]
    R --> A["Adapters apply the actions by index"]
```

`OutboxRelay` (`sequeless-app`, `org.sequeless.app.automation`) is a `@Scheduled` poller that
drains the full **dispatchable** outbox kind set, one row at a time. The relay maps each row to a
`StoreEvent` and ingests it into whichever `AutomationPort` adapter is currently configured through
`sequeless.automation.adapter`. The adapter is either `inprocess`
(synchronous, in the relay's own thread; for tests and local development) or `temporal` (durable,
retried, the production default per DR-09). Both adapters call back into the same `ActionExecutor`
implementation (`DefaultActionExecutor` in `sequeless-automation`, module `automation-core`) to apply a `TransitionFired` row's actions.
The other dispatchable kinds route to `TriggerEvaluator`/`DerivationRecomputer` instead. See §9.

DR-12 widens this considerably. What was originally a single `ActionRequest`-only queue
is now a four-kind dispatchable set (§2). And the adapter's `ingest()` method matches on the
sealed `StoreEvent` type, with no default branch, not a single hard-coded call.

## 2. The outbox and the `TransitionFired` payload shape

`OutboxEntry` (`sequeless-store/store-core/src/main/java/org/sequeless/spi/outbox/OutboxEntry.java`) is the one
record type every outbox row uses, keyed by a `kind` string. DR-09 adds two constants to it,
deliberately declared on `OutboxEntry` itself rather than on `DefaultTransitionService`. An
adapter that needs to filter on `kind` (the relay, an `AutomationPort`) cannot depend on
`org.sequeless.store.core` (`sequeless-store`). And the `noAdapterDependsOnCore` ArchUnit rule (`sequeless-app`'s `ArchitectureTest`) forbids it from trying.

- `OutboxEntry.KIND_TRANSITION_FIRED = "TransitionFired"`. One per fired transition, carrying the
  transition's actions and naming the transition (the payload is described below). The relay claims
  it like every other kind. Both automation adapters apply its actions, and they start the timers
  that the move begins (see the timer path below).
- The `ActionRequest` kind has no constant any more: the code no longer defines `OutboxEntry.KIND_ACTION_REQUEST`.
  No code writes an `ActionRequest` row, and the relay does not claim one. The V8 migration stamped
  rows written before the flip as processed (see "Rows written before the flip" below).

DR-12 added one more constant, documented directly on `OutboxEntry` itself (the
authoritative list. This document does not repeat its payload shape beyond what is useful here;
see the javadoc for the exact field list). DR-26 removes it:

- `OutboxEntry.KIND_SIGNAL_RECEIVED = "SignalReceived"` no longer exists. A signal writes no outbox row.
  `POST /api/objects/{type}/{id}/signals/{name}` runs the transition it names in the request, and
  that move's `TransitionFired` row carries its actions and timers (§12). V11 stamps any leftover
  `SignalReceived` row processed.

DR-12 also added `TimerScheduled` and `TimerCancelled` rows. DR-25 removes both: a timer now starts
from the `TransitionFired` row, and nothing cancels it (see the timer path below).

Together with the three pre-existing object-lifecycle kinds (`ObjectCreated`/`ObjectUpdated`/
`ObjectDeleted`, in use since DR-12), that makes three kinds besides `TransitionFired`, four in all.
`OutboxRelay` claims across all four in one poll loop (§3), and the automation adapters apply the
actions of each `TransitionFired` row (§4).

`OutboxEntry`'s constructor enforces that the payload is JSON-compatible end to end (`String`,
`Number`, `Boolean`, or nested `List`/`Map` of the same; no `null` anywhere). It also enforces that the payload contains a
`String`-valued `objectId` entry. Checked eagerly so a later JSON-serializing adapter fails fast
here, not deep inside a codec.

### `TransitionFired` payload (built by `DefaultTransitionService.transitionFiredEntry`)

The row carries no per-action fields. The adapters read its actions from the automation of the row's
`ontologyVersion`, for the transition named by `machineIri`, `fromState` and `transitionName`. The adapters apply each one by its 0-based index. The fields are:

| Field | Type | Meaning |
|---|---|---|
| `objectId` | `String` | the transitioning object's id (also required by `OutboxEntry` itself) |
| `tenantId`, `principalId` | `String` | reconstruct the `Scope` on whose behalf the adapters apply the actions |
| `transitionName` | `String` | the transition's name |
| `fromState`, `toState` | `String` | the transition's `fromStateIri`/`toStateIri`, that is, full state IRIs; `toState` is the object's new state |
| `machineIri`, `typeIri` | `String` | the state machine's IRI, and the transitioning object's type IRI |
| `ontologyVersion` | `Integer` | the schema's ontology version at fire time; an adapter throws `IllegalStateException` if it is missing or differs from the automation's version |
| `self` | `Map<String, Object>` | a snapshot of the transitioning object's own properties, keyed by property **short name** (not IRI), each value tagged per `PayloadValueCodec`'s scheme |

**Rows written before the flip**. `ActionRequest` rows still exist until the V8 migration
(`V8__outbox_actions_drained.sql`) has run. The old version drains them before the flip. V8 then
stamps, at app start, every `ActionRequest` row still unprocessed, dead-lettered rows included. V8
also stamps a `TransitionFired` row that has no `self` key (one written before that key existed).
Because the old version drained its actions as `ActionRequest` rows, V8 also stamps that row.

`org.sequeless.store.core.statemachine.PayloadValueCodec` (`sequeless-store`) encodes `self`'s values as single-key tagged maps.
The maps are: `{text: String}`,
`{integer: Long}`, `{decimal: BigDecimal}`, `{bool: Boolean}`, `{dateTime: String}` (through
`Instant.toString()`), `{date: String}` (through `LocalDate.toString()`), `{ref: String}` (a UUID),
`{list: List<Object>}` (each element itself tagged). Mirroring the shape the postgres adapter's
own `ValueJsonCodec` already uses for `sq_object.props`.

**Why the payload is frozen at fire time, not re-read at dispatch time**. The transition writes every field an
`ActionExecutor` method needs into the payload when it commits. Those fields are the object's properties (`self`), its new state and the acting
principal. A Temporal activity retry
(hours later, after a crash) or an in-process relay redispatch therefore never reads the object's
*current*, possibly-since-changed, mutable state. To reproduce its effect, each retry or redispatch always sees the exact
`self` snapshot as of the moment the transition fired. This is what makes "no ontology port, no
re-read" a design property rather than an incidental optimization. `ActionExecutor`'s per-action
methods need nothing beyond the frozen payload and the one action the adapter passes in. A test feeds a real
`DefaultTransitionService.fire(...)` call's `TransitionFired` row straight into `DefaultActionExecutor`
to confirm it (`DefaultActionExecutorTest` in `sequeless-automation`).

**What the per-action path reads, and when**. The row names the transition (`machineIri`,
`fromState`, `transitionName`) and its `ontologyVersion`, but not the actions. Both adapters read the
row's actions from the `AutomationSource` for the row's ontology version. They pass each action, with
its index, to the matching `ActionExecutor` method. `TemporalAutomationPort.ingest` reads them once, to
count the workflows to start, and `ActionActivitiesImpl#applyTransitionAction` reads them again on
each attempt, to pick the action at its index. `InProcessAutomationPort` reads them once, at
ingest. A missing `ontologyVersion` stamp, or one that differs from the automation's version,
throws `IllegalStateException` at ingest. In the Temporal activity the same checks throw a
non-retryable `ApplicationFailure`, so Temporal does not retry them.

## 3. `OutboxRelay`

`OutboxRelay` (`sequeless-app/src/main/java/org/sequeless/app/automation/OutboxRelay.java`) is a
plain `@Component` with one `@Scheduled(fixedDelayString = "${sequeless.automation.relay.poll-interval-ms:1000}")` method, `pollOnce()`.

**Claim → dispatch → mark processed, in one short transaction**. `OutboxRelay` does not touch SQL
itself; it calls `OutboxPort#claimNext(Set<String> kinds, BiFunction<String, OutboxEntry, T> handler)` (`sequeless-store/store-core/src/main/java/org/sequeless/store/spi/OutboxPort.java`). DR-12
widened this from the original `claimNextActionRequest()` (no `kinds` parameter, hardcoded
to `ActionRequest` alone) to take an explicit, caller-chosen kind set.
The set is explicit because a single relay now fans its one polling loop out to several inbound ports (`ActionExecutor`, `TriggerEvaluator`,
`DerivationRecomputer`), not only `ActionExecutor`. `OutboxRelay` builds the set it passes,
`DISPATCHABLE_KINDS`, once as a `static final Set<String>` field (not reconstructed per poll).
See §2 for the four kinds it contains. The sole implementation (the postgres adapter)
runs `SELECT ... FROM sq_outbox WHERE kind IN (:kinds) AND processed_at IS NULL AND dead_lettered_at IS NULL ORDER BY occurred_at LIMIT 1 FOR UPDATE SKIP LOCKED` against that set
(`:kinds` bound as a named IN list). The postgres adapter calls `handler` once with the claimed row's raw `tenantId`
string and the reconstructed `OutboxEntry`, then stamps `processed_at = now()`: all inside one
short transaction. If `handler` throws, the transaction rolls back (the row stays unprocessed, its
lock released) and the exception propagates to `OutboxRelay`. A failed dispatch increments
`fail_count`, and the row is dead-lettered at the third failure (§6). `OutboxPort` is
deliberately a sibling port to `ObjectStorePort`, not a method added to it. Several
`ObjectStorePort` implementers (in-memory test doubles) have no use for an outbox-claiming method.
The same reasoning already keeps `QueryPort` a sibling rather than an `ObjectStorePort`
method.

The sequence below shows one claim, its dispatch, and the rollback on a throw.

```mermaid
sequenceDiagram
    participant R as OutboxRelay
    participant P as OutboxPort.claimNext
    participant DB as sq_outbox
    participant H as handler
    R->>P: claimNext(kinds, handler)
    P->>DB: Claim the oldest unprocessed row
    DB-->>P: Claimed row
    P->>H: Call once with the tenantId and OutboxEntry
    alt Handler returns
        P->>DB: Stamp processed_at = now() and commit
    else Handler throws
        P->>DB: Roll back, row stays unprocessed, lock released
        P-->>R: Exception propagates
    end
```

**Drain-until-empty within one tick, but stop (not hot-loop) on a dispatch exception.**
`pollOnce()` loops calling `claimNext(DISPATCHABLE_KINDS, ...)` until it returns
`Optional.empty()` (queue drained). This is why the handler must return a non-`null` sentinel,
`Boolean.TRUE`. `claimNext` wraps a legitimately-`null` handler result and "no row available"
identically in `Optional.empty()`, so the sentinel is what makes them distinguishable. If a
dispatch throws a `RuntimeException`, the loop **breaks**, not continues. The loop does not hammer a systemic failure
(Temporal unreachable, for example) in a hot loop within one tick. The
next `@Scheduled` tick retries naturally, at the configured poll interval, instead.

The flowchart below shows the drain loop and its stop on a dispatch exception.

```mermaid
flowchart TD
    A["Call claimNext with DISPATCHABLE_KINDS"] --> B{"Row claimed?"}
    B -->|"No: queue drained"| C["End this tick"]
    B -->|"Yes"| D["Dispatch the row"]
    D -->|"Dispatch succeeds"| A
    D -->|"RuntimeException: break the loop"| E["Next scheduled tick retries"]
```

**Why `AutomationPort` is resolved through `ObjectProvider`, not a plain constructor parameter, and
not `@ConditionalOnBean`**. `OutboxRelay`'s constructor takes `ObjectProvider<AutomationPort>` and
calls `.getIfAvailable()` inside `pollOnce()` itself, at every tick: not once, at construction.
This is a real gotcha documented in the class's own javadoc. An `@AutoConfiguration` class
(`InProcessAutomationAutoConfiguration` or
`TemporalAutomationAutoConfiguration`) registered through Spring Boot's deferred-import mechanism supplies `AutomationPort`. A
plain `@Component`'s own `@Conditional` is evaluated before deferred auto-configurations are
fully processed relative to it. If `OutboxRelay` is instead gated with
`@ConditionalOnBean(AutomationPort.class)`, that conditional is at real risk of seeing "absent" even
when an automation adapter is in fact configured. Spring Boot's own documentation restricts
`@ConditionalOnBean` to auto-configuration classes for exactly this reason. Resolving the port
lazily, at actual call time, sidesteps the ordering hazard entirely. The same lazy lookup also lets `OutboxRelay` run harmlessly,
never touching the database, in any deployment or test that never sets
`sequeless.automation.adapter` at all. The `ObjectProvider` short-circuit runs before the relay touches `outboxPort`.

## 4. Adapters

`sequeless.automation.adapter` selects exactly one of two `AutomationPort` beans, each wired by
its own `@AutoConfiguration` gated with `@ConditionalOnProperty(name = "sequeless.automation.adapter", havingValue = "inprocess" | "temporal")`.

### In-process (`sequeless.automation.adapter=inprocess`)

`InProcessAutomationPort` (`sequeless-automation`, module `automation-inprocess-adapter`) applies a `TransitionFired` row's
actions synchronously, to completion, on `OutboxRelay`'s own calling thread, in index order.
`InProcessAutomationPort` calls `ActionExecutor#applyAction` for each action, or `resolveWebhookAction` for a `sq:Webhook` action.
And `InProcessAutomationPort` delivers the resolved request itself. There is no separate durable engine to pass to.
A `sq:Webhook` action's HTTP call (through the JDK's own `HttpClient`, no new dependency) is wrapped in a small **fixed** retry loop.
`InProcessAutomationProperties` (`sequeless.automation.inprocess.*`) configures the retry loop: `retryAttempts` (default **3**, total attempts including the
first) and `retryDelay` (default **200ms**, fixed (not exponential) between attempts). The loop retries only the
HTTP call itself. Template-resolution failures in `ActionExecutor#resolveWebhookAction`'s own code (a
malformed `${expr}`) propagate immediately on the first attempt, since retrying a deterministic
template error can never succeed.

The flowchart below shows the synchronous in-process apply and the webhook retry loop.

```mermaid
flowchart TD
    A["OutboxRelay calls ingest on its own thread"] --> B["Apply each action in index order"]
    B --> C{"Action is sq:Webhook?"}
    C -->|"No"| D["ActionExecutor applyAction"]
    C -->|"Yes"| E["resolveWebhookAction, then HTTP call"]
    E -->|"Call fails, attempts remain"| F["Wait a fixed retry delay"]
    F --> E
    E -->|"Call succeeds"| G["Next action"]
    D --> G
```

### Temporal (`sequeless.automation.adapter=temporal`)

`TemporalAutomationPort.ingest` is fire-and-forget. An object-lifecycle event starts one
`ChangeEventWorkflow`, keyed by the event id, which runs `onChange` only (§9). For a `TransitionFired`
event it calls `startTransitionFiredActions`, which starts one `TransitionActionWorkflow` per action of
the transition, in index order, with workflow id `<eventId>:<index>`. Each start is the async
`WorkflowClient.start` call, not the blocking `execute()`.
The relay marks the outbox row processed as soon as the workflows durably **start**, not when they complete. `TransitionActionWorkflow`
(`@WorkflowInterface`, one `@WorkflowMethod execute(OutboxEntry entry, int actionIndex)`) calls
`ActionActivities#applyTransitionAction`, which applies that one action.
The activity uses `applyAction` for a `SetProperty`, `CreateObject` or `Log` action, and `resolveWebhookAction` plus the real HTTP call for
a `Webhook` action. The workflow input is the raw `OutboxEntry` with no bespoke DTO, which Temporal's
default Jackson-based `DataConverter` round-trips natively.

The sequence below shows ingest starting one workflow per action.

```mermaid
sequenceDiagram
    participant Relay as OutboxRelay
    participant Port as TemporalAutomationPort
    participant WF as TransitionActionWorkflow
    Relay->>Port: ingest the TransitionFired row
    loop Each action, in index order
        Port->>WF: Start one workflow with id eventId:index
    end
    Port-->>Relay: Row marked processed once the workflows start
```

Retries are Temporal's own, not a hand-rolled loop: the webhook delivery in
`ActionActivitiesImpl.applyTransitionAction` deliberately does **not** retry. It throws
`WebhookActivityException` once, letting Temporal's `RetryOptions` (attached to the `ActivityOptions`
every activity stub is built with) retry the whole activity invocation. The policy comes from
`sequeless.automation.temporal.retry.*` (`TemporalAutomationProperties.Retry`): `initial-interval`
(default **1s**), `backoff-coefficient` (default **2.0**), `maximum-attempts` (default **5**, including
the first attempt). The policy applies uniformly to every activity method (`ActionActivities` and
`TriggerActivities`). This is the exact mechanism a "500, 500, 500, 200" acceptance test exercises.

**Genuine Temporal SDK constraint worth knowing before touching this wiring**. Temporal
instantiates the workflow implementations itself, reflectively, once per workflow execution. A
workflow implementation must have a public no-arg constructor.
So `ActivityOptions` (and the `RetryOptions` it carries) cannot be constructor-injected the way `ActionActivitiesImpl` takes its
`ActionExecutor`. The chosen workaround is a `static volatile ActivityOptions ACTIVITY_OPTIONS`
field on the package-private `TemporalActivityOptions` class.
`TemporalAutomationAutoConfiguration.workerFactory` publishes that field exactly once, **before** `WorkerFactory.start()` runs;
every subsequent workflow execution (a fresh workflow instance each time) reads the same
already-published value. Each reader throws `IllegalStateException` if the field is still `null`
when read. This is a loud failure for the wiring bug of starting a worker without the auto-configuration
having run. The failure is not a silent `NullPointerException` deep in workflow logic.

### Failure record

A Temporal activity that fails after its retries are exhausted used to fail its workflow silently.
The outbox row was already marked processed, so nothing recorded the change. Now the workflow records the
failure and ends normally. The three workflows write the same shape, `AutomationFailure`, through
`AutomationFailureActivities#recordFailure` (no such type on origin/main; the transition-action record activity is `ActionActivities#recordTransitionActionFailure` in `sequeless-automation`), into `sq_automation_failure` (V12):

| Workflow | Guard change id | Record's `workflow_id` | `workflow_type` | Transition columns |
|---|---|---|---|---|
| `ChangeEventWorkflow` | `change-event-failure-record` | the event id | `ChangeEventWorkflow` | NULL |
| `TransitionActionWorkflow` | `transition-action-failure-record` | `<eventId>:<index>` | `TransitionActionWorkflow` | the row's machine, from-state and transition |
| `TimerWorkflow` | `timer-failure-record` | the `timerKey` | `TimerWorkflow` | NULL |

- The insert is `ON CONFLICT (workflow_id) DO NOTHING`, so the first record for a workflow id stands. It
  protects a retried record activity whose insert committed before the attempt was reported as failed.
  `TemporalAutomationPort` starts every workflow with `REJECT_DUPLICATE`, so a re-run under the same
  `timerKey` is refused before it starts and does not reach the insert.
- A cancellation is not recorded. It propagates.
- A failure of the record write itself propagates, so the execution shows as failed. The record activity
  is retried under the same policy before the failure propagates.
- Each guard is `Workflow.getVersion(changeId, Workflow.DEFAULT_VERSION, 1)`. An execution recorded before
  the guard has no marker, so on replay it takes the default path: the failure propagates, as before the guard.
  A new execution writes the marker and records. The decision is DR-28.

The flowchart below shows how `recordFailure` writes a failure record after retries.

```mermaid
flowchart TD
    A["Activity fails after its retries are exhausted"] --> B["recordFailure inserts into sq_automation_failure"]
    B --> C{"workflow_id already recorded?"}
    C -->|"No"| D["Workflow records the failure and ends normally"]
    C -->|"Yes: ON CONFLICT DO NOTHING"| E["First record for the workflow id stands"]
    B -->|"Record write fails"| F["Record activity retried, then failure propagates"]
```

### Deploying the failure record

- **Stop the old workers, then start the new ones**. The record activity adds a command to history. An
  old worker that replays a new execution sees a command it never issues, so it cannot replay it. This
  applies to `ChangeEventWorkflow`, `TransitionActionWorkflow` and `TimerWorkflow`.
- **Never deploy commit `d3c0fb5` on its own**. It records a failure with no guard. A worker
  built from it that has a record scheduled or retrying in an open execution leaves a command in history.
  The guarded code does not issue that command. If such a worker has run, drain its open executions before you
  deploy this change.
- **Flyway V12 runs first**. It creates `sq_automation_failure`. The worker also needs an
  `AutomationFailureRecorder` bean, which the Postgres persistence adapter provides, so it does not start
  without one.
- **Roll forward, not back**. A reverted worker cannot replay an execution that has already written a
  record command.
  So a rollback needs the same stop-then-start order and leaves those executions stuck.
- **Remove the guards later**. Remove each `Workflow.getVersion` guard only once no open execution predates it.
  That is, once every execution that has no marker for its change id has closed.
- **Keep `sequeless.automation.temporal.retry.maximum-attempts` above zero**. Zero means unlimited
  attempts in Temporal, so a record write that keeps failing retries forever and never ends the
  workflow.

## 5. Idempotency

`AutomationPort#ingest`'s contract requires that a second call for an already-ingested
`event.id()` must not invoke the underlying `ActionExecutor` method again. For a
`TransitionFired` event the key is the event id and the action index (see (a) and (c)). Three
independent mechanisms, at three different layers, jointly guarantee this. Deliberately
independent, so a gap in one does not silently break the guarantee.

**(a) Temporal workflow-id reuse policy (ingest layer).**
`TemporalAutomationPort.ingest` uses `event.id().toString()`, exactly, as the workflow id, and
explicitly sets `WorkflowIdReusePolicy.WORKFLOW_ID_REUSE_POLICY_REJECT_DUPLICATE` on the
`WorkflowOptions` it builds. A `TransitionFired` event uses `<eventId>:<index>` as its workflow id
instead, one per action, with the same options. This was a real bug caught during implementation through a failing
`TestWorkflowEnvironment` contract test. The bug was not a hypothetical.
The Temporal SDK's **default** reuse policy is `ALLOW_DUPLICATE`. Under that policy, starting a workflow whose previous run with the same id
had already *completed* silently starts a brand-new execution instead of raising
`WorkflowExecutionAlreadyStarted`. This re-runs the action a second time on redispatch,
exactly the bug idempotency is supposed to prevent. `REJECT_DUPLICATE` makes
`WorkflowExecutionAlreadyStarted` unconditional for any duplicate workflow id (running, completed,
or failed).
The `catch (WorkflowExecutionAlreadyStarted e)` blocks in `TemporalAutomationPort`
treat that exception as a
successful no-op.

**(b) `DefaultActionExecutor`'s own idempotent writes (action-execution layer, independent of
(a))**. Even a duplicate ingest that somehow got past the workflow-id guard cannot produce a duplicate side-effect.
The same holds for an in-process relay retry, which has no equivalent guard of its own (see (c)).
This holds because `DefaultActionExecutor` (`sequeless-automation`,
`org.sequeless.automation.core.DefaultActionExecutor`) is idempotent by construction:

- `applyAction`'s `CreateObject` case derives the new object's id deterministically (
  `UUID.nameUUIDFromBytes((row.id() + ":" + actionIndex).getBytes(UTF_8))`) rather than
  generating one randomly, and checks `ObjectStorePort#find` at that derived id first. A retried
  call finds the object already exists and returns immediately without creating a duplicate.
- `applyAction`'s `SetProperty` case resolves the target value.
  The case then compares it against the
  property's *current* value and only calls `commit` if they differ: a no-op write on retry. The `SetProperty` case is
  also a safe no-op (never `ObjectNotFoundException`) if the target object has since been deleted.
  The reason is that a retry must always be able to succeed.

**(c) The in-process adapter's own weaker, process-lifetime-only guard.**
`InProcessAutomationPort` keeps an in-memory `ConcurrentHashMap`-backed `Set<UUID>` of every
event id it has already ingested.
`InProcessAutomationPort` short-circuits a repeat call as a no-op. It has no
Temporal-style durable-engine mechanism to lean on for free, so it tracks ingested ids itself.
A `TransitionFired` event is the exception: it is tracked per `(event id, action index)` in a second
set. A `Log` action is recorded once applied, and a `Webhook` action once its delivery succeeds, so
neither repeats on a retry. A `SetProperty` or `CreateObject` action is never recorded.
Because its write commits with the claim transaction and rolls back with it, the action runs again on a retry.
This set grows unbounded for the process's lifetime and is explicitly **not crash-safe**.
A process restart forgets every id it ever saw, so a redispatch after a restart falls through to (b) as
the only remaining guard. This is an accepted limitation, not a bug. Durability across restarts is
Temporal's job; the in-process adapter exists only for tests and local development, where that
gap does not matter.

## 6. Known limitations (accepted, not fixed this phase)

- **`sq_outbox.attempts` is write-only**. The column exists from the original outbox
  migration (V1, where every insert sets it to `0`), but nothing reads or increments it. There is no
  backoff or retry-count logic keyed off it. `OutboxRelay` retries a failed row by leaving it
  unclaimed for the next scheduled tick.
  The failure increments `fail_count` (V7, DR-23), not `attempts`, and the third failure dead-letters the row (see the next item).
- **Dead-letter after three failed dispatches, with manual recovery (DR-23).**
  `PostgresOutboxPort`'s claim (behind `OutboxPort#claimNext`) orders by `occurred_at` and skips a
  dead-lettered row. A row whose `ingest()` throws, or, for an object-lifecycle row, whose recompute throws, has `fail_count` incremented after the failed dispatch rolls back.
  The increment runs in its own transaction. That increment is skipped if another relay has processed the row since the rollback.
  The increment is also skipped for a `VirtualMachineError`. If the increment itself fails, the handler's exception receives the error as a suppressed exception.
  At the third failure that transaction also stamps `dead_lettered_at` and `error`, and the rows behind it keep flowing. The claim set holds all of the outbox kinds (§2), `TransitionFired` included, so the relay can dead-letter a row of any of them this way. A dead-lettered row keeps
  `processed_at` NULL and stays in `sq_outbox`. Nothing retries it; recovery is manual (reset `dead_lettered_at`, `fail_count` and `error`). During a systemic outage, for example Temporal down, the relay can dead-letter healthy rows too.
  Any `RuntimeException` or `Error`, other than a `VirtualMachineError`, thrown inside the claim transaction after the row id is read counts as a failed dispatch.
  The relay dead-letters that row at the third failure. Such failures include a payload that fails to decode, an `OutboxEntry` validation failure, a handler exception, or a failed `processed_at` update or commit.
  A failure before the id is read (the query or the connection) names no row, so the relay does not count the failure.
- **No secondary sort key beyond `occurred_at`**. When a single transition fires multiple actions
  (such as `activate`'s `CreateObject` then `Webhook`), every row that transition produces shares the
  exact same commit timestamp. Their relative dispatch order relative to each other is therefore
  not guaranteed by the claim query.
- **Kickoff Task titles render bracketed**. `activate`'s `CreateObject` action sets the new Task's
  title from the JEXL expression `'Kickoff: ' + self.title`. Because `ex:title` has unbounded
  cardinality in the reference ontology, `self.title` binds to a JEXL `ArrayList`.
  And JEXL's `+` operator falls back to `Object#toString()` when concatenating a `String` with a `List`. So the
  rendered title is `"Kickoff: [Launch rocket]"`, not `"Kickoff: Launch rocket"`. This is
  deliberately **not** fixed.
  If `ex:title`'s cardinality is restricted to `max 1`, other,
  unrelated existing tests that rely on posting `title` as a JSON list break. If you change
  `reference.ttl`'s `ex:title` declaration, note that this bracket rendering is the reason it is
  still unbounded. Note also that "fixing" it has a wider blast radius than it looks.

The state diagram below shows how a row moves through dead-lettering and manual recovery.

```mermaid
stateDiagram-v2
    state "dead-lettered" as DeadLettered
    state "manual reset" as ManualReset
    [*] --> Unprocessed
    Unprocessed --> Failed: "Dispatch fails, fail_count increments"
    Failed --> Unprocessed: "Next scheduled tick retries the row"
    Failed --> DeadLettered: "Third failure stamps dead_lettered_at"
    DeadLettered --> ManualReset: "Reset dead_lettered_at, fail_count and error"
    ManualReset --> Unprocessed: "Relay claims the row again"
```

## 7. Running Temporal locally

`docker-compose.yml`'s `temporal` service (verified against the actual file, not paraphrased):

```yaml
temporal:
  image: temporalio/temporal:1.9.1
  command: server start-dev --ip 0.0.0.0 --ui-port 8233 --db-filename /home/temporal/temporal.db
  ports: ["7233:7233", "8233:8233"]
  volumes: ["sequeless-temporal:/home/temporal"]
  healthcheck:
    test: ["CMD", "temporal", "operator", "cluster", "health", "--address", "127.0.0.1:7233"]
    interval: 5s
    timeout: 5s
    retries: 10
```

The image runs as a non-root user (`temporal`, uid 1000) whose only image-owned writable directory
is `/home/temporal`.
The named volume is mounted there, and `--db-filename` points at a file inside it.
So the dev-server's embedded-sqlite state survives `docker compose down` (but not `docker compose down -v`). `server start-dev` is self-contained (an embedded sqlite-backed server with no
external database dependency).
And `server start-dev` auto-registers the `default` namespace the application's
`WorkflowServiceStubs`/`WorkflowClient`/`WorkerFactory` need.

Application-side configuration (`TemporalAutomationProperties`,
`sequeless.automation.temporal.*`): `target` (`host:port` gRPC target) is blank/unset by default,
which means "use `WorkflowServiceStubs.newLocalServiceStubs()`", targeting `127.0.0.1:7233` without
eagerly connecting. That is, it matches the Docker Compose service above with zero configuration.
`task-queue` defaults to `"sequeless-actions"`. The queue both `TemporalAutomationPort.ingest`
starts workflows on and `TemporalAutomationAutoConfiguration.workerFactory`'s worker polls.

**Why `temporal-spring-boot-starter` is deliberately not used**. That starter transitively pulls
Spring Boot 2.7.18 (verified through `mvn dependency:tree`).
That version is incompatible with this project's Spring Boot 4.1.1 line.
That starter risks `NoSuchMethodError`/`ClassNotFoundException` from stale bytecode, even
after this reactor's `dependencyManagement` force-upgrades the jar versions. `temporal-sdk` itself
has zero Spring dependency (confirmed through `mvn dependency:tree`, no `org.springframework`
transitives).
So `TemporalAutomationAutoConfiguration` hand-rolls its own `@AutoConfiguration`
directly against `temporal-sdk`, building `WorkflowServiceStubs`, `WorkflowClient`, and
`WorkerFactory` itself.
The same pattern is what `PostgresPersistenceAutoConfiguration` and
`JexlExpressionAutoConfiguration` already use for their own adapters.

One further operational note: `WorkerFactory.start()` is **not** lazy (unlike
`WorkflowServiceStubs`/`WorkflowClient` construction). It issues a blocking `DescribeNamespace`
gRPC call and throws if no server is reachable. `workerFactory`'s `@Bean` method catches that
failure and logs a warning rather than failing the whole Spring context.
So the application still starts. `TemporalAutomationPort` can still durably queue work through the lazy `WorkflowClient`,
even if Temporal is briefly unreachable at boot. No worker polls until a restart in that case. This
is a known gap (no retry/reconnect strategy or readiness gate), not something this change closes.

## 8. Testing notes

`TemporalTestcontainersSupport`
(`sequeless-app/src/test/java/org/sequeless/app/support/TemporalTestcontainersSupport.java`)
extends `PostgresTestcontainersSupport` and adds a `GenericContainer` running the identical image,
command, and healthcheck `docker-compose.yml` already validates: not the originally-guessed
`temporalio/auto-setup` + log-line-wait design:

```java
new GenericContainer<>("temporalio/temporal:1.9.1")
    .withCommand("server", "start-dev", "--ip", "0.0.0.0", "--db-filename", "/home/temporal/temporal.db")
    .withExposedPorts(7233)
    .waitingFor(
        Wait.forSuccessfulCommand("temporal operator cluster health --address 127.0.0.1:7233")
            .withStartupTimeout(Duration.ofSeconds(90)));
```

No `--db-filename` volume mount is needed here (unlike Compose): a Testcontainers container is
ephemeral for the JVM fork's lifetime, so there is nothing to persist. A `@DynamicPropertySource`
sets `sequeless.automation.temporal.target` to the container's mapped host:port.

**Local-HTTP-stub caveat**. `reference.ttl`'s `ex:ProjectLifecycle` state machine's `activate`
transition includes a `sq:Webhook` action targeting `https://example.org/hooks/project-activated`.
A hardcoded, unreachable external URL fails DNS resolution fast, ~10ms, in a sandboxed
environment.
So it does not stall the relay, but it obviously cannot be asserted against.
Any test that needs to assert webhook delivery/retry semantics therefore does **not** fire a transition
through the reference ontology.
That test constructs its own `TransitionFired` `OutboxEntry` directly, through a
real `ObjectStorePort#commit` call.
That test bypasses `TransitionService`/the ontology entirely.
The test uses a test automation that holds the webhook action, pointing at a local JDK `HttpServer` stub instead.

The in-process adapter makes this caveat stricter. A failing webhook throws `WebhookDeliveryException`
out of `applyTransitionFired`, which rolls back the claim transaction for the whole fired row. No
action of that row takes effect, including the kickoff `CreateObject`, and the row is dead-lettered
after three polls. `TransitionsEndToEndTest` therefore redirects the webhook to a local stand-in at the
`ActionExecutor` seam (`WebhookStandInConfiguration`), so that the `activate` row's kickoff `Task` is
created.

**Testcontainers gotcha from the acceptance tests**. Two `@SpringBootTest` classes that both
extend `TemporalTestcontainersSupport`/`PostgresTestcontainersSupport` must **not** use
byte-identical `@SpringBootTest` `properties` arrays. JUnit 5's `@Testcontainers` extension manages
the static `@Container` fields with **per-test-class** lifecycle.
They start in that class's
`beforeAll` if not already running, and they stop in that class's `afterAll`.
So a second test class gets its own fresh containers on new ports.
If that second class's Spring `properties` array is
byte-identical to the first class's, Spring's test-context cache reuses the first class's cached
`ApplicationContext`/`DataSource`.
That cached context points at a container that Testcontainers has already killed and recreated on different ports.
The stale context causes spurious connection failures
(`CannotCreateTransactionException` / connection refused).
The fix each acceptance test class uses is to intentionally diverge at least one property value (such as a `retry.maximum-attempts` override).
So each class gets its own fresh context and containers, matching what every other
Testcontainers-backed test class in this codebase already does.
A more thorough fix is a follow-up, not something this change implements.
If context-cache reuse across Testcontainers-backed classes is ever wanted, the more thorough fix adopts Testcontainers' actual "singleton container" pattern.
The singleton container pattern starts the containers from a static initializer with no `@Container`/`@Testcontainers`-managed stop.

The full acceptance picture is green under `mvn verify` for both adapters: `TransitionsEndToEndTest`
(in-process) and `TemporalAutomationEndToEndTest` (webhook-retry, crash-recovery) /
`TemporalTransitionActivationEndToEndTest` (REST guard/activate/kickoff-Task flow) for Temporal.
Kickoff Task titles render bracketed identically under both adapters (see §6): not an
adapter-specific quirk.

## 9. Trigger semantics (Phase 6 / DR-09)

Before DR-09, `sq:trigger` accepted exactly one legal value (`sq:UserAction`), and a transition could only fire from `POST /api/objects/{type}/{id}/transitions/{name}`. DR-09 widens this to a sealed `TriggerSpec` hierarchy (`org.sequeless.ontology.behaviour.api`) with a `TriggerKind kind()` discriminator (`USER_ACTION`, `ON_CHANGE`, `TIMER`, `EXTERNAL_SIGNAL`). So a transition can also fire from a
data change, a timer, or an external signal, without becoming reachable from the REST fire
endpoint.
The REST fire endpoint now rejects any transition whose `trigger().kind() != TriggerKind.USER_ACTION`
with the same `TransitionNotAvailableException`/409 an unavailable transition already gets.

- **`OnChangeTrigger`** carries `sq:watch`: zero or more forward object-property IRIs on the
  *changed* object (such as `ex:belongsToProject`, domain `ex:Task`, range `ex:Project`). Absent
  `sq:watch` means "watch self only": the transition re-evaluates when the object it is declared on
  changes directly, with no relationship hop. `sq:watch` is a **forward** relationship precisely so
  candidate resolution never needs an `owl:inverseOf` declaration: one hop, straight off the
  changed object's own property.
- **`TimerTrigger`** carries `sq:after`, a strictly-positive ISO-8601 duration (`"PT72H"`), parsed
  through `Duration.parse`.
- **`ExternalSignalTrigger`** carries `sq:signalName`, an arbitrary string matched against the name
  in `POST /api/objects/{type}/{id}/signals/{name}` (§12).

The full IRI/domain/range table is in `sq-vocabulary.md`'s "Terms in use (phase 6)" section.
The section covers only the runtime *behaviour* those terms produce.

**`fireAutomated` never throws for a stale trigger**. `TransitionService.fireAutomated(Scope, ObjectId, String transitionName, TriggerKind expected)` (`sequeless-store`, `org.sequeless.store.core.api`) is the one entry point
`DefaultTriggerEvaluator` calls, for its two automated trigger kinds, `ON_CHANGE` and `TIMER`. A
signal does not use it (§12). It re-reads the object's
*current* version itself. It re-checks the named transition both exists and departs the object's
*current* state, re-checks its guard, and confirms `transition.trigger().kind() == expected`.
`fireAutomated` returns `Optional.empty()`, silently, if any of those checks fails, rather than throwing.
The silent return is deliberate.
The outbox event that prompted the call (a change or a timer) can by now be
stale. The object can have changed, been deleted, or the guard can no longer hold.
A stale automation hint is the normal case, not an error condition. `fireAutomated` does no
authorization check either (no `Operation.TRANSITION`); it is system-triggered, not
user-triggered. When a transition *does* fire this way, it shares the exact same private commit
path `fire()` (the REST path) uses.
That path checks the guard, then commits the state move and one `TransitionFired` row that names the
transition, whose actions the adapters apply.
So an automated transition is indistinguishable, in the audit trail and in its
side-effects, from one a user fired directly.

**The timer path and the `timerKey` scheme**. No timer kind is written: a move writes only its
`TransitionFired` row, in the same `ChangeSet` as the state move. The row starts the timers that the
move begins. `TriggerEvaluator.timersStartedBy` resolves them from the behaviour, and both adapters
start one timer per resolved timer before they apply the row's actions. Each timer is keyed by
`OutboxEntry.timerKey` (`objectId + "|" + stateIri + "|" + transitionName`, where `stateIri` is the
timer transition's own `fromStateIri`, the state it waits in). That is one static method in
`spi/outbox` (`sequeless-store`, module `store-core`), shared by core and both adapters. The in-process scheduler keys its map by this string,
and Temporal uses it as the workflow id. A second start for the same key does not move the due time:
the in-process scheduler uses `putIfAbsent`.
On Temporal, `REJECT_DUPLICATE` refuses the duplicate id, so the first run keeps its due time while it is open. Once that run has closed,
a refused start leaves no timer. Leaving a timer state cancels nothing, and no adapter cancels a timer
(DR-25). When a timer fires, `DefaultTriggerEvaluator.onTimerElapsed` checks the object's current
state, and a timer whose object has left the state no-ops there. That staleness check is the only
guard, so a timer can outlive a state change by up to its duration.

The sequence below shows a `TransitionFired` row starting timers and a stale timer doing nothing.

```mermaid
sequenceDiagram
    participant Move as Transition move
    participant Relay as OutboxRelay
    participant Adapter as AutomationPort adapter
    participant Timer as Timer keyed by timerKey
    participant Eval as TriggerEvaluator
    Note over Move: Writes the state move and TransitionFired row in one ChangeSet
    Relay->>Adapter: ingest the TransitionFired row
    Adapter->>Timer: Start one timer per resolved timer
    Timer->>Eval: onTimerElapsed when the due time passes
    Eval->>Eval: Check the object's current state
    Note over Eval: Object has left the state: no-op
```

**Recompute-then-`onChange` ordering**. For a single outbox row of kind `ObjectCreated`,
`ObjectUpdated` or `ObjectDeleted`, the relay calls `DerivationRecomputer.recompute` **before** it
ingests that row.
The relay ingests the row into the automation port as an `ObjectChangedEvent`, which then calls
`TriggerEvaluator.onChange`. The relay does this for every adapter, inside the same claim. This matters
concretely: the reference
ontology's `autoClose` transition guards on `self.openTaskCount == 0`, read from *stored* props. So
the materialised count must already be fresh by the time `onChange` evaluates that guard. If it is not, the
happy path (closing the last open Task immediately makes the Project eligible to auto-close)
takes an extra hop to converge. The system still converges even if the relay ever ran them out
of order.
Recompute's own `ObjectUpdated` write re-triggers evaluation regardless, but the fixed
order makes the common case resolve in one hop instead of two. `OutboxRelay#pollOnce`'s javadoc
documents this ordering. The Temporal adapter's `ChangeEventWorkflow` runs `onChange` only.
The relay's
recompute is the one recompute for the change, so the workflow has no recompute step of its own.

## 10. Event flow

The following traces one HTTP request through to eventual convergence. A client updates a Task.
That update triggers a Project recompute and possibly an automated transition. The transition itself writes more
outbox rows that the relay drains on a later poll:

```mermaid
sequenceDiagram
    participant Client
    participant REST as REST (ObjectsController)
    participant Core as Core commit<br/>(ChangeSet: mutation + outbox rows)
    participant DB as sq_object / sq_outbox
    participant Relay as OutboxRelay (poll loop)
    participant Port as AutomationPort.ingest
    participant Recomp as DerivationRecomputer.recompute
    participant Trig as TriggerEvaluator<br/>(onChange / onTimerElapsed)
    participant TS as TransitionService.fireAutomated

    Client->>REST: PUT /api/objects/Task/{id} (status=done)
    REST->>Core: edit()
    Core->>DB: commit(Update) + ObjectUpdated outbox row
    Core-->>Client: 200 OK

    loop @Scheduled poll tick
        Relay->>DB: claimNext(DISPATCHABLE_KINDS): oldest unprocessed row
        DB-->>Relay: ObjectUpdated(Task)
        Relay->>Recomp: recompute(scope, entry)
        Recomp->>DB: read Project fresh, computeRule, commit only if changed
        Note over Recomp,DB: writes its own ObjectUpdated(Project)<br/>row if openTaskCount changed
        Relay->>Port: ingest(scope, event)
        Port->>Trig: onChange(scope, event)
        Trig->>TS: fireAutomated(Project, "autoClose", ON_CHANGE)
        TS->>DB: guard true (openTaskCount == 0, already fresh) →<br/>commit state move + TransitionFired (with its actions and timers)
        DB-->>Relay: row marked processed_at
    end

    loop next poll tick(s)
        Relay->>DB: claimNext: drains the rows fireAutomated just wrote
        Note over Relay,Port: TransitionFired → actions applied by index#59;<br/>ObjectUpdated(Project, again) → recompute finds<br/>nothing changed → loop terminates (§11)
    end
```

A signal has no row and takes no claim → dispatch step: `POST .../signals/{name}` applies its
transition in the request (§12). A timer has no row of its own: it fires through `onTimerElapsed`
when its due time passes.
The `TransitionFired` row that started it goes through the same claim → dispatch shape as any other row. Each adapter's `ingest` matches on the sealed `StoreEvent` type, with no default
branch. A `TransitionFired` row is written alongside every fired transition and names the transition
and its ontology version.
The relay claims it like any other kind, and both adapters apply its actions by index (§4) and start
its timers.

## 11. Materialised derivations (Phase 6 / DR-08)

A derived property (`sq-vocabulary.md`'s `sq:derivedBy`, DR-08) is, before materialisation, always
computed fresh on every read and never stored. So it can never appear in a `filter[...]`/`sort=`
request. DR-08 adds `sq:materialised true` on a rollup so its value is *also* kept correct in
`sq_object.props`, purely so `QueryPort` can filter and sort on it. A `GET`/browse response still
always returns the freshly recomputed aggregate, never the stored value.
Materialisation never
changes what a client reads, only what a client can query on. The client-facing contract (the 400 on filtering/sorting a
non-materialised derived property, and the one residual defect it documents) is in `derived-properties.md`'s
"Known limitations" section.

**`Recompute` is not a new outbox kind**. The same
`ObjectCreated`/`ObjectUpdated`/`ObjectDeleted` events the store already writes drive a recompute. There is no
separate `KIND_RECOMPUTE`. `DefaultDerivationRecomputer.recompute(Scope, OutboxEntry changeEvent)` (`sequeless-store`, module `store-core`)
finds every materialised rule whose `sourceTypeIri` covers the changed object's type and whose
`viaIri` is declared on it.
The recomputer resolves the target(s) (the property's current values on the changed
object).
For each `(target, propertyIri)`, the recomputer re-reads the target fresh.
The recomputer computes the rule through `DerivationPlanner.computeRule(...)`.
That is the same aggregate code path a live `GET` uses, extracted
from `DerivationPlanner.apply` specifically so read and recompute never diverge.
The recomputer commits **only if the freshly computed value differs from what is stored**.

That commit-only-if-changed check is doing two jobs at once:

1. **Correctness under concurrency**. Every recompute re-reads and re-aggregates from scratch, so
   even a racing sequence of writes always converges on the *true* current aggregate. There is no
   accumulator to get out of sync.
2. **The loop terminator**. A recompute's own commit writes a fresh `ObjectUpdated` row (same
   payload shape as any other edit), which the relay dispatches back through `recompute` again.
   If there is no equality check, that loops forever.
   With it, the second pass finds the value
   already correct, skips the commit, and the chain stops. This is the same mechanism that makes
   `autoClose`'s guard read a value that is already fresh (§9's ordering note).
   Recompute and `onChange` never need to coordinate directly.

The commit itself bypasses `ValueCoercer`/`StructuralValidator` (both of which reject a client
write to a derived property). It calls `ObjectStorePort.commit(Update(...))` directly, which is
how a materialised value stays `readOnly` to clients while core can still write it.

**Retry on `StaleObjectException`**. Because the commit targets a specific version, a concurrent
write to the same target between the read and the commit raises `StaleObjectException`.
`DefaultDerivationRecomputer` retries the *entire* read-recompute-commit cycle intra-call (so a
retry always re-reads and re-aggregates fresh. It can never converge on a stale value), configured
by:

- `sequeless.automation.recompute.retry.max-attempts` (default **8**)
- `sequeless.automation.recompute.retry.base-delay` (default **PT0.02S**, ~20ms, jittered)

If every attempt is exhausted, the exception propagates uncaught out of `recompute()`. The relay
calls `recompute()` inside its claim handler, so the claim rolls back: the row stays unprocessed,
and the next poll tick retries it. That is the recovery for both adapters, because the relay runs
the recompute before ingest for both. A row whose recompute keeps failing is dead-lettered after
three failed dispatches, so it no longer blocks the rows behind it (§6, DR-23).
`recompute` itself does not retry a second time. The Temporal `ChangeEventWorkflow` has no recompute
activity, so Temporal's retry policy never applies to the recompute.

The flowchart below shows the recompute cycle and its retry on a stale write.

```mermaid
flowchart TD
    A["Re-read the target fresh"] --> B["Compute the rule with computeRule"]
    B --> C{"Value differs from the stored value?"}
    C -->|"No"| D["Skip the commit"]
    C -->|"Yes"| E["Commit an Update for that version"]
    E -->|"StaleObjectException"| F{"Attempts left?"}
    F -->|"Yes: retry the whole cycle"| A
    F -->|"No: exception propagates"| G["Claim rolls back, row stays unprocessed"]
```

This is exactly what a 200-concurrent-Task-update load test exercises.
Settling on the correct
`openTaskCount` losslessly under real contention (20-thread pool, 200 futures)
depends on both the retry loop and the commit-only-if-changed rule holding.

**Concurrency**. The relay runs `DerivationRecomputer.recompute` once per object-lifecycle row,
inside the claim transaction, before the row reaches the automation port. The in-process adapter
has no concurrency mode of its own.
The `sequeless.automation.recompute.mode` key and its
`RETRY_ONLY`, `SERIALIZE` and `COALESCE` values were removed with the in-process recompute. The
`sequeless.automation.recompute.retry.*` keys still tune the intra-call retry loop above. When a
persistence `DataSource` bean exists, each commit inside that recompute runs in its own
`REQUIRES_NEW` transaction.
The decorator that `CoreConfiguration` puts on the recomputer's
`ObjectStorePort` provides it.
So a retried `StaleObjectException` rolls back only its own attempt and does
not mark the claim transaction rollback-only.

**The Temporal adapter has no recompute of its own, and no serialize or coalesce mode**.
A deliberate, stated scope reduction, not an oversight, and there is no
`sequeless.automation.temporal.recompute.mode` property at all. The relay's one recompute per change
event relies on `DefaultDerivationRecomputer`'s own intra-call retry, and `ChangeEventWorkflow` runs
`onChange` only. If a Temporal
equivalent of `SERIALIZE`/`COALESCE` is built, it needs a per-key
`RecomputeWorkflow` driven by `signalWithStart`. But `WorkflowClient.signalWithStart`/
`WorkflowStub.signalWithStart` in this SDK are fire-and-forget.
They start and signal a workflow but
return no handle a caller can use to learn when *that specific signal's own effect* has actually
finished. If "this event's own coalesced recompute has completed" is correlated with that fire-and-forget
shape, it needs an additional callback round-trip.
That round-trip can be a signal back from the per-key workflow, or a
side-channel activity. More new surface than this change's Temporal work took on. Adding true
serialize/coalesce support to the Temporal adapter is recorded as follow-up work, not done here.

**A datatype-inference fix this materialisation work exposed**. Persisting a materialised value and
later reading it back through a datatype-aware cast surfaced a real, general bug in
`SnapshotMapper.dataPropertyMeta` (`sequeless-ontology`, module `ontology-jena-adapter`).
The OWL reasoner's
`property.ranges()` leaks the inferred XSD supertype (`xsd:decimal`) alongside a property's own
narrower asserted range (`xsd:integer`/`xsd:long`).
The old code picked among the candidates
alphabetically (`.sorted().findFirst()`), which silently chose `xsd:decimal` (`"decimal" < "integer"`) over the correct, asserted type.
This broke `filter[openTaskCount][eq]=0` (and would
have broken sorting too) for *any* integer-typed property, derived or not, invisibly.
Before materialisation, a derived value was never persisted and never read back from `props` and cast.
The fix is a new `mostSpecificXsdIri` helper.
The helper mirrors the pre-existing `mostSpecificNamed` helper, which already handles class-hierarchy domain/range leakage.
The helper prefers the most specific XSD candidate
(`INTEGER`/`LONG` over `DECIMAL`/`DOUBLE`) rather than sorting alphabetically.

## 12. REST: the signal endpoint and the trigger wire format

**`POST /api/objects/{type}/{id}/signals/{name}`** accepts an optional, arbitrary JSON request body
(treated as an opaque map, defaulting to empty if omitted).
The endpoint returns **`202 Accepted` with no
response body**, returned only after the transition the signal names has been applied (DR-26). Its
error responses:

- `404` if the object does not exist.
- `400` (`UnknownSignalException`, `ProblemDetail` type suffix `unknown-signal`, `typeIri`/`signalName`
  properties set) if no transition anywhere on that type declares an `ExternalSignalTrigger` with that
  `signalName`. This check is **type-wide**, not scoped to the object's current state.
- `409` (`TransitionNotAvailableException`, type suffix `transition-not-available`) if no transition
  departing the object's *current* state carries that signal name (a state-less object has none).
- `409` (`TransitionNotAvailableException`, type suffix `transition-not-available`) if the first such transition's guard evaluates `false`. A name the type declares but that no transition
  departs the current state with is a 409, not a 400. The reason is that the client named a real signal.
- `409` (`StaleObjectException`, type suffix `stale-object`, `expectedVersion` property set) if a
  concurrent write changes the object between the signal's read and its commit.
- `500` if the automation half is at a different ontology version from the schema and behaviour halves
  read for the same request. One example is an ontology reload during the signal. The `IllegalStateException` is not
  mapped (HTTP 500); the client is expected to retry (DR-26).

The flowchart below shows the status codes that the signal endpoint returns.

```mermaid
flowchart TD
    S["POST /api/objects/{type}/{id}/signals/{name}"] --> A["404: object does not exist"]
    S --> B["400 unknown-signal: no transition on the type declares the name"]
    S --> C["409 transition-not-available: no transition from the current state carries the name"]
    S --> D["409 transition-not-available: first matching guard evaluates false"]
    S --> E["409 stale-object: concurrent write before the commit"]
    S --> F["500: automation at a different ontology version"]
    S --> G["202 Accepted: transition applied"]
```

When several transitions from the current state match the name, the first in transition order is
taken. If its guard fails, the request is rejected with 409; there is no fall-through to a later match.

**`signal()` runs the transition in the request**. `TransitionService.signal` (`sequeless-store`, `org.sequeless.store.core.api`; implemented by
`DefaultTransitionService`) finds the first transition departing the object's *current* state whose
`signalName` matches.
The method evaluates its guard as `fire()` does.
The method commits the transition in one `ChangeSet`, as a
user `fire()` does: the object's `Update` and one `TransitionFired` row. The adapters apply that row's
actions and start its timers afterwards, as for any fired transition (§4, §9). No outbox row is written
for the signal itself, and nothing routes it later: `TriggerEvaluator` has no `onSignal`. The request
body is validated but not recorded, and it is not bound into any guard's `ExpressionContext`.

The sequence below shows a signal that runs its transition in the request.

```mermaid
sequenceDiagram
    participant Client
    participant TS as TransitionService.signal
    participant Guard as Guard evaluation
    participant CS as ChangeSet
    participant Adapters as Automation adapters
    Client->>TS: POST /signals/name
    TS->>TS: Find the first transition from the current state with a matching signal name
    TS->>Guard: Evaluate the guard as fire() does
    TS->>CS: Commit the Update and one TransitionFired row
    TS-->>Client: 202 Accepted
    Note over Adapters: Apply the row's actions and start its timers afterwards
```

**Wire-format convention: `trigger` is the raw `TriggerKind.name()`.** `TransitionSummaryResponse`
(the DTO both the type descriptor's state-machine section and `GET
/api/objects/{type}/{id}/transitions` use) gained `trigger`, `after`, `signalName`, `watch` fields
alongside its Phase-5 `name`/`from`/`to`/`hasGuard`. `trigger` is serialized as `TriggerKind.name()`
verbatim: SCREAMING_SNAKE_CASE (`"USER_ACTION"`, `"ON_CHANGE"`, `"TIMER"`, `"EXTERNAL_SIGNAL"`),
not a lower-cased or hyphenated form. It matches `sq-vocabulary.md`'s existing description of
`sq:trigger`'s individuals being matched, on the way in, against `TriggerKind`'s own enum constant
names. `after`/`signalName`/`watch` are populated only for the trigger kind that defines them (a
`TIMER` transition has `after` but not `signalName`, and so on). They are absent, not `null`, otherwise.
The value uses SCREAMING_SNAKE_CASE (`"USER_ACTION"`, `"ON_CHANGE"`, `"TIMER"`, `"EXTERNAL_SIGNAL"`),
not a lower-cased or hyphenated form. The format matches `sq-vocabulary.md`'s existing description of
`sq:trigger`'s individuals, which the code matches on the way in against `TriggerKind`'s own enum constant
names. The DTO sets `after`/`signalName`/`watch` only for the trigger kind that defines them.
A `TIMER` transition has `after` but not `signalName`, and so on: such fields are absent, not `null`, otherwise.

**Both transition-listing endpoints filter to `USER_ACTION` only**. The type descriptor (`GET /api/types/{type}`) and the per-object transitions listing (`GET /api/objects/{type}/{id}/transitions`)
both filter their `TransitionSummaryResponse` lists down to `trigger().kind() == USER_ACTION`.
The descriptor answers "what can a client fire directly," not "every transition this state machine
defines." `StateMachineInterpreter.availableTransitions` (`sequeless-store`), by contrast, stays deliberately
unfiltered.
`fire()` and `fireAutomated()` both share it for eligibility checking.
An automated
transition must remain visible to that shared logic even though it is invisible in these two REST
listings.

**The `Clock` injection seam**. `InProcessAutomationAutoConfiguration` exposes a `@Bean @ConditionalOnMissingBean Clock clock()`, defaulting to `Clock.systemUTC()`, and
`InProcessTimerScheduler` takes that injected `Clock` rather than calling `Clock.systemUTC()`
itself. This exists specifically so a test can register its own `@Primary` mutable `Clock` bean and
call `.advance(Duration)` directly.
That makes timer-elapsed behaviour deterministically testable
without a real wall-clock wait. The same seam `AutomationContract`'s (`sequeless-automation`, module `automation-testkit`) `advanceTime(Duration)` hook
(the in-process side of it) relies on.
