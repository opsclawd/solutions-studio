import { sanitizeScopedParam } from './routes';

const STORAGE_KEY = 'solutions-studio:founder-workflow-scope:v1';

export interface PersistedFounderScope {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly candidateId?: string;
  readonly sessionId?: string;
  readonly jobId?: string;
}

function getStorage(): Storage | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function loadPersistedFounderScope(): PersistedFounderScope | undefined {
  const storage = getStorage();
  if (!storage) return undefined;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return undefined;
    const productId = sanitizeScopedParam(
      typeof parsed.productId === 'string' ? parsed.productId : undefined
    );
    if (!productId) return undefined;
    return {
      productId,
      initiativeId: sanitizeScopedParam(
        typeof parsed.initiativeId === 'string' ? parsed.initiativeId : undefined
      ),
      candidateId: sanitizeScopedParam(
        typeof parsed.candidateId === 'string' ? parsed.candidateId : undefined
      ),
      sessionId: sanitizeScopedParam(
        typeof parsed.sessionId === 'string' ? parsed.sessionId : undefined
      ),
      jobId: sanitizeScopedParam(typeof parsed.jobId === 'string' ? parsed.jobId : undefined)
    };
  } catch {
    return undefined;
  }
}

export function savePersistedFounderScope(scope: PersistedFounderScope): void {
  const storage = getStorage();
  if (!storage) return;
  const productId = sanitizeScopedParam(scope.productId);
  if (!productId) return;
  try {
    const payload: PersistedFounderScope = {
      productId,
      ...(sanitizeScopedParam(scope.initiativeId)
        ? { initiativeId: sanitizeScopedParam(scope.initiativeId) }
        : {}),
      ...(sanitizeScopedParam(scope.candidateId)
        ? { candidateId: sanitizeScopedParam(scope.candidateId) }
        : {}),
      ...(sanitizeScopedParam(scope.sessionId)
        ? { sessionId: sanitizeScopedParam(scope.sessionId) }
        : {}),
      ...(sanitizeScopedParam(scope.jobId) ? { jobId: sanitizeScopedParam(scope.jobId) } : {})
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota/security errors in restricted environments
  }
}

export function clearPersistedFounderScope(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
