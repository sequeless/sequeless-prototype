package org.sequeless.app.rest;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.sequeless.kernel.values.BoolValue;
import org.sequeless.kernel.values.DateTimeValue;
import org.sequeless.kernel.values.DateValue;
import org.sequeless.kernel.values.DecimalValue;
import org.sequeless.kernel.values.IntegerValue;
import org.sequeless.kernel.values.ListValue;
import org.sequeless.kernel.values.ObjectId;
import org.sequeless.kernel.values.ReferenceValue;
import org.sequeless.kernel.values.TextValue;
import org.sequeless.kernel.values.Value;
import org.sequeless.ontology.automation.api.Action;
import org.sequeless.ontology.automation.api.CreateObjectAction;
import org.sequeless.ontology.automation.api.LogAction;
import org.sequeless.ontology.automation.api.PropertyAssignment;
import org.sequeless.ontology.automation.api.SetPropertyAction;
import org.sequeless.ontology.automation.api.WebhookAction;

/**
 * Unit-tests {@link ActionResponse#from}: each {@link Action} keeps its members, names are short
 * names, and values render the way {@code ObjectPropertyMapper} renders property values.
 */
class ActionResponseTest {

    private static final String NS = "https://sequeless.org/vocab/sq";

    @Test
    void setPropertyKeepsValueAndExpression() {
        ActionResponse literal = ActionResponse.from(
                new SetPropertyAction(NS + "#status", Optional.of(new TextValue("x")), Optional.empty()));
        assertThat(literal).isEqualTo(new ActionResponse.SetProperty("SET_PROPERTY", "status", "x", null));

        ActionResponse computed =
                ActionResponse.from(new SetPropertyAction(NS + "#status", Optional.empty(), Optional.of("self.title")));
        assertThat(computed).isEqualTo(new ActionResponse.SetProperty("SET_PROPERTY", "status", null, "self.title"));
    }

    @Test
    void createObjectListsAssignmentsWithShortNames() {
        ActionResponse response = ActionResponse.from(new CreateObjectAction(
                NS + "#Task",
                List.of(new PropertyAssignment(
                        NS + "#title", Optional.empty(), Optional.of("'Kickoff: ' + self.title")))));

        assertThat(response)
                .isEqualTo(new ActionResponse.CreateObject(
                        "CREATE_OBJECT",
                        "Task",
                        List.of(new ActionResponse.PropertyAssignment("title", null, "'Kickoff: ' + self.title"))));
    }

    @Test
    void webhookKeepsUrlMethodAndBody() {
        ActionResponse response = ActionResponse.from(new WebhookAction(
                "https://example.org/hooks/project-activated",
                "POST",
                Optional.of("{\"project\": \"${self.title}\"}")));

        assertThat(response)
                .isEqualTo(new ActionResponse.Webhook(
                        "WEBHOOK",
                        "https://example.org/hooks/project-activated",
                        "POST",
                        "{\"project\": \"${self.title}\"}"));
    }

    @Test
    void webhookWithoutBodyHasNullBody() {
        ActionResponse response =
                ActionResponse.from(new WebhookAction("https://example.org/hooks/ping", "GET", Optional.empty()));

        assertThat(response)
                .isEqualTo(new ActionResponse.Webhook("WEBHOOK", "https://example.org/hooks/ping", "GET", null));
    }

    @Test
    void logKeepsMessage() {
        ActionResponse response = ActionResponse.from(new LogAction("Closed ${self.title}"));

        assertThat(response).isEqualTo(new ActionResponse.Log("LOG", "Closed ${self.title}"));
    }

    @Test
    void valuesRenderLikeObjectProperties() {
        UUID id = UUID.fromString("00000000-0000-0000-0000-000000000042");

        assertThat(valueOf(new TextValue("x"))).isEqualTo("x");
        assertThat(valueOf(new IntegerValue(7L))).isEqualTo(7L);
        assertThat(valueOf(new DecimalValue(new BigDecimal("1.50")))).isEqualTo(new BigDecimal("1.50"));
        assertThat(valueOf(new BoolValue(true))).isEqualTo(true);
        assertThat(valueOf(new DateValue(LocalDate.of(2026, 12, 7)))).isEqualTo(LocalDate.of(2026, 12, 7));
        assertThat(valueOf(new DateTimeValue(Instant.parse("2026-12-07T10:00:00Z"))))
                .isEqualTo(Instant.parse("2026-12-07T10:00:00Z"));
        assertThat(valueOf(new ReferenceValue(new ObjectId(id)))).isEqualTo(id);
        assertThat(valueOf(new ListValue(List.of(new TextValue("a"), new IntegerValue(2L)))))
                .isEqualTo(List.of("a", 2L));
    }

    /** Maps an assignment through a {@link SetPropertyAction} and returns the rendered value. */
    private static Object valueOf(Value value) {
        ActionResponse response =
                ActionResponse.from(new SetPropertyAction(NS + "#p", Optional.of(value), Optional.empty()));
        return ((ActionResponse.SetProperty) response).value();
    }
}
