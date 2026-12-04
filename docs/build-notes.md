# Build notes

- The root POM's parent is `org.sequeless:sequeless-build-parent` 0.1.2 (GitHub Packages). Its
  dependency analysis and JaCoCo read Java 25 class files; 0.1.1 needed two version overrides for that.
  The root is `sequeless-prototype`, formerly `sequeless-parent`.
- `sequeless-app` skips `dependency:analyze`. It depends on its adapters only so their auto-configuration
  runs, and no app code names them. `ArchitectureTest` enforces the boundaries of `sequeless-app`.
- The root pins `commons-io`, `guava` and `error_prone_annotations`. Jena, Temporal and gRPC disagree on
  these versions, so the pins move the host to 2.22.0, 33.6.0-jre and 2.50.0.
