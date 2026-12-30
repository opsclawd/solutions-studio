import { describe, expect, it } from 'vitest';
import {
  approveEpicBehavioralSpecRevision,
  BEHAVIORAL_SPEC_SECTION_KEYS,
  BEHAVIORAL_SPEC_SECTION_TITLES,
  computeBehavioralSpecContentDigest,
  createCandidateFinding,
  createConfirmedDesignObservation,
  createEpicBehavioralSpecRevision,
  detectDeterministicBehavioralSpecGaps,
  EpicBehavioralSpecValidationError,
  evaluateBehavioralSpecReadiness,
  evaluateBehavioralSpecStaleness,
  type BehavioralSpecSection,
  type BehavioralSpecSectionKey,
  type CreateEpicBehavioralSpecRevisionInput,
  type Instant
} from '../../../src/index.js';

const NOW = '2026-12-22T12:00:00.000Z' as Instant;
const SHA1_A = 'a'.repeat(40);
const SHA256_A = '1'.repeat(64);
const SHA256_B = '2'.repeat(64);

function makeValidSections(
  overrides?: Partial<Record<BehavioralSpecSectionKey, Partial<BehavioralSpecSection>>>
): BehavioralSpecSection[] {
  return BEHAVIORAL_SPEC_SECTION_KEYS.map((key) => {
    const ov = overrides?.[key];
    if (ov?.applicability === 'not-applicable') {
      return {
        sectionKey: key,
        title: BEHAVIORAL_SPEC_SECTION_TITLES[key],
        applicability: 'not-applicable',
        notApplicableRationale: ov.notApplicableRationale ?? 'Not applicable to this epic',
        summary: ov.summary ?? 'Not applicable',
        clauses: []
      };
    }
    return {
      sectionKey: key,
      title: BEHAVIORAL_SPEC_SECTION_TITLES[key],
      applicability: 'applicable',
      summary: ov?.summary ?? `Summary for ${key}`,
      clauses: ov?.clauses ?? [
        {
          clauseId: `clause-${key}-1`,
          sectionKey: key,
          statement:
            key === 'state-data-permission-error-recovery'
              ? 'Authorized founder actor transitions state; on error or failure, system rolls back and surfaces recovery action.'
              : `Canonical requirement for ${key} executed by founder actor.`,
          behaviorChangeKind: 'new-planned',
          authorityStatus: 'canonical-approved',
          requirementRevisionIds: ['reqrev-1' as never],
          policyConstraintRevisionIds: [],
          sourceRefs: [
            { sourceRevisionId: 'srcrev-1' as never, locator: 'doc:section-1' as never }
          ],
          observedRepoRefs: [],
          designRefs: [],
          actors: ['founder'],
          failureAndRecoveryPaths: ['Rollback and return actionable error']
        }
      ]
    };
  });
}

function makeBaseSpecInput(
  overrides?: Partial<CreateEpicBehavioralSpecRevisionInput>
): CreateEpicBehavioralSpecRevisionInput {
  return {
    id: 'ebsrev-1',
    specId: 'ebspec-1',
    productId: 'prod-1',
    initiativeId: 'init-1',
    candidateId: 'cand-1',
    revisionNumber: 1,
    status: 'READY_FOR_APPROVAL',
    authorityClassification: 'proposed-specification',
    planningMode: 'greenfield-planning-only',
    targetContext: {
      mode: 'greenfield-planning-only',
      prospectiveRepositorySlug: 'my-greenfield-repo',
      hasObservedImplementation: false,
      statedLimitations: [
        'No observed implementation exists yet; planning-only specification.',
        'Architecture policy and foundation deferred to #181/#182.'
      ]
    },
    sections: makeValidSections(),
    uiContext: {
      uiApplicability: 'not-applicable',
      notApplicableRationale: 'Backend-only epic with no UI surfaces',
      designReferences: [],
      knownInteractions: [],
      unresolvedBehavioralGaps: []
    },
    assumptions: [],
    linkedFindingIds: [],
    linkedProposalIds: [],
    baselineResolution: {
      mode: 'reused-existing',
      pinnedBaselineId: 'base-1' as never,
      pinnedBaselineDigest: SHA256_A,
      rationale: 'Reusing pinned approved baseline base-1'
    },
    pinnedInputs: {
      baselineId: 'base-1' as never,
      baselineDigest: SHA256_A,
      pinnedRequirementRevisionIds: ['reqrev-1' as never],
      pinnedPolicyConstraintRevisionIds: [],
      pinnedSourceRevisions: [
        { sourceId: 'src-1' as never, revisionId: 'srcrev-1' as never, contentHash: SHA256_A }
      ],
      pinnedDecisionRevisions: [],
      designRevisionIds: [],
      confirmedDesignObservations: []
    },
    createdBy: 'actor-1',
    createdAt: NOW,
    ...overrides
  };
}

