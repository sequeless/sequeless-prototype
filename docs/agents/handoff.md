# Handoff

The state a new session needs to resume this repo. Each run overwrites this file; it does not append. GitHub is the source of truth: check it before acting, and trust it over this file. Detail lives in the linked docs.

## Start here

1. Read [`docs/extraction/remaining-work.md`](../extraction/remaining-work.md) for the closed status.
2. Check GitHub: `origin/main`, open PRs, and the open issues below.

## State (2026-11-28, origin/main `154735f`)

- The CQRS extraction is closed. Specs 1 to 19 are complete. Spec issues #29 to #47 are all CLOSED.
- Open PRs: none.
- Open issues: #1, #9 and #10 (Phase 7 maps, deferred until the extraction finished), #53 (owner item), and #67 (Renovate Dependency Dashboard, not a unit).
- Spec documents are in [`docs/extraction/`](../extraction/). Architecture decisions are in [`docs/architecture/02-decision-records.md`](../architecture/02-decision-records.md).

## Release

- The shared release workflow is sequeless-build's `maven-release.yml`. Tag `workflows-v0.1.4` exists on sequeless-build and holds that file (checked 2026-11-28).
- This repo's CI pins `maven-ci.yml` and `maven-codeql.yml` at `workflows-v0.1.3` (`.github/workflows/ci.yml` and `codeql.yml`). No file on `main` calls `maven-release.yml`.
- No release gap is open. The closed release gaps are listed in remaining-work.md.

## Owner actions

- **#53, Maven Central namespace:** register for the Sonatype Central Portal and verify the chosen namespace (DNS TXT or GitHub-based); create a publishing token and a GPG signing key; store them as org secrets, never in issues. Not blocking. It is needed only when moving from JitPack to Central.
- **V8 timing, the claim index:** pick a window for the V8 rebuild of `sq_outbox_unprocessed_dispatchable_idx` (it takes an exclusive lock), or ask for the non-transactional route. Branch `spec-13-dead-letter-index-v8` is held and unmerged.
- **#1, #9, #10:** decide whether the Phase 7 maps resume now that the extraction has finished.

## Rules

- Local state is never recorded in the repo. That covers machine paths, tokens, and session ids, in any file, PR or issue. Maven runs against GitHub Packages need the read token set in the environment; never write it to a file.
- Credentials, ruleset and SonarCloud settings, and major releases are owner-only. Record a limitation instead of acting.
- `--admin` is only for a block that is the `update` rule alone, with every required check green on a head that is current with `main`. Record each use.
- Before merging a release-please PR, confirm it carries `autorelease: pending`, not `autorelease: snapshot`. The snapshot label stops release-please from tagging.
- Gate for this repo: `mvn spotless:apply && mvn -B -Prelease verify` on JDK 25. The root POM sets `maven.compiler.release` to 25.

## Kept files

Nothing was deleted by the docs cleanup. Each file below is named by a live pointer, so deleting it would leave that pointer dangling.

- [`docs/extraction/spec-13-p2d-plan.md`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-13-p2d-plan.md): cited by `docs/architecture/02-decision-records.md` line 178.
- [`docs/extraction/spec-13-p3-plan.md`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-13-p3-plan.md): cited by the same ADR at line 185.
- [`docs/extraction/spec-13-p4-plan.md`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-13-p4-plan.md): cited by the same ADR at line 206.
- [`docs/extraction/spec-13-p5b-plan.md`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-13-p5b-plan.md): cited by the same ADR at lines 235 and 249.
- [`docs/extraction/spec-13-p2c-plan.md`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-13-p2c-plan.md): named by the kept `spec-13-p2d-plan.md` at line 208.
- [`docs/extraction/spec-13-p2e-plan.md`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/spec-13-p2e-plan.md): named by the kept `spec-13-p3-plan.md` at line 211.
- [`docs/extraction/resume-plan-spec13.md`](https://github.com/sequeless/sequeless-prototype/blob/df7cb6b2e3a894caafc3c8b3ed11a80cd712bc91/docs/extraction/resume-plan-spec13.md): named by the numbered spec `spec-13-prototype-stage4-prepare.md` at line 5.
- `docs/extraction/prefactor-plan.md`: named by the numbered spec `spec-13-prototype-stage4-prepare.md` at lines 143 and 360. It was superseded on 2026-11-05 by the decided specs.
- `docs/extraction/remaining-work.md`: rewritten, not deleted. Numbered specs such as 4, 5, 17 and 18 name it.

## Next actions

1. Re-check GitHub: open PRs, open issues, and `origin/main`.
2. No agent work is open in this repo. The owner actions above are the remaining work.

## Open follow-ups

- The DR-11 misattribution, the Mockito bump in sequeless-ontology, and the V8 index rebuild are listed in remaining-work.md.
