# Writing an adapter

1. Implement the port interface. The port is in a released artifact (for example `org.sequeless.store.spi`)
   or in `org.sequeless.spi.query` in `sequeless-app`; the [port catalogue](architecture/01-overview.md#port-catalogue)
   names each one.
2. Ship a Spring `@AutoConfiguration` class, guarded by
   `@ConditionalOnProperty(name = "sequeless.<port>.adapter", havingValue = "<name>")`. Omit
   `matchIfMissing` for a port the registry checks at startup. The port registry, not Spring,
   decides what happens when its property is absent or ambiguous. Add `matchIfMissing = true` only
   where the adapter is the default when the property is unset. The Postgres query and outbox
   adapters are examples.
3. Register that class in
   `src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`.
4. Register an `AdapterDescriptorProvider` in
   `src/main/resources/META-INF/services/org.sequeless.spi.AdapterDescriptorProvider`, so the
   adapter is discoverable by `ServiceLoader` outside of Spring too.
5. Extend the matching abstract contract test in the released testkit, for example `AuthorizationContract`
   in `store-testkit`. The contract lists the requirements every adapter must meet.

The permit-all adapter, `org.sequeless.adapter.authz.permitall` in `sequeless-app`, is a complete, minimal
example of all five steps.

See also [Swapping an adapter by property](configuration.md).
