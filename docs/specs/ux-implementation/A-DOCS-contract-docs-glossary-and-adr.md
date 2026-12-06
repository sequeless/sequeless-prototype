# A-DOCS: REST contract, configuration, glossary and ADR 0001

- Repository: sequeless-prototype. Documentation only; no Java or TypeScript changes.
- Issues: none. The PR body says `Unit: A-DOCS` and that it serves done check D10.
- Wave: 7.
- Depends on: A-JSONLD, A-HIST, A-DRYRUN, A-IMPORT, A-SUGGEST, A-VOCAB, as the index says. Through them it also follows A-OPS, A-LABELS, A-DESC, A-FILTER, A-RELATED, A-STATE and A-TLABEL, so every API unit has merged. Check with `git log` that each of the fifteen API units of index 6.1 has a merged PR before starting.
- Can run in parallel with: every UI unit.

Path shorthands (`APP/`, `APPT/`) are defined in the index. Nothing was run while specifying this unit: no build, test or server.

## Goal

The documents say what the merged code does. `docs/overview/contracts/rest-api.md` lists every new endpoint, parameter, member, status code and problem type. `docs/configuration.md` lists the three new keys. `GLOSSARY.md` has the new terms below. ADR 0001 records the JSON-LD decision. Serves D10 (`git grep -n "dryRun" -- docs/overview/contracts/rest-api.md` exits 0).

## Owned files

| Path | Action |
|---|---|
| `docs/overview/contracts/rest-api.md` | edit |
| `docs/configuration.md` | edit |
| `GLOSSARY.md` | edit (add six terms) |
| `docs/adr/0001-one-body-for-json-and-json-ld.md` | new (from `docs/adr/_template.md`) |
| `docs/architecture/sq-vocabulary.md` | edit: the `sq:label` row (line 27) says the label falls back to the local name; that is false for a `sq:Transition` node. Say that `sq:label`, then `rdfs:label`, on a `sq:Transition` node fills `Transition.label()`, that no fallback applies, and that the app humanises the name. Make the matching change in the transition mapping row |
| `docs/architecture/query-port.md` | edit: one "See also" sentence placed after the closing fence of the code block that starts at line 98 (the line is inside a fence) that points to the REST contract for the `filter` text, `expand` and the `state` field |
| `docs/overview/repository-landscape.md`, `docs/build-notes.md` | edit: replace each statement that the prototype uses BOM 0.6.0 by the BOM version in the root `pom.xml` after A-BOM2 (find the lines with `git grep -n "0\.6\.0" -- docs`); in `repository-landscape.md` the pin table of the section around line 102 compares 0.6.0 with highest tags, so rewrite its lead sentences and leave the table dated "as of 0.6.0" |

Reads only: the merged code and tests of every API unit, the unit files `A-*.md` in this directory (their Contract sections are the draft text), `docs/agents/domain.md` (do not add DR-NN sections `[C]`), `docs/architecture/02-decision-records.md` DR-37 (do not edit it).

Rule for every sentence: if the merged code differs from a unit file, write what the code does. Use plain sentences of at most 25 words, active voice, no contractions, no em dashes. Use the glossary terms and avoid the words under "Avoid". Write "Side effect" in prose; `actions` appears only as a wire member name.

## Changes to `docs/overview/contracts/rest-api.md`

Section by section, in file order.

