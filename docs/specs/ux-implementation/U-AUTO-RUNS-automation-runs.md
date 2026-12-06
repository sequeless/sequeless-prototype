# U-AUTO-RUNS: Try it, run history, waiting counts and guard check

- Repository: sequeless-prototype (`sequeless-ui`).
- Issues: `Refs #281`. The PR body says that pending timers per object (`GET /api/objects/{type}/{id}/timers`) are not built, that derived waiting counts are offered instead, and that guard refusals and stale timers are not recorded. The owner closes or splits #281.
- Wave: 8.
- Depends on: U-AUTO-EDIT (the host file, `extension-slots.ts`, `Rule`), A-HIST (`GET /api/automation/{type}/runs` and `summary`; itself after A-STATE and A-TLABEL), A-DRYRUN (`POST .../dry-run` and `.../expressions/validate`; itself after A-TLABEL).
- Can run in parallel with: U-ONT-SAVE (it edits `testing/rules-fixture.ts`, which this unit only reads), A-DOCS.

Nothing was run while specifying: no build, test, server or `ng`. Labels: `[C]` file opened, `[R]` explorer report, `[I]` inferred.

## Goal

The two inspector tabs "Try it" and "Runs", the guard check under the condition box, and the object counts on the diagram show what the server knows. No number or verdict is made up in the browser. Done checks served: D1 (the files `demo-data`, `safe-guard` and `mock-task-lifecycle` never exist on main), D4.

What the server cannot say is said on the page, not hidden (index decision 14):
- Guard refusals and timers that find the object in another state leave no record [R: sequeless-store `store-core/src/main/java/org/sequeless/store/core/usecase/DefaultTransitionService.java:231-246`; sequeless-automation `automation-core/src/main/java/org/sequeless/automation/core/DefaultTriggerEvaluator.java:146-148`]. The Runs tab never lists them. It states this in one permanent note (copy below).
- In-process timers are not listed by the scheduler. "Waiting" is derived by the server from object states and timers, and the summary says so with `waitingDerived: true`.
- Failures of timer and change events carry no transition name [R: report 04]. They appear only under "All transitions of this type".

## Owned files

Paths below `sequeless-ui/projects/automation/src/lib/`.

| Path | Mark | Note |
|---|---|---|
| `runs/rule-runs.ts` and `.spec.ts` | new | `SqRuleRuns`, tab id `runs`, label "Runs". |
| `runs/rule-try-it.ts` and `.spec.ts` | new | `SqRuleTryIt`, tab id `try`, label "Try it". |
| `runs/guard-check.ts` and `.spec.ts` | new | `SqGuardCheck`, fills the guard-check seam. |
| `runs/automation-summary.ts` and `.spec.ts` | new | `AutomationSummary` service for one type. |
| `runs/runs-format.ts` and `.spec.ts` | new | Time, outcome and Side effect wording. |
| `state-machine-view/extension-slots.ts` | edit | Fill `EXTRA_TABS`, `GUARD_CHECK` and the body of `stateCounts`. U-AUTO-EDIT created it with empty values. |
| `state-machine-view/state-machine-view.ts` and `.spec.ts` | edit (part 2) | U-AUTO-EDIT wrote part 1. This unit adds `AutomationSummary` to the host `providers` and the spec cases below. |

Reads only: `state-machine-view/extension-slots.ts`, `rule-model.ts` (`Rule`), `rule-inspector.ts`, `UI/core-api/src/public-api.ts`, the ui-kit barrels (`SqNotice`, `SqProblemBanner`).

## Contract

### Visual reference (`git show 3020595:<path>`, folder `sequeless-ui/projects/automation/src/lib/prototype/`)

`variant-b-inspector.ts` lines 195-251 (Try it and Runs panes) and 218-235 (results), styles `:309-320`; `variant-a-rules.ts:131-144` (summary line); `variant-b-inspector.ts:50` (object count line). Sources of the made-up data: `demo-data.ts` and `safe-guard.ts`; they are not copied.

### Wire shapes (index 5.3.9, 5.3.10; client names from index 5.8)

Clients from `@sequeless/core-api` [C: names from the U-CORE unit file: `runs(type, query)`, `summary(type, days?)`, `dryRun(type, transition, request)`, `validateExpression(type, expression)`; read `public-api.ts` for the final names].
- `AutomationRunsClient.runs(type, query: RunQuery)` (`page`, `size`, `outcome: 'FIRED' | 'FAILED'`, `transition`, `objectId`) returns `PageResponse<RunResponse>`; items `{id, occurredAt, outcome: 'FIRED'|'FAILED', transition, transitionLabel, trigger, objectId, objectLabel, fromState, toState, principal, cause}`.
- `AutomationRunsClient.summary(type, days)` returns `{running, states: [{state, objects}], transitions: [{name, trigger, fired, failed, waiting, nextDueAt}], waitingDerived}`.
- `TypesClient.dryRun(type, transition, request: DryRunRequest)` with `{ state?, properties?, guard? }` returns `DryRunResponse`: `{transition, label, trigger, fromState, toState, available, reason, guard: {expression, result, error: {message, line, column} | null} | null, actions: ActionResponse[]}`. It stores nothing and runs no Side effect. `state` defaults to the transition's from-state. `guard` overrides the stored text for this call only. The response `guard` is null when the transition has no guard and none was given; the UI treats it as nullable.
- `TypesClient.validateExpression(type, expression)` returns `{valid, diagnostics: [{severity, message, line, column, length}], unknownProperties: string[]}`.
- Both expression calls cap the text at 2000 characters. The UI does not send longer text and says so.

