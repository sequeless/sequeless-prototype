# Repository landscape

Status: this page shows origin/main at df7cb6b. Check date: 2026-12-02.

This page lists the repositories of the `sequeless` GitHub organization. It shows which repositories the prototype uses and the highest tag of each artifact. It also shows which artifact versions the BOM pins.

## Org repositories

The table lists the 12 repositories that are not archived. The archived repository `sequeless.old` is excluded.

Coordinates: a coordinate is confirmed when the root `pom.xml` or `sequeless-app/pom.xml` at df7cb6b names it. An artifact that no such pom names is marked "coordinate not confirmed: no pom at df7cb6b names it".

| Repo | Purpose (GitHub description) | Artifacts with their highest tag | GitHub Latest (one artifact) | Direct | Reached through |
|---|---|---|---|---|---|
| `sequeless-prototype` | No GitHub description | No tags | none | n/a | none |
| `sequeless-kernel` | Kernel: identity and value types shared by every Sequeless module | `kernel-identity` 0.1.1; `kernel-values` 0.1.1 | `kernel-values-v0.1.1` | Y | none |
| `sequeless-filter` | Filter DSL module for Sequeless | `filter-core` 0.1.6 (coordinate not confirmed: no pom at df7cb6b names it); `filter-sql-adapter` 0.1.8 (coordinate not confirmed: no pom at df7cb6b names it); `filter-sql-postgres-adapter` 0.1.5 (coordinate not confirmed: no pom at df7cb6b names it); `filter-sql-testkit` 0.1.5 (coordinate not confirmed: no pom at df7cb6b names it) | `filter-sql-postgres-adapter-v0.1.5` (coordinate not confirmed: no pom at df7cb6b names it) | N | `sequeless-store`, `sequeless-query`, `sequeless-ontology` |
| `sequeless-ontology` | The domain ontology model for Sequeless | `automation-contract` 0.3.0; `behaviour-contract` 0.3.0; `ontology-core` 0.3.0; `ontology-jena-adapter` 0.5.0; `ontology-postgres-adapter` 0.2.0 (coordinate not confirmed: no pom at df7cb6b names it); `ontology-testfixtures` 0.3.0; `schema-contract` 0.3.0 | `ontology-jena-adapter-v0.5.0` | Y | none |
| `sequeless-expression` | Expression: sandboxed JEXL evaluation behind the ExpressionPort SPI | `expression-api` 0.1.2; `expression-jexl-adapter` 0.1.3 (coordinate not confirmed: no pom at df7cb6b names it); `expression-spring-boot-autoconfig` 0.1.4; `expression-testkit` 0.1.2 (coordinate not confirmed: no pom at df7cb6b names it) | `expression-spring-boot-autoconfig-v0.1.4` | Y | none |
| `sequeless-store` | Command side store: object state, outbox, validation, derivation and the Postgres adapter | `store-core` 0.1.1; `store-postgres-jsonb-adapter` 0.2.0; `store-testkit` 0.2.0 | `store-postgres-jsonb-adapter-v0.2.0` | Y | none |
| `sequeless-query` | Query side: Browse, Read and index preparation over the Field contract | `query-core` 0.2.3; `query-field` 0.1.2; `query-field-testfixtures` 0.2.1 (coordinate not confirmed: no pom at df7cb6b names it); `query-postgres-jsonb-adapter` 0.3.0; `query-schema-adapter` 0.4.0; `query-spring-boot-autoconfig` 0.7.0; `query-testkit` 0.3.0 | `query-spring-boot-autoconfig-v0.7.0` | Y | none |
| `sequeless-automation` | Sequeless automation: observable runtime ingress, timers, trigger evaluator and actions (extraction spec 15) | `automation-api` 0.1.1; `automation-core` 0.1.2; `automation-inprocess-adapter` 0.1.2; `automation-spring-boot-autoconfig` 0.1.3; `automation-temporal-adapter` 0.1.3; `automation-testkit` 0.1.2 (coordinate not confirmed: no pom at df7cb6b names it) | `automation-spring-boot-autoconfig-v0.1.3` | Y | none |
| `sequeless-knowledge` | Read-only knowledge deduction over Sequeless data (spec 19) | `knowledge-core` 0.1.0 (coordinate not confirmed: no pom at df7cb6b names it); `knowledge-spring-boot-autoconfig` 0.1.0 (coordinate not confirmed: no pom at df7cb6b names it); `knowledge-testkit` 0.1.0 (coordinate not confirmed: no pom at df7cb6b names it) | `knowledge-spring-boot-autoconfig-v0.1.0` (coordinate not confirmed: no pom at df7cb6b names it) | N | None outside `sequeless-build`. Its BOM and `bom-contracts` module name the artifacts. |
| `sequeless-build` | Stage 0 build conventions for Sequeless: parent POM, reusable workflows, Renovate preset and BOM | `sequeless-bom` 0.9.0; `sequeless-build-parent` 0.1.3 | `sequeless-bom-v0.9.0` | Y | none (root parent and BOM import) |
| `sequeless-template` | Template for new Sequeless repos: build, release-please, and the sequeless-build parent | No tags | none | N | Not consumed. No pom in any listed repo names it. |
| `sequeless.github.io` | No GitHub description | No tags | none | N | Not consumed. No pom in any listed repo names it. |