describe('EpicBehavioralSpec domain entity and validator', () => {
  it('enforces all 10 sections and not-applicable rationale', () => {
    const spec = createEpicBehavioralSpecRevision(
      makeBaseSpecInput({
        sections: makeValidSections({
          nfrs: { applicability: 'not-applicable', notApplicableRationale: 'No new NFRs' }
        })
      })
    );
    expect(spec.sections).toHaveLength(10);
    expect(spec.sections.find((s) => s.sectionKey === 'nfrs')?.applicability).toBe(
      'not-applicable'
    );

    expect(() =>
      createEpicBehavioralSpecRevision(
        makeBaseSpecInput({
          sections: makeValidSections({
            nfrs: { applicability: 'not-applicable', notApplicableRationale: '   ' }
          })
        })
      )
    ).toThrow(/notApplicableRationale/);

    expect(() =>
      createEpicBehavioralSpecRevision(
        makeBaseSpecInput({
          sections: makeValidSections().slice(0, 9)
        })
      )
    ).toThrow(/Missing required behavioral spec section/);
  });

  it('rejects fabricated repository facts in unseeded greenfield mode and validates seeded greenfield', () => {
    expect(() =>
      createEpicBehavioralSpecRevision(
        makeBaseSpecInput({
          sections: makeValidSections({
            'functional-requirements': {
              clauses: [
                {
                  clauseId: 'c-1',
                  sectionKey: 'functional-requirements',
                  statement: 'Existing service handles auth.',
                  behaviorChangeKind: 'existing-observed',
                  authorityStatus: 'canonical-approved',
                  requirementRevisionIds: ['reqrev-1' as never],
                  policyConstraintRevisionIds: [],
                  sourceRefs: [],
                  observedRepoRefs: [],
                  designRefs: []
                }
              ]
            }
          })
        })
      )
    ).toThrow(/existing-observed/);

    expect(() =>
      createEpicBehavioralSpecRevision(
        makeBaseSpecInput({
          targetContext: {
            mode: 'greenfield-planning-only',
            prospectiveRepositorySlug: 'my-greenfield-repo',
            hasObservedImplementation: false,
            repositorySnapshotId: 'snap-1' as never,
            statedLimitations: ['Limitation']
          }
        })
      )
    ).toThrow(/must not contain repository snapshot/);

    const seeded = createEpicBehavioralSpecRevision(
      makeBaseSpecInput({
        targetContext: {
          mode: 'greenfield-planning-only',
          prospectiveRepositorySlug: 'my-greenfield-repo',
          repositoryId: 'repo-1' as never,
          hasObservedImplementation: true,
          repositorySnapshotId: 'snap-seed-1' as never,
          commitSha: SHA1_A,
          repositorySnapshotManifestDigest: SHA256_A,
          seedAttestedBy: 'actor-1' as never,
          seedAttestedAt: NOW,
          statedLimitations: ['Seeded greenfield pending revalidation']
        },
        sections: makeValidSections({
          'functional-requirements': {
            clauses: [
              {
                clauseId: 'c-seed-1',
                sectionKey: 'functional-requirements',
                statement: 'Seeded entrypoint initializes app.',
                behaviorChangeKind: 'existing-observed',
                authorityStatus: 'canonical-approved',
                requirementRevisionIds: ['reqrev-1' as never],
                policyConstraintRevisionIds: [],
                sourceRefs: [],
                observedRepoRefs: [
                  {
                    snapshotId: 'snap-seed-1' as never,
                    commitSha: SHA1_A,
                    filePath: 'src/index.ts'
                  }
                ],
                designRefs: []
              }
            ]
          }
        })
      })
    );
    expect(seeded.targetContext.hasObservedImplementation).toBe(true);
  });

  it('enforces brownfield delta observed vs requested distinction and code-in-planning guard', () => {
    expect(() =>
      createEpicBehavioralSpecRevision(
        makeBaseSpecInput({
          planningMode: 'brownfield-delta',
          targetContext: {
            mode: 'brownfield-delta',
            repositoryId: 'repo-1' as never,
            repositorySlug: 'acme/app',
            repositorySnapshotId: 'snap-1' as never,
            commitSha: SHA1_A,
            repositorySnapshotManifestDigest: SHA256_A,
            hasObservedImplementation: true,
            observedCapabilityRefs: ['cap-1']
          },
          sections: makeValidSections({
            'functional-requirements': {
              clauses: [
                {
                  clauseId: 'c-delta-1',
                  sectionKey: 'functional-requirements',
                  statement: 'Update login flow to require MFA.',
                  behaviorChangeKind: 'changed-delta',
                  authorityStatus: 'canonical-approved',
                  requirementRevisionIds: ['reqrev-1' as never],
                  policyConstraintRevisionIds: [],
                  sourceRefs: [],
                  observedRepoRefs: [],
                  designRefs: []
                }
              ]
            }
          })
        })
      )
    ).toThrow(/observedBehaviorSummary and observedRepoRefs/);

    expect(() =>
      createEpicBehavioralSpecRevision(
        makeBaseSpecInput({
          sections: makeValidSections({
            'functional-requirements': {
              summary: 'Here is code:\n```ts\nconst x = 1;\n```'
            }
          })
        })
      )
    ).toThrow(/fenced implementation code blocks/);
  });

  it('prevents silent promotion of design observations and non-human approvals', () => {
    expect(() =>
      createEpicBehavioralSpecRevision(
        makeBaseSpecInput({
          uiContext: {
            uiApplicability: 'applicable',
            designReferences: [],
            knownInteractions: [
              {
                interactionId: 'ui-1',
                screenId: 'screen-1',
                trigger: 'click',
                expectedBehavior: 'opens modal',
                stateRequirements: ['loading', 'error'],
                authorityStatus: 'canonical-approved',
                requirementRevisionIds: []
              }
            ],
            unresolvedBehavioralGaps: []
          }
        })
      )
    ).toThrow(/cannot be 'canonical-approved' without requirementRevisionIds/);

    expect(() =>
      createEpicBehavioralSpecRevision(
        makeBaseSpecInput({
          status: 'APPROVED',
          authorityClassification: 'founder-approved-specification',
          approvalRecord: {
            approvedBy: 'agent-1' as never,
            approvedByName: 'Bot',
            actorType: 'agent',
            approvedAt: NOW,
            rationale: 'Auto-approved',
            exactSpecRevisionId: 'ebsrev-1' as never,
            exactSpecContentDigest: SHA256_A,
            exactBaselineId: 'base-1' as never,
            exactBaselineDigest: SHA256_A
          }
        })
      )
    ).toThrow(/Only an authenticated human actor/);
  });

  it('detects missing actor/permission, missing failure/recovery, conflicting scope, and unaccepted assumptions', () => {
    const specWithGaps = createEpicBehavioralSpecRevision(
      makeBaseSpecInput({
        sections: makeValidSections({
          actors: {
            applicability: 'not-applicable',
            notApplicableRationale: 'Skipped actors'
          },
          'functional-requirements': {
            clauses: [
              {
                clauseId: 'fr-mutate',
                sectionKey: 'functional-requirements',
                statement: 'System must create and publish billing invoice.',
                behaviorChangeKind: 'new-planned',
                authorityStatus: 'canonical-approved',
                requirementRevisionIds: ['reqrev-1' as never],
                policyConstraintRevisionIds: [],
                sourceRefs: [],
                observedRepoRefs: [],
                designRefs: []
              }
            ]
          },
          'scope-and-exclusions': {
            clauses: [
              {
                clauseId: 'excl-1',
                sectionKey: 'scope-and-exclusions',
                statement: 'Exclude billing invoice publishing from MVP.',
                behaviorChangeKind: 'constraint',
                authorityStatus: 'canonical-approved',
                requirementRevisionIds: ['reqrev-1' as never],
                policyConstraintRevisionIds: [],
                sourceRefs: [],
                observedRepoRefs: [],
                designRefs: [],
                isExplicitExclusion: true
              }
            ]
          },
          'state-data-permission-error-recovery': {
            clauses: [
              {
                clauseId: 'sd-1',
                sectionKey: 'state-data-permission-error-recovery',
                statement: 'Data is stored in PostgreSQL.',
                behaviorChangeKind: 'constraint',
                authorityStatus: 'canonical-approved',
                requirementRevisionIds: ['reqrev-1' as never],
                policyConstraintRevisionIds: [],
                sourceRefs: [],
                observedRepoRefs: [],
                designRefs: []
              }
            ]
          }
        }),
        assumptions: [
          {
            assumptionId: 'asm-1',
            statement: 'Invoices use USD only.',
            status: 'unaccepted'
          }
        ]
      })
    );

    const gaps = detectDeterministicBehavioralSpecGaps(specWithGaps);
    const findingTypes = gaps.map((g) => g.findingType);
    expect(findingTypes).toContain('missing-authorization');
    expect(findingTypes).toContain('missing-failure-recovery');
    expect(findingTypes).toContain('contradiction');
    expect(findingTypes).toContain('unsupported-assumption');
  });

  it('evaluates live staleness including successor-frozen effectiveBaselineId and confirmed observations', () => {
    const obs1 = createConfirmedDesignObservation({
      observationId: 'obs-1',
      designArtifactId: 'da-1',
      designRevisionId: 'drev-1',
      screenId: 'scr-1',
      observedElement: 'Primary CTA button',
      confirmedBy: 'actor-1',
      confirmedAt: NOW
    });

    const approvedSuccessorSpec = createEpicBehavioralSpecRevision(
      makeBaseSpecInput({
        status: 'APPROVED',
        authorityClassification: 'founder-approved-specification',
        baselineResolution: {
          mode: 'successor-frozen',
          pinnedBaselineId: 'base-2' as never,
          pinnedBaselineDigest: SHA256_B,
          predecessorBaselineId: 'base-1' as never,
          rationale: 'Froze successor baseline base-2'
        },
        pinnedInputs: {
          baselineId: 'base-1' as never,
          baselineDigest: SHA256_A,
          pinnedRequirementRevisionIds: ['reqrev-2' as never],
          pinnedPolicyConstraintRevisionIds: [],
          pinnedSourceRevisions: [
            { sourceId: 'src-1' as never, revisionId: 'srcrev-1' as never, contentHash: SHA256_A }
          ],
          pinnedDecisionRevisions: [],
          designRevisionIds: ['drev-1' as never],
          confirmedDesignObservations: [obs1]
        },
        approvalRecord: {
          approvedBy: 'actor-1' as never,
          approvedByName: 'Founder',
          actorType: 'human',
          approvedAt: NOW,
          rationale: 'Approved with successor baseline',
          exactSpecRevisionId: 'ebsrev-1' as never,
          exactSpecContentDigest: SHA256_B,
          exactBaselineId: 'base-2' as never,
          exactBaselineDigest: SHA256_B
        }
      })
    );

    const freshReport = evaluateBehavioralSpecStaleness({
      spec: approvedSuccessorSpec,
      liveLatestBaselineId: 'base-2' as never,
      liveAcceptedRequirementRevisionIds: ['reqrev-2' as never],
      liveAcceptedPolicyConstraintRevisionIds: [],
      liveSourceRevisions: [
        { sourceId: 'src-1' as never, revisionId: 'srcrev-1' as never, contentHash: SHA256_A }
      ],
      liveDesignRevisionIds: ['drev-1' as never],
      liveConfirmedDesignObservations: [obs1]
    });
    expect(freshReport.isStale).toBe(false);

    const staleReport = evaluateBehavioralSpecStaleness({
      spec: approvedSuccessorSpec,
      liveLatestBaselineId: 'base-2' as never,
      liveAcceptedRequirementRevisionIds: ['reqrev-2' as never],
      liveAcceptedPolicyConstraintRevisionIds: [],
      liveSourceRevisions: [
        { sourceId: 'src-1' as never, revisionId: 'srcrev-2' as never, contentHash: SHA256_B }
      ],
      liveDesignRevisionIds: ['drev-1' as never],
      liveConfirmedDesignObservations: [obs1]
    });
    expect(staleReport.isStale).toBe(true);
    expect(staleReport.reasons.map((r) => r.code)).toContain('SOURCE_REVISIONS_CHANGED');
  });

  it('fails closed on readiness when unresolved findings, unaccepted assumptions, or proposed clauses exist', () => {
    const spec = createEpicBehavioralSpecRevision(
      makeBaseSpecInput({
        assumptions: [{ assumptionId: 'a-1', statement: 'Unaccepted', status: 'unaccepted' }],
        sections: makeValidSections({
          'functional-requirements': {
            clauses: [
              {
                clauseId: 'c-prop',
                sectionKey: 'functional-requirements',
                statement: 'Proposed clause',
                behaviorChangeKind: 'new-planned',
                authorityStatus: 'proposed-derived',
                requirementRevisionIds: [],
                policyConstraintRevisionIds: [],
                sourceRefs: [],
                observedRepoRefs: [],
                designRefs: []
              }
            ]
          }
        })
      })
    );

    const finding = createCandidateFinding({
      id: 'find-1' as never,
      type: 'missing-authorization',
      discoveredBy: 'heuristic',
      severity: 'blocker'
    });

    const readiness = evaluateBehavioralSpecReadiness({
      spec,
      staleness: { isStale: false, reasons: [] },
      openFindings: [finding],
      openProposals: []
    });

    expect(readiness.isReadyForApproval).toBe(false);
    const codes = readiness.blockers.map((b) => b.code);
    expect(codes).toContain('UNRESOLVED_MATERIAL_FINDINGS');
    expect(codes).toContain('UNACCEPTED_ASSUMPTIONS');
    expect(codes).toContain('UNAPPROVED_PROPOSED_CLAUSES');
  });

  it('rejects brownfield observedRepoRefs with mismatched snapshotId or commitSha and keeps specContentDigest invariant across approval', () => {
    expect(() =>
      createEpicBehavioralSpecRevision(
        makeBaseSpecInput({
          planningMode: 'brownfield-delta',
          targetContext: {
            mode: 'brownfield-delta',
            repositoryId: 'repo-1' as never,
            repositorySlug: 'acme/app',
            repositorySnapshotId: 'snap-1' as never,
            commitSha: SHA1_A,
            repositorySnapshotManifestDigest: SHA256_A,
            hasObservedImplementation: true,
            observedCapabilityRefs: []
          },
          sections: makeValidSections({
            'functional-requirements': {
              clauses: [
                {
                  clauseId: 'bf-mismatch',
                  sectionKey: 'functional-requirements',
                  statement: 'Updated behavior',
                  observedBehaviorSummary: 'Old behavior',
                  behaviorChangeKind: 'changed-delta',
                  authorityStatus: 'canonical-approved',
                  requirementRevisionIds: ['reqrev-1' as never],
                  policyConstraintRevisionIds: [],
                  sourceRefs: [],
                  observedRepoRefs: [
                    {
                      snapshotId: 'snap-other' as never,
                      commitSha: SHA1_A,
                      filePath: 'src/index.ts'
                    }
                  ],
                  designRefs: []
                }
              ]
            }
          })
        })
      )
    ).toThrow(EpicBehavioralSpecValidationError);

    const pendingSpec = createEpicBehavioralSpecRevision(
      makeBaseSpecInput({
        baselineResolution: {
          mode: 'pending-successor',
          predecessorBaselineId: 'base-1' as never,
          rationale: 'Pending successor'
        }
      })
    );
    const approvedSpec = createEpicBehavioralSpecRevision(
      makeBaseSpecInput({
        status: 'APPROVED',
        authorityClassification: 'founder-approved-specification',
        baselineResolution: {
          mode: 'successor-frozen',
          pinnedBaselineId: 'base-2' as never,
          pinnedBaselineDigest: SHA256_B,
          predecessorBaselineId: 'base-1' as never,
          rationale: 'Frozen successor'
        },
        approvalRecord: {
          approvedBy: 'actor-1' as never,
          approvedByName: 'Founder',
          actorType: 'human',
          approvedAt: NOW,
          rationale: 'Approved',
          exactSpecRevisionId: pendingSpec.id,
          exactSpecContentDigest: pendingSpec.specContentDigest,
          exactBaselineId: 'base-2' as never,
          exactBaselineDigest: SHA256_B
        }
      })
    );
    expect(approvedSpec.specContentDigest).toBe(pendingSpec.specContentDigest);
  });

  it('keeps specContentDigest invariant under Postgres jsonb object key reordering and preserves legacy digests on approval', () => {
    function reorderKeysLikePostgresJsonb(value: unknown): unknown {
      if (Array.isArray(value)) {
        return value.map(reorderKeysLikePostgresJsonb);
      }
      if (value && typeof value === 'object') {
        const record = value as Record<string, unknown>;
        const sortedKeys = Object.keys(record).sort(
          (a, b) => a.length - b.length || a.localeCompare(b)
        );
        const out: Record<string, unknown> = {};
        for (const k of sortedKeys) {
          out[k] = reorderKeysLikePostgresJsonb(record[k]);
        }
        return out;
      }
      return value;
    }

    const originalSpec = createEpicBehavioralSpecRevision(
      makeBaseSpecInput({
        status: 'READY_FOR_APPROVAL',
        baselineResolution: {
          mode: 'reused-existing',
          pinnedBaselineId: 'base-1' as never,
          pinnedBaselineDigest: SHA256_A,
          rationale: 'Reusing existing baseline'
        }
      })
    );

    const jsonbRoundTripped = reorderKeysLikePostgresJsonb(originalSpec) as typeof originalSpec;

    const recomputedAfterJsonb = computeBehavioralSpecContentDigest({
      specId: jsonbRoundTripped.specId,
      productId: jsonbRoundTripped.productId,
      initiativeId: jsonbRoundTripped.initiativeId,
      candidateId: jsonbRoundTripped.candidateId,
      revisionNumber: jsonbRoundTripped.revisionNumber,
      planningMode: jsonbRoundTripped.planningMode,
      targetContext: jsonbRoundTripped.targetContext,
      sections: jsonbRoundTripped.sections,
      uiContext: jsonbRoundTripped.uiContext,
      assumptions: jsonbRoundTripped.assumptions,
      baselineResolution: jsonbRoundTripped.baselineResolution,
      specInputDigest: jsonbRoundTripped.specInputDigest
    });
    expect(recomputedAfterJsonb).toBe(originalSpec.specContentDigest);

    // Also verify approveEpicBehavioralSpecRevision preserves a pre-existing legacy digest verbatim
    const legacyDigest = '6507bada7738b593d599fb33c2bf34558cf6609227a230a5dc711ba1052d9656';
    const legacyRevision = {
      ...jsonbRoundTripped,
      specContentDigest: legacyDigest
    };
    const approved = approveEpicBehavioralSpecRevision({
      revision: legacyRevision,
      actor: { id: 'actor-1', name: 'Founder', actorType: 'human' },
      rationale: 'Approved after jsonb round-trip',
      baselineResolution: legacyRevision.baselineResolution,
      exactBaselineId: 'base-1',
      exactBaselineDigest: SHA256_A,
      approvedAt: NOW
    });

    expect(approved.status).toBe('APPROVED');
    expect(approved.authorityClassification).toBe('founder-approved-specification');
    expect(approved.specContentDigest).toBe(legacyDigest);
    expect(approved.specInputDigest).toBe(originalSpec.specInputDigest);
    expect(approved.approvalRecord?.exactSpecContentDigest).toBe(legacyDigest);
  });
});
