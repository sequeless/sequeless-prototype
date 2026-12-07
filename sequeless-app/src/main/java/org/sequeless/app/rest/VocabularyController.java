package org.sequeless.app.rest;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import java.util.Objects;
import org.sequeless.app.vocabulary.VocabularyCatalogue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Serves the ontology authoring vocabulary as {@code GET /api/vocabulary}. The response is read
 * only and does not depend on the request.
 */
@RestController
public class VocabularyController {

    private final VocabularyCatalogue catalogue;

    /**
     * @param catalogue the vocabulary to serve; must not be {@code null}
     * @throws NullPointerException if {@code catalogue} is {@code null}
     */
    public VocabularyController(VocabularyCatalogue catalogue) {
        this.catalogue = Objects.requireNonNull(catalogue, "catalogue must not be null");
    }

    /**
     * @return every term an Ontology author may use, with its label and description
     */
    @Operation(
            summary = "List the terms an Ontology author may use.",
            description = "Returns the datatypes, property flags, trigger kinds, side effect kinds, "
                    + "derivation kinds and criterion operators, each with a label and a description.")
    @ApiResponse(responseCode = "200", description = "The vocabulary, as JSON.")
    @GetMapping("/vocabulary")
    public VocabularyResponse vocabulary() {
        return VocabularyResponse.from(catalogue);
    }
}
