# SPI contracts

Status: this page shows origin/main at df7cb6b.

The SPI is the set of outbound ports of the prototype. A port is an interface that the host implements or calls. Each port appears once, in the table of its owner. The port registry refers to ports by slot.

The host owns some ports. The released artifacts own the others. Value types are records and enums. They are not ports.

Paths in the tables start at `sequeless-app/src/main/java/org/sequeless/` unless a cell shows a full path.

## Outbound ports

### Host-owned ports

The host defines these ports. Host adapters implement them and call the released query service.

| Port | Package | Implemented by | Called by | Source |
|---|---|---|---|---|
| `BrowsePort` | `org.sequeless.spi.query` | `ReleasedBrowsePortAdapter` (`app/query`) | `DefaultObjectQueryService.browse` (`app/query/DefaultObjectQueryService.java:124`) | `spi/query/BrowsePort.java:57` |
| `ReadPort` | `org.sequeless.spi.query` | `ReleasedReadPortAdapter` (`app/query`) | `DefaultObjectQueryService.read` (`app/query/DefaultObjectQueryService.java:144`) | `spi/query/ReadPort.java:33` |
| `IndexPreparationPort` | `org.sequeless.spi.query` | `ReleasedIndexPreparationPortAdapter` (`app/query`) | `IndexPreparation` (`app/config/IndexPreparation.java`) | `spi/query/IndexPreparationPort.java:32` |
| `AdapterDescriptorProvider` | `org.sequeless.spi` | `PermitAllAdapterDescriptorProvider`, `JenaOntologyAdapterDescriptorProvider`, `ShaclValidationAdapterDescriptorProvider`, `PostgresAdapterDescriptorProvider` | `PortRegistry` through `ServiceLoader` (`app/port/PortRegistry.java:95`) | `spi/AdapterDescriptorProvider.java:15` |

### Released ports

The port set comes from the imports of the `store`, `ontology`, `query`, `automation` and `expression` packages in the host main code. Kernel types are values, so they are not listed.

A coordinate is named only when a pom comment or a documentation row names the artifact. Otherwise the cell reads "coordinate not confirmed". Candidate artifacts are named in the cell, but no source confirms them.

The "Methods the prototype calls" column lists calls for `OntologyAdministration` only. Other rows show a dash.