1. Status line (line 3). Replace the commit with the commit the PR branches from. Say only that the rows and sections this PR writes were checked against that commit; do not claim the whole page was re-checked.
2. Introduction (lines 5 to 7). The controller count rises. Name the new classes: `FilterCompletionController` (A-FILTER), `ObjectSuggestionsController` (A-SUGGEST), `ObjectNeighbourhoodController` (A-RELATED), `VocabularyController`, `SettingsController` (A-VOCAB), `AutomationRunsController` (A-HIST), `TransitionDryRunController`, `ExpressionValidationController` (A-DRYRUN), `TypeContextController` (A-JSONLD). Keep the existing line citations. Add the new class names; do not re-check or strip the old citations.
3. Endpoints table. Keep the existing `(line N)` citations; rows you add cite the class and method name only. Add rows in this order after the matching existing row:
   - `GET /api/objects/{type}/filter-completion` (A-FILTER; 200, 400, 404).
   - `GET /api/objects/{type}/properties/{property}/suggestions` and `.../range` (A-SUGGEST; 200, 400, 404).
   - `GET /api/objects/{type}/{id}/neighbourhood` (A-RELATED; 200, 400, 404).
   - `GET /api/types/{type}/context` (A-JSONLD; 200, 404).
   - `POST /api/types/{type}/transitions/{name}/dry-run` (200, 400, 404) and `POST /api/types/{type}/expressions/validate` (200, 400, 404) (A-DRYRUN).
   - `GET /api/vocabulary`, `GET /api/settings` (A-VOCAB; 200).
   - `GET /api/automation/{type}/runs`, `GET /api/automation/{type}/summary` (A-HIST; 200, 400, 404).
   Change these rows: browse (new parameters `filter`, `expand`; `facets` and `sort` accept `state`; add 406), read (`expand`; 406), transitions list (response elements carry `label`), `GET /api/types/{type}` (properties carry `filterable`, `sortable`, `operators`; transitions carry `label`, `guard`, `guardMessage`, `actions`), `GET /api/ontology` (header `ETag`), `POST /api/ontology` (query `mode=dryRun`, header `If-Match`, status codes 200, 400, 409, 422, 428).
4. Global errors table. Add rows, each naming its handler class instead of a line number: `invalid-filter` 400 (A-FILTER, `ApiExceptionAdvice`); `invalid-expression` 422 (`ExpressionErrorAdvice`); `transition-not-found` 404 (`ExpressionErrorAdvice`); `stale-ontology` 409 with `currentVersion` and `precondition-required` 428 for the ontology (`OntologyApiExceptionAdvice`); `invalid-query` 400 for the runs endpoints (`AutomationRunsAdvice`); `not-acceptable` 406 (`JsonLdNotAcceptableAdvice`). Change the `OntologyException` row: the body issues now carry `code`, `line` and `column`. Add one sentence: an expression that fails while a guard runs answers 422, not 500 (the one behaviour change).
5. "ETag and If-Match". Add rule 9 "Ontology": `GET /api/ontology` carries `ETag` with the Ontology version; `POST` accepts `If-Match` (quotes optional, `*` allowed); a mismatch is 409 `stale-ontology`; a missing header is allowed unless `sequeless.ontology.require-if-match` is true, then 428; a dry run ignores the header; two app instances can still race (A-IMPORT).
6. New sections after "ETag and If-Match", one per topic. Each states request, response, status codes and one example, copied from the Contract section of the named unit file and corrected to the merged code:
   - "Filter language and completion" (A-FILTER, including one-hop paths, the 1000-id cap, the completion response with `complete`, `replaceFrom` and `replaceTo`).
   - "State as a field" (A-STATE).
   - "Operators per property" (A-OPS: `filterable`, `sortable`, `operators`).
   - "Relationship references and facet buckets" (A-LABELS: `references`, bucket `id` and `label`).
   - "Related objects and neighbourhood" (A-RELATED, with the 3-name, 200-object and 50-item limits).
   - "Suggestions and ranges" (A-SUGGEST, with `approximate`).
   - "Type descriptor" (A-DESC and A-TLABEL: guard, guard message, Side effects, labels, and the exposure note of decision 22).
   - "Vocabulary and settings" (A-VOCAB: parameters carry `choices`, `null` or a list of `value` and `label`; criterion operators carry `iri`; the settings whitelist).
   - "Automation runs" (A-HIST; say that pending timers per object, guard refusals and stale timers are not offered or recorded).
   - "Dry run and validation" (A-DRYRUN).
   - "Ontology import" (A-IMPORT: error positions, `mode=dryRun`; an accepted dry run has `dryRun: true` and `accepted: true` meaning the document would be accepted, and no `ETag`; an accepted import returns the new `ETag` header).
   - "JSON-LD and Turtle" (A-JSONLD, with the security note: JSON `@id` values are relative and never use the `Host` header; a Turtle response needs an absolute base, so without `base-iri` it uses the request URL and carries `Cache-Control: no-store`; a deployment that serves RDF to others sets `base-iri`; the keys, the context endpoint, the Accept table, the Turtle base rule, the flag). Include the Project example of the A-JSONLD unit in short form.