**Purpose.** The purpose text is the GitHub repository description, copied as written. `sequeless-prototype` and `sequeless.github.io` have no description.

**Direct.** Y means that the root `pom.xml` or `sequeless-app/pom.xml` declares an artifact from the repository, in any scope. The prototype is the consumer, so its value is n/a. `sequeless-build` is Y because the root pom names its parent (`pom.xml:7`) and imports its BOM (`pom.xml:53-57`).

**Reached through.** This column names the repositories that bring in an artifact of a repository the prototype does not declare. `sequeless-filter` comes in through `sequeless-store`, `sequeless-query` and `sequeless-ontology`, because a pom in each of them declares `filter-core` at compile scope. These edges come from the default-branch poms listed in the dependency graph section.

**Versions.** Each version in the table is the highest tag of its artifact. The default-branch pom of `sequeless-ontology` at `aca154e` sets `ontology-jena-adapter` to 0.5.0 (`ontology-jena-adapter/pom.xml:14`). That matches its highest tag.

## Dependency graph

The flowchart shows the dependencies between the repositories in the table. An arrow points from a repository to the repository it depends on.

```mermaid
flowchart TD
  Prototype["sequeless-prototype"]
  Kernel["sequeless-kernel"]
  Filter["sequeless-filter"]
  Ontology["sequeless-ontology"]
  Expression["sequeless-expression"]
  Store["sequeless-store"]
  Query["sequeless-query"]
  Automation["sequeless-automation"]
  Knowledge["sequeless-knowledge"]
  Build["sequeless-build"]
  Template["sequeless-template (not consumed)"]
  GithubIo["sequeless.github.io (not consumed)"]
  Prototype --> Automation
  Prototype --> Expression
  Prototype --> Kernel
  Prototype --> Ontology
  Prototype --> Query
  Prototype --> Store
  Prototype -.->|BOM import| Build
  Automation --> Expression
  Automation --> Kernel
  Automation --> Ontology
  Expression --> Kernel
  Knowledge --> Kernel
  Knowledge --> Ontology
  Knowledge --> Query
  Ontology --> Filter
  Ontology --> Kernel
  Ontology -.->|test| Store
  Query --> Filter
  Query --> Kernel
  Query --> Ontology
  Store --> Expression
  Store --> Filter
  Store --> Kernel
  Store --> Ontology
  Store -.->|BOM import| Build
```

Solid arrows show compile or runtime dependencies. Dashed arrows show test-scope dependencies or the BOM import. Where one pair has both kinds, the solid arrow is drawn.

The diagram omits parent edges and the `bom-contracts` module of `sequeless-build`. That module declares only test-scope dependencies and imports the BOM.

The edges come from the direct dependencies in each repository's `pom.xml` files on the default branch. These are the default-branch heads that the edges read, checked on 2026-12-02:

- `sequeless-prototype`: df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91
- `sequeless-kernel`: 11a92beadc131a4e6a36d3bae879ecb54c99ea9e
- `sequeless-filter`: 80eb83447682b55a6b340eedcd8471db45e06752
- `sequeless-ontology`: aca154efc239ce70722c45b84ae6da9e1377e5ab
- `sequeless-expression`: caf60fd2d22edf1c5813f180a49a044ddd6d6e26
- `sequeless-store`: f0a97c7f2b846e5d04d01393898f8c76c5d6ee73
- `sequeless-query`: 1785c8f7511e61ada7f043d339ee9b4e3898041f
- `sequeless-automation`: 1da8b90ce220835118556e6370861bb1277f3658
- `sequeless-knowledge`: 7a478dc600c86fae635303c5e4aa9aa7a85d9413
- `sequeless-build`: 85ab90f3cae3d262b007d94dd0b9c8ddc5b23b3e
- `sequeless-template`: f17ed0c7d6a1e03d5cecae4709412cf84aab3373
- `sequeless.github.io`: 499806ac76b957cabefb467a5090f31e24de0f93

## BOM pins

