export type WorkflowRoutePath =
  '/' | '/knowledge' | '/discovery' | '/roadmap' | '/epic' | '/review' | '/handoff' | '/guided';

export type GuidedStepParam = '1' | '2' | '3' | '4' | '5';

export type AdvancedWorkflowView =
  'overview' | 'knowledge' | 'discovery' | 'roadmap' | 'epic' | 'review' | 'handoff';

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
  readonly step?: GuidedStepParam;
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
  'mode',
  'step'
];

export function sanitizeScopedParam(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function parseGuidedStepParam(
  value: string | null | undefined
): GuidedStepParam | undefined {
  const sanitized = sanitizeScopedParam(value);
  if (
    sanitized === '1' ||
    sanitized === '2' ||
    sanitized === '3' ||
    sanitized === '4' ||
    sanitized === '5'
  ) {
    return sanitized;
  }
  return undefined;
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
    mode: sanitizeScopedParam(searchParams.get('mode')),
    step: parseGuidedStepParam(searchParams.get('step'))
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

function pickWorkspaceScope(scope: ScopedWorkflowParams): ScopedWorkflowParams {
  return {
    productId: scope.productId,
    initiativeId: scope.initiativeId,
    sessionId: scope.sessionId,
    candidateId: scope.candidateId,
    jobId: scope.jobId,
    baselineId: scope.baselineId
  };
}

export function mapAdvancedViewToGuidedStep(view: AdvancedWorkflowView): GuidedStepParam {
  switch (view) {
    case 'overview':
    case 'knowledge':
      return '1';
    case 'discovery':
    case 'review':
      return '2';
    case 'roadmap':
    case 'epic':
      return '3';
    case 'handoff':
      return '5';
  }
}

export function buildGuidedUrlFromAdvancedView(
  view: AdvancedWorkflowView,
  scope: ScopedWorkflowParams
): string {
  return buildScopedWorkflowUrl('/guided', {
    ...pickWorkspaceScope(scope),
    step: mapAdvancedViewToGuidedStep(view)
  });
}

export interface AdvancedRouteTarget {
  readonly path: Exclude<WorkflowRoutePath, '/guided'>;
  readonly stage?: string;
}

export function mapGuidedStepToAdvancedTarget(step: GuidedStepParam): AdvancedRouteTarget {
  switch (step) {
    case '1':
      return { path: '/knowledge' };
    case '2':
      return { path: '/discovery' };
    case '3':
      return { path: '/epic' };
    case '4':
      return { path: '/epic', stage: 'stories' };
    case '5':
      return { path: '/epic', stage: 'export' };
  }
}

export function buildAdvancedUrlFromGuidedStep(
  step: GuidedStepParam,
  scope: ScopedWorkflowParams
): string {
  const target = mapGuidedStepToAdvancedTarget(step);
  return buildScopedWorkflowUrl(target.path, {
    ...pickWorkspaceScope(scope),
    ...(target.stage ? { stage: target.stage } : {})
  });
}
