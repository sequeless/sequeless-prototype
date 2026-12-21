# Index and glossary


Sequeless architecture documents, produced 2026-09-16.

1. `01-overview.md`: hexagon, modules, port catalogue, SPI approach
2. `02-decision-records.md`: one entry per significant decision
3. [`03-phased-plan.md`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/architecture/03-phased-plan.md): nine phases with exit criteria
4. [`prompts/phase-N.md`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/architecture/prompts/phase-N.md): self-contained `/beacon:plan` prompts, one per phase
5. [`presentation-abstraction-brainstorm.md`](presentation-abstraction-brainstorm.md): a brainstorm (2026-12-06, no decision taken) on publishing presentation knowledge through the API

## Glossary

- **Business object**: an instance of a type, such as one Project. Stored in PostgreSQL.
- **Type**: an OWL class in the ontology describing a kind of business object.
- **Meta-model (ontology of ontologies)**: the OWL ontology plus the `sq:` custom vocabulary. The single source of truth for structure and behaviour.
- **Schema, Behaviour and Automation**: the core's own immutable, reasoned, read-only views of the meta-model, one per half of an activation, read through `SchemaSource`, `BehaviourSource` and `AutomationSource`. They contain no Jena types.
- **Derived property**: a property whose value a declarative rollup rule or a named plug-in computes from related objects.
- **Derived object**: a type whose properties are mostly or wholly derived. Not a separate concept.
- **State machine**: states, transitions, guards and actions declared in the ontology for a type.
- **Facet**: a filterable dimension of a type, declared in the ontology, returned with bucket counts by the query port.
- **Projection**: display hints in the Schema and API responses that tell a client what to show and how.
- **Port**: an interface the core calls (outbound) or that drives the core (inbound).
- **Adapter**: an implementation of a port using a specific technology.
- **SPI**: the separate, stable Maven module publishing outbound ports, shared value types, and the contract test kit.
- **Outbox**: rows written in the same transaction as an object change, holding events and actions to be executed afterwards.
- **Scope**: the tenant and principal on whose behalf an operation runs. Single tenant in this plan.