This section reads from outside the snapshot. The 0.6.0 pins come from the `sequeless-bom` tag `sequeless-bom-v0.6.0` in `sequeless-build`. The tags and tag dates come from the GitHub tags API, read on 2026-12-02. Maven Central was not checked.

The prototype imports `sequeless-bom` in its root `pom.xml` (lines 52 to 58). It pins sequeless-bom **0.10.0**. That is the BOM version the prototype uses.

On 2026-12-02 the latest sequeless-bom tag was **sequeless-bom-v0.9.0**. The table below is dated as of 0.6.0. It compares those pins with the highest tags on that date.

The 0.6.0 artifact pins come from the BOM itself: `sequeless-bom/pom.xml` at tag `sequeless-bom-v0.6.0` in `sequeless-build`. The df7cb6b pom names only the BOM version.

The table lists each consumed artifact whose 0.6.0 pin differs from its highest tag.

| Artifact | Repo | Scope | Pin in 0.6.0 | Highest tag | Tagged-commit date |
|---|---|---|---|---|---|
| `automation-contract` | `sequeless-ontology` | compile | 0.2.1 | 0.3.0 | 2026-11-29 |
| `behaviour-contract` | `sequeless-ontology` | compile | 0.2.1 | 0.3.0 | 2026-11-29 |
| `ontology-core` | `sequeless-ontology` | compile | 0.2.1 | 0.3.0 | 2026-11-29 |
| `ontology-jena-adapter` | `sequeless-ontology` | compile | 0.4.0 | 0.5.0 | 2026-12-01 |
| `ontology-testfixtures` | `sequeless-ontology` | test | 0.2.1 | 0.3.0 | 2026-11-29 |
| `query-core` | `sequeless-query` | compile | 0.2.2 | 0.2.3 | 2026-11-29 |
| `query-postgres-jsonb-adapter` | `sequeless-query` | compile | 0.2.2 | 0.3.0 | 2026-11-29 |
| `query-schema-adapter` | `sequeless-query` | compile | 0.2.4 | 0.4.0 | 2026-11-28 |
| `query-spring-boot-autoconfig` | `sequeless-query` | compile | 0.4.1 | 0.7.0 | 2026-11-29 |
| `query-testkit` | `sequeless-query` | test | 0.2.2 | 0.3.0 | 2026-11-29 |
| `store-core` | `sequeless-store` | compile | 0.1.0 | 0.1.1 | 2026-11-29 |
| `store-postgres-jsonb-adapter` | `sequeless-store` | compile | 0.1.0 | 0.2.0 | 2026-11-29 |
| `store-testkit` | `sequeless-store` | test | 0.1.0 | 0.2.0 | 2026-11-29 |

Consumed artifacts are the 24 `org.sequeless` dependencies that `sequeless-app/pom.xml` declares on df7cb6b (counted in that file). The prototype does not set their versions, so the BOM sets them. Thirteen of the 24 differ from their highest tag. The other 11 pins equal their highest tag.

Dates are committer dates of the tagged commit, in UTC. The tags API gives no tag date.

The tag `sequeless-bom-v0.9.0` also pins five `sequeless-ontology` artifacts at versions that no tag names. Those artifacts are `automation-contract`, `behaviour-contract`, `ontology-core` and `ontology-testfixtures` at 0.2.1, and `ontology-postgres-adapter` at 0.1.1. This describes the 0.9.0 BOM, not the prototype. "No tag names" means the named tag (for example `ontology-core-v0.2.1`) does not exist in `sequeless-ontology`, checked on 2026-12-02 with the GitHub refs API. `ontology-postgres-adapter` is not one of the 24 artifacts the prototype consumes.

The root `pom.xml` sets the parent `sequeless-build-parent` to 0.1.2 (lines 7 and 8). The highest tag is 0.1.3. A parent is not a BOM pin, so the table omits it.

## GitHub tags only

This page reads versions from GitHub tags only. Maven Central was not checked. Check date: 2026-12-02.

- A tag names an artifact when it matches `<artifact>-v<semver>`. The highest semantic version of each artifact is its highest tag. No pre-release tag exists in these repositories.
- These tags are excluded because they name no artifact: `0.1.0` in `sequeless-filter`, `v0.1.0` in `sequeless-ontology`, and `workflows-v0.1.0` to `workflows-v0.1.4` in `sequeless-build`. No `pom.xml` in `sequeless-build` declares a `workflows` artifact.
- GitHub Latest names the release that GitHub marks as latest. It names one artifact for each repository, so the table does not use it as the highest tag.
- Three repositories have no tags: `sequeless-prototype`, `sequeless-template` and `sequeless.github.io`.
