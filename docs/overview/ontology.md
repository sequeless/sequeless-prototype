# Ontology

Status: this page shows origin/main at df7cb6b.

This page explains the business concepts of Sequeless. It maps each concept to the type that the code uses. The glossary defines every term. See [GLOSSARY.md](../../GLOSSARY.md).

## Business concepts

The glossary groups the terms in four sections. Each link opens its section in the glossary.

**Ontology and what is compiled from it.** See the [glossary section](../../GLOSSARY.md#ontology-and-what-is-compiled-from-it).

- **Ontology**: The authored OWL and SHACL source. It defines the types, rules and automation of a tenant.
- **Ontology version**: One numbered activation of an Ontology. The Schema and the Behaviour carry its number.
- **Schema**: The object types compiled from the active Ontology. They have properties and hints.
- **Behaviour**: The state machines, derivations and automation definitions compiled from the active Ontology.

**Reading and changing state.** See the [glossary section](../../GLOSSARY.md#reading-and-changing-state).

- **Browse**: Asks for the objects of a type that match a filter. The answer carries facets, a sort order and a page.
- **Read**: Asks for one object by its identity.
- **Field**: A property that an object type reaches by a path. It also covers what a query can do with the property: filter, facet, search or sort.
- **Facet**: The breakdown of the values of one Field. It has a count for each value, across the objects that a Browse matches.
- **Facet bucket**: One value of a Facet and the number of objects that have it.
- **Object view**: What a Browse or a Read returns for one object.
- **Store**: A place that keeps the state of objects. Only Store Commands change it.
- **Query side**: Everything that answers a Browse or a Read over a Store. It never changes a Store.
- **Command**: A request that asks one target to do something. The target can accept or reject it.
- **Store Command**: A Command to a Store. It adds, edits or deletes an object, or fires a transition.
- **Command side**: Everything that accepts Store Commands and changes a Store.

**Automation.** See the [glossary section](../../GLOSSARY.md#automation).

- **Observable**: A named stream of Domain events. All its events share one Event type.
- **Domain event**: A record of something that happened. An Event type shapes it.
- **Store event**: A Domain event that a Store produces when it accepts a Store Command. It carries an Ontology version.
- **Event type**: The Ontology-defined shape that every event in an Observable conforms to.
- **Source**: Something outside Sequeless that an Integration flow connects to.
- **Integration flow**: A definition that connects to a Source and turns what it receives into an Observable.
- **Side effect**: An action that automation performs in reaction to an event. It can send a Command to a Store or to something outside Sequeless.

**Expressions.** See the [glossary section](../../GLOSSARY.md#expressions).

- **Expression**: A small formula authored in the Ontology. It produces one value.
- **Template**: Authored text with Expressions embedded in it. It renders into one output of a declared format.
- **Signature**: The names that an Expression or a Template can refer to, at the place where the author writes it.
- **Dialect**: The versioned definition of what Expressions and Templates can say and what they mean. Each Ontology version declares exactly one Dialect.

## Relations

The diagram shows how the business concepts relate. Each label names one relation. Node labels are concept names, not class names.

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

Each row names the type that origin/main uses for one business concept. Released types come from released artifacts. The import line shows where the host uses each one. A concept with no type reads "no code counterpart".

| Business concept | Technical term | Location on origin/main | Location after spec 18 |
|---|---|---|---|
| Ontology | `OntologyDocument`, the type that carries the authored Turtle | Released `ontology-core`, package `org.sequeless.ontology.api`. Import: `sequeless-app/src/main/java/org/sequeless/app/rest/OntologyController.java:13` | Not named in spec 18 |
| Ontology version | `OntologyVersion` | Released `schema-contract`, package `org.sequeless.ontology.schema.api`. Import: `sequeless-app/src/main/java/org/sequeless/spi/query/IndexPreparationPort.java:4` | Not named in spec 18 |
| Schema | `Schema` | Released `schema-contract`. Import: `sequeless-app/src/main/java/org/sequeless/app/admin/MetaModelService.java:6` | Not named in spec 18 |
| Behaviour | `Behaviour` | Released `behaviour-contract`, package `org.sequeless.ontology.behaviour.api`. Import: `sequeless-app/src/main/java/org/sequeless/app/admin/MetaModelService.java:5` | Not named in spec 18 |
| Browse | `Query`, answered by `BrowsePort.browse` | Host: `sequeless-app/src/main/java/org/sequeless/spi/query/Query.java:39`. Port: `sequeless-app/src/main/java/org/sequeless/spi/query/BrowsePort.java:57`, method at line 75 | The use case moves to the host query package `org.sequeless.app.query`. The port stays in `org.sequeless.spi.query` (Q18) |
| Read | `ReadRequest`, answered by `ReadPort.read` | Host: `sequeless-app/src/main/java/org/sequeless/spi/query/ReadRequest.java:11`. Port: `sequeless-app/src/main/java/org/sequeless/spi/query/ReadPort.java:33`, method at line 46 | The use case moves to the host query package `org.sequeless.app.query`. The port stays in `org.sequeless.spi.query` (Q18) |
| Field | `Field` | Released `query-field`, package `org.sequeless.query.field.api`. Import: `sequeless-app/src/main/java/org/sequeless/app/query/DirectFieldPaths.java:5` | Not named in spec 18 |
| Facet | no code counterpart | None | Not named in spec 18 |
| Facet bucket | `FacetBucket`. The released package `org.sequeless.query.api` has a second `FacetBucket`. This row uses the host type | Host: `sequeless-app/src/main/java/org/sequeless/spi/query/FacetBucket.java:16`. `QueryResult` holds it at `sequeless-app/src/main/java/org/sequeless/spi/query/QueryResult.java:21`. Released import: `sequeless-app/src/main/java/org/sequeless/app/query/ReferenceFacetLabels.java:24` | Stays in the host, package `org.sequeless.spi.query` (Q18) |
| Object view | `ObjectView` | Host: `sequeless-app/src/main/java/org/sequeless/spi/query/ObjectView.java:29` | Stays in the host, package `org.sequeless.spi.query` (Q18) |
| Store | `ObjectStorePort` | Released `store-core`, package `org.sequeless.store.spi`. Import: `sequeless-app/src/main/java/org/sequeless/app/config/PortRegistryConfiguration.java:8` | Package `org.sequeless.store.spi` in `store-core` (Q3, Q7) |
| Query side | no code counterpart | None | The browse and read use cases move to the host query package `org.sequeless.app.query` (Q18) |
| Command | no code counterpart | None | Not named in spec 18 |
| Command side | no code counterpart | None | The Command use cases move to `store-core` (Q3) |
| Store Command | `StoreCommandPort`, with `CreateObjectCommand`, `SetPropertyCommand` and `FireTransitionCommand`. The host implements the port | Released `automation-api`, package `org.sequeless.automation.api`. Import: `sequeless-app/src/main/java/org/sequeless/app/automation/AutomationBindingConfiguration.java:5`. Host implementation: `sequeless-app/src/main/java/org/sequeless/app/automation/BusinessObjectStoreCommandPort.java:53` | Q7 places the inbound Store Command port in `org.sequeless.store.api`. The spec names no type for it |
| Observable | no code counterpart | None | Not named in spec 18 |
| Domain event | `StoreEvent`, the sealed type of store events | Released `automation-api`, package `org.sequeless.automation.api`. Import: `sequeless-app/src/main/java/org/sequeless/app/automation/StoreEvents.java:4`. The type is sealed (`docs/architecture/automation.md`, section 1) | Not named in spec 18 |
| Store event | `ObjectChangedEvent` and `TransitionFiredEvent` | Released `automation-api`. Imports: `sequeless-app/src/main/java/org/sequeless/app/automation/StoreEvents.java:3` and `:6` | Not named in spec 18 |
| Event type | no code counterpart | None | Not named in spec 18 |
| Source | no code counterpart | None | Not named in spec 18 |
| Integration flow | no code counterpart | None | Not named in spec 18 |
| Side effect | `Action`. `ActionExecutor` applies it | Released `automation-contract`, package `org.sequeless.ontology.automation.api`. Import: `sequeless-app/src/main/java/org/sequeless/app/automation/FailureRecordingActionExecutor.java:8`. `ActionExecutor` comes from released `automation-api`, import at line 4 | Not named in spec 18 |
| Expression | `ExpressionPort`, which evaluates an Expression | Released `expression-api`, package `org.sequeless.expression.api`. Import: `sequeless-app/src/main/java/org/sequeless/app/config/CoreConfiguration.java:14` | Not named in spec 18 |
| Template | no code counterpart | None | Not named in spec 18 |
| Signature | no code counterpart | None | Not named in spec 18 |
| Dialect | no code counterpart | None | Not named in spec 18 |

Q numbers refer to section 2 of [spec 18](../extraction/spec-18-prototype-stage5-final-fold.md). Spec 18 reports units U2 to U14 as done. The last column shows "Not named in spec 18" where the spec names no target.

The package-to-artifact pairs come from [spec 11](../extraction/spec-11-sequeless-ontology.md), [spec 17](../extraction/spec-17-prototype-stage4-cutover.md) and [spec 18](../extraction/spec-18-prototype-stage5-final-fold.md). The pair for `expression-api` comes from [spec 09](../extraction/spec-09-prototype-stage2-cutover.md), which names the earlier package. The pair for `query-field` rests on the artifact name only. No document on origin/main states it.

## Terms with no code counterpart

These business concepts have no type. Each note names the nearest code, where one exists.

- **Facet**: No type has this name. `QueryResult.facets` holds one list of Facet buckets for each faceted property, at `sequeless-app/src/main/java/org/sequeless/spi/query/QueryResult.java:21`.
- **Query side**: No type groups this side. The host types that answer a Browse or a Read are `ObjectQueryService`, `BrowsePort` and `ReadPort`.
- **Command**: The imports show no shared Command type. The Store Command types in the table are the nearest.
- **Command side**: No type groups this side. Its use cases include `BusinessObjectService` and `TransitionService`. The host imports them from released `store-core` at `sequeless-app/src/main/java/org/sequeless/app/automation/AutomationBindingConfiguration.java:8` and `:9`.
- **Observable**: The imports show no Observable type. The relay ingests one StoreEvent at a time (`docs/architecture/automation.md`, section 1).
- **Event type**: The imports show no type for an Ontology-defined event shape.
- **Source**: The imports show no type for an outside system. `AutomationSource` is a different concept. It reads the automation of an Ontology through `automation()` (`docs/architecture/sq-vocabulary.md`).
- **Integration flow**: The imports show no Integration flow type.
- **Template**: No type holds Template text. The webhook body and the log message are string fields (`sq:body` and `sq:message`).
- **Signature**: No type holds the names that an Expression can use. The glossary avoids the word context for a Signature, so `ExpressionContext` is not a match.
- **Dialect**: The imports show no Dialect type.

## Technical terms missing from GLOSSARY

The glossary has no business row for the technical terms below. The first list comes from `docs/architecture/README.md`. The second comes from `docs/architecture/sq-vocabulary.md`.

From `docs/architecture/README.md`: Business object, Type, Meta-model, Derived property, Derived object, State machine, Projection, Port, Adapter, SPI, Outbox, Scope and Automation.

From `docs/architecture/sq-vocabulary.md`:

- Presentation and structure: `sq:label`, `sq:displayOrder`, `sq:displayGroup`, `sq:hidden`, `sq:displayLabel`, `sq:abstract` and `sq:readOnly`.
- Property flags: `sq:facet`, `sq:indexed`, `sq:searchable`, `sq:filterable` and `sq:sortable`.
- Derived properties: `sq:derivedBy`, `sq:Rollup`, `sq:Plugin`, `sq:Criterion`, `sq:materialised`, and the function and operator individuals, such as `sq:count` and `sq:eq`.
- State machines and actions: `sq:StateMachine`, `sq:State`, `sq:Transition`, `sq:trigger`, `sq:watch`, `sq:after`, `sq:signalName`, `sq:SetProperty`, `sq:CreateObject`, `sq:Webhook` and `sq:Log`.
- Trigger kinds: `sq:UserAction`, `sq:OnChange`, `sq:Timer` and `sq:ExternalSignal`.
- Reserved for a later phase: `sq:permission`.