| Port | Package | Coordinate | Host role | Methods the prototype calls |
|---|---|---|---|---|
| `OntologyAdministration` | `org.sequeless.ontology.api` | `org.sequeless:ontology-core` (`docs/extraction/spec-11-sequeless-ontology.md`, line 83) | Implemented by `IndexPreparingOntologyAdministration`. Called by `DefaultMetaModelService` and `DefaultOntologyAdministration`. | `reload(Scope)`: `app/admin/DefaultMetaModelService.java:100`; `app/config/IndexPreparingOntologyAdministration.java:54`<br>`export(Scope, OntologyFormat)`: `app/admin/DefaultOntologyAdministration.java:48`; `app/config/IndexPreparingOntologyAdministration.java:66`<br>`importDocument(Scope, OntologyDocument, ImportMode)`: `app/admin/DefaultOntologyAdministration.java:57`; `app/config/IndexPreparingOntologyAdministration.java:77` |
| `ValidationSchema` | `org.sequeless.ontology.api` | `org.sequeless:ontology-core` (`docs/extraction/spec-11-sequeless-ontology.md`, line 28) | Implemented by `ValidationSchemaAdapter` (`adapter/ontology/jena`). | - |
| `OntologyDocumentStore` | `org.sequeless.ontology.spi` | `org.sequeless:ontology-core` (`docs/extraction/spec-11-sequeless-ontology.md`, line 84) | Provided by `RequiresNewCommitObjectStore.ontologyDocuments()` (`app/config/RequiresNewCommitObjectStore.java:68`). | - |
| `SchemaSource` | `org.sequeless.ontology.schema.spi` | coordinate not confirmed | Implemented by `JenaOntologyPort`. Used by `DefaultMetaModelService`, `DefaultObjectQueryService` and `IndexPreparation`. | - |
| `BehaviourSource` | `org.sequeless.ontology.behaviour.spi` | coordinate not confirmed | Implemented by `JenaOntologyPort`. Used by `DefaultMetaModelService` and `DefaultObjectQueryService`. | - |
| `AutomationSource` | `org.sequeless.ontology.automation.spi` | coordinate not confirmed | Implemented by `JenaOntologyPort`. Injected in `app/config/CoreConfiguration.java:306`. | - |
| `AuthorizationPort` | `org.sequeless.store.spi` | coordinate not confirmed (candidate `store-core`, `sequeless-app/pom.xml:63-64`) | Implemented by `PermitAllAuthorizationPort`. Used by `DefaultWhoAmI`, `DefaultMetaModelService` and `DefaultOntologyAdministration`. | - |
| `ObjectStorePort` | `org.sequeless.store.spi` | coordinate not confirmed (candidate `store-core`) | Implemented by `RequiresNewCommitObjectStore` (`app/config/RequiresNewCommitObjectStore.java:29`). | - |
| `ValidationPort` | `org.sequeless.store.spi` | coordinate not confirmed (candidate `store-core`) | Implemented by `ShaclValidationPort` (`adapter/ontology/jena/ShaclValidationPort.java:27`). | - |
| `QueryPort` | `org.sequeless.store.spi` | coordinate not confirmed (candidate `store-core`) | Injected into `derivationPlanner` (`app/config/CoreConfiguration.java:154`). | - |
| `OutboxPort` | `org.sequeless.store.spi` | coordinate not confirmed (candidate `store-core`) | Injected into `OutboxRelay` (`app/automation/OutboxRelay.java:92`). | - |
| `SearchVectorBackfillPort` | `org.sequeless.store.spi` | coordinate not confirmed (candidate `store-core`) | Injected into `IndexPreparation` (`app/config/CoreConfiguration.java:247`). | - |
| `AutomationFailureRecorder` (store) | `org.sequeless.store.spi` | coordinate not confirmed (candidate `store-core`) | Injected into `OutboxRelay` (`app/automation/OutboxRelay.java:95`) and into `ReleasedAutomationFailureRecorderAdapter`. | - |
| `DerivationPlugin` | `org.sequeless.store.spi` | coordinate not confirmed | Found through `ServiceLoader` (`adapter/ontology/jena/JenaOntologyAutoConfiguration.java:92`). | - |
| `DerivationRecomputer` | `org.sequeless.store.api` | coordinate not confirmed (candidate `store-core`) | Built in `app/config/CoreConfiguration.java:382`. Injected into `OutboxRelay` (`OutboxRelay.java:94`). | - |
| `AutomationPort` | `org.sequeless.automation.api` | coordinate not confirmed | Injected as `ObjectProvider` into `OutboxRelay` (`OutboxRelay.java:72`). Adapters are `automation-inprocess-adapter` and `automation-temporal-adapter` (`sequeless-app/pom.xml:132-139`). | - |
| `ActionExecutor` | `org.sequeless.automation.api` | `org.sequeless:automation-core` (pom comment, `sequeless-app/pom.xml:117-119`) | Wrapped by `FailureRecordingActionExecutor` (`app/automation/FailureRecordingActionExecutor.java:25`). | - |
| `TriggerEvaluator` | `org.sequeless.automation.api` | `org.sequeless:automation-core` (pom comment, `sequeless-app/pom.xml:117-119`) | Wrapped by `FailureRecordingTriggerEvaluator` (`app/automation/FailureRecordingTriggerEvaluator.java:22`). | - |
| `ObjectReadPort` | `org.sequeless.automation.api` | `org.sequeless:automation-api` (pom comment, `sequeless-app/pom.xml:121-122`) | Implemented by `BusinessObjectReadPort` (`app/automation/BusinessObjectReadPort.java:22`). | - |
| `StoreCommandPort` | `org.sequeless.automation.api` | `org.sequeless:automation-api` (pom comment, `sequeless-app/pom.xml:121-122`) | Implemented by `BusinessObjectStoreCommandPort` (`app/automation/BusinessObjectStoreCommandPort.java:53`). | - |
| `AutomationFailureRecorder` (automation) | `org.sequeless.automation.api` | coordinate not confirmed | Implemented by `ReleasedAutomationFailureRecorderAdapter` (`app/automation/ReleasedAutomationFailureRecorderAdapter.java:19`). | - |
| `ExpressionPort` | `org.sequeless.expression.api` | `org.sequeless:expression-api` (artifact name matches the package; `sequeless-app/pom.xml:113-115`) | Injected into `ObjectsController` (`app/rest/ObjectsController.java:119`) and into `CoreConfiguration` (`app/config/CoreConfiguration.java:309`). | - |
| `QueryService` | `org.sequeless.query.api` | `org.sequeless:query-core` (`docs/extraction/spec-17-prototype-stage4-cutover.md`, line 50) | Passed to the three host query adapters (`app/query/ReleasedQueryConfiguration.java:23-35`). | - |
| `FieldSource` | `org.sequeless.query.field.spi` | coordinate not confirmed (candidate `query-field`, `sequeless-app/pom.xml:82-84`) | Passed to `ReleasedBrowsePortAdapter` (`app/query/ReleasedQueryConfiguration.java:24`). | - |

