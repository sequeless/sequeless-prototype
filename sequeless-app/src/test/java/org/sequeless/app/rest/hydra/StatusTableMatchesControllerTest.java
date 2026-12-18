package org.sequeless.app.rest.hydra;

import static org.assertj.core.api.Assertions.assertThat;

import io.swagger.v3.oas.annotations.responses.ApiResponse;
import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.sequeless.app.rest.ObjectsController;
import org.sequeless.app.rest.hydra.EntryPointLinks.Status;
import org.sequeless.app.rest.hydra.EntryPointLinks.Verb;

/**
 * Pins the status table of {@link EntryPointLinks} to the {@code @ApiResponse} annotations of
 * {@link ObjectsController}. The builder has no Spring types, so it cannot read the annotations itself. This
 * test reads them by reflection and fails when the codes of a verb differ from those of its controller method,
 * in the same build.
 */
class StatusTableMatchesControllerTest {

    /** The controller method that serves each verb of the status table. */
    private static final Map<Verb, String> METHOD_OF_VERB = Map.of(
            Verb.BROWSE, "browse",
            Verb.READ, "read",
            Verb.ADD, "add",
            Verb.EDIT, "edit",
            Verb.DELETE, "delete",
            Verb.FIRE, "fireTransition");

    /** Fails when a verb is added without a controller method, so the table cannot skip it silently. */
    @Test
    void everyVerbNamesAControllerMethod() {
        assertThat(METHOD_OF_VERB.keySet()).containsExactlyInAnyOrder(Verb.values());
    }

    /** The codes of each verb equal the codes of its controller method's {@code @ApiResponse} annotations. */
    @ParameterizedTest
    @EnumSource(Verb.class)
    void statusCodesMatchTheControllerAnnotations(Verb verb) {
        Method method = controllerMethod(verb);

        List<Integer> annotated = Arrays.stream(method.getAnnotationsByType(ApiResponse.class))
                .map(response -> Integer.parseInt(response.responseCode()))
                .sorted()
                .toList();
        List<Integer> table = EntryPointLinks.statusesOf(verb).stream()
                .map(Status::code)
                .sorted()
                .toList();

        assertThat(table)
                .as("status codes of %s, against ObjectsController.%s", verb, method.getName())
                .isEqualTo(annotated);
    }

    /** Every code of each verb has a non-blank title, which the entry point publishes as {@code hydra:title}. */
    @ParameterizedTest
    @EnumSource(Verb.class)
    void everyStatusHasATitle(Verb verb) {
        assertThat(EntryPointLinks.statusesOf(verb))
                .allSatisfy(status -> assertThat(status.title())
                        .as("title of %s %d", verb, status.code())
                        .isNotBlank());
    }

    /**
     * The single method of the controller that serves the verb. Fails when the method is missing or overloaded,
     * because the test would then read the wrong annotations.
     */
    private static Method controllerMethod(Verb verb) {
        String name = METHOD_OF_VERB.get(verb);
        List<Method> methods = Arrays.stream(ObjectsController.class.getDeclaredMethods())
                .filter(method -> method.getName().equals(name))
                .toList();
        assertThat(methods).as("ObjectsController methods named %s", name).hasSize(1);
        return methods.get(0);
    }
}
