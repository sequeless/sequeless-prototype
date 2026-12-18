package org.sequeless.app.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Optional;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.sequeless.automation.api.ActionExecutor;
import org.sequeless.automation.api.ResolvedWebhookRequest;
import org.sequeless.automation.api.StoreEventRow;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.ontology.automation.api.Action;
import org.sequeless.ontology.automation.api.WebhookAction;

/**
 * An {@link ActionExecutor} that delegates to the released executor, except that each resolved webhook goes to a
 * localhost {@link HttpServer} in this process. The server answers 204 and records every request it receives, so a test
 * can check that the call reached it through {@link #awaitRequest(Duration)}.
 *
 * <p>The server starts when this executor is created and stops when it is closed.
 */
public final class WebhookStandInActionExecutor implements ActionExecutor, AutoCloseable {

    private static final String PATH = "/hook";

    private final ActionExecutor delegate;
    private final HttpServer server;
    private final BlockingQueue<ReceivedRequest> received = new LinkedBlockingQueue<>();

    /**
     * @param delegate the released executor, which applies every action except the redirected webhook; must not be
     *     {@code null}
     * @throws IOException if the stand-in cannot bind a localhost port
     */
    public WebhookStandInActionExecutor(ActionExecutor delegate) throws IOException {
        this.delegate = delegate;
        this.server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        server.createContext(PATH, this::acknowledge);
        server.start();
    }

    /**
     * Waits for the next request the stand-in receives.
     *
     * @param timeout how long to wait for the request
     * @return the request, or empty when none arrived within the timeout
     */
    public Optional<ReceivedRequest> awaitRequest(Duration timeout) {
        try {
            return Optional.ofNullable(received.poll(timeout.toMillis(), TimeUnit.MILLISECONDS));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("interrupted while waiting for the webhook stand-in", e);
        }
    }

    private void acknowledge(HttpExchange exchange) throws IOException {
        String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        received.add(new ReceivedRequest(
                exchange.getRequestMethod(), exchange.getRequestURI().getPath(), body));
        exchange.sendResponseHeaders(204, -1);
        exchange.close();
    }

    @Override
    public void close() {
        server.stop(0);
    }

    @Override
    public void applyAction(Scope scope, StoreEventRow transitionFired, Action action, int actionIndex) {
        delegate.applyAction(scope, transitionFired, action, actionIndex);
    }

    @Override
    public ResolvedWebhookRequest resolveWebhookAction(
            Scope scope, StoreEventRow transitionFired, WebhookAction action, int actionIndex) {
        ResolvedWebhookRequest resolved = delegate.resolveWebhookAction(scope, transitionFired, action, actionIndex);
        String standInUrl = "http://localhost:" + server.getAddress().getPort() + PATH;
        return new ResolvedWebhookRequest(standInUrl, resolved.method(), resolved.body());
    }

    /**
     * One request the stand-in received.
     *
     * @param method the HTTP method of the request
     * @param path the path of the request
     * @param body the body of the request, decoded as UTF-8
     */
    public record ReceivedRequest(String method, String path, String body) {}
}