### Host implementations of released ports

This table lists host classes that implement a released port. Each host class is in the released group, because its interface is released.

| Class | Implements | Module | Note |
|---|---|---|---|
| `IndexPreparingOntologyAdministration` (`app/config/IndexPreparingOntologyAdministration.java:27`) | `OntologyAdministration` (released) | sequeless-app | Host decorator, not a Spring bean (line 23). Built in `app/config/CoreConfiguration.java` at lines 131 and 279. |

### Host use cases

Host use cases are inbound. Controllers call them. Each host use case has its own interface.

| Use case | Package | Implemented by | Called by | Source |
|---|---|---|---|---|
| `MetaModelService` | `org.sequeless.app.admin` | `DefaultMetaModelService` (`app/admin/DefaultMetaModelService.java:38`) | `TypesController`, `ObjectsController` | `app/admin/MetaModelService.java:21` |
| `WhoAmI` | `org.sequeless.app.admin` | `DefaultWhoAmI` (`app/admin/DefaultWhoAmI.java:19`) | `WhoAmIController` | `app/admin/WhoAmI.java:15` |
| `OntologyAdministration` (host) | `org.sequeless.app.admin` | `DefaultOntologyAdministration` (`app/admin/DefaultOntologyAdministration.java:26`) | `OntologyController` | `app/admin/OntologyAdministration.java:22` |

The host `OntologyAdministration` has the same simple name as the released port. The two types are different. The host type has `export(Scope)` at line 38 and `importTurtle(Scope, String)` at line 58.

Released use cases, such as `BusinessObjectService` and `TransitionService` in `org.sequeless.store.core.api`, are called by `ObjectsController`. They are not ports, and this page does not list them.

## Value types

Value types are not ports. The table lists the records and enums that the ports carry.

