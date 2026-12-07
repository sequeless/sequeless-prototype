package org.sequeless.app.rest.jsonld;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.core.annotation.Order;

/**
 * Pins the order of the two response advices. {@code ReferenceResponseAdvice} runs at 100 and fills the references
 * first. {@link JsonLdResponseAdvice} runs at 200 and adds their {@code @id}.
 */
class JsonLdResponseAdviceOrderTest {

    @Test
    void adviceCarriesOrder200() {
        Order order = JsonLdResponseAdvice.class.getAnnotation(Order.class);

        assertThat(order).isNotNull();
        assertThat(order.value()).isEqualTo(200);
    }

    @Test
    void labelsAdviceCarriesOrder100AndRunsFirst() throws ClassNotFoundException {
        Class<?> labels = Class.forName("org.sequeless.app.rest.ReferenceResponseAdvice");
        Order order = labels.getAnnotation(Order.class);

        assertThat(order).isNotNull();
        assertThat(order.value()).isEqualTo(100);
        assertThat(order.value())
                .isLessThan(
                        JsonLdResponseAdvice.class.getAnnotation(Order.class).value());
    }
}