7. "Sequence diagrams" and "Transition request lifecycle": no change.
8. "OpenAPI": add one sentence that every new endpoint appears in the generated document without further work.
9. "Discovery documents": replace the paragraph that starts "Not built:". Object-level JSON-LD, Accept negotiation and `sequeless.api.base-iri` are now built; point to the new section. Still not built: collections with `hydra:search`, Hydra Operations, links from the entry point to the resources.
10. "Link header": no change. The new controllers are in `org.sequeless.app.rest`, so they carry it; say so in one sentence.

## Changes to `docs/configuration.md`

Add a section "API options" after "API base path", with a table (key, default, effect):

| Key | Default | Effect |
|---|---|---|
| `sequeless.api.json-ld.enabled` | `true` | Adds `@context`, `@id` and `@type` to object, page and type bodies, serves `GET /api/types/{type}/context` and accepts `Accept: text/turtle`. `false` removes all three. |
| `sequeless.api.base-iri` | unset | Makes `@id` and `@context` absolute and sets the Turtle base. Unset gives path-only identifiers. Set it in production. |
| `sequeless.ontology.require-if-match` | `false` | When `true`, `POST /api/ontology` without `If-Match` answers 428. |

Say in one sentence that `GET /api/settings` shows a fixed subset of these settings and never a credential. Keep the existing sentence that the discovery routes have no switch. Do not change the adapter table.

## ADR 0001 (`docs/adr/0001-one-body-for-json-and-json-ld.md`)

Use the template. Title `# 0001. One response body that is plain JSON and JSON-LD`. Status `accepted`. Date: the date of the PR. Text:

- Context: DR-37 made the Hydra discovery surface additive and left object-level JSON-LD and `Accept` negotiation for a later slice. The UI needs plain JSON. Integration clients and language-model tools want a graph. A separate RDF endpoint would duplicate every route.
- Decision: "We will serve one body per resource. It stays plain JSON and gains `@context`, `@id` and `@type`, so it is also JSON-LD. A per-type context document uses `@nest` for `properties` and `references`. `Accept: text/turtle` returns the same graph as Turtle, converted inside the app. Jena stays out of the `rest` packages. A flag turns the feature off. Identifiers are relative until `sequeless.api.base-iri` is set."
- Consequences: no SPARQL and no RDF store; Turtle is a view of one response. A relationship value appears twice in the graph, as a bare id literal and as a link. A property named like an envelope term is left out of the context. The Turtle base falls back to the request origin when no base IRI is set, so those responses are not cacheable. DR-37 decisions (a) to (c) still hold; its "Not implemented on main" note is out of date and the DR log is not edited (`docs/agents/domain.md`). Reversal: dedicated RDF endpoints.

## Glossary: proposed terms (add to `GLOSSARY.md`)

Insert the first four under `### API`, after **Discovery surface**, and the last two under `### Automation`, after **Side effect**. Use the glossary's format: bold term and colon, definition line, `_Avoid_:` line.

```
**Type descriptor**:
The description of one object type that the API serves: its properties and their flags, and its state machine with guards, guard messages and Side effects. It is the Schema and the Behaviour of one type in one response.
_Avoid_: type metadata, meta-model

**Reference**:
A relationship value shown with the id, the type and the display label of the object it points to, so a reader needs no second Read.
_Avoid_: link, foreign key

**Context document**:
The JSON-LD context of one object type. It maps each property short name to its property IRI, so a response body reads as RDF.
_Avoid_: schema (when meaning the context), mapping file

**Vocabulary catalogue**:
The list of terms an Ontology author may use, with a label and a description for each: datatypes, property flags, trigger kinds, Side effect kinds, derivations and criterion operators.
_Avoid_: reference data, enum list
```
```
**Run**:
One recorded outcome of an automated transition: fired or failed. A Run comes from what the Store already records, so a guard refusal and a stale timer leave no Run.
_Avoid_: execution, job, history entry

**Dry run**:
A check that reports what would happen and changes nothing. A transition dry run evaluates the guard and lists the Side effects without running them. An Ontology dry run builds and checks a document without making it the active Ontology version.
_Avoid_: preview, simulation, test run
```

