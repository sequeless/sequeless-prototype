package org.sequeless.app.rest.jsonld;

import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.HttpMediaTypeNotAcceptableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.HandlerMapping;

/**
 * Answers an {@code Accept} header that no body of a REST controller can satisfy with a 406 problem document. The
 * problem is of type {@code https://sequeless.dev/problems/not-acceptable}, and it is written as
 * {@code application/problem+json}.
 *
 * <p>Not conditional on the JSON-LD flag: with the flag off, {@code text/turtle} is refused the same way.
 */
@RestControllerAdvice(basePackages = "org.sequeless.app.rest")
final class JsonLdNotAcceptableAdvice {

    static final URI NOT_ACCEPTABLE_TYPE = URI.create("https://sequeless.dev/problems/not-acceptable");

    /**
     * @param exception the negotiation failure; its message is not exposed
     * @param request the current request, whose producible media types are set to the problem type
     * @return 406 with a {@link ProblemDetail} of type {@link #NOT_ACCEPTABLE_TYPE}
     */
    @ExceptionHandler(HttpMediaTypeNotAcceptableException.class)
    ResponseEntity<ProblemDetail> notAcceptable(
            HttpMediaTypeNotAcceptableException exception, HttpServletRequest request) {
        request.setAttribute(
                HandlerMapping.PRODUCIBLE_MEDIA_TYPES_ATTRIBUTE, Set.of(MediaType.APPLICATION_PROBLEM_JSON));
        ProblemDetail detail = ProblemDetail.forStatusAndDetail(
                HttpStatus.NOT_ACCEPTABLE, "No representation of this resource matches the Accept header.");
        detail.setType(NOT_ACCEPTABLE_TYPE);
        detail.setTitle(HttpStatus.NOT_ACCEPTABLE.getReasonPhrase());
        return ResponseEntity.status(HttpStatus.NOT_ACCEPTABLE).body(detail);
    }
}
