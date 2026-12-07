package org.sequeless.app.rest;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.core.annotation.Order;

/**
 * Pins the advice's order. The JSON-LD advice (A-JSONLD) is ordered at 200, so this one at 100 runs first and that
 * advice sees {@code references} already filled (decision 29).
 */
class ReferenceResponseAdviceOrderTest {

    @Test
    void theAdviceIsOrderedAt100() {
        Order order = ReferenceResponseAdvice.class.getAnnotation(Order.class);

        assertThat(order).isNotNull();
        assertThat(order.value()).isEqualTo(100);
    }

    @Test
    void theAdviceRunsBeforeAnAdviceOrderedAt200() {
        Order order = ReferenceResponseAdvice.class.getAnnotation(Order.class);

        assertThat(order.value()).isLessThan(200);
    }
}