## Steps

1. Confirm that every API unit of index 6.1 is merged (fifteen: A-BOM1, A-BOM2, A-OPS, A-LABELS, A-VOCAB, A-SUGGEST, A-DESC, A-FILTER, A-RELATED, A-STATE, A-TLABEL, A-HIST, A-DRYRUN, A-IMPORT, A-JSONLD). Read each unit file's Contract section and the merged controller and test for it.
2. Edit `rest-api.md` as listed above, one numbered item per commit-sized pass. U-CORE wrote its TypeScript types from the prose contracts of the index before the API units landed. Compare the JSON keys of each merged end-to-end test with the matching U-CORE type (`sequeless-ui/projects/core-api/src/lib/models/index.ts`, and the client files). Write every difference (for example a member that is `null` in one and absent in the other) into `rest-api.md` as the rule that the code follows, and list the differences in the PR body so the owner can ask for a U-CORE follow-up. Check after each: every path and member you wrote exists in the code (`git grep -n` for the path or the member).
3. Edit `configuration.md`. Check: the three keys occur in `application.yaml` or in an `@Value` or `@ConditionalOnProperty` (`git grep`).
4. Add the six glossary entries. Check: none uses a word from another entry's "Avoid" line in a way that contradicts it.
5. Write ADR 0001. Check: it has Status, Date, Context, Decision, Consequences, and the Decision uses "We will".
6. Edit `sq-vocabulary.md`, `query-port.md`, `repository-landscape.md` and `build-notes.md` with the minimal changes named above. Check: `git grep -n "0\.6\.0" -- docs` shows only the dated table.

## Tests required

None. The Java gate (D3) is unchanged because no Java file changes; CI runs it anyway. E2E is not touched.

## Acceptance checks

1. `git grep -n "dryRun" -- docs/overview/contracts/rest-api.md` exits 0. EXPECTED TO FAIL BEFORE CHANGE (D10).
2. Every new path is documented. In the repository root:
   `for p in filter-completion '/suggestions' '/range' neighbourhood '/vocabulary' '/settings' 'automation/{type}/runs' 'automation/{type}/summary' dry-run 'expressions/validate' 'types/{type}/context'; do git grep -qF -e "$p" -- docs/overview/contracts/rest-api.md || echo "MISSING $p"; done`
   Pass: no output. Fail: any `MISSING` line. EXPECTED TO FAIL BEFORE CHANGE.
3. `git grep -nE "sequeless\.api\.json-ld\.enabled|sequeless\.api\.base-iri|sequeless\.ontology\.require-if-match" -- docs/configuration.md` prints at least three lines. EXPECTED TO FAIL BEFORE CHANGE.
4. `git grep -nE "^\*\*(Type descriptor|Reference|Context document|Vocabulary catalogue|Run|Dry run)\*\*" -- GLOSSARY.md` prints six lines. EXPECTED TO FAIL BEFORE CHANGE.
5. `git ls-files docs/adr` lists `docs/adr/0001-one-body-for-json-and-json-ld.md`.
6. `git grep -nE "[/]Users[/]|[/]tmp[/]|DR-38" -- docs GLOSSARY.md` prints nothing (no machine path, no new DR number).

## Not in this unit

- Other stale line references in `rest-api.md` (index Section 9).
- A DR-NN entry, and edits to DR-37.
- Updating the artifact pin table of `repository-landscape.md` to new versions (only the sentences that say the prototype uses 0.6.0 change).
- UI documentation and `docs/e2e-tests.md` (U-E2E).

## Rollback

Revert the PR. Documents only.

## If blocked

- An API unit is not merged: wait. Do not write its section from the unit file and do not claim it as built.
- A glossary term clashes with a term added by another PR: keep the existing definition and drop the proposal; say so in the PR.
- The merged code differs from this spec: the code wins; list each difference in the PR body.
