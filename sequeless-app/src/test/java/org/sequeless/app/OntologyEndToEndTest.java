package org.sequeless.app;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

import javax.sql.DataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.sequeless.app.support.PostgresTestcontainersSupport;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.client.RestTestClient;

/**
 * Boots the real Spring Boot application on a random port, wired to its shipped {@code
 * application.yaml} defaults, and proves {@code /api/ontology} end to end against a real Postgres
 * container: export, a consistent replace-import that is reflected both in a later export and in
 * {@code GET /api/types}, and a rejected import for an inconsistent document.
 *
 * <p>Extends {@link PostgresTestcontainersSupport} for the same reason {@code ObjectsEndToEndTest}
 * does: {@code sequeless.persistence.adapter=postgres} is baked into {@code application.yaml}, so
 * this context needs a reachable Postgres regardless of which endpoint a given test exercises.
 *
 * <p>{@code sequeless.validation.adapter=shacl} is set explicitly via {@code properties} — already
 * {@code application.yaml}'s own default, so functionally a no-op — purely so this class's {@code
 * @SpringBootTest} signature differs from every other {@code @SpringBootTest} class in this module.
 * Without some distinguishing property, Spring's test context cache would treat two bare-looking
 * signatures as the same {@code MergedContextConfiguration} and reuse a context built against an
 * earlier test class's now-stopped Testcontainers container; see {@code ObjectsEndToEndTest}'s
 * javadoc for the full explanation.
 *
 * <p>The import-then-verify test appends a new class to the currently exported ontology rather than
 * asserting an exact type count, since {@code importOntologyOfAnInconsistentDocumentIs422} and any
 * other test in this class share one Spring context (and so one in-memory ontology adapter state)
 * across the whole class; a failed import never swaps that state (see {@code
 * JenaOntologyPort#importDocument}), so it cannot affect the type count, but test execution order is
 * otherwise not guaranteed, and this test must not assume it runs first.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT, properties = "sequeless.validation.adapter=shacl")
class OntologyEndToEndTest extends PostgresTestcontainersSupport {

    private static final String INCONSISTENT_TURTLE = """
            @prefix ex:  <https://sequeless.org/ns/ref#> .
            @prefix owl: <http://www.w3.org/2002/07/owl#> .
            @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .

            <https://sequeless.org/ns/ref-inconsistent>
                a owl:Ontology .

            ex:Machine
                a owl:Class ;
                owl:disjointWith ex:Person .

            ex:Person
                a owl:Class .

            ex:Cyborg
                a owl:Class ;
                rdfs:subClassOf ex:Machine ,
                    ex:Person .

            ex:c1
                a ex:Cyborg .
            """;

    /** A triple with no object and no terminating dot: a syntax error on its last line. */
    private static final String MALFORMED_TURTLE = """
            @prefix ex: <https://sequeless.org/ns/ref#> .
            ex:a ex:b
            """;

    @LocalServerPort
    private int port;

    @Autowired
    private DataSource sequelessPersistenceDataSource;

    private RestTestClient restTestClient;

    @BeforeEach
    void setUp() {
        restTestClient = RestTestClient.bindToServer()
                .baseUrl("http://localhost:" + port)
                .build();
    }

    @Test
    void exportReturnsTurtleContainingTheReferenceTypes() {
        String turtle = exportOntology();

        assertThat(turtle).contains("ex:Task", "ex:Project", "ex:Person", "ex:WorkItem", "ex:Deliverable");
    }

    @Test
    void importOfAModifiedOntologyIsAcceptedAndPersistedAndVisibleAfterwards() {
        JdbcClient jdbcClient = JdbcClient.create(sequelessPersistenceDataSource);
        long rowsBefore = jdbcClient
                .sql("SELECT COUNT(*) FROM sq_ontology_document WHERE tenant_id = 'default'")
                .query(Long.class)
                .single();

        String current = exportOntology();
        String modified =
                current + "\nex:Milestone a owl:Class ; rdfs:subClassOf ex:Deliverable ; sq:label \"Milestone\" .\n";

        byte[] responseBody = restTestClient
                .post()
                .uri("/api/ontology")
                .contentType(MediaType.valueOf("text/turtle"))
                .body(modified)
                .exchange()
                .expectStatus()
                .isOk()
                .expectHeader()
                .contentTypeCompatibleWith(MediaType.APPLICATION_JSON)
                .expectBody()
                .jsonPath("$.accepted")
                .isEqualTo(true)
                .jsonPath("$.consistent")
                .isEqualTo(true)
                .returnResult()
                .getResponseBody();
        assertThat(responseBody).isNotNull();

        // Persisted to sq_ontology_document via the Postgres-backed OntologyDocumentStore, not just
        // swapped in-memory: a new active row for the default tenant, one more than before.
        long rowsAfter = jdbcClient
                .sql("SELECT COUNT(*) FROM sq_ontology_document WHERE tenant_id = 'default'")
                .query(Long.class)
                .single();
        assertThat(rowsAfter).isEqualTo(rowsBefore + 1);

        boolean activeRowHasMilestone = jdbcClient
                .sql("SELECT content FROM sq_ontology_document " + "WHERE tenant_id = 'default' AND active")
                .query(String.class)
                .single()
                .contains("Milestone");
        assertThat(activeRowHasMilestone).isTrue();

        restTestClient
                .get()
                .uri("/api/types")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$[?(@.name == 'Milestone')]")
                .exists();

        assertThat(exportOntology()).contains("Milestone");
    }

    @Test
    void importOfAnInconsistentDocumentIs422() {
        restTestClient
                .post()
                .uri("/api/ontology")
                .contentType(MediaType.valueOf("text/turtle"))
                .body(INCONSISTENT_TURTLE)
                .exchange()
                .expectStatus()
                .isEqualTo(422)
                .expectBody()
                .jsonPath("$.consistent")
                .isEqualTo(false)
                .jsonPath("$.issues[0].message")
                .value(message -> assertThat((String) message).contains("Cyborg"));
    }

    @Test
    void importOfMalformedTurtleIs422WithLineAndColumn() {
        restTestClient
                .post()
                .uri("/api/ontology")
                .contentType(MediaType.valueOf("text/turtle"))
                .body(MALFORMED_TURTLE)
                .exchange()
                .expectStatus()
                .isEqualTo(422)
                .expectBody()
                .jsonPath("$.issues[0].code")
                .isEqualTo("SYNTAX_ERROR")
                .jsonPath("$.issues[0].line")
                .value(line -> assertThat(((Number) line).intValue()).isPositive())
                .jsonPath("$.issues[0].column")
                .value(column -> assertThat(((Number) column).intValue()).isPositive());
    }

    @Test
    void getOntologyCarriesAnEtag() {
        assertThat(currentEtag()).matches("\"\\d+\"");
    }

    @Test
    void ifMatchStarMeansNoCheck() {
        String modified =
                exportOntology() + "\nex:" + uniqueClass("Star") + " a owl:Class ; rdfs:subClassOf ex:Deliverable .\n";

        restTestClient
                .post()
                .uri("/api/ontology")
                .contentType(MediaType.valueOf("text/turtle"))
                .header("If-Match", "*")
                .body(modified)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.accepted")
                .isEqualTo(true);
    }

    @Test
    void ifMatchWithoutQuotesIsHonoured() {
        long current = versionOf(currentEtag());
        String modified =
                exportOntology() + "\nex:" + uniqueClass("Bare") + " a owl:Class ; rdfs:subClassOf ex:Deliverable .\n";

        restTestClient
                .post()
                .uri("/api/ontology")
                .contentType(MediaType.valueOf("text/turtle"))
                .header("If-Match", Long.toString(current))
                .body(modified)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.accepted")
                .isEqualTo(true);
    }

    @Test
    void modeIsCaseInsensitive() {
        restTestClient
                .post()
                .uri("/api/ontology?mode={mode}", "DRYRUN")
                .contentType(MediaType.valueOf("text/turtle"))
                .body(exportOntology())
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.dryRun")
                .isEqualTo(true);
    }

    @Test
    void importWithCurrentIfMatchIsAcceptedAndReturnsANewEtag() {
        long before = versionOf(currentEtag());
        String modified = exportOntology() + "\nex:" + uniqueClass("IfMatch")
                + " a owl:Class ; rdfs:subClassOf ex:Deliverable .\n";

        var result = restTestClient
                .post()
                .uri("/api/ontology")
                .contentType(MediaType.valueOf("text/turtle"))
                .header("If-Match", "\"" + before + "\"")
                .body(modified)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.accepted")
                .isEqualTo(true)
                .jsonPath("$.dryRun")
                .isEqualTo(false)
                .returnResult();

        assertThat(versionOf(result.getResponseHeaders().getETag())).isGreaterThan(before);
    }

    @Test
    void importWithStaleIfMatchIs409WithCurrentVersion() {
        long current = versionOf(currentEtag());

        restTestClient
                .post()
                .uri("/api/ontology")
                .contentType(MediaType.valueOf("text/turtle"))
                .header("If-Match", "\"" + (current + 1000) + "\"")
                .body(exportOntology())
                .exchange()
                .expectStatus()
                .isEqualTo(409)
                .expectBody()
                .jsonPath("$.type")
                .isEqualTo("https://sequeless.org/problems/stale-ontology")
                .jsonPath("$.currentVersion")
                .value(version -> assertThat(((Number) version).longValue()).isEqualTo(current));
    }

    @Test
    void importWithoutIfMatchStillWorks() {
        String modified = exportOntology() + "\nex:" + uniqueClass("NoMatch")
                + " a owl:Class ; rdfs:subClassOf ex:Deliverable .\n";

        restTestClient
                .post()
                .uri("/api/ontology")
                .contentType(MediaType.valueOf("text/turtle"))
                .body(modified)
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .jsonPath("$.accepted")
                .isEqualTo(true)
                .jsonPath("$.dryRun")
                .isEqualTo(false);
    }

    @Test
    void importWithMalformedIfMatchIs400() {
        restTestClient
                .post()
                .uri("/api/ontology")
                .contentType(MediaType.valueOf("text/turtle"))
                .header("If-Match", "\"seven\"")
                .body(exportOntology())
                .exchange()
                .expectStatus()
                .isBadRequest()
                .expectBody()
                .jsonPath("$.type")
                .isEqualTo("https://sequeless.org/problems/bad-request");
    }

    @Test
    void unknownModeIs400() {
        restTestClient
                .post()
                .uri("/api/ontology?mode={mode}", "preview")
                .contentType(MediaType.valueOf("text/turtle"))
                .body(exportOntology())
                .exchange()
                .expectStatus()
                .isBadRequest()
                .expectBody()
                .jsonPath("$.type")
                .isEqualTo("https://sequeless.org/problems/bad-request");
    }

    @Test
    void dryRunOfAModifiedOntologyIsAcceptedAndChangesNothing() {
        JdbcClient jdbcClient = JdbcClient.create(sequelessPersistenceDataSource);
        long rowsBefore = countOntologyDocuments(jdbcClient);
        String before = exportOntology();
        String modified =
                before + "\nex:" + uniqueClass("DryRun") + " a owl:Class ; rdfs:subClassOf ex:Deliverable .\n";

        restTestClient
                .post()
                .uri("/api/ontology?mode=dryRun")
                .contentType(MediaType.valueOf("text/turtle"))
                .body(modified)
                .exchange()
                .expectStatus()
                .isOk()
                .expectHeader()
                .doesNotExist("ETag")
                .expectBody()
                .jsonPath("$.accepted")
                .isEqualTo(true)
                .jsonPath("$.dryRun")
                .isEqualTo(true);

        assertThat(countOntologyDocuments(jdbcClient)).isEqualTo(rowsBefore);
        assertThat(exportOntology()).isEqualTo(before);
    }

    @Test
    void dryRunOfAnInconsistentDocumentIs422() {
        restTestClient
                .post()
                .uri("/api/ontology?mode=dryRun")
                .contentType(MediaType.valueOf("text/turtle"))
                .body(INCONSISTENT_TURTLE)
                .exchange()
                .expectStatus()
                .isEqualTo(422)
                .expectBody()
                .jsonPath("$.consistent")
                .isEqualTo(false);
    }

    @Test
    void dryRunOfMalformedTurtleIs422WithLine() {
        restTestClient
                .post()
                .uri("/api/ontology?mode=dryRun")
                .contentType(MediaType.valueOf("text/turtle"))
                .body(MALFORMED_TURTLE)
                .exchange()
                .expectStatus()
                .isEqualTo(422)
                .expectBody()
                .jsonPath("$.issues[0].code")
                .isEqualTo("SYNTAX_ERROR")
                .jsonPath("$.issues[0].line")
                .value(line -> assertThat(((Number) line).intValue()).isPositive());
    }

    private String currentEtag() {
        var result = restTestClient
                .get()
                .uri("/api/ontology")
                .exchange()
                .expectStatus()
                .isOk()
                .expectBody()
                .returnResult();
        return result.getResponseHeaders().getETag();
    }

    private static long versionOf(String etag) {
        return Long.parseLong(etag.replace("\"", ""));
    }

    private static String uniqueClass(String prefix) {
        return prefix + Long.toString(System.nanoTime(), 36);
    }

    private static long countOntologyDocuments(JdbcClient jdbcClient) {
        return jdbcClient
                .sql("SELECT COUNT(*) FROM sq_ontology_document WHERE tenant_id = 'default'")
                .query(Long.class)
                .single();
    }

    private String exportOntology() {
        byte[] body = restTestClient
                .get()
                .uri("/api/ontology")
                .exchange()
                .expectStatus()
                .isOk()
                .expectHeader()
                .contentTypeCompatibleWith(MediaType.valueOf("text/turtle"))
                .expectBody()
                .returnResult()
                .getResponseBody();
        assertThat(body).isNotNull();
        return new String(body, java.nio.charset.StandardCharsets.UTF_8);
    }
}
