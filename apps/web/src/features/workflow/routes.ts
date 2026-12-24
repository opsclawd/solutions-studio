export type WorkflowRoutePath =
  '/' | '/knowledge' | '/discovery' | '/roadmap' | '/epic' | '/review' | '/handoff';

export interface ScopedWorkflowParams {
  readonly productId?: string;
  readonly initiativeId?: string;
  readonly sessionId?: string;
  readonly candidateId?: string;
  readonly jobId?: string;
  readonly baselineId?: string;
  readonly section?: string;
  readonly tab?: string;
  readonly stage?: string;
  readonly mode?: string;
}

const SCOPED_PARAM_KEYS: readonly (keyof ScopedWorkflowParams)[] = [
  'productId',
  'initiativeId',
  'sessionId',
  'candidateId',
  'jobId',
  'baselineId',
  'section',
  'tab',
  'stage',
  'mode'
];

export function sanitizeScopedParam(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function parseScopedWorkflowParams(
  searchParams: Pick<URLSearchParams, 'get'>
): ScopedWorkflowParams {
  return {
    productId: sanitizeScopedParam(searchParams.get('productId')),
    initiativeId: sanitizeScopedParam(searchParams.get('initiativeId')),
    sessionId: sanitizeScopedParam(searchParams.get('sessionId')),
    candidateId: sanitizeScopedParam(searchParams.get('candidateId')),
    jobId: sanitizeScopedParam(searchParams.get('jobId')),
    baselineId: sanitizeScopedParam(searchParams.get('baselineId')),
    section: sanitizeScopedParam(searchParams.get('section')),
    tab: sanitizeScopedParam(searchParams.get('tab')),
    stage: sanitizeScopedParam(searchParams.get('stage')),
    mode: sanitizeScopedParam(searchParams.get('mode'))
  };
}

export function buildScopedWorkflowUrl(
  path: WorkflowRoutePath,
  params: ScopedWorkflowParams
): string {
  const qs = new URLSearchParams();
  for (const key of SCOPED_PARAM_KEYS) {
    const val = sanitizeScopedParam(params[key]);
    if (val) {
      qs.set(key, val);
    }
  }
  const encoded = qs.toString();
  return encoded ? `${path}?${encoded}` : path;
}
