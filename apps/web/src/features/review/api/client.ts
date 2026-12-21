import type { ApiErrorDto, ApiErrorCode } from '@solutions-studio/contracts';
import { ApiErrorDtoSchema } from '@solutions-studio/contracts';
import { getOrchestratorBaseUrl } from './config';
import { getAuthToken } from '../../auth/tokenStore';

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly details?: unknown;
  readonly statusCode: number;

  constructor(params: {
    code: ApiErrorCode;
    message: string;
    details?: unknown;
    statusCode: number;
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.code = params.code;
    this.details = params.details;
    this.statusCode = params.statusCode;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export interface RequestScopeHeaders {
  readonly productId?: string;
  readonly initiativeId?: string;
}

let activeRequestScope: RequestScopeHeaders = {};

export function setActiveRequestScope(scope?: RequestScopeHeaders): void {
  activeRequestScope = scope ? { ...scope } : {};
}

export function getActiveRequestScope(): RequestScopeHeaders {
  return activeRequestScope;
}

export async function apiClient<T>(
  path: string,
  options?: RequestInit & { baseUrl?: string; scope?: RequestScopeHeaders }
): Promise<T> {
  const baseUrl = options?.baseUrl ?? getOrchestratorBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${baseUrl.replace(/\/$/, '')}${normalizedPath}`;

  const headers = new Headers(options?.headers);
  const scope = options?.scope ?? activeRequestScope;
  if (scope.productId && !headers.has('X-Product-Id') && !headers.has('x-product-id')) {
    headers.set('X-Product-Id', scope.productId);
  }
  if (scope.initiativeId && !headers.has('X-Initiative-Id') && !headers.has('x-initiative-id')) {
    headers.set('X-Initiative-Id', scope.initiativeId);
  }
  if (options?.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('Authorization')) {
    const token = getAuthToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }
  if (!headers.has('X-Correlation-ID') && !headers.has('x-correlation-id')) {
    const correlationId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `c-${crypto.randomUUID()}`
        : `c-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    headers.set('X-Correlation-ID', correlationId);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers
    });
  } catch (err) {
    throw new ApiError({
      code: 'INTERNAL_ERROR',
      message: err instanceof Error ? err.message : 'Network request failed',
      statusCode: 0
    });
  }

  if (!response.ok) {
    let errorDto: ApiErrorDto;
    try {
      const text = await response.text();
      const parsedJson = JSON.parse(text);
      const parsed = ApiErrorDtoSchema.safeParse(parsedJson);
      if (parsed.success) {
        errorDto = parsed.data;
      } else {
        errorDto = {
          code: (parsedJson?.code as ApiErrorCode) || 'INTERNAL_ERROR',
          message: parsedJson?.message || `HTTP ${response.status} ${response.statusText}`,
          details: parsedJson
        };
      }
    } catch {
      errorDto = {
        code: 'INTERNAL_ERROR',
        message: `HTTP ${response.status} ${response.statusText}`
      };
    }

    throw new ApiError({
      code: errorDto.code,
      message: errorDto.message,
      details: errorDto.details,
      statusCode: response.status
    });
  }

  if (response.status === 204) {
    return undefined as unknown as T;
  }

  return (await response.json()) as T;
}

async function apiFetchRaw(
  path: string,
  options?: RequestInit & { baseUrl?: string; scope?: RequestScopeHeaders }
): Promise<Response> {
  const baseUrl = options?.baseUrl ?? getOrchestratorBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${baseUrl.replace(/\/$/, '')}${normalizedPath}`;

  const headers = new Headers(options?.headers);
  const scope = options?.scope ?? activeRequestScope;
  if (scope.productId && !headers.has('X-Product-Id') && !headers.has('x-product-id')) {
    headers.set('X-Product-Id', scope.productId);
  }
  if (scope.initiativeId && !headers.has('X-Initiative-Id') && !headers.has('x-initiative-id')) {
    headers.set('X-Initiative-Id', scope.initiativeId);
  }
  if (!headers.has('Authorization')) {
    const token = getAuthToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }
  if (!headers.has('X-Correlation-ID') && !headers.has('x-correlation-id')) {
    const correlationId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `c-${crypto.randomUUID()}`
        : `c-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    headers.set('X-Correlation-ID', correlationId);
  }

  const response = await fetch(url, { ...options, headers });
  if (!response.ok) {
    let errorDto: ApiErrorDto;
    try {
      const text = await response.text();
      const parsedJson = JSON.parse(text);
      const parsed = ApiErrorDtoSchema.safeParse(parsedJson);
      errorDto = parsed.success
        ? parsed.data
        : {
            code: (parsedJson?.code as ApiErrorCode) || 'INTERNAL_ERROR',
            message: parsedJson?.message || `HTTP ${response.status} ${response.statusText}`,
            details: parsedJson
          };
    } catch {
      errorDto = {
        code: 'INTERNAL_ERROR',
        message: `HTTP ${response.status} ${response.statusText}`
      };
    }
    throw new ApiError({
      code: errorDto.code,
      message: errorDto.message,
      details: errorDto.details,
      statusCode: response.status
    });
  }
  return response;
}

export async function apiFetchBlob(
  path: string,
  options?: RequestInit & { baseUrl?: string; scope?: RequestScopeHeaders }
): Promise<Blob> {
  const res = await apiFetchRaw(path, options);
  return res.blob();
}

export async function apiFetchText(
  path: string,
  options?: RequestInit & { baseUrl?: string; scope?: RequestScopeHeaders }
): Promise<string> {
  const res = await apiFetchRaw(path, options);
  return res.text();
}
