package org.sequeless.app.query;

import static org.assertj.core.api.Assertions.assertThat;
import static org.sequeless.app.query.QueryFixtures.NS;
import static org.sequeless.app.query.QueryFixtures.SCOPE;
import static org.sequeless.app.query.QueryFixtures.TASK_IRI;
import static org.sequeless.app.query.QueryFixtures.TENANT;
import static org.sequeless.app.query.QueryFixtures.VERSION;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.sequeless.app.query.ReferenceLabelResolver.Resolved;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;
import org.sequeless.query.api.Audit;
import org.sequeless.query.api.BrowseQuery;
import org.sequeless.query.api.BrowseResult;
import org.sequeless.query.api.IndexPreparationResult;
import org.sequeless.query.api.ObjectView;
import org.sequeless.query.api.PropertyRef;
import org.sequeless.query.api.QueryService;
import org.sequeless.query.api.ReadRequest;
import org.sequeless.query.api.TypeRef;
import org.sequeless.query.field.api.FieldScopeRequest;
import org.sequeless.query.field.api.OntologyVersionRef;

class ReferenceLabelResolverTest {

    private static final String PERSON_IRI = NS + "Person";
    private static final String NAME_IRI = NS + "name";
    private static final Instant NOW = Instant.parse("2026-12-07T08:00:00Z");

    private static final ObjectId ADA = id("0c1d2e3f-0000-4000-8000-000000000001");
    private static final ObjectId BEA = id("0c1d2e3f-0000-4000-8000-000000000002");
    private static final ObjectId ABSENT = id("0c1d2e3f-0000-4000-8000-000000000004");

    @Test
    void resolvesTypeAndLabel() {
        ReferenceLabelResolver resolver = new ReferenceLabelResolver(reads(view(ADA, Optional.of("Ada"))));

        Map<ObjectId, Resolved> result = resolver.resolve(SCOPE, labelledSchema(), List.of(ADA));

        assertThat(result.get(ADA)).isEqualTo(new Resolved(ADA, Optional.of("Person"), Optional.of("Ada")));
    }

    @Test
    void unlabelledTypeGivesEmptyLabel() {
        ReferenceLabelResolver resolver = new ReferenceLabelResolver(reads(view(ADA, Optional.of("Ada"))));

        Map<ObjectId, Resolved> result = resolver.resolve(SCOPE, unlabelledSchema(), List.of(ADA));

        assertThat(result.get(ADA)).isEqualTo(new Resolved(ADA, Optional.of("Person"), Optional.empty()));
    }

    @Test
    void absentTargetGivesEmptyTypeAndLabel() {
        ReferenceLabelResolver resolver = new ReferenceLabelResolver(reads());

        Map<ObjectId, Resolved> result = resolver.resolve(SCOPE, labelledSchema(), List.of(ABSENT));

        assertThat(result.get(ABSENT)).isEqualTo(new Resolved(ABSENT, Optional.empty(), Optional.empty()));
    }

    @Test
    void readsEachDistinctIdOnce() {
        CountingReads reads = reads(view(ADA, Optional.of("Ada")), view(BEA, Optional.of("Bea")));
        ReferenceLabelResolver resolver = new ReferenceLabelResolver(reads);

        Map<ObjectId, Resolved> result = resolver.resolve(SCOPE, labelledSchema(), List.of(ADA, BEA, ADA));

        assertThat(reads.reads).containsExactlyInAnyOrder(ADA, BEA);
        assertThat(result).containsOnlyKeys(ADA, BEA);
    }

    @Test
    void lexicalTextOfNumbersDatesAndBooleans() {
        assertThat(ReferenceLabelResolver.text(Value.text("Ada"))).contains("Ada");
        assertThat(ReferenceLabelResolver.text(Value.integer(42))).contains("42");
        assertThat(ReferenceLabelResolver.text(Value.decimal(new BigDecimal("1.50"))))
                .contains("1.50");
        assertThat(ReferenceLabelResolver.text(Value.bool(true))).contains("true");
        assertThat(ReferenceLabelResolver.text(Value.date(LocalDate.of(2026, 12, 7))))
                .contains("2026-12-07");
        assertThat(ReferenceLabelResolver.text(Value.dateTime(NOW))).contains("2026-12-07T08:00:00Z");
        assertThat(ReferenceLabelResolver.text(Value.ref(ADA))).isEmpty();
        assertThat(ReferenceLabelResolver.text(Value.list(List.of(Value.text("Ada")))))
                .isEmpty();
    }

    // --- fixtures --------------------------------------------------------------------------------

    private static Schema labelledSchema() {
        return schema(true);
    }

    private static Schema unlabelledSchema() {
        return schema(false);
    }

    private static Schema schema(boolean personHasDisplayLabel) {
        AttributeDefinition name = new AttributeDefinition(
                NAME_IRI,
                "Name",
                Cardinality.optional(),
                false,
                false,
                false,
                false,
                personHasDisplayLabel,
                DisplayHints.none(),
                Datatype.STRING);
        TypeDefinition person =
                new TypeDefinition(PERSON_IRI, "Person", List.of(), List.of(name), DisplayHints.none(), false);
        TypeDefinition task = new TypeDefinition(TASK_IRI, "Task", List.of(), List.of(), DisplayHints.none(), false);
        return new Schema(VERSION, NS.substring(0, NS.length() - 1), Optional.empty(), Map.of(), List.of(person, task));
    }

    private static ObjectView view(ObjectId id, Optional<String> name) {
        Map<PropertyRef, Value> properties =
                name.isPresent() ? Map.of(new PropertyRef(NAME_IRI), Value.text(name.get())) : Map.of();
        return new ObjectView(
                id,
                new TypeRef(PERSON_IRI),
                TENANT,
                1L,
                Optional.empty(),
                properties,
                new Audit(NOW, "alice", NOW, "alice"),
                false);
    }

    private static CountingReads reads(ObjectView... views) {
        return new CountingReads(views);
    }

    private static ObjectId id(String uuid) {
        return new ObjectId(UUID.fromString(uuid));
    }

    /** Counts the released reads, and answers each id from a fixed set of views. */
    private static final class CountingReads implements QueryService {

        private final Map<ObjectId, ObjectView> views = new java.util.HashMap<>();
        final List<ObjectId> reads = new ArrayList<>();

        CountingReads(ObjectView... views) {
            for (ObjectView view : views) {
                this.views.put(view.id(), view);
            }
        }

        @Override
        public Optional<ObjectView> read(Scope scope, ReadRequest request) {
            reads.add(request.id());
            return Optional.ofNullable(views.get(request.id()));
        }

        @Override
        public BrowseResult browse(FieldScopeRequest request, BrowseQuery query) {
            throw new UnsupportedOperationException("not used by the resolver");
        }

        @Override
        public IndexPreparationResult prepare(TenantId tenant, OntologyVersionRef version) {
            throw new UnsupportedOperationException("not used by the resolver");
        }
    }
}
