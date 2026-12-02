package org.sequeless.app.rest.hydra;

/**
 * Path helpers for the Hydra discovery surface: the API base path, normalised once, and the two
 * discovery paths that hang off it. Pure string functions, no Spring types.
 */
final class HydraPaths {

    private HydraPaths() {}

    /**
     * Normalises an API base path: a {@code null} or blank value becomes {@code ""}; otherwise the
     * value is trimmed and exactly one trailing {@code /} is removed.
     *
     * @param basePath the configured base path, possibly {@code null}
     * @return the normalised base path, never {@code null}
     */
    static String normalize(String basePath) {
        if (basePath == null || basePath.isBlank()) {
            return "";
        }
        String trimmed = basePath.trim();
        return trimmed.endsWith("/") ? trimmed.substring(0, trimmed.length() - 1) : trimmed;
    }

    /**
     * @param contextPath the servlet context path, {@code ""} for the root context
     * @param basePath the configured API base path, normalised by {@link #normalize(String)}
     * @return the path of the ApiDocumentation resource, {@code contextPath + base + "/doc"}
     */
    static String apiDocumentationPath(String contextPath, String basePath) {
        return contextPath + normalize(basePath) + "/doc";
    }

    /**
     * @param contextPath the servlet context path, {@code ""} for the root context
     * @param basePath the configured API base path, normalised by {@link #normalize(String)}
     * @return the path of the entrypoint resource, {@code contextPath + base + "/entrypoint"}
     */
    static String entryPointPath(String contextPath, String basePath) {
        return contextPath + normalize(basePath) + "/entrypoint";
    }
}