| Type | Kind | Package | Owner | Source |
|---|---|---|---|---|
| `Criterion` | not confirmed in tree | `org.sequeless.store.spi` | released | `spi/query/BrowsePort.java:5` (import) |
| `Operator` | enum | `org.sequeless.store.spi` | released | `app/query/CriterionMapper.java:40` (`Operator.EQ`) |
| `Violation` | record | `org.sequeless.store.spi` | released | `adapter/ontology/jena/ShaclValidationPort.java:50` (constructor) |
| `AutomationFailure` | record | `org.sequeless.store.spi` | released | `app/automation/OutboxRelay.java:188` (constructor) |
| `ObjectView` | record | `org.sequeless.spi.query` | host | `spi/query/ObjectView.java:29` |
| `Query` | record | `org.sequeless.spi.query` | host | `spi/query/Query.java:39` |
| `QueryResult` | record | `org.sequeless.spi.query` | host | `spi/query/QueryResult.java:21` |
| `ReadRequest` | record | `org.sequeless.spi.query` | host | `spi/query/ReadRequest.java:11` |
| `FacetBucket` | record | `org.sequeless.spi.query` | host | `spi/query/FacetBucket.java:16` |
| `Sort` | record | `org.sequeless.spi.query` | host | `spi/query/Sort.java:13` |
| `Direction` | enum | `org.sequeless.spi.query` | host | `spi/query/Direction.java:6` |
| `AdapterDescriptor` | record | `org.sequeless.spi` | host | `spi/AdapterDescriptor.java:27` |

## Adapter-to-port table

Each row names the adapter class that the host wires for a port. A released adapter class is not in the tree. Its cell names the artifact from the pom.

