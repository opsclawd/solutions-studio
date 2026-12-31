'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef
} from 'react';
import { useRouter } from 'next/navigation';
import type { AuthenticatedActorDto, ApplicationCapabilityDto } from '@solutions-studio/contracts';
import {
  PRESET_PERSONAS,
  type PersonaDefinition,
  getAuthToken,
  getAuthTokenExpiresAt,
  hasRefreshSession,
  setAuthToken,
  getSelectedPersona,
  setSelectedPersona,
  resetAuthStore
} from './tokenStore';
import {
  generateCodeVerifier,
  generateCodeChallenge,
  generateRandomString,
  savePkceState,
  getAndClearPkceState,
  buildAuthorizationUrl,
  sanitizeReturnTo
} from './pkce';
import {
  clearTerminalRefreshFailure,
  refreshAccessToken,
  registerSessionExpiredHandler,
  registerTokenRefreshedHandler,
  resetRefreshState
} from './sessionRefresh';
import { apiClient } from '../review/api/client';

export interface AuthContextValue {
  actor: AuthenticatedActorDto | null;
  token: string | null;
  personaId: string;
  personas: readonly PersonaDefinition[];
  isLoading: boolean;
  hasCapability: (capability: string) => boolean;
  switchPersona: (personaId: string) => Promise<void>;
  setCustomToken: (token: string) => Promise<void>;
  refreshActor: () => Promise<void>;
  login: (returnTo?: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const PROACTIVE_REFRESH_SKEW_MS = 60_000;
const MIN_PROACTIVE_DELAY_MS = 5_000;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [token, setTokenState] = useState<string | null>(null);
  const [personaId, setPersonaIdState] = useState<string>('anonymous');
  const [actor, setActor] = useState<AuthenticatedActorDto | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const actorRef = useRef<AuthenticatedActorDto | null>(null);
  const tokenRef = useRef<string | null>(null);
  const pkceCallbackKeyRef = useRef<string | null>(null);
  actorRef.current = actor;
  tokenRef.current = token;

  const fetchActor = useCallback(async () => {
    try {
      setIsLoading(true);
      const actorDto = await apiClient<AuthenticatedActorDto>('/api/auth/me');
      setActor(actorDto);
      setTokenState(getAuthToken());
    } catch {
      // Invariant: Fail closed on /api/auth/me failure — never fabricate actor identities!
      setActor(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribeToken = registerTokenRefreshedHandler((nextToken) => {
      setTokenState(nextToken);
    });

    const unsubscribeExpired = registerSessionExpiredHandler(() => {
      const hadPriorSession = Boolean(actorRef.current || tokenRef.current);
      setTokenState(null);
      setActor(null);
      setPersonaIdState('anonymous');
      setIsLoading(false);

      if (typeof window === 'undefined') {
        return;
      }
      if (process.env.NEXT_PUBLIC_AUTH_MODE === 'test') {
        return;
      }
      const pathname = window.location.pathname;
      if (pathname === '/login' || pathname.startsWith('/dev/sandbox')) {
        return;
      }

      const currentRoute = sanitizeReturnTo(
        `${window.location.pathname}${window.location.search}${window.location.hash}`
      );
      const loginParams = new URLSearchParams();
      if (currentRoute) {
        loginParams.set('returnTo', currentRoute);
      }
      if (hadPriorSession) {
        loginParams.set('reason', 'session_expired');
      }
      const query = loginParams.toString();
      router.replace(query ? `/login?${query}` : '/login');
    });

    return () => {
      unsubscribeToken();
      unsubscribeExpired();
    };
  }, [router]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const state = params.get('state');

      if (code && state) {
        const callbackKey = `${code}:${state}`;
        if (pkceCallbackKeyRef.current === callbackKey) {
          return;
        }

        const pkceState = getAndClearPkceState();
        if (pkceState && pkceState.state === state) {
          pkceCallbackKeyRef.current = callbackKey;
          const redirectUri = `${window.location.origin}${window.location.pathname}`;

          fetch('/api/auth/session', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              code,
              codeVerifier: pkceState.verifier,
              redirectUri
            }),
            cache: 'no-store'
          })
            .then(async (res) => {
              if (!res.ok) {
                throw new Error(`Session exchange failed (${res.status})`);
              }
              return (await res.json()) as {
                accessToken: string;
                expiresIn?: number;
                hasRefreshSession?: boolean;
              };
            })
            .then((sessionData) => {
              clearTerminalRefreshFailure();
              setAuthToken(sessionData.accessToken, {
                expiresIn: sessionData.expiresIn,
                hasRefreshSession: Boolean(sessionData.hasRefreshSession)
              });
              setTokenState(sessionData.accessToken);
              const targetRoute =
                sanitizeReturnTo(pkceState.returnTo) ??
                sanitizeReturnTo(window.location.pathname) ??
                '/';
              router.replace(targetRoute);
              return fetchActor();
            })
            .catch(() => {
              setActor(null);
              setIsLoading(false);
            });
          return;
        }
      }
    }

