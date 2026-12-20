import fs from 'node:fs';
import { redactSensitiveText } from '../../application/ports/observability/RedactionUtils.js';

/**
 * Resolves `*_FILE` environment variables into their corresponding target
 * environment variables (e.g. `DATABASE_URL_FILE` -> `DATABASE_URL`) when the
 * target variable is not already set.
 *
 * Fails closed with a sanitized error if a configured `*_FILE` path does not
 * exist or cannot be read.
 */
export function resolveSecretFileVariables(env: NodeJS.ProcessEnv = process.env): void {
  for (const [key, rawPath] of Object.entries(env)) {
    if (!key.endsWith('_FILE') || key.length <= 5) {
      continue;
    }

    const filePath = rawPath?.trim();
    if (!filePath) {
      continue;
    }

    const targetVar = key.slice(0, -5);
    if (env[targetVar] !== undefined && env[targetVar] !== '') {
      continue;
    }

    if (!fs.existsSync(filePath)) {
      throw new Error(
        `Configured secret file for ${key} does not exist: ${redactSensitiveText(filePath)}`
      );
    }

    try {
      const secretValue = fs.readFileSync(filePath, 'utf8').trim();
      if (secretValue.length === 0) {
        throw new Error(`Configured secret file for ${key} is empty`);
      }
      env[targetVar] = secretValue;
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new Error(`Failed to read secret file for ${key}: ${redactSensitiveText(detail)}`);
    }
  }
}