| Port | Adapter class | Module | Activation property |
|---|---|---|---|
| `AuthorizationPort` | `PermitAllAuthorizationPort` (bean at `adapter/authz/permitall/PermitAllAuthorizationAutoConfiguration.java:33`) | sequeless-app | `sequeless.authz.adapter=permit-all` (`PermitAllAuthorizationAutoConfiguration.java:26`) |
| `OntologyAdministration` (released), `SchemaSource`, `BehaviourSource`, `AutomationSource` | `JenaOntologyPort` (bean `ontologyPort` at `adapter/ontology/jena/JenaOntologyAutoConfiguration.java:62-63`). One bean serves all four interfaces. | released: `ontology-jena-adapter` (`sequeless-app/pom.xml:103-106`) | `sequeless.ontology.adapter=jena` (`JenaOntologyAutoConfiguration.java:49`) |
| `ValidationPort` | `ShaclValidationPort` (bean `validationPort` at `adapter/ontology/jena/ShaclValidationAutoConfiguration.java:37`) | sequeless-app | `sequeless.validation.adapter=shacl` (`ShaclValidationAutoConfiguration.java:24`). It needs the Jena adapter (lines 38-43). |
| `ObjectStorePort` | `PostgresObjectStore` (bean `objectStorePort` at `store/postgres/PostgresPersistenceAutoConfiguration.java:91-92`), wrapped by `RequiresNewCommitObjectStore` (`app/config/CoreConfiguration.java:393`) | released: `store-postgres-jsonb-adapter` (`sequeless-app/pom.xml:67-68`) for the class; sequeless-app for the wrapper | `sequeless.persistence.adapter=postgres` (`PostgresPersistenceAutoConfiguration.java:55`) |
| `QueryPort` | Host lambda in bean `queryPort` (`PostgresPersistenceAutoConfiguration.java:118-128`) | sequeless-app | `sequeless.query.adapter=postgres`, which is the default (`PostgresPersistenceAutoConfiguration.java:119`). The class also needs `sequeless.persistence.adapter=postgres`. |
| `OutboxPort` | `PostgresOutboxPort` (bean `outboxPort` at `PostgresPersistenceAutoConfiguration.java:149`) | released: `store-postgres-jsonb-adapter` (`sequeless-app/pom.xml:67-68`) | `sequeless.outbox.adapter=postgres`, which is the default (`PostgresPersistenceAutoConfiguration.java:148`) |
| `AutomationFailureRecorder` (store) | `PostgresAutomationFailureRecorder` (bean `automationFailureRecorder` at `PostgresPersistenceAutoConfiguration.java:166`) | released: `store-postgres-jsonb-adapter` (`sequeless-app/pom.xml:67-68`) | `sequeless.persistence.adapter=postgres` (`PostgresPersistenceAutoConfiguration.java:55`) |
| `DerivationPlugin` | Providers on the classpath, found by `ServiceLoader` (`JenaOntologyAutoConfiguration.java:92`) | classpath. None are in sequeless-app main code. | None |
| `DerivationRecomputer` | `DefaultDerivationRecomputer` (`app/config/CoreConfiguration.java:394`) | released: `store-core` (candidate, `sequeless-app/pom.xml:63-64`) | None |
| `AutomationPort` | `automation-inprocess-adapter` and `automation-temporal-adapter` classes (not in tree) | released (`sequeless-app/pom.xml:132-139`) | `sequeless.automation.adapter`. The temporal value is `temporal` (`app/automation/TemporalFailureRecordingConfiguration.java:27`). The in-process value is not named in the tree. |
| `ActionExecutor`, `TriggerEvaluator` | Released classes (not in tree), wrapped by `FailureRecordingActionExecutor` and `FailureRecordingTriggerEvaluator` | released: `automation-core` (pom comment, `sequeless-app/pom.xml:117-119`) for the released classes; sequeless-app for the wrappers | `sequeless.automation.adapter=temporal` (`TemporalFailureRecordingConfiguration.java:27`) for the wrappers |
| `AutomationFailureRecorder` (automation) | `ReleasedAutomationFailureRecorderAdapter` (bean at `app/automation/TemporalFailureRecordingConfiguration.java:49-52`) | sequeless-app | `sequeless.automation.adapter=temporal` (`TemporalFailureRecordingConfiguration.java:27`) |
| `ObjectReadPort` | `BusinessObjectReadPort` (bean at `app/automation/AutomationBindingConfiguration.java:34-36`) | sequeless-app | None. The bean has no condition. |
| `StoreCommandPort` | `BusinessObjectStoreCommandPort` (bean at `app/automation/AutomationBindingConfiguration.java:48-54`) | sequeless-app | None. The bean has no condition. |
| `BrowsePort`, `ReadPort`, `IndexPreparationPort` | `ReleasedBrowsePortAdapter`, `ReleasedReadPortAdapter`, `ReleasedIndexPreparationPortAdapter` (beans at `app/query/ReleasedQueryConfiguration.java:23-35`) | sequeless-app | None. The beans have no condition. |
| `ExpressionPort` | Released JEXL adapter (not in tree) | released: `expression-spring-boot-autoconfig` (`sequeless-app/pom.xml:109-111`) | `sequeless.expression.adapter=jexl` (`application.yaml:12-13`). No condition in the tree reads it. |
| `ValidationSchema` | `ValidationSchemaAdapter` (`adapter/ontology/jena/ValidationSchemaAdapter.java:29`) | sequeless-app | None. The SHACL port reads it. |
| `AdapterDescriptorProvider` | Four provider classes (see the host-owned table) | sequeless-app | None. `PortRegistry` loads them through `ServiceLoader`. |
| `QueryService` | Released query autoconfiguration (not in tree) | released: `query-spring-boot-autoconfig` (`sequeless-app/pom.xml:94-96`) | Not in tree |
| `FieldSource` | Not named in tree | coordinate not confirmed | Not in tree |
| `SearchVectorBackfillPort` | Not named in tree | coordinate not confirmed | Not in tree |

## Testkit coverage

The host test sources extend two contract classes from the released `store-testkit` artifact. Its package is `org.sequeless.testkit`, and the pom names it at `sequeless-app/pom.xml:145`.

| Contract class | Host test class |
|---|---|
| `AuthorizationContract` | `sequeless-app/src/test/java/org/sequeless/adapter/authz/permitall/PermitAllAuthorizationPortContractTest.java:11` |
| `ValidationContract` | `sequeless-app/src/test/java/org/sequeless/adapter/ontology/jena/ShaclValidationPortContractTest.java:17` |

Count: 2 contract classes from `store-testkit`. The `abstract` modifier is in the released artifact, not in the tree, so the tree does not confirm it.

`query-testkit` (`org.sequeless.query.testkit`) contributes 0. No host test extends one of its classes. `ontology-testfixtures` contributes 0 contract classes, because the host imports only its `Fixtures` utility. Adapter tests are not counted.

