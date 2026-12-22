import { describe, expect, it } from 'vitest';
import {
  canonicalizeFeaturePair,
  classifyDeterministicOverlap,
  computeFeatureSimilarity,
  createActorId,
  createFeatureId,
  createFeatureOverlapCandidate,
  createFeatureOverlapId,
  createInstant,
  createProductId,
  deriveFeatureStableKey,
  HumanActorRequiredForApprovalError,
  InvalidFeatureOverlapError,
  resolveFeatureOverlapCandidate
} from '../../../src/index.js';

const NOW = createInstant('2026-04-01T10:00:00Z');
const PRODUCT_ID = createProductId('PROD-1');
const HUMAN_ACTOR = createActorId('founder-1');
const AGENT_ACTOR = createActorId('agent-1');

describe('FeatureOverlap and deterministic deduplication', () => {
  it('canonicalizes feature pairs and rejects self-overlaps', () => {
    const f1 = createFeatureId('FEAT-B');
    const f2 = createFeatureId('FEAT-A');
    expect(canonicalizeFeaturePair(f1, f2)).toEqual([f2, f1]);
    expect(() => canonicalizeFeaturePair(f1, f1)).toThrow(InvalidFeatureOverlapError);
  });

  it('requires human actor for confirmed-duplicate, merged, and conflict-acknowledged resolutions', () => {
    const overlap = createFeatureOverlapCandidate({
      id: createFeatureOverlapId('FOVL-1'),
      productId: PRODUCT_ID,
      sourceFeatureId: createFeatureId('FEAT-2'),
      targetFeatureId: createFeatureId('FEAT-1'),
      relationshipKind: 'near-duplicate',
      detectionSource: 'deterministic-lexical',
      similarityScore: 0.78,
      rationale: 'Both describe SSO login',
      evidence: [],
      detectedAt: NOW
    });
    expect(overlap.sourceFeatureId).toBe('FEAT-1');
    expect(overlap.targetFeatureId).toBe('FEAT-2');

    expect(() =>
      resolveFeatureOverlapCandidate(overlap, {
        status: 'merged',
        actorId: AGENT_ACTOR,
        actorType: 'agent',
        now: NOW
      })
    ).toThrow(HumanActorRequiredForApprovalError);

    const resolved = resolveFeatureOverlapCandidate(overlap, {
      status: 'merged',
      actorId: HUMAN_ACTOR,
      actorType: 'human',
      now: NOW,
      rationale: 'Merged duplicate SSO request'
    });
    expect(resolved.status).toBe('merged');
    expect(resolved.resolvedBy).toBe(HUMAN_ACTOR);
  });

  it('prevents direct merge of conflicting-intent overlaps', () => {
    const conflict = createFeatureOverlapCandidate({
      id: createFeatureOverlapId('FOVL-2'),
      productId: PRODUCT_ID,
      sourceFeatureId: createFeatureId('FEAT-1'),
      targetFeatureId: createFeatureId('FEAT-2'),
      relationshipKind: 'conflicting-intent',
      detectionSource: 'hybrid',
      similarityScore: 0.68,
      rationale: 'Offline mode enabled vs forbidden',
      evidence: [],
      detectedAt: NOW
    });

    expect(() =>
      resolveFeatureOverlapCandidate(conflict, {
        status: 'merged',
        actorId: HUMAN_ACTOR,
        actorType: 'human',
        now: NOW
      })
    ).toThrow(InvalidFeatureOverlapError);
  });

  it('detects exact duplicates, near-duplicates, and conflicting intent deterministically', () => {
    const exact = classifyDeterministicOverlap(
      {
        title: 'Single Sign-On via OIDC',
        conciseOutcome: 'Allow enterprise teams to authenticate with OIDC identity providers'
      },
      {
        title: 'Single Sign-On via OIDC',
        conciseOutcome: 'Allow enterprise teams to authenticate with OIDC identity providers'
      }
    );
    expect(exact?.relationshipKind).toBe('exact-duplicate');
    expect(exact?.similarityScore).toBeGreaterThanOrEqual(0.9);

    const near = classifyDeterministicOverlap(
      {
        title: 'Export feature inventory to CSV',
        conciseOutcome: 'Founders can export the product feature inventory as a CSV file'
      },
      {
        title: 'CSV export for feature inventory',
        conciseOutcome: 'Allow founders to download feature inventory in CSV format'
      }
    );
    expect(near?.relationshipKind).toBe('near-duplicate');

    const conflict = classifyDeterministicOverlap(
      {
        title: 'Enable offline mobile editing',
        conciseOutcome: 'Allow users to edit notes in offline mode without network connectivity'
      },
      {
        title: 'Disable offline mobile editing',
        conciseOutcome: 'Must never allow users to edit notes in offline mode'
      }
    );
    expect(conflict?.relationshipKind).toBe('conflicting-intent');

    const unrelated = computeFeatureSimilarity(
      {
        title: 'Billing invoice PDF',
        conciseOutcome: 'Generate monthly PDF invoices for subscribers'
      },
      {
        title: 'Dark mode theme',
        conciseOutcome: 'Support dark mode color palette in web app'
      }
    );
    expect(unrelated).toBeLessThan(0.3);
  });

  it('derives deterministic bounded stable keys', () => {
    expect(deriveFeatureStableKey('SSO Login (OIDC)!')).toBe('feat-sso-login-oidc');
    expect(deriveFeatureStableKey('A'.repeat(200)).length).toBeLessThanOrEqual(128);
  });

  it('canonicalizes mixed-case FeatureIds using code-unit ordering matching SQL <', () => {
    const [first, second] = canonicalizeFeaturePair(
      createFeatureId('FEAT-a'),
      createFeatureId('FEAT-Z')
    );
    expect(first).toBe('FEAT-Z');
    expect(second).toBe('FEAT-a');
  });
});
