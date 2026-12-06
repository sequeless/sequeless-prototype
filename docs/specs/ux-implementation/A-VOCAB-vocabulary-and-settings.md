# A-VOCAB: vocabulary catalogue and settings endpoints

- Repository: sequeless-prototype, module `sequeless-app`.
- Issues: `Closes #276`, `Closes #277`.
- Wave: 3.
- Depends on:
  - A-BOM1: the app compiles against the current library versions.
  - A-OPS: `datatypes[].operators` must come from `APP/query/PropertyOperators`, so the catalogue and the browse validation cannot drift.
- Can run in parallel with: A-LABELS, A-FILTER, A-DESC, A-SUGGEST, L-BOM.

Path shorthands (`APP/`, `APPT/`, `PROTO`) are defined in the index. Nothing was run while specifying this unit: no build, test or server.

## Goal

Two read-only endpoints exist and are tested: `GET /api/vocabulary` returns every term an Ontology author may use, with a label, a description and its parameters. `GET /api/settings` returns a fixed whitelist of non-secret settings. A test fails when a `Datatype`, `TriggerKind`, Side effect kind, property flag, derivation kind or criterion operator exists without a catalogue entry. Serves index checks D3 and D6 (#276, #277).

## Owned files

| Path | Action |
|---|---|
| `APP/rest/VocabularyController.java` | new |
| `APP/rest/SettingsController.java` | new |
| `APP/rest/VocabularyResponse.java` | new (nested records for the response) |
| `APP/rest/SettingsResponse.java` | new |
| `APP/vocabulary/VocabularyCatalogue.java` | new: the entries, as plain Java data |
| `APP/vocabulary/package-info.java` | new |
| `APP/config/VocabularyConfiguration.java` | new: declares the `VocabularyCatalogue` bean. `CoreConfiguration` belongs to A-FILTER. |
| `APPT/vocabulary/VocabularyCatalogueTest.java` | new |
| `APPT/VocabularyEndToEndTest.java` | new |

Reads only: `docs/architecture/sq-vocabulary.md`; `APP/query/PropertyOperators.java` (from A-OPS); `APP/rest/TypeResponseMapper.java` (`attribute.datatype().name()` at line 249 `[C]`); `APP/config/ApiPathPrefixConfiguration.java` (new controllers must sit in `org.sequeless.app.rest` to get the prefix and the `Link` header `[C]`); `APPT/ApiPathPrefixTest.java` (test style).

## Contract

### GET /api/vocabulary

Response 200, `application/json`. Status codes: 200 only. Members:

```json
{
  "datatypes":         [{"name","label","description","xsd","operators":["eq","..."]}],
  "propertyFlags":     [{"name","label","description","iri","valueType":"boolean|integer|text","appliesTo":["attribute","relationship"]}],
  "triggerKinds":      [{"kind","label","description","parameters":[PARAM]}],
  "actionKinds":       [{"kind","label","description","parameters":[PARAM]}],
  "derivations":       [{"kind","label","description","parameters":[PARAM]}],
  "criterionOperators":[{"name","label","iri"}]
}
PARAM = {"name","iri","label","description","valueType","required","choices":null|[{"value","label"}]}
```

Rules `[I]`, all additive to the index (5.3.8):
- `datatypes[].name` is `Datatype.name()` (`STRING`, `DATE_TIME`, ...), the string property responses use today `[C]` (`TypeResponseMapper.java:249`). `xsd` is `Datatype.xsdIri()`. `operators` are REST operator names in the order `eq ne in lt lte gt gte contains startswith isnull notnull`, taken from `PropertyOperators` for a single-valued attribute of that datatype.
- `propertyFlags[].name` is the property's short name in the Ontology (`facet`), `iri` is `https://sequeless.dev/ns/meta#<name>`. `valueType` is `boolean`, `integer` or `text`.
- `PARAM.valueType` is one of `text`, `iso-duration`, `property`, `property-list`, `type`, `value`, `expression`, `template`, `choice`, `assignment-list`, `criterion-list`, `boolean`. `choices` is `null` for free values and a list of `{value,label}` when the parameter has a closed set (index 5.3.8). The closed sets are the webhook `method` (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, label equal to value) and the rollup `function` (`count` Count, `sum` Sum, `min` Smallest, `max` Largest, `avg` Average). The UI may ignore a `valueType` it does not know.
- `triggerKinds[].kind` is `TriggerKind.name()`. `actionKinds[].kind` is `SET_PROPERTY`, `CREATE_OBJECT`, `WEBHOOK`, `LOG`, the same strings as 5.3.7. `derivations[].kind` is the lower-case `rollup` or `plugin`, the strings `DerivationResponse.kind` uses today `[C]` (`TypeResponseMapper.java:296`, `:298`).
- `criterionOperators[].name` is the REST operator name, so one spelling is used across this response. `iri` is the ontology term from the table below (the three terms `startsWith`, `isNull`, `notNull` differ from the REST names in letter case).
- Order inside every array is the order of the tables below.

### GET /api/settings

Response 200: `{"apiBasePath","authorization":{"adapter"},"ontology":{"reasoner"},"validation":{"adapter"},"expression":{"adapter"},"persistence":{"adapter"},"automation":{"adapter","running"},"jsonLd":{"enabled"}}`.

| Member | Source | When unset |
|---|---|---|
| `apiBasePath` | `sequeless.api.base-path` | `/api` |
| `authorization.adapter` | `sequeless.authz.adapter` | `null` |
| `ontology.reasoner` | `sequeless.ontology.reasoner` | `owl` (the default in `JenaOntologyProperties`) |
| `validation.adapter` | `sequeless.validation.adapter` | `null` |
| `expression.adapter` | `sequeless.expression.adapter` | `null` |
| `persistence.adapter` | `sequeless.persistence.adapter` | `null` |
| `automation.adapter` | `sequeless.automation.adapter` | `none` |
| `automation.running` | `ObjectProvider<AutomationPort>.getIfAvailable() != null` | `false` |
| `jsonLd.enabled` | `sequeless.api.json-ld.enabled` | `true` |

The key `sequeless.api.json-ld.enabled` is defined by A-JSONLD, which runs later. This unit reads it with the default `true` and does not depend on A-JSONLD; the value is correct either way.

Read the values from `Environment`. The controller never reads any other key. It never returns a URL, user name, password or connection string. Never add a key without adding it to the end-to-end test that lists the exact keys.

### The catalogue (full wording; do not reword)

Datatypes (`name`, `label`, `description`, operators beyond the base set `eq ne in isnull notnull`):

| name | label | description | extra operators |
|---|---|---|---|
| `STRING` | Text | Free text of any length. | `contains startswith` |
| `BOOLEAN` | Yes or no | A true or false value. | none |
| `INTEGER` | Whole number | A whole number. | `lt lte gt gte` |
| `LONG` | Large whole number | A whole number that needs the range of a 64-bit value. | `lt lte gt gte` |
| `DECIMAL` | Decimal number | A number with a fractional part, kept exactly. | `lt lte gt gte` |
| `DOUBLE` | Floating-point number | A number with a fractional part, kept as a 64-bit floating-point value. | `lt lte gt gte` |
| `DATE` | Date | A calendar date without a time of day. | `lt lte gt gte` |
| `TIME` | Time | A time of day without a date. | none |
| `DATE_TIME` | Date and time | A calendar date with a time of day. | `lt lte gt gte` |
| `DURATION` | Duration | A length of time, written as an ISO-8601 duration such as PT72H. | none |
| `ANY_URI` | Web address | A URI or IRI, such as a link. | none |

The extra-operator column restates the rule of 5.3.3. The implementer takes the real operators from `PropertyOperators`; the test below pins the two together.

Property flags (`name`, `label`, `valueType`, `appliesTo`, `description`):

| name | label | valueType | appliesTo | description |
|---|---|---|---|---|
| `facet` | Facet | boolean | attribute, relationship | Count the values of this property across matching objects, so the results page can offer them as a filter. |
| `indexed` | Indexed | boolean | attribute, relationship | Keep a database index for this property so filtering and sorting stay fast. |
| `searchable` | Searchable | boolean | attribute | Include this property in free-text search. |
| `readOnly` | Read only | boolean | attribute, relationship | Refuse writes to this property. A derived property is always read only. |
| `displayLabel` | Display label | boolean | attribute | Use this property as the text that names an object when another object refers to it. |
| `hidden` | Hidden | boolean | attribute, relationship | Keep this property out of default displays. A type can be hidden the same way. |
| `displayGroup` | Display group | text | attribute, relationship | Name of the group that shows this property with others on object pages. |
| `displayOrder` | Display order | integer | attribute, relationship | Position among the other properties. Lower numbers come first. |
| `filterable` | Filterable | boolean | attribute, relationship | Allow filters on this property. It is on unless set to false. |
| `sortable` | Sortable | boolean | attribute, relationship | Allow sorting by this property. It is on by default only for single-valued properties. |

Trigger kinds (parameters: `name` / `iri` / `valueType` / required; every parameter `iri` is the full IRI `https://sequeless.dev/ns/meta#<term>`, for example `https://sequeless.dev/ns/meta#watch`, and the second column below gives the term):

| kind | label | description | parameters |
|---|---|---|---|
| `USER_ACTION` | User action | A person fires the transition from the API or the UI. | none |
| `ON_CHANGE` | On change | The transition is evaluated again when the object, or an object it watches, changes. | `watch` / `watch` / `property-list` / no. Label "Watched relationships". Description "Relationships to follow. Empty means the object itself." |
| `TIMER` | Timer | The transition fires once a set time has passed since the object entered its state. | `after` / `after` / `iso-duration` / yes. Label "Wait". Description "How long to wait, as an ISO-8601 duration such as PT72H." |
| `EXTERNAL_SIGNAL` | External signal | The transition fires when a named signal arrives for the object. | `signalName` / `signalName` / `text` / yes. Label "Signal name". Description "The name a caller sends to the signal endpoint." |

Side effect kinds (`actionKinds`):

| kind | label | description | parameters |
|---|---|---|---|
| `SET_PROPERTY` | Set a property | Write a fixed value, or the result of an Expression, to a property of the same object. | `property` / `property` / yes; `value` / `value` / no; `expression` / `expression` / no. One of `value` and `expression` is given. |
| `CREATE_OBJECT` | Create an object | Add an object of another type, filled from fixed values or Expressions. | `type` / `type` / yes; `properties` / `assignment-list` / no. |
| `WEBHOOK` | Call a web address | Send an HTTP request. The address and the body are Templates. | `url` / `template` / yes; `method` / `choice` (choices as above; default `POST`) / no; `body` / `template` / no. |
| `LOG` | Write a log entry | Write a message to the application log. The message is a Template. | `message` / `template` / yes. |

Derivations: `rollup` (label Rollup, description "Aggregate a property of related objects, such as a count or a sum.", parameters `function` / `choice` (choices as above) / yes; `over` / `type` / yes; `via` / `property` / yes; `of` / `property` / no ("Required for sum, min, max and avg."); `filter` / `criterion-list` / no; `materialised` / `boolean` / no) and `plugin` (label Plugin, description "Compute the value in code registered under a name.", parameter `pluginName` / `text` / yes).

Criterion operators (`name` is the REST spelling; `iri` is `https://sequeless.dev/ns/meta#` plus the ontology term):

| name | label | ontology term |
|---|---|---|
| `eq` | is | `eq` |
| `ne` | is not | `ne` |
| `in` | is one of | `in` |
| `lt` | is less than | `lt` |
| `lte` | is at most | `lte` |
| `gt` | is greater than | `gt` |
| `gte` | is at least | `gte` |
| `contains` | contains | `contains` |
| `startswith` | starts with | `startsWith` |
| `isnull` | is empty | `isNull` |
| `notnull` | is not empty | `notNull` |

## Steps

1. Create `APP/vocabulary/VocabularyCatalogue` as a final class that holds immutable lists built from the tables above. Include two methods, `derivationKindOf(Class<? extends DerivationRule>)` (`RollupRule` to `rollup`, `PluginRule` to `plugin`) and `kindOf(Class<? extends Action>)` that maps `SetPropertyAction`, `CreateObjectAction`, `WebhookAction` and `LogAction` to their kind strings. Check: `VocabularyCatalogueTest`.
2. Create the response records in `APP/rest/VocabularyResponse` and `SettingsResponse`. Check: `VocabularyEndToEndTest.vocabularyHasTheSixTopLevelMembers`.
3. Create `VocabularyController` (`@GetMapping("/vocabulary")`) and `SettingsController` (`@GetMapping("/settings")`). Add `@Operation` and `@ApiResponse` text in plain sentences. Check: the end-to-end test.
4. Declare the catalogue bean in `APP/config/VocabularyConfiguration`. Do not edit `CoreConfiguration.java`.
5. Fill `datatypes[].operators` by calling `PropertyOperators` (read its merged signature). If it only accepts a `PropertyDefinition`, build one `AttributeDefinition` per datatype with cardinality `0..1` and default flags. Check: `datatypeOperatorsMatchPropertyOperators`.
6. Keep `APP/vocabulary` free of `org.sequeless.store.core..` types. `ArchitectureTest` bans them there `[C]` (rule `onlyAppRestConfigAndAutomationBindingsMayDependOnCore`). `org.sequeless.store.spi.Operator` is allowed.

## Tests required

Gate: `mvn spotless:apply && mvn -B -Prelease verify` (index D3), with Docker for the end-to-end class. Existing tests do not change.

New `APPT/vocabulary/VocabularyCatalogueTest.java` (plain JUnit, no Spring):
- `everyDatatypeHasAnEntry`: iterates `Datatype.values()`.
- `everyTriggerKindHasAnEntry`: iterates `TriggerKind.values()`.
- `everySideEffectKindHasAnEntry`: iterates `Action.class.getPermittedSubclasses()` and calls `kindOf`.
- `everyDerivationKindHasAnEntry`: iterates `DerivationRule.class.getPermittedSubclasses()` and calls `VocabularyCatalogue.derivationKindOf(Class)`, which maps `RollupRule` to `rollup` and `PluginRule` to `plugin`.
- `everyPropertyFlagHasAnEntry`: every no-argument `boolean` method of `PropertyDefinition` (`facet`, `indexed`, `searchable`, `filterable`, `sortable`, `readOnly`, `displayLabel`) plus the `DisplayHints` components `hidden`, `group`, `order` (mapped to `hidden`, `displayGroup`, `displayOrder`) has an entry.
- `everyCriterionOperatorHasAnEntry`: iterates `Operator.values()`.
- `everyAggregateFunctionIsAChoiceOfRollupFunction`: iterates `AggregateFunction.values()` against the `choices` values (lower case).
- `everyChoiceHasValueAndLabel`, `freeParametersHaveNullChoices`.
- `datatypeOperatorsMatchPropertyOperators`.
- `noEntryHasABlankLabelOrDescription`, `datatypeXsdMatchesTheEnum`.

New `APPT/VocabularyEndToEndTest.java` (`@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "spring.application.name=sequeless-app-vocabulary")`, extends `PostgresTestcontainersSupport`; the distinct property avoids a shared context `[C]`, as the `ApiPathPrefixTest` javadoc explains):
- `vocabularyHasTheSixTopLevelMembers`.
- `datatypeNamesAreTheNamesPropertyResponsesUse`: reads `/api/types/Task`, checks each attribute `datatype` is in `datatypes[].name`.
- `settingsHasExactlyTheWhitelistedKeys`.
- `settingsDoesNotExposeCredentials`: the body contains neither `sequeless.persistence.password` nor the JDBC URL.
- `settingsReportsAutomationNoneWhenUnset`.

E2E (Playwright) is not touched. Say in the PR that nothing was run if Docker is missing.

## Acceptance checks

1. `git ls-files sequeless-app/src/main/java/org/sequeless/app/rest | grep -E "VocabularyController|SettingsController"` lists both. Fail: fewer than two lines. EXPECTED TO FAIL BEFORE CHANGE.
2. `git grep -n "sequeless.persistence.password\|sequeless.persistence.url" -- sequeless-app/src/main/java/org/sequeless/app/rest sequeless-app/src/main/java/org/sequeless/app/vocabulary` prints nothing (exit 1). Fail: any line.
3. `mvn -B -Prelease verify` exits 0 with the shell variable for the GitHub Packages token already set (never in argv).
4. Against a running stack: `curl -s example.org/api/vocabulary` has the six members. Optional; say "not run" in the PR when skipped.

## Not in this unit

- UI use of the endpoint for the ontology datatype lists. It is a follow-up (index Section 9). U-AUTO-EDIT uses it from day one.
- Localised labels. All wording is English.
- Edits to `docs/overview/contracts/rest-api.md` (A-DOCS).

## Rollback

Revert the PR. No data, configuration or library version changes.

## If blocked

- `PropertyOperators` has a different shape: adapt step 5 and say so in the PR. Never copy the operator rules into the catalogue.
- A-OPS is not merged: stop. Do not duplicate the rules. Wait for it.
- A new `Datatype` or `TriggerKind` constant appears after the BOM bump: add its entry with a plain description in the same style, and keep the tests green.
- The `PropertyDefinition` interface gained another boolean accessor: add a flag entry for it.
