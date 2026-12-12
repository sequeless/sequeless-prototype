# Project overview: reading map

Status: this page shows origin/main at df7cb6b.

## Read in this order

1. [README](../../README.md). Read it first. It explains what Sequeless is and how to run it.
2. [Ontology](ontology.md). It explains the business concepts and maps each one to the type that the code uses.
3. [SPI contracts](contracts/spi.md). It lists the ports, their adapters and their test coverage.
4. [REST API contract](contracts/rest-api.md). It lists the endpoints, the ETag rules and the errors.
5. [Repository landscape](repository-landscape.md). It lists the repositories, their dependency graph and the BOM pins.
6. [Direction](direction.md). It shows the state of the extraction and the open work.

## Terms used in these pages

Use the terms in this list. Each term links to its definition in the glossary.

- [Ontology](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md#ontology-and-what-is-compiled-from-it): the authored OWL and SHACL source that defines a tenant's types, their rules and their automation.
- [Schema](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md#ontology-and-what-is-compiled-from-it): the object types compiled from the active Ontology.
- [Behaviour](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md#ontology-and-what-is-compiled-from-it): the state machines, derivations and automation definitions compiled from the active Ontology.
- [Browse](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md#reading-and-changing-state): a request for the objects of a type that match a filter.
- [Read](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md#reading-and-changing-state): a request for one object by its identity.
- [Store](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md#reading-and-changing-state): a place where Sequeless keeps the state of objects.
- [Store Command](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md#reading-and-changing-state): a Command to a Store: add, edit or delete an object, or fire a transition.
- [Observable](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md#automation): a named stream of domain events that share one event type.
- [Expression](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md#expressions): a small formula that produces one value.

## Snapshot

The code and docs in these pages come from origin/main at df7cb6b. Issue and PR state comes from GitHub, and each page's Status line gives its check date. Check the Status line before you rely on a path, a version or a state.
