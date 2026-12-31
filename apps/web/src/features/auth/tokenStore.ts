export const AUTH_TOKEN_KEY = 'solutions-studio-auth-token';
export const AUTH_PERSONA_KEY = 'solutions-studio-auth-persona';
export const AUTH_TOKEN_EXPIRES_AT_KEY = 'solutions-studio-auth-token-expires-at';
export const AUTH_HAS_REFRESH_SESSION_KEY = 'solutions-studio-auth-has-refresh-session';

export interface PersonaDefinition {
  readonly id: string;
  readonly label: string;
  readonly actorId: string;
  readonly role: string;
  readonly token: string;
  readonly capabilities: readonly string[];
}

export const PRESET_PERSONAS: readonly PersonaDefinition[] = [
  {
    id: 'anonymous',
    label: 'Anonymous (Test Fallback)',
    actorId: 'lead-reviewer',
    role: 'All Capabilities (Dev Fallback)',
    token: '',
    capabilities: [
      'requirements:reconcile',
      'candidate:approve',
      'baseline:create',
      'engineering-decision:author',
      'engineering-decision:approve',
      'policy-constraint:author',
      'projection:generate',
      'backlog:export'
    ]
  },
  {
    id: 'reviewer.alice',
    label: 'Alice (Requirements Reviewer)',
    actorId: 'reviewer.alice',
    role: 'requirements-reviewer',
    token: 'test:reviewer',
    capabilities: ['requirements:reconcile', 'candidate:approve', 'baseline:create']
  },
  {
    id: 'architect.bob',
    label: 'Bob (Lead Architect)',
    actorId: 'architect.bob',
    role: 'lead-architect',
    token: 'test:architect',
    capabilities: [
      'engineering-decision:approve',
      'engineering-decision:author',
      'baseline:create',
      'policy-constraint:author'
    ]
  },
  {
    id: 'admin.carol',
    label: 'Carol (Solutions Studio Admin)',
    actorId: 'admin.carol',
    role: 'solutions-studio-admin',
    token: 'test:admin',
    capabilities: ['operator:admin']
  },
  {
    id: 'viewer.dave',
    label: 'Dave (Viewer)',
    actorId: 'viewer.dave',
    role: 'solutions-studio-viewer',
    token: 'test:viewer',
    capabilities: []
  },
  {
    id: 'custom',
    label: 'Custom Bearer Token',
    actorId: 'custom-principal',
    role: 'custom',
    token: '',
    capabilities: []
  }
];

export interface SetAuthTokenOptions {
  readonly expiresIn?: number;
  readonly expiresAt?: number | null;
  readonly hasRefreshSession?: boolean;
}

let inMemoryToken: string | null = null;
let inMemoryPersona: string = 'anonymous';
let inMemoryTokenExpiresAt: number | null = null;
let inMemoryHasRefreshSession: boolean = false;

function getStorage(): Storage | null {
  if (typeof window !== 'undefined' && window.sessionStorage) {
    return window.sessionStorage;
  }
  if (typeof globalThis !== 'undefined' && globalThis.sessionStorage) {
    return globalThis.sessionStorage;
  }
  return null;
}

function decodeBase64Url(segment: string): string | null {
  try {
    const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    if (typeof atob === 'function') {
      return atob(padded);
    }
    return Buffer.from(padded, 'base64').toString('utf8');
  } catch {
    return null;
  }
}

/**
 * Best-effort extraction of JWT `exp` claim (as epoch ms) for proactive refresh scheduling.
 * Never used for authorization decisions.
 */
export function decodeJwtExpiryMs(token: string): number | null {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  const decoded = decodeBase64Url(parts[1]);
  if (!decoded) {
    return null;
  }
  try {
    const payload = JSON.parse(decoded) as { exp?: unknown };
    if (typeof payload.exp === 'number' && Number.isFinite(payload.exp) && payload.exp > 0) {
      return payload.exp * 1000;
    }
  } catch {
    return null;
  }
  return null;
}

export function getAuthToken(): string | null {
  const storage = getStorage();
  if (!storage) {
    return inMemoryToken;
  }
  try {
    return storage.getItem(AUTH_TOKEN_KEY) ?? inMemoryToken;
  } catch {
    return inMemoryToken;
  }
}

