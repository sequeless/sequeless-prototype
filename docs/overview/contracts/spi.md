# SPI contracts

Status: the Hydra rows and lines on this page were checked against origin/main at 05610c2.

The SPI is the set of outbound ports of the prototype. A port is an interface that the host implements or calls. Each port has one row in the table of its owner. The adapter table lists each port again with the class that serves it.

The host owns some ports. Released artifacts own the others. Value types are not ports.

Paths in the tables start at `sequeless-app/src/main/java/org/sequeless/` unless a cell shows a full path. Released artifacts are not in this snapshot. A cell that says "not in tree" has no source for the class.

## Outbound ports

### Host-owned ports

The host defines these ports. Three host adapters implement the query ports and call the released `QueryService`. Four adapter classes implement `AdapterDescriptorProvider`.

| Port | Package | Method | Implemented by | Called by | Source |
|---|---|---|---|---|---|
| `BrowsePort` | `org.sequeless.spi.query` | `QueryResult browse(Scope, Schema, Query)` (`spi/query/BrowsePort.java:75`) | `ReleasedBrowsePortAdapter` (`app/query/ReleasedBrowsePortAdapter.java:42`) | `DefaultObjectQueryService.browse` (`app/query/DefaultObjectQueryService.java:124`) | `spi/query/BrowsePort.java:57` |
| `ReadPort` | `org.sequeless.spi.query` | `Optional<ObjectView> read(Scope, ReadRequest)` (`spi/query/ReadPort.java:46`) | `ReleasedReadPortAdapter` (`app/query/ReleasedReadPortAdapter.java:15`) | `DefaultObjectQueryService.read` (`app/query/DefaultObjectQueryService.java:144`) | `spi/query/ReadPort.java:33` |
| `IndexPreparationPort` | `org.sequeless.spi.query` | `boolean prepare(Scope, OntologyVersion, Schema)` (`spi/query/IndexPreparationPort.java:55`) | `ReleasedIndexPreparationPortAdapter` (`app/query/ReleasedIndexPreparationPortAdapter.java:20`) | `IndexPreparation` (`app/config/IndexPreparation.java:73`) | `spi/query/IndexPreparationPort.java:32` |
| `AdapterDescriptorProvider` | `org.sequeless.spi` | `AdapterDescriptor descriptor()` (`spi/AdapterDescriptorProvider.java:20`) | `PermitAllAdapterDescriptorProvider` (`adapter/authz/permitall/PermitAllAdapterDescriptorProvider.java:18`), `JenaOntologyAdapterDescriptorProvider` (`adapter/ontology/jena/JenaOntologyAdapterDescriptorProvider.java:19`), `ShaclValidationAdapterDescriptorProvider` (`adapter/ontology/jena/ShaclValidationAdapterDescriptorProvider.java:14`), `PostgresAdapterDescriptorProvider` (`store/postgres/PostgresAdapterDescriptorProvider.java:18`) | `PortRegistry` through `ServiceLoader` (`app/port/PortRegistry.java:95`) | `spi/AdapterDescriptorProvider.java:15` |

The services file `sequeless-app/src/main/resources/META-INF/services/org.sequeless.spi.AdapterDescriptorProvider` lists the four provider classes.

### Released ports

Each released port below appears in a host import from the `store`, `ontology`, `query`, `automation` or `expression` packages. The Import column gives one such import. Imports from `org.sequeless.kernel` are not listed.

A coordinate is named only when a pom comment or a documentation row names the artifact. Otherwise the cell reads "coordinate not confirmed". Candidate artifacts are named in the cell, but no source confirms them.

The "Methods the prototype calls" column lists calls for `OntologyAdministration` only. Other rows show a dash. The released signatures are not in this snapshot, so each entry shows a call site and its arguments as written.

