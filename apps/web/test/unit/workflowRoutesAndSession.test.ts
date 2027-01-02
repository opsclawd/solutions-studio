import { afterEach, describe, expect, it } from 'vitest';
import {
  buildAdvancedUrlFromGuidedStep,
  buildGuidedUrlFromAdvancedView,
  buildScopedWorkflowUrl,
  mapAdvancedViewToGuidedStep,
  mapGuidedStepToAdvancedTarget,
  parseGuidedStepParam,
  parseScopedWorkflowParams
} from '../../src/features/workflow/routes';
import {
  clearPersistedFounderScope,
  loadPersistedFounderScope,
  savePersistedFounderScope
} from '../../src/features/workflow/sessionState';

describe('workflow routes and session state', () => {
  afterEach(() => {
    clearPersistedFounderScope();
  });

  it('builds and parses canonical scoped workflow URLs', () => {
    const url = buildScopedWorkflowUrl('/epic', {
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      jobId: 'job-1',
      stage: 'architecture'
    });
    expect(url).toBe(
      '/epic?productId=prod-1&initiativeId=init-1&candidateId=cand-1&jobId=job-1&stage=architecture'
    );

    const parsed = parseScopedWorkflowParams(new URLSearchParams(url.split('?')[1]));
    expect(parsed.productId).toBe('prod-1');
    expect(parsed.initiativeId).toBe('init-1');
    expect(parsed.candidateId).toBe('cand-1');
    expect(parsed.jobId).toBe('job-1');
    expect(parsed.stage).toBe('architecture');
  });

  it('persists and clears founder scope safely when storage is available', () => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => {
            store.set(k, v);
          },
          removeItem: (k: string) => {
            store.delete(k);
          }
        }
      },
      configurable: true
    });

    savePersistedFounderScope({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      jobId: 'job-1'
    });
    expect(loadPersistedFounderScope()).toEqual({
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      jobId: 'job-1'
    });

    clearPersistedFounderScope();
    expect(loadPersistedFounderScope()).toBeUndefined();
  });

  it('builds and parses /guided URLs with step query parameter', () => {
    const url = buildScopedWorkflowUrl('/guided', {
      productId: 'prod-1',
      initiativeId: 'init-1',
      step: '3'
    });
    expect(url).toBe('/guided?productId=prod-1&initiativeId=init-1&step=3');

    const parsed = parseScopedWorkflowParams(new URLSearchParams('productId=prod-1&step=4'));
    expect(parsed.productId).toBe('prod-1');
    expect(parsed.step).toBe('4');

    expect(parseGuidedStepParam('5')).toBe('5');
    expect(parseGuidedStepParam('0')).toBeUndefined();
    expect(parseGuidedStepParam('6')).toBeUndefined();
    expect(parseGuidedStepParam(undefined)).toBeUndefined();
  });

  it('maps advanced views to guided steps while preserving workspace scope', () => {
    expect(mapAdvancedViewToGuidedStep('overview')).toBe('1');
    expect(mapAdvancedViewToGuidedStep('knowledge')).toBe('1');
    expect(mapAdvancedViewToGuidedStep('discovery')).toBe('2');
    expect(mapAdvancedViewToGuidedStep('review')).toBe('2');
    expect(mapAdvancedViewToGuidedStep('roadmap')).toBe('3');
    expect(mapAdvancedViewToGuidedStep('epic')).toBe('3');
    expect(mapAdvancedViewToGuidedStep('handoff')).toBe('5');

    const url = buildGuidedUrlFromAdvancedView('epic', {
      productId: 'prod-1',
      initiativeId: 'init-1',
      sessionId: 'sess-1',
      candidateId: 'cand-1',
      jobId: 'job-1',
      baselineId: 'base-1',
      stage: 'architecture',
      tab: 'details'
    });
    expect(url).toBe(
      '/guided?productId=prod-1&initiativeId=init-1&sessionId=sess-1&candidateId=cand-1&jobId=job-1&baselineId=base-1&step=3'
    );
  });

  it('maps guided steps to advanced routes while preserving workspace scope', () => {
    expect(mapGuidedStepToAdvancedTarget('1')).toEqual({ path: '/knowledge' });
    expect(mapGuidedStepToAdvancedTarget('2')).toEqual({ path: '/discovery' });
    expect(mapGuidedStepToAdvancedTarget('3')).toEqual({ path: '/epic' });
    expect(mapGuidedStepToAdvancedTarget('4')).toEqual({ path: '/epic', stage: 'stories' });
    expect(mapGuidedStepToAdvancedTarget('5')).toEqual({ path: '/epic', stage: 'export' });

    const scope = {
      productId: 'prod-1',
      initiativeId: 'init-1',
      sessionId: 'sess-1',
      candidateId: 'cand-1',
      jobId: 'job-1',
      baselineId: 'base-1'
    };

    expect(buildAdvancedUrlFromGuidedStep('1', scope)).toBe(
      '/knowledge?productId=prod-1&initiativeId=init-1&sessionId=sess-1&candidateId=cand-1&jobId=job-1&baselineId=base-1'
    );
    expect(buildAdvancedUrlFromGuidedStep('4', scope)).toBe(
      '/epic?productId=prod-1&initiativeId=init-1&sessionId=sess-1&candidateId=cand-1&jobId=job-1&baselineId=base-1&stage=stories'
    );
    expect(buildAdvancedUrlFromGuidedStep('5', scope)).toBe(
      '/epic?productId=prod-1&initiativeId=init-1&sessionId=sess-1&candidateId=cand-1&jobId=job-1&baselineId=base-1&stage=export'
    );
  });
});
