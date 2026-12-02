package org.sequeless.app.rest.hydra;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class HydraPathsTest {

    @Test
    void normalizeNullIsEmpty() {
        assertThat(HydraPaths.normalize(null)).isEmpty();
    }

    @Test
    void normalizeEmptyIsEmpty() {
        assertThat(HydraPaths.normalize("")).isEmpty();
    }

    @Test
    void normalizeSingleSlashIsEmpty() {
        assertThat(HydraPaths.normalize("/")).isEmpty();
    }

    @Test
    void normalizeLeavesPlainBasePathAlone() {
        assertThat(HydraPaths.normalize("/api")).isEqualTo("/api");
    }

    @Test
    void normalizeRemovesOneTrailingSlash() {
        assertThat(HydraPaths.normalize("/api/")).isEqualTo("/api");
    }

    @Test
    void normalizeTrimsSurroundingWhitespace() {
        assertThat(HydraPaths.normalize(" /api ")).isEqualTo("/api");
    }

    @Test
    void apiDocumentationPathWithRootContext() {
        assertThat(HydraPaths.apiDocumentationPath("", "/api")).isEqualTo("/api/doc");
    }

    @Test
    void apiDocumentationPathWithContextPath() {
        assertThat(HydraPaths.apiDocumentationPath("/ctx", "/api")).isEqualTo("/ctx/api/doc");
    }

    @Test
    void entryPointPathWithRootContext() {
        assertThat(HydraPaths.entryPointPath("", "/api")).isEqualTo("/api/entrypoint");
    }

    @Test
    void entryPointPathWithContextPath() {
        assertThat(HydraPaths.entryPointPath("/ctx", "/api")).isEqualTo("/ctx/api/entrypoint");
    }
}
