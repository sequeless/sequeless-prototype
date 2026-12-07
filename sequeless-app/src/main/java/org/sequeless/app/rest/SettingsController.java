package org.sequeless.app.rest;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import org.sequeless.automation.api.AutomationPort;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.env.Environment;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Serves a fixed whitelist of non-secret settings as {@code GET /api/settings}.
 *
 * <p>The values come from the {@link Environment}, and this controller reads only the keys listed
 * in the {@link SettingsResponse} contract. When a key is unset the response uses the default named
 * beside it. The response never carries a URL, a user name, a password or a connection string, so
 * the persistence URL and credentials are never read here.
 */
@RestController
public class SettingsController {

    private final Environment environment;
    private final ObjectProvider<AutomationPort> automationPort;

    /**
     * @param environment the environment the settings are read from
     * @param automationPort the automation port, present only when an automation adapter runs
     */
    public SettingsController(Environment environment, ObjectProvider<AutomationPort> automationPort) {
        this.environment = environment;
        this.automationPort = automationPort;
    }

    /**
     * @return the whitelisted settings the application runs with
     */
    @Operation(
            summary = "Read the non-secret settings the application runs with.",
            description = "Returns a fixed set of settings, such as the API path prefix and the adapter "
                    + "names. It never returns a credential or a connection string.")
    @ApiResponse(responseCode = "200", description = "The whitelisted settings, as JSON.")
    @GetMapping("/settings")
    public SettingsResponse settings() {
        return new SettingsResponse(
                environment.getProperty("sequeless.api.base-path", "/api"),
                new SettingsResponse.Adapter(environment.getProperty("sequeless.authz.adapter")),
                new SettingsResponse.Ontology(environment.getProperty("sequeless.ontology.reasoner", "owl")),
                new SettingsResponse.Adapter(environment.getProperty("sequeless.validation.adapter")),
                new SettingsResponse.Adapter(environment.getProperty("sequeless.expression.adapter")),
                new SettingsResponse.Adapter(environment.getProperty("sequeless.persistence.adapter")),
                new SettingsResponse.Automation(
                        environment.getProperty("sequeless.automation.adapter", "none"),
                        automationPort.getIfAvailable() != null),
                new SettingsResponse.JsonLd(
                        environment.getProperty("sequeless.api.json-ld.enabled", Boolean.class, true)));
    }
}