## Diagrams

### Class view of the ports and adapters

```mermaid
classDiagram
    class BrowsePort["Browse Port"] {
        <<interface>>
    }
    class ReadPort["Read Port"] {
        <<interface>>
    }
    class IndexPreparationPort["Index Preparation Port"] {
        <<interface>>
    }
    class ReleasedBrowsePortAdapter["Released Browse Port Adapter"]
    class ReleasedReadPortAdapter["Released Read Port Adapter"]
    class ReleasedIndexPreparationPortAdapter["Released Index Preparation Port Adapter"]
    class QueryService["Query Service"] {
        <<interface>>
    }
    class FieldSource["Field Source"] {
        <<interface>>
    }
    class OntologyAdministration["Ontology Administration"] {
        <<interface>>
    }
    class IndexPreparingOntologyAdministration["Index Preparing Ontology Administration"]
    class JenaOntologyPort["Jena Ontology Port"]
    class SchemaSource["Schema Source"] {
        <<interface>>
    }
    class BehaviourSource["Behaviour Source"] {
        <<interface>>
    }
    class AutomationSource["Automation Source"] {
        <<interface>>
    }
    class AuthorizationPort["Authorization Port"] {
        <<interface>>
    }
    class PermitAllAuthorizationPort["Permit All Authorization Port"]
    class ValidationPort["Validation Port"] {
        <<interface>>
    }
    class ShaclValidationPort["Shacl Validation Port"]
    class ObjectStorePort["Object Store Port"] {
        <<interface>>
    }
    class RequiresNewCommitObjectStore["Requires New Commit Object Store"]

    ReleasedBrowsePortAdapter ..|> BrowsePort : implements
    ReleasedReadPortAdapter ..|> ReadPort : implements
    ReleasedIndexPreparationPortAdapter ..|> IndexPreparationPort : implements
    ReleasedBrowsePortAdapter --> QueryService : calls
    ReleasedBrowsePortAdapter --> FieldSource : calls
    ReleasedReadPortAdapter --> QueryService : calls
    ReleasedIndexPreparationPortAdapter --> QueryService : calls
    IndexPreparingOntologyAdministration ..|> OntologyAdministration : implements
    IndexPreparingOntologyAdministration --> OntologyAdministration : delegates
    JenaOntologyPort ..|> OntologyAdministration : implements
    JenaOntologyPort ..|> SchemaSource : implements
    JenaOntologyPort ..|> BehaviourSource : implements
    JenaOntologyPort ..|> AutomationSource : implements
    PermitAllAuthorizationPort ..|> AuthorizationPort : implements
    ShaclValidationPort ..|> ValidationPort : implements
    RequiresNewCommitObjectStore ..|> ObjectStorePort : implements
```

### Persistence tables

The live migrations are not in the tree. The diagram draws the newest frozen copy, `sequeless-app/src/test/resources/frozen-migrations/fbb82c5/` (V1 to V5).

The migrations declare no foreign keys, so the diagram has no relationship lines.

```mermaid
erDiagram
    sq_object {
        uuid id PK
        text tenant_id
        text type_iri
        bigint version
        text state
        jsonb props
        timestamptz created_at
        text created_by
        timestamptz updated_at
        text updated_by
        timestamptz deleted_at
        tsvector search_vector
    }
    sq_ontology_document {
        uuid id PK
        text tenant_id
        int version
        text format
        text content
        boolean active
        timestamptz created_at
    }
    sq_outbox {
        uuid id PK
        text tenant_id
        uuid object_id
        text kind
        jsonb payload
        timestamptz occurred_at
        int attempts
        timestamptz processed_at
    }
    sq_index_registry {
        text tenant_id PK
        text property_iri PK
        text index_name
        timestamptz created_at
    }
    sq_searchable_property {
        text tenant_id PK
        text property_iri PK
    }
```