### Behaviours to keep, with the real source

| # | Behaviour | Prototype reference | Real source |
|---|---|---|---|
| 1 | Try it: pick an object of the type, see its state and the values the condition reads, then a verdict for the selected transition and for every other transition that leaves that state, each with reason or "Allowed". | `variant-b-inspector.ts:195-237,377-407` | `ObjectsClient.browse(type, {page: 0, size: 50, sort: [], facets: [], filters: []})` for the picker; one `dryRun` per transition. The server evaluates every transition that leaves the state anyway [R: report 04]. |
| 2 | Objects in the transition's from-state are listed first, the rest under "other state". | `:212-217,570-572` | `BusinessObjectResponse.state` (short name) against the descriptor state name for the transition's `from` IRI. |
| 3 | Source badge per verdict. | `:232` | Dropped: every verdict is the server's. The pane says "The server answers for imported transitions." |
| 4 | Try it works for automatic transitions too. The prototype checked them in the browser. | `:199-203` | `dryRun` covers every trigger kind. |
| 5 | The unsaved condition is tried. | `:206` (mock) | The draft guard goes in `body.guard` for the selected transition when it differs from the imported guard. |
| 6 | Runs: one line summary ("N runs, last X ago, failed M"), then a list with time, object, detail. | `:238-251`, `variant-a-rules.ts:131-144` | `runs` for the list; `summary.transitions[]` for the numbers (`fired`, `failed` over 30 days). |
| 7 | "N waiting on this timer". | `:241-243`, `demo-data.ts:179` | `summary.transitions[].waiting`, and `nextDueAt` ("next due" with date). Text says "worked out from object states" when `waitingDerived`. |
| 8 | Object counts under each state name in the diagram and in the reading view. | `:50`, `variant-a-rules.ts:19-26` | `summary.states[]`, mapped from the state short name to the state IRI through the descriptor. |
| 9 | Outcome colours: fired, failed. The prototype also had "refused". | `:316-318` | `refused` is dropped: no record exists. |
| 10 | Guard check (new, replaces the static hint at `variant-a-rules.ts:94`). | none | `validateExpression`, 400 ms after typing stops; shows "The condition is valid.", or each diagnostic with line and column, or "Unknown properties: x." |

### Copy that states the gaps

- Runs note, always shown above the list: "Runs shows transitions that fired and automatic Side effects that failed. The server keeps no record of transitions refused by a condition, or of timers that found the object in another state."
- Waiting note under the count: "Worked out from the states of objects and the timer length. It is not read from the scheduler."
- Not imported: "This transition is not on the server yet. Import it to try it and to see its runs."
- Not running: the host (U-AUTO-EDIT, from `SettingsClient`) owns the not-running notice (ruling 15). This unit shows no notice of its own. Inside the Runs tab it only labels the waiting count as derived.

### Seams (types in `state-machine-view/extension-slots.ts`)

The bindings live in `extension-slots.ts`; the host only passes them on. This unit changes:
1. `EXTRA_TABS` becomes `[{ id: 'try', label: 'Try it', component: SqRuleTryIt }, { id: 'runs', label: 'Runs', component: SqRuleRuns }]`.
2. `GUARD_CHECK` becomes `SqGuardCheck`.
3. `stateCounts(descriptor)` returns a computed map from state IRI to object count, using `inject(AutomationSummary).summary()` and the descriptor's `states[].{name, iri}`. `AutomationSummary` is added to the host `providers`.

Each tab component declares inputs `rule: Rule`, `typeName: string`, `descriptor: TypeDetailResponse | null`. The guard check declares `expression = input.required<string>()` and `typeName = input.required<string>()` (the seam type is `InputSignal<string>`).

### Other behaviour

- `AutomationSummary`: one instance per host. Loads `summary(type, 30)` when the type changes, when `OntologySession.importRevision()` changes, and on `refresh()`. Exposes `summary()`, `error()`, `loading()`. No polling. A failed call leaves counts null and shows no counts; it does not block the page.
- "Imported" means the descriptor has a transition with the rule's `name`. A rule that is new or renamed since import has no runs and no dry run.
- `SqRuleRuns` offers a filter All, Fired, Failed (`outcome`), a toggle "This transition" or "All transitions of this type" (drops `transition`), "Show more" for the next page (size 20), and "Refresh". The object link goes to `/objects/<type>/<objectId>`.
- Time is shown relative ("12 min ago", "3 h ago", "2 d ago") with the ISO time in a `title` and `<time datetime>`.
- Side effects in a dry run are worded by `runs-format.ts`: LOG "Write a log line" with the text; WEBHOOK method and URL; SET_PROPERTY `property = value or expression`; CREATE_OBJECT "Create a `<type>` with N fields".
- An `ApiError` from any call shows `sq-problem-banner` inside that pane only.

