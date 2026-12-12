# Ontology

Status: this page shows origin/main at df7cb6b.

This page explains the business concepts of Sequeless. It maps each concept to the type that the code uses, or says that no type exists. The glossary defines each business term. See [GLOSSARY.md](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md).

Line references such as `GLOSSARY.md:9-10` point to files at df7cb6b.

## Business concepts

The glossary groups the terms in four sections. Each link opens its section in the glossary.

**Ontology and what is compiled from it.** See the [glossary section](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md#ontology-and-what-is-compiled-from-it).

- **Ontology**: The authored OWL and SHACL source. It defines a tenant's types, their rules and their automation. (`GLOSSARY.md:9-10`)
- **Ontology version**: One numbered activation of an Ontology. The Schema and the Behaviour carry its number. (`GLOSSARY.md:13-14`)
- **Schema**: The object types compiled from the active Ontology, with their properties, relationships and query and display hints. (`GLOSSARY.md:17-18`)
- **Behaviour**: The state machines, derivations and automation definitions compiled from the active Ontology. (`GLOSSARY.md:21-22`)

**Reading and changing state.** See the [glossary section](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md#reading-and-changing-state).

- **Browse**: Asks for the set of objects of a type that match a filter, with their facets, sort order and page. (`GLOSSARY.md:27-28`)
- **Read**: Asks for one object by its identity. (`GLOSSARY.md:31-32`)
- **Field**: A property that an object type reaches by a path. It also covers what a query can do with the property: filter, facet, search or sort. (`GLOSSARY.md:35-36`)
- **Facet**: The breakdown of one Field's values. It has a count for each value, across the objects that a Browse matches. (`GLOSSARY.md:39-40`)
- **Facet bucket**: One value of a Facet and the number of matching objects that have it. (`GLOSSARY.md:43-44`)
- **Object view**: What a Browse or a Read returns for one object. (`GLOSSARY.md:47-48`)
- **Store**: A place where Sequeless keeps the state of objects. Only Store Commands change it. (`GLOSSARY.md:51-52`)
- **Query side**: Everything that answers a Browse or a Read over a Store. It never changes a Store. (`GLOSSARY.md:55-56`)
- **Command**: A request sent to one target, asking it to do something. The target can accept or reject it. (`GLOSSARY.md:59-60`)
- **Store Command**: A Command to a Store. It adds, edits or deletes an object, or fires a transition. (`GLOSSARY.md:63-64`)
- **Command side**: Everything that accepts Store Commands and changes a Store. (`GLOSSARY.md:67-68`)

**Automation.** See the [glossary section](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md#automation).

- **Observable**: A named stream of Domain events. All its events share one Event type. (`GLOSSARY.md:73-74`)
- **Domain event**: A record of something that happened. An Event type shapes it. (`GLOSSARY.md:77-78`)
- **Store event**: A Domain event that a Store produces when it accepts a Store Command. It carries an Ontology version. (`GLOSSARY.md:81-82`)
- **Event type**: The Ontology-defined shape that every event in an Observable conforms to. (`GLOSSARY.md:85-86`)
- **Source**: Something outside Sequeless that an Integration flow connects to. (`GLOSSARY.md:89-90`)
- **Integration flow**: A definition that connects to a Source and turns what it receives into an Observable. (`GLOSSARY.md:93-94`)
- **Side effect**: An action that automation does in reaction to an event. It can send a Command to a Store or to something outside Sequeless. (`GLOSSARY.md:97-98`)

**Expressions.** See the [glossary section](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md#expressions).

- **Expression**: A small formula authored in the Ontology. It produces one value. (`GLOSSARY.md:103-104`)
- **Template**: Authored text with Expressions embedded in it. It renders into one output of a declared format. (`GLOSSARY.md:107-108`)
- **Signature**: The names that an Expression or a Template can refer to, at the place where the author writes it. (`GLOSSARY.md:111-112`)
- **Dialect**: The versioned definition of what Expressions and Templates can say and what they mean. Each Ontology version declares exactly one Dialect. (`GLOSSARY.md:115-116`)

## Relations

The diagram shows how the business concepts relate. Each label names one relation. Each relation restates a definition in `GLOSSARY.md:9-116`. Node labels are concept names, not class names.

```mermaid
classDiagram
    class Ontology["Ontology"]
    class OntologyVersion["Ontology version"]
    class Schema["Schema"]
    class Behaviour["Behaviour"]
    class Dialect["Dialect"]
    class Field["Field"]
    class Facet["Facet"]
    class FacetBucket["Facet bucket"]
    class Browse["Browse"]
    class Read["Read"]
    class ObjectView["Object view"]
    class Store["Store"]
    class QuerySide["Query side"]
    class CommandSide["Command side"]
    class Command["Command"]
    class StoreCommand["Store Command"]
    class Observable["Observable"]
    class DomainEvent["Domain event"]
    class StoreEvent["Store event"]
    class EventType["Event type"]
    class IntegrationFlow["Integration flow"]
    class Source["Source"]
    class SideEffect["Side effect"]
    class Expression["Expression"]
    class Template["Template"]
    class Signature["Signature"]

    Ontology --> OntologyVersion : activated as
    Ontology --> Schema : compiles to
    Ontology --> Behaviour : compiles to
    OntologyVersion --> Dialect : declares exactly one
    Schema --> Field : has
    Facet --> Field : breaks down values of
    Facet --> FacetBucket : has one per value
    Browse --> Facet : returns
    Browse --> ObjectView : returns
    Read --> ObjectView : returns
    QuerySide ..> Store : reads
    CommandSide --> Store : changes
    CommandSide --> StoreCommand : accepts
    StoreCommand --> Store : targets
    Command <|-- StoreCommand : kind of
    Store --> StoreEvent : produces
    StoreEvent --> OntologyVersion : carries
    Observable --> DomainEvent : contains
    DomainEvent <|-- StoreEvent : kind of
    DomainEvent --> EventType : shaped by
    Observable --> IntegrationFlow : produced by
    IntegrationFlow --> Source : connects to
    SideEffect --> StoreCommand : can send
    SideEffect ..> DomainEvent : reacts to
    Template --> Expression : embeds
    Expression ..> Signature : refers to
```

## Mapping to the technical ontology

Each row names the type that origin/main uses for one business concept. Released types come from released artifacts. The import line shows where the host uses each one. A concept with no type reads "no code counterpart". A row names a type only when a line in df7cb6b shows the mapping.

| Business concept | Technical term | Location on origin/main | Location after spec 18 |
|---|---|---|---|
| Ontology | `OntologyDocument`, the document that `OntologyAdministration` exports and imports as Turtle | Released `ontology-core`, package `org.sequeless.ontology.api` ([spec 11, line 83](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-11-sequeless-ontology.md#L83)). Import: `sequeless-app/src/main/java/org/sequeless/app/rest/OntologyController.java:13`. Import and export: `docs/architecture/01-overview.md:93`, `:120-121` | Not named in spec 18 |
| Ontology version | `OntologyVersion` | Released `schema-contract`, package `org.sequeless.ontology.schema.api` ([spec 11, line 80](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-11-sequeless-ontology.md#L80)). Import: `sequeless-app/src/main/java/org/sequeless/spi/query/IndexPreparationPort.java:4`. The halves carry it: [`docs/extraction/spec-10-prototype-stage3-prepare.md:16`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-10-prototype-stage3-prepare.md#L16) | Not named in spec 18 |
| Schema | `Schema` | Released `schema-contract`, package `org.sequeless.ontology.schema.api`. Import: `sequeless-app/src/main/java/org/sequeless/app/admin/MetaModelService.java:6` | Not named in spec 18 |
| Behaviour | `Behaviour` | Released `behaviour-contract`, package `org.sequeless.ontology.behaviour.api` ([spec 11, line 81](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-11-sequeless-ontology.md#L81)). Import: `sequeless-app/src/main/java/org/sequeless/app/admin/MetaModelService.java:5` | Not named in spec 18 |
| Browse | `Query`, answered by `BrowsePort.browse` | Host: `sequeless-app/src/main/java/org/sequeless/spi/query/Query.java:39`. Port: `sequeless-app/src/main/java/org/sequeless/spi/query/BrowsePort.java:57`, method at line 75 | The use case moves to the host query package `org.sequeless.app.query`. The port stays in `org.sequeless.spi.query` (spec 18, Q18, line 39) |
| Read | `ReadRequest`, answered by `ReadPort.read` | Host: `sequeless-app/src/main/java/org/sequeless/spi/query/ReadRequest.java:11`. Port: `sequeless-app/src/main/java/org/sequeless/spi/query/ReadPort.java:33`, method at line 46 | The use case moves to the host query package `org.sequeless.app.query`. The port stays in `org.sequeless.spi.query` (spec 18, Q18, line 39) |
| Field | `Field`, read through `Field::path` | Released `query-field` is declared at `sequeless-app/pom.xml:83`. Import: `sequeless-app/src/main/java/org/sequeless/app/query/DirectFieldPaths.java:5`. Use: `DirectFieldPaths.java:26`. Package pairing not confirmed: no document at df7cb6b names `org.sequeless.query.field.api` with this artifact | Not named in spec 18 |
| Facet | no code counterpart | None | Not named in spec 18 |
| Facet bucket | `FacetBucket`. The released package `org.sequeless.query.api` has a second `FacetBucket`. This row uses the host type | Host: `sequeless-app/src/main/java/org/sequeless/spi/query/FacetBucket.java:16`. `QueryResult` holds it at `sequeless-app/src/main/java/org/sequeless/spi/query/QueryResult.java:21`. Released import: `sequeless-app/src/main/java/org/sequeless/app/query/ReferenceFacetLabels.java:24`. Released pair: [spec 17, lines 50](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-17-prototype-stage4-cutover.md#L50) and 134 | Stays in the host, package `org.sequeless.spi.query` (spec 18, Q18, line 39) |
| Object view | `ObjectView` | Host: `sequeless-app/src/main/java/org/sequeless/spi/query/ObjectView.java:29` | Stays in the host, package `org.sequeless.spi.query` (spec 18, Q18, line 39) |
| Store | `ObjectStorePort`, which commits object state. Role: `docs/architecture/01-overview.md:95` | Released `store-core`, package `org.sequeless.store.spi`. Import: `sequeless-app/src/main/java/org/sequeless/app/config/PortRegistryConfiguration.java:8` | Package `org.sequeless.store.spi` in `store-core` (spec 18, Q3 line 24, Q7 line 28) |
| Query side | no code counterpart | None | The browse and read use cases move to the host query package `org.sequeless.app.query` (spec 18, Q18, line 39) |
| Command | no code counterpart | None | Not named in spec 18 |
| Command side | no code counterpart | None | The Command use cases move to `store-core` (spec 18, Q3, line 24) |
| Store Command | `StoreCommandPort`, with `CreateObjectCommand`, `SetPropertyCommand` and `FireTransitionCommand`. The host implements the port | Released `automation-api`, package `org.sequeless.automation.api` ([spec 17, line 137](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-17-prototype-stage4-cutover.md#L137)). Import: `sequeless-app/src/main/java/org/sequeless/app/automation/AutomationBindingConfiguration.java:5`. Host implementation: `sequeless-app/src/main/java/org/sequeless/app/automation/BusinessObjectStoreCommandPort.java:53`, which imports the three Command types at lines 7 to 9 | Q7 places the inbound Store Command port in `org.sequeless.store.api` ([spec 18, line 28](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-18-prototype-stage5-final-fold.md#L28)). The spec names no type for it |
| Observable | no code counterpart | None | Not named in spec 18 |
| Domain event | No type covers every Domain event. `StoreEvent` covers only Store events (next row) | Released `automation-api`, package `org.sequeless.automation.api`. Import: `sequeless-app/src/main/java/org/sequeless/app/automation/StoreEvents.java:4`. `StoreEvent` is sealed: `docs/architecture/automation.md`, section 1, line 45 | Not named in spec 18 |
| Store event | `ObjectChangedEvent` and `TransitionFiredEvent` | Released `automation-api`. Imports: `sequeless-app/src/main/java/org/sequeless/app/automation/StoreEvents.java:3` and `:6` | Not named in spec 18 |
| Event type | no code counterpart | None | Not named in spec 18 |
| Source | no code counterpart | None | Not named in spec 18 |
| Integration flow | no code counterpart | None | Not named in spec 18 |
| Side effect | `Action`. `ActionExecutor` applies it through `applyAction`. The action kinds are `sq:SetProperty`, `sq:CreateObject`, `sq:Webhook` and `sq:Log` (`docs/architecture/sq-vocabulary.md:109-111`) | Released `automation-contract`, package `org.sequeless.ontology.automation.api` ([spec 11, line 82](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-11-sequeless-ontology.md#L82)). Import: `sequeless-app/src/main/java/org/sequeless/app/automation/FailureRecordingActionExecutor.java:8`. `ActionExecutor` comes from released `automation-api`, import at `FailureRecordingActionExecutor.java:4`. `applyAction` takes an `Action` at line 40 | Not named in spec 18 |
| Expression | `ExpressionPort`, which has `evaluate(String, ExpressionContext)` | Released `expression-api` ([spec 09, line 25](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-09-prototype-stage2-cutover.md#L25)), package `org.sequeless.expression.api` ([spec 09, line 41](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-09-prototype-stage2-cutover.md#L41)). Import: `sequeless-app/src/main/java/org/sequeless/app/config/CoreConfiguration.java:14`. Method shape: `sequeless-app/src/test/java/org/sequeless/app/automation/CreateObjectRetryProofTest.java:324` | Not named in spec 18 |
| Template | no code counterpart | None | Not named in spec 18 |
| Signature | no code counterpart | None | Not named in spec 18 |
| Dialect | no code counterpart | None | Not named in spec 18 |

Q numbers refer to section 2 of [spec 18](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-18-prototype-stage5-final-fold.md). Spec 18 lists units U2 to U14 as done (lines 157 to 175). The last column shows "Not named in spec 18" where the spec names no target.

The package-to-artifact pairs come from [spec 09](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-09-prototype-stage2-cutover.md) (lines 25 and 41, `expression-api`), [spec 11](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-11-sequeless-ontology.md) (lines 80 to 83, the contract modules and `ontology-core`), [spec 17](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-17-prototype-stage4-cutover.md) (lines 27, 50, 134 and 137) and [spec 18](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-18-prototype-stage5-final-fold.md) (lines 24, 28 and 101). The pair for `query-field` is not confirmed. No document at df7cb6b names it.

## Terms with no code counterpart

These business concepts have no type. Each note names the nearest code, where one exists.

- **Facet**: No type has this name. `QueryResult.facets` holds one list of Facet buckets for each faceted property, keyed by property IRI, at `sequeless-app/src/main/java/org/sequeless/spi/query/QueryResult.java:21`.
- **Query side**: No type groups this side. The host types that answer a Browse or a Read are `ObjectQueryService`, which has `read` (`sequeless-app/src/main/java/org/sequeless/app/automation/BusinessObjectReadPort.java:15`), `BrowsePort` (`BrowsePort.java:75`) and `ReadPort` (`ReadPort.java:46`).
- **Command**: The imports show no shared Command type. The Store Command types in the table are the nearest.
- **Command side**: No type groups this side. Its use cases include `BusinessObjectService` and `TransitionService`. The host imports them from `store-core` at `sequeless-app/src/main/java/org/sequeless/app/automation/AutomationBindingConfiguration.java:8` and `:9`. Inbound use-case interfaces live in the `core.api` packages (`docs/architecture/01-overview.md:86`).
- **Observable**: The imports show no Observable type. The relay drains outbox rows one at a time and maps each to a StoreEvent (`docs/architecture/automation.md`, lines 34 to 36).
- **Event type**: The imports show no type for an Ontology-defined event shape.
- **Source**: The imports show no type for an outside system. `AutomationSource` is a different concept. It reads the automation of an Ontology through `automation()` (`docs/architecture/sq-vocabulary.md:329`; `AutomationSource` is defined in `docs/architecture/index.md:16`).
- **Integration flow**: The imports show no Integration flow type.
- **Template**: No type holds Template text. The webhook body and the log message are string fields (`sq:body` and `sq:message`, `docs/architecture/sq-vocabulary.md:133` and `:134`).
- **Signature**: No type holds the names that an Expression can use. No source maps `ExpressionContext` to a Signature. `GLOSSARY.md:113` says to avoid the word "context" for a Signature.
- **Dialect**: The imports show no Dialect type.

## Technical terms missing from GLOSSARY

The glossary has no business row for the technical terms below. The first list comes from `docs/architecture/index.md`. The second comes from `docs/architecture/sq-vocabulary.md`.

From `docs/architecture/index.md`, lines 13 to 26: Business object (line 13), Type (14), Meta-model (15), Derived property (17), Derived object (18), State machine (19), Projection (21), Port (22), Adapter (23), SPI (24), Outbox (25) and Scope (26). Automation appears in line 16, in "Schema, Behaviour and Automation". `GLOSSARY.md` has an "Automation" heading at line 71 but no term for it.

From `docs/architecture/sq-vocabulary.md`:

- Presentation and structure (lines 27 to 36): `sq:label`, `sq:displayOrder`, `sq:displayGroup`, `sq:hidden`, `sq:displayLabel`, `sq:abstract` and `sq:readOnly`.
- Property flags: `sq:facet`, `sq:indexed` and `sq:searchable` (lines 31 to 33), and `sq:filterable` and `sq:sortable` (lines 220 to 221).
- Derived properties: `sq:derivedBy` (line 63), `sq:Rollup`, `sq:Plugin` and `sq:Criterion` (line 75), `sq:materialised` (line 168), and the function and operator individuals, such as `sq:count` (line 81) and `sq:eq` (line 85).
- State machines and actions: `sq:StateMachine`, `sq:State`, `sq:Transition`, `sq:SetProperty`, `sq:CreateObject`, `sq:Webhook` and `sq:Log` (classes, line 137); `sq:trigger` (line 122); `sq:watch`, `sq:after` and `sq:signalName` (lines 165 to 167).
- Trigger kinds: `sq:UserAction`, `sq:OnChange`, `sq:Timer` and `sq:ExternalSignal` (lines 177 to 180).
- Reserved for a later phase: `sq:permission` (line 253).
