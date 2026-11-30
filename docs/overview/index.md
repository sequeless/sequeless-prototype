# Project overview: reading map

Status: this page shows origin/main at df7cb6b.

## Read in this order

1. [README](../../README.md). Read it first. It explains what Sequeless is and how to run it.
2. [Ontology](ontology.md). It defines the business concepts and maps each one to a technical term.
3. [SPI contract](contracts/spi.md). It lists the ports, their adapters and their test coverage.
4. [REST API contract](contracts/rest-api.md). It lists the endpoints, the ETag rules and the errors.
5. [Repository landscape](repository-landscape.md). It shows the repositories and how they depend on each other.
6. [Direction](direction.md). It shows the state of the extraction and the open work.

## Terms used in these pages

Use the terms in this list. Each term links to its definition in the glossary.

- [Ontology](../../GLOSSARY.md#ontology-and-what-is-compiled-from-it): the authored OWL and SHACL source of a tenant's types.
- [Schema](../../GLOSSARY.md#ontology-and-what-is-compiled-from-it): the object types compiled from the active Ontology.
- [Behaviour](../../GLOSSARY.md#ontology-and-what-is-compiled-from-it): the state machines and automation compiled from the active Ontology.
- [Browse](../../GLOSSARY.md#reading-and-changing-state): a request for the objects of a type that match a filter.
- [Read](../../GLOSSARY.md#reading-and-changing-state): a request for one object by its identity.
- [Store](../../GLOSSARY.md#reading-and-changing-state): a place where Sequeless keeps the state of objects.
- [Store Command](../../GLOSSARY.md#reading-and-changing-state): a command that adds, edits or deletes an object, or fires a transition.
- [Observable](../../GLOSSARY.md#automation): a named stream of domain events that share one event type.
- [Expression](../../GLOSSARY.md#expressions): a small formula that produces one value.

## Snapshot

The facts in these pages come from origin/main at df7cb6b. Check the snapshot before you rely on a path or a version. Each page states its snapshot in its first line.