    const initialPersona = getSelectedPersona();
    const initialToken = getAuthToken();
    setPersonaIdState(initialPersona);
    setTokenState(initialToken);
    void fetchActor();
  }, [fetchActor, router]);

  // Proactive silent token renewal timer before access token expiry
  useEffect(() => {
    if (typeof window === 'undefined' || process.env.NEXT_PUBLIC_AUTH_MODE === 'test') {
      return;
    }
    if (!token || !hasRefreshSession()) {
      return;
    }
    const expiresAt = getAuthTokenExpiresAt();
    if (expiresAt === null) {
      return;
    }

    const delayMs = Math.max(
      MIN_PROACTIVE_DELAY_MS,
      expiresAt - Date.now() - PROACTIVE_REFRESH_SKEW_MS
    );

    const timerId = window.setTimeout(() => {
      void refreshAccessToken(getAuthToken());
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [token]);

  const switchPersona = useCallback(
    async (newPersonaId: string) => {
      if (process.env.NEXT_PUBLIC_AUTH_MODE !== 'test') {
        return;
      }
      const target = PRESET_PERSONAS.find((p) => p.id === newPersonaId);
      if (!target) return;

      const newToken = target.token || null;
      resetRefreshState();
      setSelectedPersona(newPersonaId);
      setAuthToken(newToken, { expiresAt: null, hasRefreshSession: false });
      setPersonaIdState(newPersonaId);
      setTokenState(newToken);

      await fetchActor();
    },
    [fetchActor]
  );

  const setCustomToken = useCallback(
    async (newToken: string) => {
      const trimmed = newToken.trim();
      resetRefreshState();
      setSelectedPersona('custom');
      setAuthToken(trimmed || null, { expiresAt: null, hasRefreshSession: false });
      setPersonaIdState('custom');
      setTokenState(trimmed || null);
      await fetchActor();
    },
    [fetchActor]
  );

  const login = useCallback(async (returnTo?: string) => {
    if (typeof window === 'undefined') return;
    const issuer =
      process.env.NEXT_PUBLIC_OIDC_ISSUER || 'http://localhost:8080/realms/solutions-studio';
    const authEndpoint =
      process.env.NEXT_PUBLIC_OIDC_AUTHORIZATION_ENDPOINT ||
      `${issuer.replace(/\/$/, '')}/protocol/openid-connect/auth`;
    const clientId = process.env.NEXT_PUBLIC_OIDC_CLIENT_ID || 'solutions-studio-web';
    const redirectUri = `${window.location.origin}${window.location.pathname}`;

    const verifier = generateCodeVerifier();
    const challenge = await generateCodeChallenge(verifier);
    const state = generateRandomString(32);

    const currentRoute = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const safeReturnTo = sanitizeReturnTo(returnTo) ?? sanitizeReturnTo(currentRoute);

    savePkceState(state, verifier, safeReturnTo);

    const authUrl = buildAuthorizationUrl({
      authorizationEndpoint: authEndpoint,
      clientId,
      redirectUri,
      state,
      codeChallenge: challenge
    });

    window.location.href = authUrl;
  }, []);

  const logout = useCallback(async () => {
    resetAuthStore();
    resetRefreshState();
    setTokenState(null);
    setActor(null);
    setPersonaIdState('anonymous');

    if (typeof window !== 'undefined' && process.env.NEXT_PUBLIC_AUTH_MODE !== 'test') {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store'
        });
      } catch {
        // Ignore network errors during logout cookie clearing
      }
    }
  }, []);

  const hasCapability = useCallback(
    (cap: string): boolean => {
      if (!actor) return false;
      return actor.capabilities.includes(cap as ApplicationCapabilityDto);
    },
    [actor]
  );

  const contextValue = useMemo<AuthContextValue>(
    () => ({
      actor,
      token,
      personaId,
      personas: PRESET_PERSONAS,
      isLoading,
      hasCapability,
      switchPersona,
      setCustomToken,
      refreshActor: fetchActor,
      login,
      logout
    }),
    [
      actor,
      token,
      personaId,
      isLoading,
      hasCapability,
      switchPersona,
      setCustomToken,
      fetchActor,
      login,
      logout
    ]
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    return {
      actor: null,
      token: null,
      personaId: 'anonymous',
      personas: PRESET_PERSONAS,
      isLoading: false,
      hasCapability: () => false,
      switchPersona: async () => {},
      setCustomToken: async () => {},
      refreshActor: async () => {},
      login: async () => {},
      logout: async () => {}
    };
  }
  return ctx;
}
