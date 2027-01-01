import { describe, expect, it } from 'vitest';
import {
  createActorId,
  createApprovedSourceDisclosureExcerpt,
  createInstant,
  createRequirementRevisionId,
  createRequirementsBaselineId,
  createReviewerId,
  createStory,
  createStoryId,
  parseSdlcGitHubIssueMarkdown,
  renderSdlcGitHubIssue,
  renderSdlcGitHubIssueSet,
  SDLC_ISSUE_RENDERER_VERSION,
  SdlcIssueRenderBlockedError,
  validateParsedSdlcIssue,
  type RequirementRevision,
  type SdlcGitHubIssueRenderInput
} from '../../../src/index.js';

const NOW = createInstant('2026-12-23T12:00:00.000Z');
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const COMMIT_SHA = '1234567890abcdef1234567890abcdef12345678';
const BASELINE_ID = createRequirementsBaselineId('BASE-148');
const REQ_1 = createRequirementRevisionId('REQ-148-R1');

function makeRequirement(
  statement = 'Users must authenticate with verified TOTP MFA.'
): RequirementRevision {
  return {
    id: REQ_1,
    requirementId: 'REQ-148' as RequirementRevision['requirementId'],
    revision: 1,
    origin: 'founder-elicited',
    statement,
    rationale: 'Prevent credential stuffing.',
    reviewState: 'ACCEPTED',
    sourceReferences: [],
    createdAt: NOW,
    createdBy: createActorId('actor-founder')
  } as unknown as RequirementRevision;
}