## Steps

1. `runs-format.ts`: `agoText`, `outcomeText`, `describeApiAction`. Check: `runs-format.spec.ts`.
2. `automation-summary.ts`. Check: its spec (loads once, reloads on import revision, error leaves counts null).
3. `guard-check.ts`: debounce with a timer cleared on destroy; ignore stale answers; no call for empty or over-long text. Check: `guard-check.spec.ts` with fake timers.
4. `rule-try-it.ts`. Check: its spec.
5. `rule-runs.ts`. Check: its spec.
6. Fill `extension-slots.ts` and add the `AutomationSummary` provider to the host. Check: `state-machine-view.spec.ts` new cases.
7. Search for stragglers: `git grep -nE "demo-data|safe-guard|mock-task|DemoRun|statesMocked|variant=" -- sequeless-ui` must print nothing.

## Tests required

Gate: from the repository root, `npm run ci:ui` (it runs `npm ci`, lint, unit tests and the production build inside `sequeless-ui`). E2E is not edited; no Playwright spec covers `/automation` [C]. Nothing was run while specifying.

New cases by name (stub clients with `vi.fn`):
- `rule-try-it.spec.ts`: lists from-state objects first; picking an object calls `dryRun` for the selected transition and for each other transition leaving the state; the draft guard is sent only when it differs; over-long guard sends nothing and says so; guard error shows message, line and column; Side effects are worded; a not-imported rule shows the import hint and no picker; an `ApiError` shows a banner; `ObjectsClient.transitions` is never called.
- `rule-runs.spec.ts`: first page loads with the transition name; outcome filter changes the query; the "All transitions" toggle drops `transition`; "Show more" appends page 1; waiting and next-due text; derived note shown when `waitingDerived`; the gap note is always present; not-imported hint; summary failure still shows the list.
- `guard-check.spec.ts`: empty text makes no call; 400 ms debounce; valid result; diagnostics with line and column; unknown properties warning; stale answer ignored; failure shows "The check could not run." and does not block typing.
- `automation-summary.spec.ts`: as in step 2.
- `runs-format.spec.ts`: minutes, hours and days; each Side effect kind.
- `state-machine-view.spec.ts`: the inspector receives the two extra tabs; the guard check is rendered under the condition box and the static hint is gone; counts reach the diagram keyed by IRI; the host shows no second not-running notice.

## Acceptance checks

1. `git grep -nE "demo-data|safe-guard|mock-task|DemoRun|statesMocked" -- sequeless-ui` exits 1 with no output.
2. `git grep -n "AutomationRunsClient" -- sequeless-ui/projects/automation/src/lib/runs ':!*.spec.ts'` exits 0. EXPECTED TO FAIL BEFORE CHANGE.
3. `git grep -nE "dryRun|validateExpression" -- sequeless-ui/projects/automation/src/lib/runs ':!*.spec.ts'` exits 0. EXPECTED TO FAIL BEFORE CHANGE.
4. `git grep -nE "\.transitions\(" -- sequeless-ui/projects/automation/src` exits 1.
5. `git grep -n "Math.random\|mulberry" -- sequeless-ui/projects/automation/src` exits 1 (no invented numbers).
6. D1 command from the index exits 1. D4 gate exits 0.

## Not in this unit

- The editor, the reading view, the inspector shell and the seams: U-AUTO-EDIT.
- Pending timers per object and recording of refusals and stale timers: left out on purpose (index Section 9). #281 stays open or is split by the owner.
- Import errors and `If-Match`: U-ONT-SAVE.
- Live updates or polling of runs.

## Rollback

Revert the PR. The seams in the host return to empty. Nothing is published.

## If blocked

- Client method names differ from the shapes above: read `UI/core-api/src/public-api.ts` and adapt call sites. Do not edit core-api (R3).
- `RunResponse.fromState` and `toState` are short state names (A-HIST). Show the descriptor state `label` when the name matches, else the name. The same names go into `DryRunRequest.state`.
- `dryRun` answers 404 with problem `transition-not-found` for a transition the server does not have (A-DRYRUN). Treat it like "not imported": show the import hint, not an error banner. A 400 (unknown state or property, guard over 2000 characters) shows the banner with the server's detail.
- `summary.states[].state` is a short state name (index 5.3.9). `stateCounts` matches it to descriptor `states[].name` and keys the map by that state's `iri`. A name with no match is ignored.
- The browse of 50 objects misses the object a user wants: leave it; say in the pane "Showing the first 50 objects." Do not add paging here.
- The host file changed after U-AUTO-EDIT merged: rebase on it; touch only `extension-slots.ts`, the `AutomationSummary` provider and the spec cases.
