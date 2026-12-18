package org.sequeless.app.rest.jsonld;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** The one function that builds IRIs from paths, for object {@code @id}s and the discovery documents alike. */
class JsonLdIrisTest {

    @Test
    void nullBasePathIsTheRoot() {
        assertThat(new JsonLdIris("", "", null).iri("/doc")).isEqualTo("/doc");
    }

    @Test
    void blankBasePathIsTheRoot() {
        assertThat(new JsonLdIris("", "", "  ").iri("/doc")).isEqualTo("/doc");
    }

    @Test
    void slashBasePathIsTheRoot() {
        assertThat(new JsonLdIris("", "", "/").iri("/doc")).isEqualTo("/doc");
    }

    @Test
    void basePathLosesSurroundingSpaceAndOneTrailingSlash() {
        assertThat(new JsonLdIris("", "", " /api/ ").iri("/doc")).isEqualTo("/api/doc");
    }

    @Test
    void contextPathComesBeforeTheBasePath() {
        assertThat(new JsonLdIris("", "/ctx", "/api").iri("/entrypoint")).isEqualTo("/ctx/api/entrypoint");
    }

    @Test
    void nullOrBlankBaseIriIsNoBaseIri() {
        assertThat(new JsonLdIris(null, "", "/api").iri("/doc")).isEqualTo("/api/doc");
        assertThat(new JsonLdIris("  ", "", "/api").iri("/doc")).isEqualTo("/api/doc");
    }

    @Test
    void baseIriComesFirstWithoutItsTrailingSlash() {
        assertThat(new JsonLdIris("https://example.org/", "", "/api").iri("/doc"))
                .isEqualTo("https://example.org/api/doc");
    }

    @Test
    void baseIriIsFollowedByTheContextPathAndTheBasePath() {
        assertThat(new JsonLdIris("https://example.org", "/sq", "/api").iri("/entrypoint"))
                .isEqualTo("https://example.org/sq/api/entrypoint");
    }
}