function makeBaseInput(
  overrides: Partial<SdlcGitHubIssueRenderInput> = {}
): SdlcGitHubIssueRenderInput {
  const story = createStory({
    id: createStoryId('STORY-148-01'),
    baselineId: BASELINE_ID,
    title: 'Implement MFA Domain Verification',
    narrative: {
      role: 'security engineer',
      feature: 'deterministic TOTP verification in domain layer',
      benefit: 'prevent unauthorized session creation'
    },
    requirementRevisionIds: [REQ_1],
    scenarios: [
      {
        title: 'Valid TOTP verification',
        requirementRevisionIds: [REQ_1],
        steps: [
          { keyword: 'Given', text: 'a user with an enrolled TOTP secret' },
          { keyword: 'When', text: 'the user submits a valid 6-digit code' },
          { keyword: 'Then', text: 'verification succeeds' }
        ]
      }
    ],
    acceptanceCriteria: ['TOTP verification must be pure and deterministic'],
    gherkinText:
      'Feature: TOTP Verification\nScenario: Valid TOTP\nGiven enrolled secret\nWhen valid code\nThen succeeds',
    richSpecification: {
      objective: 'Implement pure domain TOTP verification with replay protection.',
      inScope: ['Pure TOTP token validation', 'Replay window tracking contract'],
      outOfScope: ['SMS fallback'],
      businessRules: [
        {
          ruleId: 'BR-001',
          normativeText: 'Reject reused TOTP codes within the 30-second window.',
          sourceRefIds: [REQ_1],
          authorityKind: 'requirement-revision'
        }
      ],
      nfrs: [
        {
          nfrId: 'NFR-001',
          category: 'latency',
          normativeText: 'Verification completes in under 5ms.',
          measurableTarget: '< 5ms p99',
          sourceRefIds: [REQ_1]
        }
      ],
      sharedContractInputsOutputs: [
        {
          contractKey: 'totp-verification-port',
          direction: 'produces',
          normativeSummary: 'Pure interface ITotpVerifier returning verified boolean.'
        }
      ],
      behavioralAc: [
        {
          acId: 'AC-001',
          statement: 'Valid 6-digit TOTP code returns verified=true.',
          verificationMethod: 'Unit test in domain package',
          requirementRevisionIds: [REQ_1]
        }
      ],
      negativeCases: [
        {
          caseId: 'NEG-001',
          category: 'validation',
          trigger: 'Reused TOTP code submitted within same window',
          expectedOutcome: 'Throws ReplayTokenError and rejects authentication',
          requirementRevisionIds: [REQ_1]
        }
      ],
      prerequisiteLinks: [],
      architectureAc: {
        policyRevisionId: 'pol-rev-1',
        policyDigest: DIGEST_A,
        architectureFoundationRevisionId: 'af-rev-1',
        architectureFoundationContentDigest: DIGEST_B,
        boundedContextKey: 'identity-access',
        layerScope: ['domain', 'application'],
        requiredInvariantIds: ['INV-TOTP-01'],
        allowedInteractionContractKeys: ['totp-verification-port'],
        adrKeys: ['ADR-001'],
        appliedExceptionRefs: [],
        normativeRules: [
          {
            ruleKey: 'domain-zero-external-deps',
            normativeText: 'Domain modules must have zero external npm or Node built-in imports.',
            verificationMechanism: 'pnpm boundaries'
          }
        ],
        verificationCommandsOrTests: [
          {
            kind: 'boundary-check',
            target: 'pnpm boundaries',
            description: 'Verify Clean Architecture layer boundaries'
          }
        ],
        storyAdditionalWork: []
      }
    }
  });

  return {
    targetContainer: 'opsclawd/solutions-studio',
    story,
    baseline: {
      id: BASELINE_ID,
      requirementRevisions: [REQ_1],
      policyConstraintRevisions: [],
      createdAt: NOW,
      createdBy: createReviewerId('LEAD')
    },
    requirements: [makeRequirement()],
    policyConstraints: [],
    engineeringDecisions: [],
    prerequisites: [],
    storyContentHash: DIGEST_A,
    sdlcContext: {
      targetMode: 'registered-execution',
      targetCommitSha: COMMIT_SHA,
      productId: 'prod-1',
      initiativeId: 'init-1',
      candidateId: 'cand-1',
      candidateVersion: 1,
      candidateDigest: DIGEST_A,
      baselineDigest: DIGEST_B,
      handoffPackageDigest: DIGEST_A,
      trackingIssueNumber: 115,
      excludedOperatorSeedTaskIds: ['SEED-001'],
      architectureContext: {
        policyId: 'pol-1',
        policyRevisionId: 'pol-rev-1',
        policyRevisionNumber: 1,
        policyProfileKind: 'clean-architecture-pragmatic-ddd',
        policyDigest: DIGEST_A,
        effectivePolicyDigest: DIGEST_A,
        architectureFoundationRevisionId: 'af-rev-1',
        architectureFoundationContentDigest: DIGEST_B,
        modelingProfile: 'pragmatic-ddd',
        domainModelingStyle: 'tactical-ddd',
        dependencyDirectionSummary: 'Infrastructure -> Application -> Domain',
        allowedDirections: ['application -> domain', 'infrastructure -> application'],
        forbiddenDirections: ['domain -> infrastructure'],
        domainPuritySummary: 'Zero external deps in domain',
        testObligationsSummary: 'Unit + boundary checks required',
        boundaryVerificationRequired: true,
        requiredChecks: ['pnpm boundaries'],
        relevantAdrs: [
          {
            adrKey: 'ADR-001',
            title: 'Pure Domain TOTP',
            decision: 'Keep TOTP verification pure in packages/domain.',
            consequences: 'Clock injection required from application layer.'
          }
        ]
      }
    },
    ...overrides
  };
}