| Port | Package | Coordinate | Import | Host role | Methods the prototype calls |
|---|---|---|---|---|---|
| `OntologyAdministration` | `org.sequeless.ontology.api` | `org.sequeless:ontology-core` ([`docs/extraction/spec-11-sequeless-ontology.md:83`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-11-sequeless-ontology.md#L83)) | `app/config/IndexPreparingOntologyAdministration.java:8` | Implemented by `IndexPreparingOntologyAdministration` (`app/config/IndexPreparingOntologyAdministration.java:27`). Called by `DefaultMetaModelService` and `DefaultOntologyAdministration`. | `reload(scope)`: `app/admin/DefaultMetaModelService.java:100`; `app/config/IndexPreparingOntologyAdministration.java:54`<br>`export(scope, OntologyFormat.TURTLE)`: `app/admin/DefaultOntologyAdministration.java:48`; `export(scope, format)`: `app/config/IndexPreparingOntologyAdministration.java:66`<br>`importDocument(scope, document, ImportMode.REPLACE)`: `app/admin/DefaultOntologyAdministration.java:57`; `importDocument(scope, document, mode)`: `app/config/IndexPreparingOntologyAdministration.java:77` |
| `ValidationSchema` | `org.sequeless.ontology.api` | `org.sequeless:ontology-core` ([`docs/extraction/spec-12-prototype-stage3-cutover.md:127`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-12-prototype-stage3-cutover.md#L127)) | `adapter/ontology/jena/ValidationSchemaAdapter.java:11` | Implemented by `ValidationSchemaAdapter` (`adapter/ontology/jena/ValidationSchemaAdapter.java:29`). Created by `ShaclValidationPort` (`adapter/ontology/jena/ShaclValidationPort.java:48`). | - |
| `OntologyDocumentStore` | `org.sequeless.ontology.spi` | `org.sequeless:ontology-core` ([`docs/extraction/spec-11-sequeless-ontology.md:84`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-11-sequeless-ontology.md#L84)) | `app/config/RequiresNewCommitObjectStore.java:9` | Provided by `RequiresNewCommitObjectStore.ontologyDocuments()` (`app/config/RequiresNewCommitObjectStore.java:68`). | - |
| `SchemaSource` | `org.sequeless.ontology.schema.spi` | `org.sequeless:schema-contract` ([`docs/extraction/spec-11-sequeless-ontology.md:80`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-11-sequeless-ontology.md#L80)) | `app/admin/DefaultMetaModelService.java:15` | Implementer not confirmed in this snapshot. The bean `ontologyPort` returns `JenaOntologyPort`, a released class (`adapter/ontology/jena/JenaOntologyAutoConfiguration.java:62-63`). Injected into `DefaultMetaModelService` (`app/admin/DefaultMetaModelService.java:40`), `DefaultObjectQueryService` (`app/query/DefaultObjectQueryService.java:61`), `IndexPreparation` (`app/config/IndexPreparation.java:31`) and other host classes. | - |
| `BehaviourSource` | `org.sequeless.ontology.behaviour.spi` | `org.sequeless:behaviour-contract` ([`docs/extraction/spec-11-sequeless-ontology.md:81`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-11-sequeless-ontology.md#L81)) | `app/admin/DefaultMetaModelService.java:11` | Implementer not confirmed (as for `SchemaSource`). Injected into `DefaultMetaModelService` (`app/admin/DefaultMetaModelService.java:41`), `DefaultObjectQueryService` (`app/query/DefaultObjectQueryService.java:62`), `BusinessObjectStoreCommandPort` (`app/automation/BusinessObjectStoreCommandPort.java:59`) and other host classes. | - |
| `AutomationSource` | `org.sequeless.ontology.automation.spi` | `org.sequeless:automation-contract` ([`docs/extraction/spec-11-sequeless-ontology.md:82`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-11-sequeless-ontology.md#L82)) | `app/config/CoreConfiguration.java:15` | Implementer not confirmed (as for `SchemaSource`). Injected in `app/config/CoreConfiguration.java:306`. | - |
| `AuthorizationPort` | `org.sequeless.store.spi` | `org.sequeless:store-core` (pom comment, `sequeless-app/pom.xml:57-58`) | `app/admin/DefaultWhoAmI.java:8` | Implemented by `PermitAllAuthorizationPort` (`adapter/authz/permitall/PermitAllAuthorizationPort.java:20`). Used by `DefaultWhoAmI` (`app/admin/DefaultWhoAmI.java:34`), `DefaultMetaModelService` (`app/admin/DefaultMetaModelService.java:117`) and `DefaultOntologyAdministration` (`app/admin/DefaultOntologyAdministration.java:61`). | - |
| `ObjectStorePort` | `org.sequeless.store.spi` | `org.sequeless:store-core` (pom comment, `sequeless-app/pom.xml:57-58`) | `app/config/RequiresNewCommitObjectStore.java:14` | Implemented by `RequiresNewCommitObjectStore` (`app/config/RequiresNewCommitObjectStore.java:29`). | - |
| `ValidationPort` | `org.sequeless.store.spi` | `org.sequeless:store-core` (pom comment, `sequeless-app/pom.xml:57-58`) | `adapter/ontology/jena/ShaclValidationPort.java:15` | Implemented by `ShaclValidationPort` (`adapter/ontology/jena/ShaclValidationPort.java:27`). | - |
| `QueryPort` | `org.sequeless.store.spi` | `org.sequeless:store-core` (pom comment, `sequeless-app/pom.xml:57-58`) | `app/config/CoreConfiguration.java:31` | Injected into `derivationPlanner` (`app/config/CoreConfiguration.java:154`). Implemented by a lambda returned from bean `queryPort` (`store/postgres/PostgresPersistenceAutoConfiguration.java:120-128`). | - |
| `OutboxPort` | `org.sequeless.store.spi` | `org.sequeless:store-core` (pom comment, `sequeless-app/pom.xml:57-58`) | `app/automation/OutboxRelay.java:15` | Injected into `OutboxRelay` (`app/automation/OutboxRelay.java:92`). Bean `outboxPort` returns `PostgresOutboxPort`, a released class (`store/postgres/PostgresPersistenceAutoConfiguration.java:149-153`). | - |
| `SearchVectorBackfillPort` | `org.sequeless.store.spi` | `org.sequeless:store-core` (pom comment, `sequeless-app/pom.xml:57-58`) | `app/config/CoreConfiguration.java:32` | Injected into `IndexPreparation` (`app/config/CoreConfiguration.java:247`). Implementer not in tree. | - |
| `AutomationFailureRecorder` (store) | `org.sequeless.store.spi` | `org.sequeless:store-core` (pom comment, `sequeless-app/pom.xml:57-58`) | `app/automation/OutboxRelay.java:14` | Injected into `OutboxRelay` (`app/automation/OutboxRelay.java:95`) and into `ReleasedAutomationFailureRecorderAdapter` (`app/automation/ReleasedAutomationFailureRecorderAdapter.java:26`). Bean `automationFailureRecorder` returns `PostgresAutomationFailureRecorder`, a released class (`store/postgres/PostgresPersistenceAutoConfiguration.java:166-167`). | - |
| `DerivationPlugin` | `org.sequeless.store.spi` | `org.sequeless:store-core` (pom comment, `sequeless-app/pom.xml:57-58`) | `adapter/ontology/jena/JenaOntologyAutoConfiguration.java:12` | Found through `ServiceLoader` (`adapter/ontology/jena/JenaOntologyAutoConfiguration.java:92`). No implementer in `sequeless-app` main code. | - |
| `DerivationRecomputer` | `org.sequeless.store.api` | `org.sequeless:store-core` (pom comment, `sequeless-app/pom.xml:57-58`, which names the store.api ports) | `app/automation/OutboxRelay.java:12` | Built by `DefaultDerivationRecomputer` in `app/config/CoreConfiguration.java:382` and `:394`. Injected into `OutboxRelay` (`app/automation/OutboxRelay.java:94`). | - |
| `AutomationPort` | `org.sequeless.automation.api` | `org.sequeless:automation-api` ([`docs/extraction/spec-17-prototype-stage4-cutover.md:27`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-17-prototype-stage4-cutover.md#L27), `:70`) | `app/automation/OutboxRelay.java:6` | Held as an `ObjectProvider` field in `OutboxRelay` (`app/automation/OutboxRelay.java:72`). Implementers not in tree. The candidate adapter artifacts `automation-inprocess-adapter` and `automation-temporal-adapter` are declared at `sequeless-app/pom.xml:132-139`. | - |
| `ActionExecutor` | `org.sequeless.automation.api` | `org.sequeless:automation-api` ([`docs/extraction/spec-17-prototype-stage4-cutover.md:70`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-17-prototype-stage4-cutover.md#L70)). The default class is in `automation-core` ([spec 17, line 71](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-17-prototype-stage4-cutover.md#L71)) | `app/automation/FailureRecordingActionExecutor.java:4` | Wrapped by `FailureRecordingActionExecutor` (`app/automation/FailureRecordingActionExecutor.java:25`), built in `app/automation/TemporalFailureRecordingConfiguration.java:67`. | - |
| `TriggerEvaluator` | `org.sequeless.automation.api` | `org.sequeless:automation-api` ([`docs/extraction/spec-17-prototype-stage4-cutover.md:70`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-17-prototype-stage4-cutover.md#L70)). The default class is in `automation-core` ([spec 17, line 71](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-17-prototype-stage4-cutover.md#L71)) | `app/automation/FailureRecordingTriggerEvaluator.java:9` | Wrapped by `FailureRecordingTriggerEvaluator` (`app/automation/FailureRecordingTriggerEvaluator.java:22`), built in `app/automation/TemporalFailureRecordingConfiguration.java:70`. | - |
| `ObjectReadPort` | `org.sequeless.automation.api` | `org.sequeless:automation-api` ([`docs/extraction/spec-17-prototype-stage4-cutover.md:70`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-17-prototype-stage4-cutover.md#L70), `:125`) | `app/automation/AutomationBindingConfiguration.java:4` | Implemented by `BusinessObjectReadPort` (`app/automation/BusinessObjectReadPort.java:22`). | - |
| `StoreCommandPort` | `org.sequeless.automation.api` | `org.sequeless:automation-api` ([`docs/extraction/spec-17-prototype-stage4-cutover.md:70`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-17-prototype-stage4-cutover.md#L70), `:125`) | `app/automation/AutomationBindingConfiguration.java:5` | Implemented by `BusinessObjectStoreCommandPort` (`app/automation/BusinessObjectStoreCommandPort.java:53`). | - |
| `AutomationFailureRecorder` (automation) | `org.sequeless.automation.api` | `org.sequeless:automation-api` ([`docs/extraction/spec-17-prototype-stage4-cutover.md:223`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-17-prototype-stage4-cutover.md#L223), the upstream failure port in `automation-api` 0.1.1) | `app/automation/ReleasedAutomationFailureRecorderAdapter.java:19` (qualified name in `implements`) | Implemented by `ReleasedAutomationFailureRecorderAdapter` (`app/automation/ReleasedAutomationFailureRecorderAdapter.java:19`). | - |
| `ExpressionPort` | `org.sequeless.expression.api` | `org.sequeless:expression-api` ([`docs/extraction/spec-09-prototype-stage2-cutover.md:25`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-09-prototype-stage2-cutover.md#L25)) | `app/config/CoreConfiguration.java:14` | Injected into `ObjectsController` (`app/rest/ObjectsController.java:119`) and `CoreConfiguration` (`app/config/CoreConfiguration.java:309`). | - |
| `QueryService` | `org.sequeless.query.api` | coordinate not confirmed (candidate `query-core`, `sequeless-app/pom.xml:77-80`). [`docs/extraction/spec-17-prototype-stage4-cutover.md:50`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-17-prototype-stage4-cutover.md#L50) names `query-core` for other `query.api` types, not for `QueryService`. | `app/query/ReleasedBrowsePortAdapter.java:15` | Passed to `ReleasedBrowsePortAdapter`, `ReleasedReadPortAdapter` and `ReleasedIndexPreparationPortAdapter` (`app/query/ReleasedQueryConfiguration.java:24`, `:29`, `:34`). | - |
| `FieldSource` | `org.sequeless.query.field.spi` | coordinate not confirmed (candidate `query-field`, `sequeless-app/pom.xml:82-84`) | `app/query/ReleasedBrowsePortAdapter.java:22` | Passed to `ReleasedBrowsePortAdapter` (`app/query/ReleasedQueryConfiguration.java:24`). Called at `app/query/ReleasedBrowsePortAdapter.java:78`. | - |

### Host implementations of released ports

This table lists host classes that implement a released port.

| Class | Implements | Module | Note |
|---|---|---|---|
| `IndexPreparingOntologyAdministration` (`app/config/IndexPreparingOntologyAdministration.java:27`) | `OntologyAdministration` (released; import at `:8`) | sequeless-app | Host decorator. Its class Javadoc says it is not a Spring bean (`app/config/IndexPreparingOntologyAdministration.java:23`). Built in `app/config/CoreConfiguration.java` at lines 131 and 279. |

### Host use cases

Host use cases are inbound. Controllers call them. Each host use case has its own interface.

| Use case | Package | Implemented by | Called by | Source |
|---|---|---|---|---|
| `MetaModelService` | `org.sequeless.app.admin` | `DefaultMetaModelService` (`app/admin/DefaultMetaModelService.java:38`) | `TypesController`, `ObjectsController`, `DiscoveryController` | `app/admin/MetaModelService.java:21` |
| `WhoAmI` | `org.sequeless.app.admin` | `DefaultWhoAmI` (`app/admin/DefaultWhoAmI.java:19`) | `WhoAmIController` | `app/admin/WhoAmI.java:15` |
| `OntologyAdministration` (host) | `org.sequeless.app.admin` | `DefaultOntologyAdministration` (`app/admin/DefaultOntologyAdministration.java:26`) | `OntologyController` | `app/admin/OntologyAdministration.java:22` |

The host `OntologyAdministration` has the same simple name as the released port. The two types are different. The host type declares `export(Scope)` at `app/admin/OntologyAdministration.java:38` and `importTurtle(Scope, String)` at `app/admin/OntologyAdministration.java:58`.

Released use cases, such as `BusinessObjectService` and `TransitionService` in `org.sequeless.store.core.api`, are called by `ObjectsController` (`app/rest/ObjectsController.java:38-39`). This page does not list them.

## Value types

Value types are not ports. The table lists the types that the ports carry. The kind of a released type is not in this snapshot unless a row says so.

| Type | Kind | Package | Owner | Source |
|---|---|---|---|---|
| `Criterion` | not confirmed in tree | `org.sequeless.store.spi` | released | `spi/query/BrowsePort.java:5` (import) |
| `Operator` | not confirmed in tree | `org.sequeless.store.spi` | released | `app/query/CriterionMapper.java:27` (import); `:40` (`Operator.EQ`) |
| `Violation` | not confirmed in tree | `org.sequeless.store.spi` | released | `adapter/ontology/jena/ShaclValidationPort.java:16` (import); `:50` (constructor call) |
| `AutomationFailure` | not confirmed in tree | `org.sequeless.store.spi` | released | `app/automation/OutboxRelay.java:13` (import); `:188` (constructor call) |
| `ObjectView` | record | `org.sequeless.spi.query` | host | `spi/query/ObjectView.java:29` |
| `Query` | record | `org.sequeless.spi.query` | host | `spi/query/Query.java:39` |
| `QueryResult` | record | `org.sequeless.spi.query` | host | `spi/query/QueryResult.java:21` |
| `ReadRequest` | record | `org.sequeless.spi.query` | host | `spi/query/ReadRequest.java:11` |
| `FacetBucket` | record | `org.sequeless.spi.query` | host | `spi/query/FacetBucket.java:16` |
| `Sort` | record | `org.sequeless.spi.query` | host | `spi/query/Sort.java:13` |
| `Direction` | enum | `org.sequeless.spi.query` | host | `spi/query/Direction.java:6` |
| `AdapterDescriptor` | record | `org.sequeless.spi` | host | `spi/AdapterDescriptor.java:27` |

## Adapter-to-port table

Each row names the adapter class that the host wires for a port. Released classes are not in the tree. A cell names a released artifact only where a pom comment or a dependency names it.

| Port | Adapter class | Module | Activation property |
|---|---|---|---|
| `AuthorizationPort` | `PermitAllAuthorizationPort` (bean at `adapter/authz/permitall/PermitAllAuthorizationAutoConfiguration.java:33`, which returns `new PermitAllAuthorizationPort()` at `:34`) | sequeless-app | `sequeless.authz.adapter=permit-all` (`PermitAllAuthorizationAutoConfiguration.java:26`) |
| `OntologyAdministration` (released), `SchemaSource`, `BehaviourSource`, `AutomationSource` | `JenaOntologyPort`, a released class not in the tree. Bean `ontologyPort` returns it (`adapter/ontology/jena/JenaOntologyAutoConfiguration.java:62-63`). Whether it implements the four interfaces is not confirmed in this snapshot. | released: `ontology-jena-adapter` (pom comment `sequeless-app/pom.xml:99-101`; dependency `:103-106`) | `sequeless.ontology.adapter=jena` (`JenaOntologyAutoConfiguration.java:49`) |
| `ValidationPort` | `ShaclValidationPort` (bean `validationPort` at `adapter/ontology/jena/ShaclValidationAutoConfiguration.java:37`) | sequeless-app | `sequeless.validation.adapter=shacl` (`ShaclValidationAutoConfiguration.java:24`). The bean throws unless the ontology bean is a `JenaOntologyPort` (lines 38-42). |
| `ObjectStorePort` | `PostgresObjectStore`, a released class not in the tree (bean `objectStorePort` at `store/postgres/PostgresPersistenceAutoConfiguration.java:91-92`), wrapped by `RequiresNewCommitObjectStore` (`app/config/CoreConfiguration.java:393`) | released: `store-postgres-jsonb-adapter` (pom comment `sequeless-app/pom.xml:59-60`; dependency `:67-68`) for the class; sequeless-app for the wrapper | `sequeless.persistence.adapter=postgres` (`store/postgres/PostgresPersistenceAutoConfiguration.java:55`) |
| `QueryPort` | Lambda returned by bean `queryPort` (`store/postgres/PostgresPersistenceAutoConfiguration.java:118-128`) | sequeless-app | `sequeless.query.adapter=postgres`, matched when the key is missing (`PostgresPersistenceAutoConfiguration.java:119`). The configuration class is also conditional on `sequeless.persistence.adapter=postgres` (`:55`). |
| `OutboxPort` | `PostgresOutboxPort`, a released class not in the tree (bean `outboxPort` at `store/postgres/PostgresPersistenceAutoConfiguration.java:149`, returns it at `:153`) | released: `store-postgres-jsonb-adapter` (pom comment `sequeless-app/pom.xml:59-60`; dependency `:67-68`) | `sequeless.outbox.adapter=postgres`, matched when the key is missing (`PostgresPersistenceAutoConfiguration.java:148`) |
| `AutomationFailureRecorder` (store) | `PostgresAutomationFailureRecorder`, a released class not in the tree (bean `automationFailureRecorder` at `store/postgres/PostgresPersistenceAutoConfiguration.java:166-167`) | released: `store-postgres-jsonb-adapter` (pom comment `sequeless-app/pom.xml:59-60`; dependency `:67-68`) | `sequeless.persistence.adapter=postgres` (`PostgresPersistenceAutoConfiguration.java:55`) |
| `DerivationPlugin` | Providers on the classpath, found by `ServiceLoader` (`adapter/ontology/jena/JenaOntologyAutoConfiguration.java:92`). None in `sequeless-app` main code. | classpath | None |
| `DerivationRecomputer` | `DefaultDerivationRecomputer`, a released class not in the tree (built at `app/config/CoreConfiguration.java:394`) | released: `store-core` (pom comment `sequeless-app/pom.xml:57-58`) | None |
| `AutomationPort` | `automation-inprocess-adapter` and `automation-temporal-adapter` classes, not in the tree. Pom comment `sequeless-app/pom.xml:117-120` says one of the two is selected by `sequeless.automation.adapter`. | candidate artifacts declared at `sequeless-app/pom.xml:132-139` | `sequeless.automation.adapter`. Main code reads the value `temporal` (`app/automation/TemporalFailureRecordingConfiguration.java:27`). The value `inprocess` appears only in test properties, for example `sequeless-app/src/test/java/org/sequeless/app/AutomationEndToEndTest.java:61`. |
| `ActionExecutor`, `TriggerEvaluator` | Released classes, not in the tree, wrapped by `FailureRecordingActionExecutor` and `FailureRecordingTriggerEvaluator`. The wrappers are built in `app/automation/TemporalFailureRecordingConfiguration.java:67` and `:70`. | the interfaces are in `automation-api` ([spec 17, line 70](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-17-prototype-stage4-cutover.md#L70)). The default classes are in `automation-core` ([spec 17, line 71](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-17-prototype-stage4-cutover.md#L71)). The pom comment at `sequeless-app/pom.xml:117-119` names `automation-core` for the registered classes. The wrappers are in sequeless-app | `sequeless.automation.adapter=temporal` (`TemporalFailureRecordingConfiguration.java:27`) for the wrappers |
| `AutomationFailureRecorder` (automation) | `ReleasedAutomationFailureRecorderAdapter` (bean at `app/automation/TemporalFailureRecordingConfiguration.java:49-52`) | sequeless-app | `sequeless.automation.adapter=temporal` (`TemporalFailureRecordingConfiguration.java:27`) |
| `ObjectReadPort` | `BusinessObjectReadPort` (bean at `app/automation/AutomationBindingConfiguration.java:34-36`) | sequeless-app | None. The file has no `@Conditional` annotation. |
| `StoreCommandPort` | `BusinessObjectStoreCommandPort` (bean at `app/automation/AutomationBindingConfiguration.java:48-54`) | sequeless-app | None. The file has no `@Conditional` annotation. |
| `BrowsePort`, `ReadPort`, `IndexPreparationPort` | `ReleasedBrowsePortAdapter`, `ReleasedReadPortAdapter`, `ReleasedIndexPreparationPortAdapter` (beans at `app/query/ReleasedQueryConfiguration.java:23-35`) | sequeless-app | None. The file has no `@Conditional` annotation. |
| `ExpressionPort` | Released JEXL adapter, not in the tree. The port's artifact is `expression-api` ([spec 09, line 25](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-09-prototype-stage2-cutover.md#L25)). The adapter artifact is a candidate, not confirmed: `expression-spring-boot-autoconfig` (`sequeless-app/pom.xml:109-111`). | candidate, not confirmed | `sequeless.expression.adapter=jexl` (`application.yaml:12-13`). No main code reads this key. |
| `ValidationSchema` | `ValidationSchemaAdapter` (`adapter/ontology/jena/ValidationSchemaAdapter.java:29`) | sequeless-app | None. `ShaclValidationPort` creates it (`adapter/ontology/jena/ShaclValidationPort.java:48`). |
| `AdapterDescriptorProvider` | Four provider classes (see the host-owned table). `PortRegistry` loads them through `ServiceLoader`. | sequeless-app | None |
| `QueryService` | Released query autoconfiguration, not in the tree. The pom comment says `query-spring-boot-autoconfig` builds it over the released Postgres ports (`sequeless-app/pom.xml:71-76`). | released: `query-spring-boot-autoconfig` (`sequeless-app/pom.xml:94-96`) | Not in tree |
| `FieldSource` | Not named in tree | coordinate not confirmed | Not in tree |
| `SearchVectorBackfillPort` | Not named in tree | `store-core` (pom comment `sequeless-app/pom.xml:57-58`) | Not in tree |

## Testkit coverage

The host test sources extend two contract classes from the released `store-testkit` artifact. The pom comment at `sequeless-app/pom.xml:145` names it, and the dependency is at `:146-150`. The contract classes are in the packages `org.sequeless.testkit.authz` and `org.sequeless.testkit.validation`.

| Contract class | Host test class |
|---|---|
| `org.sequeless.testkit.authz.AuthorizationContract` (import at `sequeless-app/src/test/java/org/sequeless/adapter/authz/permitall/PermitAllAuthorizationPortContractTest.java:4`) | `sequeless-app/src/test/java/org/sequeless/adapter/authz/permitall/PermitAllAuthorizationPortContractTest.java:11` |
| `org.sequeless.testkit.validation.ValidationContract` (import at `sequeless-app/src/test/java/org/sequeless/adapter/ontology/jena/ShaclValidationPortContractTest.java:9`) | `sequeless-app/src/test/java/org/sequeless/adapter/ontology/jena/ShaclValidationPortContractTest.java:17` |

Count: 2 contract classes from `store-testkit`. Whether the contract classes are `abstract` is not confirmed in this snapshot.

`query-testkit` (`org.sequeless.query.testkit`) contributes 0. No host test imports or extends one of its classes. `ontology-testfixtures` contributes 0 contract classes. The host test sources import only its `Fixtures` class, for example `sequeless-app/src/test/java/org/sequeless/app/ApiPathPrefixTest.java:14`. Adapter tests are outside this count.

## Diagrams

### Class view of the ports and adapters

Interface kinds for released types come from host or test classes that implement them. `QueryService` and `FieldSource` are implemented in `sequeless-app/src/test/java/org/sequeless/app/query/QueryFixtures.java:115` and `:149`. `SchemaSource` and `BehaviourSource` are implemented in `sequeless-app/src/test/java/org/sequeless/app/query/DefaultObjectQueryServiceTest.java:903`. `OntologyAdministration` is implemented in `sequeless-app/src/test/java/org/sequeless/app/admin/DefaultMetaModelServiceTest.java:398`. `AutomationSource` is implemented in `sequeless-app/src/test/java/org/sequeless/app/TemporalAutomationEndToEndTest.java:152`. The arrows from `JenaOntologyPort` are not confirmed, because that class is released and not in the tree.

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
    class JenaOntologyPort["Jena Ontology Port - released, not in tree"]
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
    JenaOntologyPort ..|> OntologyAdministration : implements, not confirmed
    JenaOntologyPort ..|> SchemaSource : implements, not confirmed
    JenaOntologyPort ..|> BehaviourSource : implements, not confirmed
    JenaOntologyPort ..|> AutomationSource : implements, not confirmed
    PermitAllAuthorizationPort ..|> AuthorizationPort : implements
    ShaclValidationPort ..|> ValidationPort : implements
    RequiresNewCommitObjectStore ..|> ObjectStorePort : implements
```

### Persistence tables

The live migrations are not in the tree. No `db/migration` path exists at df7cb6b. The diagram draws the frozen copy with the most migrations, `sequeless-app/src/test/resources/frozen-migrations/fbb82c5/` (V1 to V5). The copy `frozen-migrations/3328993` holds V1 to V4.

The columns come from V1 (`sq_object`, `sq_ontology_document`, `sq_outbox`), V2 (`sq_index_registry`, `sq_searchable_property`, and `sq_object.search_vector`) and V3 (`sq_outbox.processed_at`), all in `fbb82c5`.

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
