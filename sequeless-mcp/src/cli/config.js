/** The server name reported to clients (D24). */
export const SERVER_NAME = 'sequeless-mcp';

/** Default size of a cached operation catalogue, in seconds. */
const DEFAULT_CATALOGUE_TTL = 300;
/** Default request timeout, in seconds. */
const DEFAULT_TIMEOUT = 30;
/** Default largest response body kept for a call, in bytes. */
const DEFAULT_MAX_RESULT_BYTES = 262144;

/** A configuration value that is missing or invalid. The message names the variable. */
export class ConfigError extends Error {
  /**
   * @param {string} variable the environment variable at fault
   * @param {string} message a one-line message that names the variable
   */
  constructor(variable, message) {
    super(message);
    this.name = 'ConfigError';
    this.variable = variable;
  }
}

function positiveInteger(env, variable, fallback) {
  const raw = env[variable];
  if (raw === undefined || raw === '') return fallback;
  if (!/^[0-9]+$/.test(raw) || Number(raw) === 0) {
    throw new ConfigError(variable, `${variable} must be a positive whole number.`);
  }
  return Number(raw);
}

/**
 * Reads the configuration from the environment (takes an env object, not process.env).
 * @param {Record<string, string | undefined>} env
 * @returns {{
 *   entrypoint: string,
 *   entryOrigin: string,
 *   bearerToken: string | undefined,
 *   catalogueTtlSeconds: number,
 *   timeoutSeconds: number,
 *   maxResultBytes: number
 * }}
 * @throws {ConfigError} when a value is missing or invalid
 */
export function readConfig(env) {
  const variable = 'SEQUELESS_API_ENTRYPOINT';
  const raw = env[variable];
  if (raw === undefined || raw === '') {
    throw new ConfigError(variable, `${variable} is required.`);
  }
  let url = null;
  try {
    url = new URL(raw);
  } catch {
    url = null;
  }
  if (url === null || (url.protocol !== 'http:' && url.protocol !== 'https:')) {
    throw new ConfigError(variable, `${variable} must be an http or https URL.`);
  }
  const token = env.SEQUELESS_API_TOKEN;
  return {
    entrypoint: raw,
    entryOrigin: url.origin,
    bearerToken: token === undefined || token === '' ? undefined : token,
    catalogueTtlSeconds: positiveInteger(env, 'SEQUELESS_MCP_CATALOGUE_TTL', DEFAULT_CATALOGUE_TTL),
    timeoutSeconds: positiveInteger(env, 'SEQUELESS_MCP_TIMEOUT', DEFAULT_TIMEOUT),
    maxResultBytes: positiveInteger(env, 'SEQUELESS_MCP_MAX_RESULT_BYTES', DEFAULT_MAX_RESULT_BYTES),
  };
}