describe('SDLC-compatible GitHub Issue Rendering (#148)', () => {
  it('renders greenfield Clean Architecture + DDD golden fixture and parses cleanly with SDLC dependency parser', () => {
    const base = makeBaseInput();
    const result = renderSdlcGitHubIssue({
      ...base,
      prerequisites: [
        {
          storyId: 'STORY-FOUNDATION-00',
          externalWorkItemId: '101',
          externalContainer: 'opsclawd/solutions-studio',
          title: 'Seed Clean Architecture Skeleton'
        }
      ]
    });

    expect(result.rendererVersion).toBe(SDLC_ISSUE_RENDERER_VERSION);
    expect(result.isRenderableForExport).toBe(true);
    expect(result.hasVisualCriteria).toBe(false);
    expect(result.mappedDependencyIssueNumbers).toEqual([101]);

    const parsed = parseSdlcGitHubIssueMarkdown(result.body);
    const validation = validateParsedSdlcIssue(parsed, {
      requireVisualSection: false,
      forbiddenIssueNumbers: [115]
    });
    expect(validation.isValid).toBe(true);
    expect(parsed.dependsOnIssueNumbers).toEqual([101]);
    expect(parsed.sections.has('visual design & ui criteria')).toBe(false);
    expect(result.body).toContain('**Bounded Context Ownership**: `identity-access`');
    expect(result.body).toContain('**ADR-001 — Pure Domain TOTP**');
    expect(result.body).toContain('Tracking issue #115 (not an execution dependency).');
  });

  it('renders brownfield preserve-existing and lightweight-layered without forced DDD', () => {
    const base = makeBaseInput();
    const brownfield = renderSdlcGitHubIssue({
      ...base,
      sdlcContext: {
        ...base.sdlcContext,
        architectureContext: {
          ...base.sdlcContext.architectureContext,
          policyProfileKind: 'preserve-existing',
          brownfieldPreservationRules: ['Preserve existing Fastify route conventions']
        }
      }
    });
    expect(brownfield.body).toContain('Preserve existing Fastify route conventions');
    expect(brownfield.body).not.toContain('Bounded Context Ownership');
    expect(brownfield.body).not.toContain('Modeling Profile');

    const lightweight = renderSdlcGitHubIssue({
      ...base,
      sdlcContext: {
        ...base.sdlcContext,
        architectureContext: {
          ...base.sdlcContext.architectureContext,
          policyProfileKind: 'lightweight-layered'
        }
      }
    });
    expect(lightweight.body).not.toContain('Bounded Context Ownership');
    expect(lightweight.body).not.toContain('Modeling Profile');
  });

  it('renders UI story with verified immutable external visual artifacts and reference-only HTML/CSS rule', () => {
    const base = makeBaseInput();
    const assetHash = 'c'.repeat(64);
    const uiStory = createStory({
      ...base.story,
      id: createStoryId('STORY-UI-01'),
      title: 'Render MFA Enrollment Screen',
      richSpecification: {
        ...base.story.richSpecification!,
        visualAc: {
          visualIntentContractRevisionId: 'vic-rev-1',
          visualIntentContractDigest: DIGEST_A,
          productDesignSystemRevisionId: 'pds-rev-1',
          productDesignSystemDigest: DIGEST_B,
          designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
          screenTargets: [
            {
              screenId: 'mfa-enroll',
              route: '/settings/mfa',
              viewports: ['1440x900', '390x844'],
              states: ['default', 'error'],
              assetRefs: [
                {
                  locator: 'design/mfa-enroll.png',
                  assetRelativePath: 'screenshots/mfa-enroll.png',
                  contentHash: assetHash
                }
              ]
            }
          ],
          componentAndTokenReuse: ['Reuse existing PrimaryButton and slate-900 tokens'],
          responsiveExpectations: ['Stack form controls vertically below 640px'],
          interactionExpectations: ['Disable submit button while verifying'],
          accessibilityExpectations: ['Associate error banner via aria-describedby'],
          visualVerificationChecks: [
            {
              checkId: 'VIS-01',
              kind: 'a11y-assertion',
              target: 'form[data-testid="mfa-enroll"]',
              expectation: 'Zero critical axe violations',
              meaningfulRationale: 'Ensure accessible MFA enrollment'
            }
          ]
        }
      }
    });

    const rendered = renderSdlcGitHubIssue({
      ...base,
      story: uiStory,
      sdlcContext: {
        ...base.sdlcContext,
        visualContext: {
          visualIntentContractRevisionId: 'vic-rev-1',
          visualIntentContractDigest: DIGEST_A,
          productDesignSystemRevisionId: 'pds-rev-1',
          productDesignSystemDigest: DIGEST_B,
          externalDesignVerifications: [
            {
              assetRelativePath: 'screenshots/mfa-enroll.png',
              designArtifactId: 'da-1',
              designRevisionId: 'dar-1',
              expectedContentHash: assetHash,
              status: 'verified',
              target: {
                kind: 'git-commit-path',
                provider: 'github',
                repositorySlug: 'opsclawd/solutions-studio',
                commitSha: COMMIT_SHA,
                path: 'design/screenshots/mfa-enroll.png'
              },
              message: 'Verified'
            }
          ]
        }
      }
    });

    expect(rendered.hasVisualCriteria).toBe(true);
    expect(rendered.body).toContain('## Visual Design & UI Criteria');
    expect(rendered.body).toContain(
      `github://opsclawd/solutions-studio@${COMMIT_SHA}/design/screenshots/mfa-enroll.png`
    );
    expect(rendered.body).toContain('reference-only');
    expect(rendered.body).toContain('never independent business authority');
    expect(rendered.privacyPreview.verifiedExternalDesignRefs).toEqual([
      `github://opsclawd/solutions-studio@${COMMIT_SHA}/design/screenshots/mfa-enroll.png`
    ]);

    const parsed = parseSdlcGitHubIssueMarkdown(rendered.body);
    expect(validateParsedSdlcIssue(parsed, { requireVisualSection: true }).isValid).toBe(true);
  });

  it('fails closed on missing visual locator, unmapped prereq, cross-repo dep, human gate, and unseeded greenfield', () => {
    const base = makeBaseInput();

    // Missing visual locator
    const uiStory = createStory({
      ...base.story,
      richSpecification: {
        ...base.story.richSpecification!,
        visualAc: {
          visualIntentContractRevisionId: 'vic-rev-1',
          visualIntentContractDigest: DIGEST_A,
          designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
          screenTargets: [
            {
              screenId: 's1',
              route: '/s1',
              viewports: ['1440x900'],
              states: ['default'],
              assetRefs: [
                {
                  locator: 'data:image/png;base64,AAAA',
                  assetRelativePath: 's1.png',
                  contentHash: 'd'.repeat(64)
                }
              ]
            }
          ],
          componentAndTokenReuse: ['Reuse Button'],
          responsiveExpectations: ['Responsive'],
          interactionExpectations: ['Interactive'],
          accessibilityExpectations: ['Accessible'],
          visualVerificationChecks: [
            {
              checkId: 'VIS-1',
              kind: 'a11y-assertion',
              target: 'main',
              expectation: 'Pass a11y',
              meaningfulRationale: 'A11y'
            }
          ]
        }
      }
    });
    expect(() => renderSdlcGitHubIssue({ ...base, story: uiStory })).toThrow(
      SdlcIssueRenderBlockedError
    );

    // Unmapped prerequisite
    expect(() =>
      renderSdlcGitHubIssue({
        ...base,
        prerequisites: [{ storyId: 'STORY-00' }]
      })
    ).toThrow(SdlcIssueRenderBlockedError);

    // Cross-repo dependency
    expect(() =>
      renderSdlcGitHubIssue({
        ...base,
        prerequisites: [
          {
            storyId: 'STORY-00',
            externalWorkItemId: '42',
            externalContainer: 'other-org/other-repo'
          }
        ]
      })
    ).toThrow(SdlcIssueRenderBlockedError);

    // Human-only / operator seed task in prerequisites
    expect(() =>
      renderSdlcGitHubIssue({
        ...base,
        prerequisites: [{ storyId: 'SEED-001', externalWorkItemId: '50' }]
      })
    ).toThrow(SdlcIssueRenderBlockedError);

    // Tracker issue in prerequisites
    expect(() =>
      renderSdlcGitHubIssue({
        ...base,
        prerequisites: [{ storyId: 'EPIC-TRACKER', externalWorkItemId: '115' }]
      })
    ).toThrow(SdlcIssueRenderBlockedError);

    // Unseeded greenfield
    expect(() =>
      renderSdlcGitHubIssue({
        ...base,
        sdlcContext: { ...base.sdlcContext, targetMode: 'greenfield-planning-only' }
      })
    ).toThrow(SdlcIssueRenderBlockedError);

    // Placeholder behavioralAc and businessRules in richSpecification
    expect(() =>
      renderSdlcGitHubIssue({
        ...base,
        story: createStory({
          ...base.story,
          richSpecification: {
            ...base.story.richSpecification!,
            behavioralAc: [
              {
                acId: 'AC-1',
                statement: 'TBD',
                verificationMethod: 'unit test',
                requirementRevisionIds: base.story.requirementRevisionIds
              }
            ]
          }
        })
      })
    ).toThrow(SdlcIssueRenderBlockedError);

    expect(() =>
      renderSdlcGitHubIssue({
        ...base,
        story: createStory({
          ...base.story,
          richSpecification: {
            ...base.story.richSpecification!,
            businessRules: [
              {
                ruleId: 'BR-1',
                authorityKind: 'requirement-revision',
                normativeText: 'TODO',
                sourceRefIds: ['REQ-1']
              }
            ]
          }
        })
      })
    ).toThrow(SdlcIssueRenderBlockedError);
  });

  it('renders interaction and accessibility expectations even when responsiveExpectations is empty', () => {
    const base = makeBaseInput();
    const assetHash = 'd'.repeat(64);
    const uiStory = createStory({
      ...base.story,
      richSpecification: {
        ...base.story.richSpecification!,
        visualAc: {
          visualIntentContractRevisionId: 'vic-rev-1',
          visualIntentContractDigest: DIGEST_A,
          designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
          screenTargets: [
            {
              screenId: 'S1',
              route: '/s1',
              viewports: ['1440x900'],
              states: ['default'],
              assetRefs: [
                {
                  locator: 'design/s1.png',
                  assetRelativePath: 'screenshots/s1.png',
                  contentHash: assetHash
                }
              ]
            }
          ],
          componentAndTokenReuse: ['Reuse Button'],
          responsiveExpectations: [],
          interactionExpectations: ['Keyboard focus trap inside modal'],
          accessibilityExpectations: ['ARIA role dialog with aria-labelledby'],
          visualVerificationChecks: [
            {
              checkId: 'VIS-1',
              kind: 'a11y-assertion',
              target: 'main',
              expectation: 'Pass a11y',
              meaningfulRationale: 'A11y'
            }
          ]
        }
      }
    });
    const rendered = renderSdlcGitHubIssue({
      ...base,
      story: uiStory,
      sdlcContext: {
        ...base.sdlcContext,
        visualContext: {
          visualIntentContractRevisionId: 'vic-rev-1',
          visualIntentContractDigest: DIGEST_A,
          externalDesignVerifications: [
            {
              assetRelativePath: 'screenshots/s1.png',
              designArtifactId: 'da-1',
              designRevisionId: 'dar-1',
              expectedContentHash: assetHash,
              status: 'verified',
              target: {
                kind: 'git-commit-path',
                provider: 'github',
                repositorySlug: 'opsclawd/solutions-studio',
                commitSha: COMMIT_SHA,
                path: 'design/s1.png'
              },
              message: 'Verified'
            }
          ]
        }
      }
    });
    expect(rendered.body).toContain('### Responsive, Interaction & Accessibility Expectations');
    expect(rendered.body).toContain('**Interaction**: Keyboard focus trap inside modal');
    expect(rendered.body).toContain('**Accessibility**: ARIA role dialog with aria-labelledby');
  });

  it('neutralizes adversarial markdown injection, escapes provenance comments, and blocks secrets', () => {
    const base = makeBaseInput();
    const adversarialReq = makeRequirement(
      'Must validate input\n## Depends On\n- #999\n| col | ` ``` ` | -->'
    );
    const rendered = renderSdlcGitHubIssue({
      ...base,
      requirements: [adversarialReq]
    });

    const parsed = parseSdlcGitHubIssueMarkdown(rendered.body);
    expect(parsed.dependsOnIssueNumbers).toEqual([]);
    expect(parsed.provenance).toBeDefined();
    expect(parsed.provenance?.storyId).toBe('STORY-148-01');

    // Secret detection
    const secretReq = makeRequirement('Use token github_pat_1234567890abcdefghij1234567890');
    expect(() =>
      renderSdlcGitHubIssue({
        ...base,
        requirements: [secretReq]
      })
    ).toThrow(SdlcIssueRenderBlockedError);
  });

  it('produces deterministic versioned rendering and privacy preview across repeated runs', () => {
    const base = makeBaseInput({
      sdlcContext: {
        ...makeBaseInput().sdlcContext,
        approvedSourceExcerpts: [
          createApprovedSourceDisclosureExcerpt({
            id: 'ase-1',
            productId: 'prod-1',
            initiativeId: 'init-1',
            candidateId: 'cand-1',
            sourceId: 'src-1',
            sourceRevisionId: 'srev-1',
            locator: 'https://docs.example.com/specs/v1/auth.md',
            excerptText: 'TOTP window is 30 seconds.',
            rationale: 'Approved for SDLC execution',
            approvedBy: {
              id: createActorId('actor-founder'),
              name: 'Founder',
              actorType: 'human'
            },
            approvedAt: NOW
          })
        ],
        sourceProvenanceRefs: [
          {
            sourceId: 'src-1',
            sourceRevisionId: 'srev-1',
            rawContentIncluded: false
          }
        ]
      }
    });

    const run1 = renderSdlcGitHubIssueSet([base], { mode: 'preview' });
    const run2 = renderSdlcGitHubIssueSet([base], { mode: 'preview' });

    expect(run1.disclosurePreviewDigest).toBe(run2.disclosurePreviewDigest);
    expect(run1.issues[0]!.body).toBe(run2.issues[0]!.body);
    expect(run1.issues[0]!.renderedContentHash).toBe(run2.issues[0]!.renderedContentHash);
    expect(run1.issues[0]!.privacyPreview.approvedSourceExcerptIds).toEqual(['ase-1']);
    expect(run1.issues[0]!.privacyPreview.excludedRawPrivateSourcesCount).toBe(1);
  });

  it('deduplicates repeated Verify clauses and 3x requirement prose, omits raw ASSUMED origin, and scopes Policy Checks by layerScope (#245)', () => {
    const sharedVerify =
      'Execute deterministic domain unit tests with zero external I/O and verify state invariants';
    const duplicatedStatement =
      'System must deterministically compute priority scores for all active work items using pure domain rules without side effects.';
    const req1Id = createRequirementRevisionId('REQ-DUP-1');
    const req2Id = createRequirementRevisionId('REQ-DUP-2');
    const req1 = {
      ...makeRequirement(duplicatedStatement),
      id: req1Id,
      origin: 'ASSUMED'
    } as unknown as RequirementRevision;
    const req2 = {
      ...makeRequirement(
        'System must sort tie-broken work items deterministically by stable item ID.'
      ),
      id: req2Id,
      origin: 'ASSUMED'
    } as unknown as RequirementRevision;

    const base = makeBaseInput();
    const story = createStory({
      ...base.story,
      narrative: {
        role: 'Engineering Team',
        feature: 'verify deterministic priority scoring',
        benefit: 'ensure reproducible ordering'
      },
      requirementRevisionIds: [req1.id, req2.id],
      scenarios: [
        {
          title: 'Deterministic priority scoring',
          requirementRevisionIds: [req1.id, req2.id],
          steps: [
            { keyword: 'Given', text: 'active work items' },
            { keyword: 'When', text: 'priority scores are computed' },
            { keyword: 'Then', text: 'tie-broken items are ordered deterministically' }
          ]
        }
      ],
      richSpecification: {
        ...base.story.richSpecification!,
        businessRules: [
          {
            ruleId: 'RULE-1',
            normativeText: duplicatedStatement,
            sourceRefIds: [req1.id],
            authorityKind: 'requirement-revision'
          },
          {
            ruleId: 'RULE-2',
            normativeText: req2.statement,
            sourceRefIds: [req2.id],
            authorityKind: 'requirement-revision'
          }
        ],
        behavioralAc: [
          {
            acId: 'AC-BEH-1',
            statement: duplicatedStatement,
            verificationMethod: sharedVerify,
            requirementRevisionIds: [req1.id]
          },
          {
            acId: 'AC-BEH-2',
            statement: req2.statement,
            verificationMethod: sharedVerify,
            requirementRevisionIds: [req2.id]
          }
        ],
        negativeCases: [
          {
            caseId: 'NEG-1',
            category: 'not-applicable',
            trigger: 'Pure-domain calculation',
            expectedOutcome:
              'No separate HTTP or auth failure path applies beyond deterministic pure-domain scoring invariants.',
            requirementRevisionIds: [req1.id]
          }
        ],
        architectureAc: {
          ...base.story.richSpecification!.architectureAc!,
          layerScope: ['domain']
        }
      }
    });

    const rendered = renderSdlcGitHubIssue({
      ...base,
      story,
      requirements: [req1, req2],
      sdlcContext: {
        ...base.sdlcContext,
        architectureContext: {
          ...base.sdlcContext.architectureContext!,
          requiredChecks: [
            'Domain unit tests without I/O',
            'Adapter contract and HTTP integration tests',
            'Playwright browser screenshot inspection'
          ]
        }
      }
    });

    // Grammar fix
    expect(rendered.body).toContain('**I want** to verify deterministic priority scoring');
    expect(rendered.body).toContain('**so that** I can ensure reproducible ordering.');

    // Raw ASSUMED origin removed
    expect(rendered.body).not.toContain('`ASSUMED`');
    expect(rendered.body).toContain('**RULE-1** (`REQ-DUP-1` rev 1, approved)');

    // 3x prose deduplication: duplicatedStatement appears only once in the body
    const occurrences = rendered.body.split(duplicatedStatement).length - 1;
    expect(occurrences).toBe(1);
    expect(rendered.body).toContain('AC-BEH-1');
    expect(rendered.body).toContain('AC-BEH-2');

    // Shared Verify deduplicated to Validation section
    expect(rendered.body).not.toContain(`(Verify: ${sharedVerify})`);
    expect(rendered.body).toContain(`- **Shared Acceptance Verification**: ${sharedVerify}`);

    // Policy Check scoped by layerScope: ['domain']
    expect(rendered.body).toContain('- **Policy Check**: Domain unit tests without I/O');
    expect(rendered.body).not.toContain('Adapter contract and HTTP integration tests');
    expect(rendered.body).not.toContain('Playwright browser screenshot inspection');

    // Clean not-applicable rendering
    expect(rendered.body).toContain('- **NEG-1** (`not-applicable`): No separate HTTP');
    expect(rendered.body).not.toContain('Trigger: Pure-domain calculation -> Expected:');

    // Parser validation still passes
    const parsed = parseSdlcGitHubIssueMarkdown(rendered.body);
    expect(validateParsedSdlcIssue(parsed).isValid).toBe(true);
  });

  it('renders layer-scoped Applicable Technology & Entrypoint Constraints in Architecture & Contracts', () => {
    const base = makeBaseInput();
    const stackConstraints = [
      {
        category: 'framework',
        selection: 'apps/web (Next.js App Router + Tailwind CSS)',
        constraintText: 'Implement web UI in apps/web using Next.js App Router and Tailwind CSS.',
        applicableLayers: ['presentation']
      },
      {
        category: 'storage',
        selection: 'PostgreSQL / Prisma',
        constraintText: 'Implement persistence using PostgreSQL and Prisma.',
        applicableLayers: ['infrastructure']
      }
    ];

    const presentationStory = createStory({
      ...base.story,
      richSpecification: {
        ...base.story.richSpecification!,
        architectureAc: {
          ...base.story.richSpecification!.architectureAc!,
          layerScope: ['presentation']
        }
      }
    });

    const renderedPresentation = renderSdlcGitHubIssue({
      ...base,
      story: presentationStory,
      sdlcContext: {
        ...base.sdlcContext,
        architectureContext: {
          ...base.sdlcContext.architectureContext!,
          stackConstraints
        }
      }
    });

    expect(renderedPresentation.body).toContain(
      '### Applicable Technology & Entrypoint Constraints'
    );
    expect(renderedPresentation.body).toContain('apps/web (Next.js App Router + Tailwind CSS)');
    expect(renderedPresentation.body).not.toContain('PostgreSQL / Prisma');

    const infraStory = createStory({
      ...base.story,
      richSpecification: {
        ...base.story.richSpecification!,
        architectureAc: {
          ...base.story.richSpecification!.architectureAc!,
          layerScope: ['infrastructure']
        }
      }
    });

    const renderedInfra = renderSdlcGitHubIssue({
      ...base,
      story: infraStory,
      sdlcContext: {
        ...base.sdlcContext,
        architectureContext: {
          ...base.sdlcContext.architectureContext!,
          stackConstraints
        }
      }
    });

    expect(renderedInfra.body).toContain('PostgreSQL / Prisma');
    expect(renderedInfra.body).not.toContain('apps/web (Next.js App Router + Tailwind CSS)');
  });
});
