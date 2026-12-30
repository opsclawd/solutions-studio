import { describe, it, expect } from 'vitest';
import {
  createStory,
  createStoryId,
  createRequirementsBaselineId,
  createRequirementRevisionId,
  computeStoryNormativeHash,
  validateStoryRichSpecification,
  validateStoryDependencies,
  buildStoryDependencyGraph,
  StoryInvariantViolationError,
  type StoryRichSpecification,
  type ArchitecturePolicyRevision,
  type ArchitecturePolicyException,
  type EpicVisualIntentContractRevision
} from '../../src/index.js';

describe('StoryAcceptanceCriteriaValidator & Normative Story Hash', () => {
  const baselineId = createRequirementsBaselineId('BASE-144');
  const req1 = createRequirementRevisionId('REQ-144-01-R1');

  function makeValidRichSpec(
    overrides: Partial<StoryRichSpecification> = {}
  ): StoryRichSpecification {
    return {
      objective: 'Allow authenticated founders to submit and validate product scope rules.',
      inScope: ['Scope validation endpoint and domain rule enforcement'],
      outOfScope: ['Cross-repository batch publishing'],
      businessRules: [
        {
          ruleId: 'BR-1',
          normativeText: 'Only accepted requirement revisions can be bound to normative story AC.',
          sourceRefIds: [req1],
          authorityKind: 'requirement-revision'
        }
      ],
      nfrs: [
        {
          nfrId: 'NFR-1',
          category: 'reliability',
          normativeText: 'Validation must execute deterministically without network calls.',
          measurableTarget: '0 external network calls during validation',
          sourceRefIds: [req1]
        }
      ],
      sharedContractInputsOutputs: [
        {
          contractKey: 'story-validation-contract',
          direction: 'produces',
          normativeSummary: 'Produces deterministic StoryReadinessReport for downstream handoff.'
        }
      ],
      behavioralAc: [
        {
          acId: 'AC-1',
          statement: 'Submitting valid scope payload returns HTTP 200 with persisted version.',
          verificationMethod: 'Integration assertion on HTTP response and repository state',
          requirementRevisionIds: [req1]
        }
      ],
      negativeCases: [
        {
          caseId: 'NEG-1',
          category: 'authorization',
          trigger: 'Unauthenticated caller invokes mutation endpoint',
          expectedOutcome: 'Endpoint rejects request with HTTP 401 and mutates no state',
          requirementRevisionIds: [req1]
        }
      ],
      prerequisiteLinks: [],
      ...overrides
    };
  }

  function makeRichStory(richSpecification: StoryRichSpecification, id = 'STORY-144-01') {
    return createStory({
      id: createStoryId(id),
      baselineId,
      title: 'Founder Scope Validation',
      narrative: {
        role: 'Founder',
        feature: 'submit and validate product scope rules',
        benefit: 'planning outputs remain deterministic and auditable'
      },
      requirementRevisionIds: [req1],
      scenarios: [
        {
          id: 'SC-1',
          title: 'Valid scope submission succeeds',
          requirementRevisionIds: [req1],
          steps: [
            { keyword: 'Given', text: 'an authenticated founder with accepted requirements' },
            { keyword: 'When', text: 'the founder submits valid scope rules' },
            { keyword: 'Then', text: 'the system persists version 1 and returns HTTP 200' }
          ]
        }
      ],
      acceptanceCriteria: [
        'Submitting valid scope payload returns HTTP 200 with persisted version.'
      ],
      gherkinText:
        '# @requirements REQ-144-01-R1\nFeature: Founder Scope Validation\n  Scenario: Valid scope submission succeeds\n    Given an authenticated founder with accepted requirements\n    When the founder submits valid scope rules\n    Then the system persists version 1 and returns HTTP 200',
      richSpecification
    });
  }

  it('computes deterministic normativeContentHash invariant to volatile fields and sensitive to normative edits', () => {
    const storyV1 = makeRichStory(makeValidRichSpec());
    const storyV2SameContent = createStory({
      id: storyV1.id,
      baselineId: storyV1.baselineId,
      title: storyV1.title,
      narrative: storyV1.narrative,
      requirementRevisionIds: storyV1.requirementRevisionIds,
      scenarios: storyV1.scenarios,
      acceptanceCriteria: storyV1.acceptanceCriteria,
      gherkinText: storyV1.gherkinText,
      richSpecification: storyV1.richSpecification,
      version: 99,
      createdAt: '2026-12-23T00:00:00.000Z' as typeof storyV1.createdAt
    });

    expect(storyV1.normativeContentHash).toBeDefined();
    expect(computeStoryNormativeHash(storyV1)).toBe(computeStoryNormativeHash(storyV2SameContent));

    const editedStory = makeRichStory(
      makeValidRichSpec({
        objective: 'Updated measurable objective for founder scope validation.'
      })
    );
    expect(computeStoryNormativeHash(editedStory)).not.toBe(storyV1.normativeContentHash);
  });

  it('enforces prerequisiteLinks <-> dependencies set-equality in createStory()', () => {
    const spec = makeValidRichSpec({
      prerequisiteLinks: [
        {
          storyId: createStoryId('STORY-144-00'),
          dependencyKind: 'domain-foundation',
          rationale: 'Produces base ProductScope entity consumed by validation'
        }
      ]
    });

    const derived = makeRichStory(spec);
    expect(derived.dependencies).toEqual([createStoryId('STORY-144-00')]);

    expect(() =>
      createStory({
        id: derived.id,
        baselineId,
        title: derived.title,
        narrative: derived.narrative,
        requirementRevisionIds: derived.requirementRevisionIds,
        scenarios: derived.scenarios,
        acceptanceCriteria: derived.acceptanceCriteria,
        gherkinText: derived.gherkinText,
        dependencies: [createStoryId('STORY-OTHER')],
        richSpecification: spec
      })
    ).toThrow(StoryInvariantViolationError);
  });

  it('rejects placeholder AC, bare reference IDs without normative text, and planning leakage', () => {
    const badSpec = makeValidRichSpec({
      objective: 'Implement feature #114 in 4 hours',
      behavioralAc: [
        {
          acId: 'AC-1',
          statement: 'works as expected',
          verificationMethod: 'Check apps/orchestrator/src/server.ts',
          requirementRevisionIds: [req1]
        }
      ],
      businessRules: [
        {
          ruleId: 'BR-1',
          normativeText: 'REQ-144-01-R1',
          sourceRefIds: [req1],
          authorityKind: 'requirement-revision'
        }
      ]
    });

    const result = validateStoryRichSpecification(makeRichStory(badSpec));
    expect(result.isValid).toBe(false);
    const codes = new Set(result.issues.map((i) => i.code));
    expect(codes.has('FORBIDDEN_PLANNING_ARTIFACT')).toBe(true);
    expect(codes.has('PLACEHOLDER_ACCEPTANCE_CRITERIA')).toBe(true);
    expect(codes.has('BARE_REFERENCE_WITHOUT_NORMATIVE_TEXT')).toBe(true);

    // Product business durations (snooze windows, SLAs, retention) must NOT trigger estimate leakage
    const businessDurationSpec = makeValidRichSpec({
      businessRules: [
        {
          ruleId: 'BR-DUR-1',
          normativeText:
            'Snoozed tasks automatically resurface after 3 days and sync staleness alerts fire after 24 hours.',
          sourceRefIds: [req1],
          authorityKind: 'requirement-revision'
        }
      ],
      behavioralAc: [
        {
          acId: 'AC-DUR-1',
          statement:
            'Handled tasks are retained in the ledger for 30 days and scheduled sync runs every 6 hours.',
          verificationMethod: 'Integration test advancing clock by 24 hours and 30 days',
          requirementRevisionIds: [req1]
        }
      ]
    });
    const durationResult = validateStoryRichSpecification(makeRichStory(businessDurationSpec));
    expect(durationResult.isValid).toBe(true);
  });

  it('rejects pixel-identity visual checks while allowing meaningful Playwright screenshot inspection', () => {
    const pixelBadSpec = makeValidRichSpec({
      visualAc: {
        visualIntentContractRevisionId: 'VIC-REV-1',
        visualIntentContractDigest: 'a'.repeat(64),
        designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
        screenTargets: [
          {
            screenId: 'SCR-1',
            route: '/epic',
            viewports: ['mobile-375x812', 'desktop-1440x900'],
            states: ['default', 'error'],
            assetRefs: [
              {
                locator: 'design/scr-1.png',
                assetRelativePath: 'design/scr-1.png',
                contentHash: 'b'.repeat(64)
              }
            ]
          }
        ],
        componentAndTokenReuse: ['Reuse DesignSystemButton and spacing tokens'],
        responsiveExpectations: ['No horizontal overflow on 375px mobile viewport'],
        interactionExpectations: ['Submit button disables while request is in flight'],
        accessibilityExpectations: ['All form inputs have accessible labels and focus rings'],
        visualVerificationChecks: [
          {
            checkId: 'VIS-1',
            kind: 'stable-visual-regression',
            target: '/epic',
            expectation: 'Must be a pixel-perfect 0px diff match against reference PNG',
            meaningfulRationale: 'Exact pixel match check'
          }
        ]
      }
    });

    const badRes = validateStoryRichSpecification(makeRichStory(pixelBadSpec));
    expect(badRes.isValid).toBe(false);
    expect(badRes.issues.some((i) => i.code === 'ARBITRARY_PIXEL_IDENTITY_CHECK')).toBe(true);

    const goodSpec = makeValidRichSpec({
      visualAc: {
        ...pixelBadSpec.visualAc!,
        visualVerificationChecks: [
          {
            checkId: 'VIS-1',
            kind: 'playwright-screenshot-inspection',
            target: '/epic',
            expectation:
              'Playwright screenshot inspection confirms layout hierarchy and state visibility',
            meaningfulRationale: 'Verifies responsive layout and error state visibility'
          }
        ]
      }
    });
    const goodRes = validateStoryRichSpecification(makeRichStory(goodSpec));
    expect(goodRes.isValid).toBe(true);
  });

  it('rejects non-executable dependencies (parent trackers & operator seed tasks) and produces permutation-invariant executionOrder', () => {
    const s1 = makeRichStory(makeValidRichSpec(), 'STORY-A');
    const s2 = makeRichStory(
      makeValidRichSpec({
        prerequisiteLinks: [
          {
            storyId: createStoryId('STORY-A'),
            dependencyKind: 'contract-producer',
            rationale: 'Consumes scope validation contract from STORY-A'
          }
        ]
      }),
      'STORY-B'
    );
    const s3 = makeRichStory(
      makeValidRichSpec({
        prerequisiteLinks: [
          {
            storyId: createStoryId('STORY-B'),
            dependencyKind: 'integration-prerequisite',
            rationale: 'Integrates validated scope flow from STORY-B'
          }
        ]
      }),
      'STORY-C'
    );

    const g1 = buildStoryDependencyGraph({ baselineId, stories: [s3, s1, s2], strict: true });
    const g2 = buildStoryDependencyGraph({ baselineId, stories: [s1, s2, s3], strict: true });
    expect(g1.isAcyclic).toBe(true);
    expect(g1.executionOrder).toEqual(['STORY-A', 'STORY-B', 'STORY-C']);
    expect(g1.executionOrder).toEqual(g2.executionOrder);

    const badStory = createStory({
      ...s1,
      dependencies: [createStoryId('SEED-01')],
      richSpecification: undefined
    });
    const depValidation = validateStoryDependencies([badStory], {
      excludedOperatorSeedTaskIds: ['SEED-01']
    });
    expect(depValidation.isValid).toBe(false);
    expect(depValidation.nonExecutableNodeIds).toContain('SEED-01');
  });

  it('enforces architecture AC policy/exceptions/verification/operator-task separation and lightweight proportionality', () => {
    const cleanArchPolicy = {
      id: 'APOL-1',
      profileKind: 'clean-architecture',
      contentDigest: 'c'.repeat(64)
    } as unknown as ArchitecturePolicyRevision;

    const lightweightPolicy = {
      id: 'APOL-LIGHT',
      profileKind: 'lightweight-layered',
      contentDigest: 'd'.repeat(64)
    } as unknown as ArchitecturePolicyRevision;

    const approvedException = {
      id: 'EXC-01',
      status: 'APPROVED'
    } as unknown as ArchitecturePolicyException;

    // Lightweight policy does not force architectureAc
    const lightResult = validateStoryRichSpecification(makeRichStory(makeValidRichSpec()), {
      architecturePolicy: lightweightPolicy
    });
    expect(lightResult.isValid).toBe(true);

    // Clean-architecture policy rejects generic checklist, missing exception ref, and operator task
    const badArchSpec = makeValidRichSpec({
      architectureAc: {
        policyRevisionId: 'APOL-1',
        policyDigest: 'c'.repeat(64),
        layerScope: ['domain', 'application'],
        requiredInvariantIds: ['INV-1'],
        allowedInteractionContractKeys: ['story-validation-contract'],
        adrKeys: ['ADR-01'],
        appliedExceptionRefs: [],
        normativeRules: [
          {
            ruleKey: 'ARCH-1',
            normativeText: 'follow clean architecture',
            verificationMechanism: 'boundary check'
          }
        ],
        verificationCommandsOrTests: [],
        seededGateEvidenceNote: 'Seeded boundary gate passes',
        storyAdditionalWork: ['SEED-01']
      }
    });

    const badArchResult = validateStoryRichSpecification(makeRichStory(badArchSpec), {
      architecturePolicy: cleanArchPolicy,
      activePolicyExceptions: [approvedException],
      excludedOperatorSeedTaskIds: ['SEED-01']
    });
    expect(badArchResult.isValid).toBe(false);
    const archCodes = new Set(badArchResult.issues.map((i) => i.code));
    expect(archCodes.has('GENERIC_ARCHITECTURE_CHECKLIST')).toBe(true);
    expect(archCodes.has('MISSING_ARCHITECTURE_POLICY_REF')).toBe(true);
    expect(archCodes.has('MISSING_ARCHITECTURE_VERIFICATION')).toBe(true);
    expect(archCodes.has('OPERATOR_TASK_AS_EXECUTABLE_WORK')).toBe(true);

    // Valid architectureAc conserving approved exception passes
    const goodArchSpec = makeValidRichSpec({
      architectureAc: {
        policyRevisionId: 'APOL-1',
        policyDigest: 'c'.repeat(64),
        layerScope: ['domain', 'application'],
        requiredInvariantIds: ['INV-1'],
        allowedInteractionContractKeys: ['story-validation-contract'],
        adrKeys: ['ADR-01'],
        appliedExceptionRefs: [{ exceptionId: 'EXC-01', exceptionDigest: 'e'.repeat(64) }],
        normativeRules: [
          {
            ruleKey: 'ARCH-1',
            normativeText:
              'Domain entities must not import infrastructure adapters or HTTP frameworks.',
            verificationMechanism: 'dependency-cruiser boundary check'
          }
        ],
        verificationCommandsOrTests: [
          {
            kind: 'boundary-check',
            target: 'pnpm boundaries',
            description: 'Verifies domain-to-infrastructure dependency direction'
          }
        ],
        seededGateEvidenceNote: 'Pre-existing dependency-cruiser gate is already green',
        storyAdditionalWork: ['Add domain validator unit tests for normative AC rules']
      }
    });
    const goodArchResult = validateStoryRichSpecification(makeRichStory(goodArchSpec), {
      architecturePolicy: cleanArchPolicy,
      activePolicyExceptions: [approvedException],
      excludedOperatorSeedTaskIds: ['SEED-01']
    });
    expect(goodArchResult.isValid).toBe(true);
  });

  it('enforces pinned productDesignSystem/initiativeDesignPackage/screenRevisionRef for UI stories and omits visualAc for non-UI stories', () => {
    const pinnedContract = {
      id: 'VIC-REV-1',
      pinnedInputs: {
        productDesignSystem: { revisionId: 'PDS-1', digest: '1'.repeat(64) },
        initiativeDesignPackage: { revisionId: 'IDP-1', digest: '2'.repeat(64) }
      }
    } as unknown as EpicVisualIntentContractRevision;

    // Non-UI story passes without visualAc even when visualIntentContract exists
    const nonUiResult = validateStoryRichSpecification(makeRichStory(makeValidRichSpec()), {
      isUiStory: false,
      visualIntentContract: pinnedContract
    });
    expect(nonUiResult.isValid).toBe(true);

    // UI story missing pinned design system/package/screenRevisionRef fails
    const incompleteUiSpec = makeValidRichSpec({
      visualAc: {
        visualIntentContractRevisionId: 'VIC-REV-1',
        visualIntentContractDigest: 'a'.repeat(64),
        designAuthorityDisclaimer: 'visual-intent-only-not-business-authority',
        screenTargets: [
          {
            screenId: 'SCR-1',
            route: '/epic',
            viewports: ['desktop-1440x900'],
            states: ['default'],
            assetRefs: []
          }
        ],
        componentAndTokenReuse: ['Reuse DesignSystemButton'],
        responsiveExpectations: ['No horizontal overflow on 375px mobile viewport'],
        interactionExpectations: ['Submit button disables while request is pending'],
        accessibilityExpectations: ['All inputs expose accessible labels'],
        visualVerificationChecks: [
          {
            checkId: 'VIS-1',
            kind: 'playwright-screenshot-inspection',
            target: '/epic',
            expectation: 'Playwright screenshot inspection confirms layout hierarchy',
            meaningfulRationale: 'Verifies layout and error banner visibility'
          }
        ]
      }
    });
    const incompleteUiResult = validateStoryRichSpecification(makeRichStory(incompleteUiSpec), {
      isUiStory: true,
      visualIntentContract: pinnedContract
    });
    expect(incompleteUiResult.isValid).toBe(false);
    expect(incompleteUiResult.issues.some((i) => i.code === 'MISSING_VISUAL_CONTRACT_REF')).toBe(
      true
    );

    // Complete UI story with pinned revisions and screenRevisionRef passes
    const completeUiSpec = makeValidRichSpec({
      visualAc: {
        ...incompleteUiSpec.visualAc!,
        productDesignSystemRevisionId: 'PDS-1',
        productDesignSystemDigest: '1'.repeat(64),
        initiativeDesignPackageRevisionId: 'IDP-1',
        initiativeDesignPackageDigest: '2'.repeat(64),
        screenTargets: [
          {
            screenId: 'SCR-1',
            screenRevisionRef: 'SCR-1@rev-1',
            route: '/epic',
            viewports: ['mobile-375x812', 'desktop-1440x900'],
            states: ['default', 'error'],
            assetRefs: [
              {
                locator: 'design/scr-1.png',
                assetRelativePath: 'design/scr-1.png',
                contentHash: 'b'.repeat(64)
              }
            ]
          }
        ]
      }
    });
    const completeUiResult = validateStoryRichSpecification(makeRichStory(completeUiSpec), {
      isUiStory: true,
      visualIntentContract: pinnedContract
    });
    expect(completeUiResult.isValid).toBe(true);
  });

  it('allows explicit not-applicable negative case with substantive rationale and rejects empty negativeCases', () => {
    const notApplicableRes = validateStoryRichSpecification(
      makeRichStory(
        makeValidRichSpec({
          negativeCases: [
            {
              caseId: 'NEG-NA',
              category: 'not-applicable',
              trigger: 'Pure deterministic value-object helper',
              expectedOutcome:
                'No authentication or external I/O surface exists on this pure helper.',
              requirementRevisionIds: [req1]
            }
          ]
        })
      )
    );
    expect(notApplicableRes.isValid).toBe(true);

    const missingNegRes = validateStoryRichSpecification(
      makeRichStory(makeValidRichSpec({ negativeCases: [] }))
    );
    expect(missingNegRes.isValid).toBe(false);
    expect(missingNegRes.issues.some((i) => i.code === 'MISSING_NEGATIVE_OR_FAILURE_CASE')).toBe(
      true
    );
  });
});