export function getAuthTokenExpiresAt(): number | null {
  const storage = getStorage();
  if (!storage) {
    return inMemoryTokenExpiresAt;
  }
  try {
    const raw = storage.getItem(AUTH_TOKEN_EXPIRES_AT_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
  return inMemoryTokenExpiresAt;
}

export function hasRefreshSession(): boolean {
  const storage = getStorage();
  if (!storage) {
    return inMemoryHasRefreshSession;
  }
  try {
    const raw = storage.getItem(AUTH_HAS_REFRESH_SESSION_KEY);
    if (raw !== null) {
      return raw === 'true';
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
  return inMemoryHasRefreshSession;
}

export function setHasRefreshSession(value: boolean): void {
  inMemoryHasRefreshSession = value;
  const storage = getStorage();
  if (storage) {
    try {
      if (value) {
        storage.setItem(AUTH_HAS_REFRESH_SESSION_KEY, 'true');
      } else {
        storage.removeItem(AUTH_HAS_REFRESH_SESSION_KEY);
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }
}

export function isAccessTokenExpiringSoon(
  skewMs: number = 60_000,
  nowMs: number = Date.now()
): boolean {
  const expiresAt = getAuthTokenExpiresAt();
  if (expiresAt === null) {
    return false;
  }
  return nowMs >= expiresAt - skewMs;
}

export function setAuthToken(token: string | null, options?: SetAuthTokenOptions): void {
  inMemoryToken = token;
  const storage = getStorage();

  if (!token) {
    inMemoryTokenExpiresAt = null;
    inMemoryHasRefreshSession = false;
    if (storage) {
      try {
        storage.removeItem(AUTH_TOKEN_KEY);
        storage.removeItem(AUTH_TOKEN_EXPIRES_AT_KEY);
        storage.removeItem(AUTH_HAS_REFRESH_SESSION_KEY);
      } catch {
        // Ignore storage errors in restricted contexts
      }
    }
    return;
  }

  let nextExpiresAt: number | null;
  if (options?.expiresAt !== undefined) {
    nextExpiresAt = options.expiresAt;
  } else if (
    options?.expiresIn !== undefined &&
    Number.isFinite(options.expiresIn) &&
    options.expiresIn > 0
  ) {
    nextExpiresAt = Date.now() + options.expiresIn * 1000;
  } else {
    nextExpiresAt = decodeJwtExpiryMs(token);
  }
  inMemoryTokenExpiresAt = nextExpiresAt;

  if (options?.hasRefreshSession !== undefined) {
    inMemoryHasRefreshSession = options.hasRefreshSession;
  }

  if (storage) {
    try {
      storage.setItem(AUTH_TOKEN_KEY, token);
      if (nextExpiresAt !== null) {
        storage.setItem(AUTH_TOKEN_EXPIRES_AT_KEY, String(nextExpiresAt));
      } else {
        storage.removeItem(AUTH_TOKEN_EXPIRES_AT_KEY);
      }
      if (options?.hasRefreshSession !== undefined) {
        if (options.hasRefreshSession) {
          storage.setItem(AUTH_HAS_REFRESH_SESSION_KEY, 'true');
        } else {
          storage.removeItem(AUTH_HAS_REFRESH_SESSION_KEY);
        }
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }
}

export function getSelectedPersona(): string {
  const storage = getStorage();
  if (!storage) {
    return inMemoryPersona;
  }
  try {
    return storage.getItem(AUTH_PERSONA_KEY) ?? inMemoryPersona;
  } catch {
    return inMemoryPersona;
  }
}

export function setSelectedPersona(personaId: string): void {
  inMemoryPersona = personaId;
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(AUTH_PERSONA_KEY, personaId);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }
}

export function resetAuthStore(): void {
  inMemoryToken = null;
  inMemoryPersona = 'anonymous';
  inMemoryTokenExpiresAt = null;
  inMemoryHasRefreshSession = false;
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(AUTH_TOKEN_KEY);
      storage.removeItem(AUTH_PERSONA_KEY);
      storage.removeItem(AUTH_TOKEN_EXPIRES_AT_KEY);
      storage.removeItem(AUTH_HAS_REFRESH_SESSION_KEY);
    } catch {
      // Ignore
    }
  }
}
