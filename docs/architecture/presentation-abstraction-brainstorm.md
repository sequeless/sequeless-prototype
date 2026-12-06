# Presentation abstraction: brainstorm findings

- **Date:** 2026-12-06
- **Status:** brainstorm. No decision has been taken. Nothing here is a decision record, and nothing was changed in code.
- **Origin:** the UX prototype on branch `prototype/ux-variants` and the gap issues it filed (#271 to #277, #280, #282, #285 to #287). The prototype's verdicts, and the API gaps the chosen variants depend on, are in #290.

**Where the cited files are.** UI files under a `prototype/` folder in `sequeless-ui/` exist only on the branch `prototype/ux-variants`, not on `main`. In this document those are `hints.ts`, `turtle-helpers.ts`, `automation-editing.ts`, `demo-data.ts`, `filter-dsl.ts` and `proto-browse.store.ts`. The Java classes, `reference.ttl`, `browse-columns.ts` and `query-capabilities.ts` are on `main`. `sq-schema.ttl`, `sq-behaviour.ttl`, `schema-contract`, `query-field` and `filter-core` belong to the sibling repositories `sequeless-ontology`, `sequeless-query` and `sequeless-filter`.

**Markers.** **[verified]** means read in code, docs, an issue or a sibling repository. **[assumption]** means an inference. **[illustrative]** means invented for the example.

## The short version

**The main idea.** The system does not lack presentation knowledge. It has it in four places that do not meet, and none of them is published whole:

1. `GET /api/types/{type}` (`TypeDetailResponse`): labels, order, group, hidden, flags, cardinality, datatype. No descriptions, operators, constraints or controls.
2. The ApiDocumentation at `GET /api/doc` (on `main`, not on the prototype branch): the same types again as JSON-LD, with only title, required and writable.
3. The `Field` contract in `sequeless-query`: label, description, a language tag, filterable/facetable/searchable/sortable, allowed and denied operators, paths that cross relationships, and a request that takes a `Locale`. The host uses it internally and publishes none of it.
4. `sequeless-filter`: an operator registry, `FilterSchemaProvider.availableOperators(field)` and `suggestValues(field, operator, partial)`, plus cursor-aware completion. Not exposed over REST.

So the recommendation is not "adopt JSON-LD" or "adopt SHACL". It is: **build one server-side description of a type (a "descriptor"), composed from those four sources plus the SHACL shapes the validator already reads, and publish it in plain JSON first. Treat JSON-LD/Hydra, JSON Schema and later GraphQL as other spellings of the same descriptor, not as its source.** Author the presentation in the Ontology (it is already Turtle), using SHACL's own words where they mean exactly what is needed, and `sq:` words where nothing standard exists.

**What to try first.** A slice whose success test is deletion: make `GET /api/types/Task` and `GET /api/objects/Task` rich enough that the UI can delete its operator table (`browse-columns.ts`), its filterable/sortable table (`query-capabilities.ts`) and the prototype's id-to-label lookup (`proto-browse.store.ts`). Details are in "Three directions" below.

**What JSON-LD is and is not here.** It is a good, cheap, already-decided (DR-37) second representation that gives every object and every property a global name and makes relationships real links. It carries none of the presentation: no labels, order, controls, operators, available operations or messages. It answers "what is this data" for machines, not "how do I show and operate it".

**What was checked against a running app.** The Discovery surface on `main` was exercised live on 2026-12-06: `GET /api/entrypoint` and `GET /api/doc` answer as JSON-LD, with one `hydra:Class` per type carrying title, required and writable; API responses carry the `Link` header pointing to `/api/doc`; `/api` itself returns 404. No other response was checked live. Every other response shape below comes from the Java records and `docs/overview/contracts/rest-api.md`.

---

## What the evidence shows

- **The same table exists four times.** Operators per datatype live in the host (`DefaultObjectQueryService.operatorApplicable`), in the UI (`OPERATORS_BY_DATATYPE` in `browse-columns.ts`), in `filter-core`'s operator registry, and again in the prototype's `filter-dsl.ts`. #275 already records that two of them disagree. [verified]
- **Constraints exist but the form cannot see them.** `reference.ttl` has a SHACL shape giving `estimatedHours` a range of 0 to 1000. `TypeDetailResponse` has no field for constraints, so a form learns the range only by being rejected. [verified]
- **The vocabulary does not describe itself.** `sq-schema.ttl` declares the `sq:` terms with ranges and a few engineering comments, no labels and no user-facing descriptions. That is why the prototype's `hints.ts` (about 50 hand-written entries with "what it is" and "what changing it does") and `turtle-helpers.ts` (plain names and a value kind for each of about 40 predicates) exist. [verified]
- **Order is global, not per type.** `sq:displayOrder` sits on the property, so "a field has one position number, shared by every type that has it" (the prototype's own hint text). The card heading is "the first visible field", which is a different thing from `sq:displayLabel`. Both are UI conventions, not data. [verified]
- **"What can I do" exists for one thing only.** `TransitionResponse` is `{name, available, reason}`. There is no equivalent for edit, delete or create, and no label. [verified]
- **Validation errors already point at a field.** `ViolationResponse` is `{property, propertyIri, message}`. That part of the question is mostly solved; what is missing is authored messages and a stable code. [verified]
- **Language is anticipated but not carried.** `query-field` has `LocalizedText(value, languageTag)` and a `Locale` on the request; the REST records carry a single `String label`. [verified]
- **JSON-LD is already a decision.** DR-37: additive only, JSON-LD on `Accept: application/ld+json` in a later slice, a Hydra subset of the Discovery surface plus a collection with search plus operations, inline context, no new port, and it names the risk that Hydra is a draft. Built so far: the entry point, the ApiDocumentation and the Discovery link (a `Link` header). [verified, and checked live as described above]
- **The chosen UI variants depend on these gaps.** #290 lists, for each winning variant, what the prototype fakes in the browser: related objects and filtering across relationships, reference labels, the filter text over REST with completion, state as a Field, transition labels, and vocabulary and settings descriptions. [verified]

---

## The candidates

### 1. Fill the type descriptor (deliberately small)

**Idea.** Keep today's JSON. Add to each property what the server already knows: description, `filterable`, `sortable`, `operators`, a suggested control, constraints, and add `state` as a described built-in field. Add `label` to transitions. No new concept.

**Example** (`GET /api/types/Task`, new keys only) [illustrative values]:

```json
{ "name": "Task", "label": "Task", "description": "A piece of work for one person.",
  "titleProperty": "title",
  "properties": [
    { "name": "status", "label": "Status", "description": "Where the task stands.",
      "datatype": "STRING", "control": "select",
      "allowedValues": [{"value":"open","label":"Open"},{"value":"blocked","label":"Blocked"}],
      "filterable": true, "sortable": true, "operators": ["eq","ne","in","isnull","notnull"] },
    { "name": "estimatedHours", "datatype": "DECIMAL", "control": "number", "min": 0, "max": 1000,
      "operators": ["eq","ne","gt","gte","lt","lte","isnull","notnull"] },
    { "name": "assignedTo", "kind": "relationship", "target": "Person", "control": "reference",
      "operators": ["eq","in","isnull","notnull"] },
    { "name": "state", "builtIn": true, "label": "State", "control": "select", "facet": true } ] }
```

**Closes.** #275, #286 (label part), #280 (if the guard and the Side effects are added), the descriptor half of #271.

**Cost.** Host only: `TypeResponseMapper` plus a read of the `Field` capabilities in `sequeless-query` and the operator registry in `sequeless-filter`, so the host's own `operatorApplicable` table can go. Additive, so no migration. More hand-written TypeScript (DR-20).

**Does not solve.** Relationships, available operations, per-type ordering, the admin editors, language.

### 2. A reference is always `{id, label}` (the smallest idea)

**Idea.** One convention everywhere: wherever the API returns a pointer to another object (a property value in an Object view, a Facet bucket, an audit user), it returns the id and the display label together. The label comes from the target's `sq:displayLabel` property, which the server already resolves for Facet buckets.

**Example.** [illustrative values]

```json
"properties": { "title": "Draft the proposal",
  "assignedTo": {"id": "fb2a5b39-…", "type": "Person", "label": "Ada Okafor"} }
"facets": { "assignedTo": [ {"value": "fb2a5b39-…", "label": "Ada Okafor", "count": 8} ] }
```

**Closes.** #272 fully; removes the prototype's 200-object lookup.

**Cost.** A join or batch lookup in the host's query package. This one is **not additive** for Object views: `"assignedTo": "<uuid>"` becomes an object. Options: a `labels` map beside `properties` (additive), or an opt-in `refs=full`. Facet buckets change the meaning of `value` (label today, id after); DR-22's bucket order would then be by label, with the id as tie-break.

**Does not solve.** The related object's own fields (#287).

### 3. Expand and filter along paths

**Idea.** One path notation, dots between relationship names, used in three places: `expand=`, `fields=` and the filter text. It is the notation `sequeless-filter` already parses and `FieldPath` in `query-field` already models (default depth limit 3). This is the common core of JSON:API `include`, OData `$expand` and GraphQL nesting, without adopting any of them.

**Example.** `GET /api/objects/Task?expand=belongsToProject.owner&fields=title,belongsToProject.owner.name&filter=belongsToProject.owner.name is 'Ada Okafor'` [illustrative]

```json
{ "id": "7c1…", "type": "Task", "properties": { "title": "Draft the proposal",
    "belongsToProject": { "id": "p1…", "type": "Project", "label": "Website relaunch",
      "properties": { "owner": { "id": "fb2a…", "type": "Person", "label": "Ada Okafor",
                                 "properties": { "name": "Ada Okafor" } } } } } }
```

An expanded reference is the candidate 2 shape with `properties` filled in, so clients need one code path.

**Closes.** #287 (expand and one-hop filter); #285 and #273 (accepting the filter text gives OR and parentheses). With a completion endpoint over `CompletionEngine` it removes the prototype's second parser. #274 if `suggestValues` is backed by distinct values.

**Cost.** The real work is in `sequeless-query` (joins over the JSONB table, sort on a joined value) and in the host's query package (DR-33 puts Browse and Read there). The inverse direction ("12 tasks" on a Project) needs a count, which a rollup property already gives where one is declared.

**Does not solve.** A neighbourhood graph view (a separate graph endpoint, the second ask in #287); presentation of the expanded object (that is the descriptor's job).

### 4. JSON-LD as a second object representation

**Idea.** On `Accept: application/ld+json`, serve the same object with a context generated from the Ontology. Property names stay short, each maps to its ontology IRI, and relationships become links. Already planned by DR-37.

**Example.** [illustrative]

```json
GET /api/contexts/Task
{ "@context": { "ex": "…", "xsd": "http://www.w3.org/2001/XMLSchema#",
    "Task": "ex:Task", "title": "ex:title",
    "dueDate": {"@id": "ex:dueDate", "@type": "xsd:date"},
    "assignedTo": {"@id": "ex:assignedTo", "@type": "@id"},
    "belongsToProject": {"@id": "ex:belongsToProject", "@type": "@id"} } }

GET /api/objects/Task/7c1…      Accept: application/ld+json
{ "@context": "/api/contexts/Task", "@id": "/api/objects/Task/7c1…", "@type": "Task",
  "title": "Draft the proposal", "dueDate": "2026-12-20",
  "assignedTo": "/api/objects/Person/fb2a…",
  "belongsToProject": { "@id": "/api/objects/Project/p1…", "@type": "Project", "name": "Website relaunch" } }
```

**Where it fits.** The data is a graph defined by an RDF ontology, so this is the natural interchange form: a program or a third party can merge objects with the Ontology (`GET /api/ontology`) and reason over both. Property names are already the IRI local names, so the context is nearly mechanical. An embedded object is the JSON-LD spelling of candidate 3's expand.

**Where it does not.**

- (a) It adds nothing a renderer needs.
- (b) Today's envelope (`properties`, `version`, `state`, `audit`) needs mapping; `state` and `audit` have no IRIs yet, so `sq:` terms would have to be minted.
- (c) Framing, as an "expand" request mechanism, is a poor fit: a frame is a client-supplied template run over a whole graph, which is heavier to accept, validate and translate to SQL than `expand=a.b`. Better to use the *shape* framing produces (embedded objects) and keep the path notation as the request. DR-37 already rejected the Jena JSON-LD writer partly because it has no framing.
- (d) Relationship values are bare UUIDs today; turning them into links needs the target type per value. [assumption: solvable in the mapper, since the descriptor knows each relationship's target type]

**Closes.** None of the filed gaps by itself. It is an interoperability feature.

**Cost.** A context generator and an object mapper beside `ApiDocumentationMapper` in the host's `rest/hydra` package; `sequeless.api.base-iri` (named in DR-37, not built). No port.

### 5. SHACL shapes as the form description

**Idea.** A SHACL property shape is "this property, on this type": exactly the per-type slot that `sq:displayOrder` lacks. SHACL already has plain words for the name, description, order, group, allowed values, bounds and the message to show on failure. The validator reads these shapes today; the descriptor could read the same ones.

**Example** (Turtle) [illustrative]:

```turtle
ex:TaskShape a sh:NodeShape ; sh:targetClass ex:Task ;
  sh:property [ sh:path ex:status ; sh:name "Status" ; sh:description "Where the task stands." ;
                sh:order 2 ; sh:group ex:Planning ;
                sh:in ( "open" "blocked" "done" ) ;
                sh:message "Pick open, blocked or done." ] ,
              [ sh:path ex:estimatedHours ; sh:order 5 ; sh:group ex:Planning ;
                sh:minInclusive 0 ; sh:maxInclusive 1000 ] .
ex:Planning a sh:PropertyGroup ; rdfs:label "Planning" ; sh:order 1 .
```

**Overlap with `sq:`.**

| Need | Today | SHACL | View taken here |
|---|---|---|---|
| Label | `sq:label` on the property | `sh:name` on the shape | Keep `sq:label` as the default; `sh:name` is a per-type override |
| Description | none | `sh:description` | Adopt (or `rdfs:comment` as default) |
| Order | `sq:displayOrder`, global | `sh:order`, per type | Adopt as per-type override; this fixes a real limitation |
| Group | `sq:displayGroup`, a string | `sh:group` to a labelled, ordered group | Adopt; groups gain an order and a translatable label |
| Allowed values, bounds, pattern | SHACL only, invisible to the UI | `sh:in`, `sh:minInclusive`, `sh:pattern` | Surface in the descriptor; no new authoring needed |
| Required / list | OWL cardinality restrictions | `sh:minCount` / `sh:maxCount` | **Do not move.** DR-03 makes OWL the source, and by DR-06 the core checks it from the Schema |
| Hidden, facet, indexed, searchable, filterable, sortable | `sq:` flags | nothing | Keep `sq:` |
| Which control | none | DASH `dash:editor`, `dash:viewer`, `dash:singleLine` | See below |

**DASH** is a vocabulary from one vendor (TopQuadrant), not a W3C standard, and its editor names assume an RDF-editing tool. For this system the control follows from the datatype, cardinality, `sh:in` and "is it a relationship" in almost every case. The suggestion is to compute the control and allow one optional override. Whether the override is spelled `dash:editor dash:TextAreaEditor` or `sq:control "multiline"` is a taste question; `description` in the reference ontology (long text) is the only field seen that needs it. [assumption: a newer W3C SHACL UI draft was not looked for; worth a look before choosing the spelling]

**Closes.** Form bounds and allowed values; contributes to #274 (range bounds from the shape, not from data) and to field-level messages.

**Cost.** `schema-contract` in `sequeless-ontology` grows (per-type display hints, constraints) and its Jena adapter reads shapes for more than validation; a version bump across the BOM. Two places can now state a label or an order, so an order of precedence is needed. The ontology editor must learn to write shapes (DR-18: edits happen as Turtle in the browser).

**Does not solve.** Available operations, operators, relationships, the admin vocabulary.

### 6. The vocabulary describes itself

**Idea.** Give every `sq:` term a label, a description and a value kind in `sq-schema.ttl` and `sq-behaviour.ttl`, the same way user types have them, and serve the result. Then the prototype's `hints.ts`, the predicate table in `turtle-helpers.ts` and the tables of Side effect kinds in `automation-editing.ts` become data.

**Example.** [illustrative; #277 calls the kinds of Side effect "action kinds"]

```turtle
sq:Webhook  sq:label "Call a webhook" ; rdfs:comment "Sends an HTTP request when the transition fires." .
sq:url      sq:label "URL" ; sq:valueKind sq:Template ; rdfs:comment "Where to send it. ${…} inserts a value." .
sq:facet    sq:label "Facet" ; rdfs:comment "Offer its distinct values, with counts, as one-click filters." ;
            sq:effect "Works only for single-valued properties." .
```

```json
GET /api/vocabulary
{ "sideEffectKinds": [ { "term": "sq:Webhook", "label": "Call a webhook",
     "parameters": [ {"term":"sq:url","label":"URL","required":true,"valueKind":"template"},
                     {"term":"sq:method","label":"Method","default":"POST"} ] } ],
  "triggerKinds": [ … ], "datatypes": [ … ], "propertyFlags": [ … ], "derivationPlugins": [ … ] }
```

**Closes.** #277, the second half of #286, and the transition label if `sq:label` is allowed on `sq:Transition`.

**Cost.** Mostly writing: the text exists in `docs/architecture/sq-vocabulary.md` and in the prototype's hint files. It lives in `sequeless-ontology` (the Turtle files and a small "vocabulary" read model). Registered plugins need a way to describe themselves; DR-15 already has ServiceLoader descriptors "for listing". `sq:valueKind` and `sq:effect` are two new terms. [illustrative names]

**Does not solve.** The honest answer to "what does changing this do" is not static text; see candidate 10.

### 7. What can be done to each object, with reasons

**Idea.** Generalise the transitions answer. Each object (and each collection) says what can be done to it right now, whether it is allowed, why not, and what input it needs. This is the useful core of HAL-FORMS and Siren; the suggestion is to copy the shape and not the formats.

A note on words: the example key `actions` means operations a client can offer on an object. It is not the glossary's Side effect, for which the glossary avoids "action". The key name would need choosing with that in mind (Hydra's word is "operations").

**Example** (`GET /api/objects/Project/p1…?actions=true`) [illustrative names]:

```json
"actions": [
  { "name": "edit", "label": "Edit", "available": true },
  { "name": "delete", "label": "Delete", "available": false, "reason": "A project with tasks cannot be deleted." },
  { "name": "transition:activate", "label": "Activate", "to": "Active", "available": false,
    "reason": "Set an owner first.", "blockedBy": ["owner"] },
  { "name": "transition:hold", "label": "Put on hold", "to": "OnHold", "available": true } ]
```

On a collection: `create` (with the type's writable fields), `next`/`prev` page links, and one link per Facet bucket.

**Hydra.** Hydra operations describe what a *class* supports ("a Project can be deleted"), which suits `/api/doc`. They do not express "this project, now, cannot, because". Use Hydra for the static half (as DR-37 plans) and the plain list for the per-object half. HAL and Siren would each replace the response envelope, which breaks DR-37's additive-only decision.

**Closes.** "What can be done, and why not"; the label part of #286; gives #282 (try a guard without committing) a natural home.

**Cost.** A host use case that asks the Store for transition availability (exists) and the authorisation port for edit and delete. `sq:permission` is reserved for Phase 8, so the "why not" for permissions will be thin until then. `blockedBy` needs the guard to say which fields it reads. [assumption: derivable from the names the guard Expression refers to]

**Does not solve.** Presentation of fields.

### 8. Named views in the Ontology (not a standard)

**Idea.** Presentation as authored data: a type can have named views (list, card, detail, form), each an ordered list of field paths with a default filter and sort. Paths may cross relationships, which is where "Project › Owner" columns come from. (These are layouts. They are not the glossary's Object view, which is what a Browse or a Read returns for one object.)

**Example.** [illustrative]

```turtle
ex:TaskList a sq:View ; sq:appliesTo ex:Task ; sq:viewKind sq:List ; sq:label "Open work" ;
  sq:fields ( "title" "status" "belongsToProject.owner.name" "dueDate" ) ;
  sq:defaultFilter "status is in ['open','blocked']" ; sq:defaultSort "dueDate" .
ex:TaskCard a sq:View ; sq:appliesTo ex:Task ; sq:viewKind sq:Card ;
  sq:heading "title" ; sq:fields ( "status" "assignedTo" ) .
```

**Closes.** Nothing filed directly; it removes the unwritten conventions (card heading, column sets, per-type order) and gives candidate 3 a server-known list of paths to expand.

**Cost.** A new concept in `sq:`, in `schema-contract` and in the editor. It overlaps with SHACL order and groups: one boundary is to let shapes describe the *form and detail* and views describe *lists and cards*; another is to skip views until two real clients need different layouts.

**A split worth making.** Defaults authored by an administrator belong in the Ontology. A person's saved filter or column choice is user data, and could be an ordinary stored object of a built-in `SavedView` type [illustrative name] rather than Ontology. That keeps personal preferences out of Ontology versions (Phase 7). The prototype has one precedent: themes became data there, the owner chose a default theme, and #289 (theme editor) proposes storing themes as data per tenant, outside the Ontology, with a per-user preference for the chosen theme. The same question (ontology, tenant data or user data) applies to views.

**Does not solve.** Anything about meaning, operators or available operations.

### 9. JSON Schema, with or without a UI schema

**Idea.** Generate a JSON Schema per type for create and update bodies. JSON Forms adds a second document (a "UI schema") for layout.

**Fit.** Useful as an *export*: tool definitions for language models are JSON Schema, OpenAPI could reference it, and third parties get validation for free. `FieldDefinition` in `sequeless-filter` already speaks `jsonSchemaType` and `jsonSchemaFormat`. [verified] As the *source* it is a poor fit: it has no place for operators, facets, relationships as links, or available operations, and the UI schema is tied to one renderer family. It would also be a third statement of constraints beside OWL and SHACL.

**Example.** `GET /api/types/Task/schema` returns [illustrative]:

```json
{"type":"object","required":["title","status"],
 "properties":{"status":{"type":"string","enum":["open","blocked","done"],"title":"Status"},
               "estimatedHours":{"type":"number","minimum":0,"maximum":1000}}}
```

**Cost.** One pure mapper in the host. **Closes** none of the filed gaps.

### 10. Consequences computed, not written (not a standard)

**Idea.** The prototype's hints have an "effect" line per setting ("existing objects without a value stay as they are until someone edits them"). Static text can only describe the general case. The Phase 7 design (#1, #10) already plans a dry run that compares two Ontology versions and classifies the change against real data. Use that as the answer to "what does changing this do": the editor posts the candidate and shows "3 tasks have no due date; they will fail on next edit".

**Closes.** The dynamic half of "what a setting means and what changing it does"; pairs with #282.

**Cost.** None beyond Phase 7 itself; it is a reason to shape #10's dry-run response for a person to read (per-change label, affected count, a link to the affected objects as a Browse filter).

### 11. Running configuration as described settings (#276)

Same shape as candidate 6: key, label, description, current value, allowed values, needs restart. [assumption: Spring's configuration metadata can supply the descriptions if the adapters ship it] Small, independent, and worth doing early because "automation is switched off" is invisible today.

### 12. Language

Turtle already allows `sq:label "Tâche"@fr`. The descriptor picks by `Accept-Language`; `query-field` already has the slot. Cost: the label in `schema-contract` becomes language-aware (a breaking change to a released record). [assumption: `label()` is a plain `String` there, as its use in `ApiDocumentationMapper` suggests] Enum values (`"open"`) and state names need labels too, which candidate 1's `allowedValues: [{value, label}]` anticipates. Validation messages need a stable `code` beside `message` so a client can translate.

### Considered and set aside

- **GraphQL.** Fits the graph and solves expand and sparse fields in one go, and DR-10 leaves room for it as an inbound adapter. But its schema would have to be regenerated whenever the Ontology changes at runtime, and it still needs the descriptor for labels, operators and available operations. A later adapter over the same descriptor, not the abstraction.
- **OData, JSON:API.** Each is a whole envelope and URL convention. Their good ideas (`$expand`/`include`, sparse fields) are in candidate 3.
- **SPARQL.** Objects live in one JSONB table in PostgreSQL (DR-04), not a triple store, so SPARQL would be a translation layer with partial coverage. `sequeless-knowledge` (questions answered by a language model over a page of objects) is the closer fit for "ask the graph" and is not wired in.
- **HAL, Siren.** See candidate 7.
- **A tool manifest for programs driven by a language model** (for example MCP tools generated from the descriptor and the available operations). Attractive if such programs are a first-class client; it is a fourth spelling of the same descriptor and needs nothing extra from it.

---

## How they combine

- Candidates 1, 2, 3 and 7 together are "the descriptor and what it describes": fields, references, paths, available operations. They share shapes (a reference, a field, a path) and should be designed together even if built one at a time.
- Candidates 5, 6 and 8 are *where the authored input comes from*. They feed the descriptor and do not change its public shape.
- Candidates 4 and 9 (and GraphQL, a tool manifest) are *other spellings* of the descriptor and objects. They exclude nothing and should come after the plain JSON is settled, or they will freeze its mistakes.
- Real tensions: SHACL order and groups versus named views (pick a boundary); SHACL counts versus OWL cardinality (keep OWL); Hydra operations versus a plain per-object list (static versus per-object, so both, with the plain form first).

**Where the code would live** [assumption, following the existing layout]: a host use case, say "describe type", in `sequeless-app` that composes `Schema` and `Behaviour` (from `sequeless-ontology`), the `FieldScope` (from `sequeless-query`), the operator registry (from `sequeless-filter`) and the shapes (validation), and returns one neutral record. `TypeResponseMapper` and `ApiDocumentationMapper` both become thin mappers over it, so the two published descriptions cannot drift. New authoring terms go to `sequeless-ontology`; joins and path filters to `sequeless-query`; completion to `sequeless-filter` (already there). No new port is needed for the first direction.

---

## Three directions

**A. Fill what exists (weeks, additive).** Candidates 1, 2, 11, plus `sq:label` on transitions. No new concept, no Ontology change except the transition label. Closes #272, #275, #276, #286 (label), most of #271 and #280. Leaves the admin editors hard-coded and relationships one hop deep by label only.

**B. One descriptor, authored presentation (recommended destination).** A, plus: paths for expand and filter with the filter text and its completion (3); the vocabulary describing itself (6); SHACL constraints, descriptions and per-type order surfaced (5, without touching cardinality); available operations with reasons (7); JSON-LD on `Accept` as DR-37 already plans (4). Named views (8) only when a second client or a second layout forces it. Closes #271 to #277, #280, #285 to #287. Of the gaps #290 lists under the chosen variants, this leaves run history (#281) and the Ontology import gaps (#278, #279) to their own issues.

**C. Self-describing all the way.** B, plus: the `sq:` classes (`sq:Transition`, `sq:Webhook`, `sq:Rollup`) get descriptors like any type, so the automation and type editors are rendered by the same generic form as a Task; views and saved filters as stored objects; language tags throughout; generated GraphQL, JSON Schema and tool manifests. This is the point where a third party could build a full client without reading the docs. It is also where the risk of an over-general design is highest, against the "minimal, implement only what is needed" preference.

**Recommendation.** Aim at B, build it as A first, and take C's "editors from descriptors" only as a test of whether the descriptor is general enough, not as a goal.

**First thin slice (about one endpoint and one screen).** For Task only in the UI, for all types on the server:

1. `GET /api/types/{type}`: add `description`, `filterable`, `sortable`, `operators` (taken from `sequeless-query` and `sequeless-filter`, deleting the host's own table), `min`/`max`/`allowedValues` from the existing shapes, and `state` as a built-in field.
2. Browse results and Facet buckets: references as `{id, label}` behind an opt-in parameter.
3. In the UI, delete `OPERATORS_BY_DATATYPE`, `query-capabilities.ts` and the prototype's id-to-label map, and see what is still hard-coded.

What remains hard-coded after step 3 is the honest backlog for B. If the estimate for step 1 shows that reading shapes into the schema contract is heavy, drop the constraints from the slice and keep the rest.

---

## Open questions for the owner

All eight are open. The first three are the leading ones, and none has an answer yet.

1. **Who are the clients, in order?** If it is this Angular UI and little else, direction A plus paths is enough and JSON-LD can wait. If programs driven by a language model or third parties matter soon, the descriptor's stability and the JSON-LD and JSON Schema exports move up.
2. **How much RDF may a client see?** Today a client sees short names plus an `iri` field. Should a normal client ever need to know an IRI, a prefix or a SHACL term, or is RDF strictly an authoring and interchange concern?
3. **May today's JSON change shape?** `"assignedTo": "<uuid>"` becoming an object is the first place DR-37's additive-only decision hurts. Is an opt-in parameter acceptable long term, or is a versioned media type or `/api/v2` preferred while the only client is in the same repository?
4. **Where should presentation be authored?** In the Ontology by whoever defines the types (shapes, views), or partly as ordinary data that an administrator or each user edits without an Ontology import? This decides candidate 8 and affects Phase 7 (is reordering a column an Ontology version?). #289 proposes the "ordinary data" answer for themes.
5. **Standards appetite.** DR-37 chose Hydra knowingly as a draft. Is the same acceptable for DASH (one vendor's vocabulary), or should non-W3C terms be `sq:` terms?
6. **Is language (translation) a requirement or a maybe?** It changes a released record in `schema-contract`, so it is cheaper to decide before the descriptor grows.
7. **Should guard text and Side effect details be visible to every reader** (#280), or only to administrators? This decides whether "why not" can name fields.
8. **Is "editors rendered from the descriptor" (direction C) wanted**, or are the admin editors expected to stay hand-built?

---

## Decision records this touches

Decision records are in [`02-decision-records.md`](02-decision-records.md). Nothing below is decided; each entry says what a decision would have to address.

- **DR-10** (REST only; "display hints are returned in type descriptors"; GraphQL possible later): the recommendation extends it. Nothing contradicted.
- **DR-37** (Hydra Discovery surface, additive; JSON-LD on Accept later; collection with search and operations; no port): consistent. Two refinements to record if adopted: per-object availability goes in a plain list, with Hydra operations for the static half only; and the plain-JSON descriptor and `/api/doc` should be two mappers over one description.
- **DR-03 and DR-06** (OWL is the source of truth; SHACL is for validation; the core does structural checks itself): reading `sh:name`, `sh:order`, `sh:group` and constraints for presentation widens SHACL's role and needs a new record. Moving required/list to `sh:minCount` would contradict DR-03; this document advises against it.
- **[`sq-vocabulary.md`](sq-vocabulary.md)** (each `sq:` term maps to exactly one field on a record; `sq:label` only on classes and properties; `sq:displayOrder` global): per-type order, labels on transitions and on the `sq:` terms themselves, and any view terms all change that document and `schema-contract`.
- **DR-20** (hand-written TypeScript wire models): a richer descriptor means more to keep in step by hand. A generated JSON Schema (candidate 9) would be a reason to revisit, not a contradiction.
- **DR-22** (Facet bucket order): buckets as `{value: id, label}` need the order restated.
- **DR-33** (Browse and Read are host use cases): expand and the describe use case sit in the host by this decision; the join itself belongs in `sequeless-query`.
- **DR-18** (Ontology edited as Turtle in the browser): unaffected, but the editor must learn shapes if candidate 5 is adopted.
- **DR-04** (one JSONB table): the reason SPARQL is set aside.
- **Phase 7, #1 and #10** (Ontology evolution): candidate 10 depends on it, and question 4 decides whether presentation changes count as Ontology versions.
- **`sq:permission`, reserved for Phase 8**: until it exists, "why not" for edit and delete can only say "not allowed".

A new decision, if one is taken, is an ADR in `docs/adr/`, not a new DR entry.

## What was and was not checked

- **Checked live (2026-12-06):** the Discovery surface on `main` only. `GET /api/entrypoint` and `GET /api/doc` answer as JSON-LD with one `hydra:Class` per type carrying title, required and writable; API responses carry the `Link` header pointing to `/api/doc`; `/api` returns 404.
- **Not checked live:** every other response shape (type descriptors, Browse, Read, transitions, violations). These come from the Java records and `docs/overview/contracts/rest-api.md`.
- **Not read in full:** `automation.md` and `query-port.md` in this folder; the prototype's `demo-data.ts`; `filter-dsl.md` in `sequeless-filter`; `sq-behaviour.ttl`.
- **Branch difference:** the Discovery surface is on `main` and absent from `prototype/ux-variants`, so the prototype UI has never been able to call `/api/doc`.
- **Illustrative values:** transition names, `status` values, the `ex:` namespace, and new names such as `sq:View`, `sq:valueKind`, `sq:effect`, `sq:control`, `SavedView` and the `/api/vocabulary` and `/api/contexts/{type}` paths are examples, not the system's.
