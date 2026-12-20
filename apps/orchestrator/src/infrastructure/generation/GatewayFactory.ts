import { AuthenticationOrConfigError } from '../../application/ports/generation/GenerationErrors.js';
import type { IGenerationGateway } from '../../application/ports/generation/IGenerationGateway.js';
import { AntigravityCliAdapter } from './AntigravityCliAdapter.js';
import { resolveGenerationRuntimeConfig, type ProviderType } from './GenerationRuntimeConfig.js';
import { OpenCodeCliAdapter } from './OpenCodeCliAdapter.js';

export type { ProviderType };

export interface GatewayConfig {
  provider?: ProviderType;
  agyBinPath?: string;
  opencodeBinPath?: string;
  timeoutMs?: number;
  cwd?: string;
  model?: string;
  allowFixtureProvider?: boolean;
}

export class GatewayFactory {
  static createGateway(
    config?: GatewayConfig,
    gatewayFallback?: IGenerationGateway
  ): IGenerationGateway {
    const resolved = resolveGenerationRuntimeConfig({
      provider: config?.provider,
      defaultProvider: 'fixture-replay',
      model: config?.model,
      timeoutMs: config?.timeoutMs,
      agyBinPath: config?.agyBinPath,
      opencodeBinPath: config?.opencodeBinPath,
      allowFixtureProvider: config?.allowFixtureProvider
    });

    switch (resolved.provider) {
      case 'agy':
        return new AntigravityCliAdapter({
          executablePath: resolved.agyBinPath,
          defaultTimeoutMs: resolved.timeoutMs,
          cwd: config?.cwd,
          model: resolved.model
        });

      case 'opencode':
        return new OpenCodeCliAdapter({
          executablePath: resolved.opencodeBinPath,
          defaultTimeoutMs: resolved.timeoutMs,
          cwd: config?.cwd,
          model: resolved.model
        });

      case 'fixture-replay':
      case 'fake':
        if (gatewayFallback) {
          return gatewayFallback;
        }
        throw new AuthenticationOrConfigError(
          `Provider '${resolved.provider}' requested but no gateway instance was provided to factory.`
        );
    }
  }
}
