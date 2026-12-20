export type DeploymentMode = 'live' | 'demo' | 'test';

const KNOWN_DEMO_OR_PLACEHOLDER_SECRETS = [
  'solutions_pass',
  'solutions-studio-dev',
  'CHANGE_ME_'
] as const;

export interface DeploymentModeResolution {
  readonly deploymentMode: DeploymentMode;
  readonly allowDemoCredentials: boolean;
}

/**
 * Resolves the effective deployment mode from environment variables.
 * - `NODE_ENV === 'test'` -> `'test'`
 * - `DEPLOYMENT_MODE=demo` or `ALLOW_DEMO_CREDENTIALS=true` -> `'demo'`
 * - Otherwise -> `'live'`
 */
export function resolveDeploymentMode(
  env: NodeJS.ProcessEnv = process.env
): DeploymentModeResolution {
  if (env.NODE_ENV === 'test') {
    return {
      deploymentMode: 'test',
      allowDemoCredentials: true
    };
  }

  const rawMode = env.DEPLOYMENT_MODE?.trim().toLowerCase();
  if (rawMode && rawMode !== 'live' && rawMode !== 'demo' && rawMode !== 'test') {
    throw new Error(
      `Invalid DEPLOYMENT_MODE '${env.DEPLOYMENT_MODE}'. Supported values are 'live', 'demo', or 'test'.`
    );
  }

  const allowDemoCredentials = env.ALLOW_DEMO_CREDENTIALS?.trim().toLowerCase() === 'true';

  if (rawMode === 'test') {
    return {
      deploymentMode: 'test',
      allowDemoCredentials: true
    };
  }

  if (rawMode === 'demo' || allowDemoCredentials) {
    return {
      deploymentMode: 'demo',
      allowDemoCredentials: true
    };
  }

  return {
    deploymentMode: 'live',
    allowDemoCredentials: false
  };
}

/**
 * Fails closed in production live mode if `DATABASE_URL` embeds known demo
 * credentials or unreplaced placeholder values.
 */
export function assertLiveDeploymentCredentials(
  env: NodeJS.ProcessEnv = process.env,
  connectionStringOverride?: string
): DeploymentModeResolution {
  const resolution = resolveDeploymentMode(env);

  if (env.NODE_ENV !== 'production' || resolution.deploymentMode !== 'live') {
    return resolution;
  }

  const databaseUrl = connectionStringOverride ?? env.DATABASE_URL ?? '';
  for (const forbidden of KNOWN_DEMO_OR_PLACEHOLDER_SECRETS) {
    if (databaseUrl.includes(forbidden)) {
      throw new Error(
        `Refusing to start in live production mode with demo or placeholder credentials in DATABASE_URL (matched '${forbidden}'). Replace with live credentials or explicitly opt into demo mode (DEPLOYMENT_MODE=demo).`
      );
    }
  }

  return resolution;
}
