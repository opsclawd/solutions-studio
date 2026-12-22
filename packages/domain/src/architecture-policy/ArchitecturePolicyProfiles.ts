import type { RegisteredRepositoryId, RepositorySnapshotId } from '../product/ids.js';
import type { RepositoryContextSnapshot } from '../product/RepositoryContextSnapshot.js';
import type {
  ArchitectureNormativeRule,
  ArchitectureObservedEvidenceCitation,
  ArchitectureObservedEvidenceRef,
  ArchitecturePolicyProfileKind,
  ArchitecturePolicySpecification
} from './ArchitecturePolicy.js';
export {
  ARCHITECTURAL_LAYERINGS,
  DEPLOYMENT_TOPOLOGIES,
  DOMAIN_MODELING_INTENSITIES,
  type ArchitecturalLayering,
  type ArchitectureComposableDecisions,
  type ArchitectureStackConstraints,
  type DeploymentTopology,
  type DomainModelingIntensity
} from './ArchitecturePolicy.js';

export interface ArchitecturePolicyProfileTemplate {
  readonly profileKind: ArchitecturePolicyProfileKind;
  readonly name: string;
  readonly summary: string;
  readonly recommendedFor: string;
  readonly authorityClassification: 'suggested-template-proposal';
  readonly defaultSpecification: ArchitecturePolicySpecification;
  readonly defaultRationale: string;
}

function buildCleanArchPragmaticDddModularMonolithTemplate(): ArchitecturePolicyProfileTemplate {
  const normativeRules: readonly ArchitectureNormativeRule[] = Object.freeze([
    Object.freeze({
      key: 'dep.inward-only',
      category: 'dependency-direction',
      statement:
        'Dependencies must point inward: adapters and infrastructure depend on application ports and domain, never the reverse.',
      rationale:
        'Preserves testability and isolates business invariants from delivery and persistence mechanisms.',
      materiality: 'material'
    }),
    Object.freeze({
      key: 'module.boundary-via-contracts',
      category: 'cross-module-interaction',
      statement:
        'Cross-module interactions inside the modular monolith must go through explicit module ports, application services, or domain events rather than reaching into another module private tables or internals.',
      rationale:
        'Prevents big-ball-of-mud coupling while retaining single-process transactional simplicity.',
      materiality: 'material'
    }),
    Object.freeze({
      key: 'domain.purity',
      category: 'domain-purity',
      statement:
        'Core domain modules must remain free of framework, HTTP, ORM, and network I/O dependencies.',
      rationale:
        'Keeps domain invariants deterministic and verifiable without infrastructure harnesses.',
      materiality: 'material'
    }),
    Object.freeze({
      key: 'composition.explicit-root',
      category: 'composition-root',
      statement:
        'Concrete adapter wiring and dependency injection must occur in a dedicated composition root outside domain and application layers.',
      rationale: 'Ensures single-source wiring and clean test substitution.',
      materiality: 'material'
    }),
    Object.freeze({
      key: 'validation.unit-and-boundary',
      category: 'testing-validation',
      statement:
        'Every material domain invariant requires unit tests and automated architectural boundary checks.',
      rationale: 'Prevents silent architectural erosion over iterative deliveries.',
      materiality: 'material'
    })
  ]);

  return Object.freeze({
    profileKind: 'clean-architecture-pragmatic-ddd-modular-monolith',
    name: 'Clean Architecture + Pragmatic DDD + Modular Monolith',
    summary:
      'Recommended combined starting proposal for substantial greenfield business applications: explicit module boundaries in a modular monolith, inward dependency direction, and pragmatic domain modeling.',
    recommendedFor: 'Substantial greenfield business applications with evolving domain rules.',
    authorityClassification: 'suggested-template-proposal',
    defaultRationale:
      'Balances strong domain boundaries and modular evolution without premature distributed-systems overhead.',
    defaultSpecification: Object.freeze({
      applicability: Object.freeze({
        targetModes: Object.freeze(['greenfield'] as const),
        scopeSummary:
          'Greenfield business applications requiring modular boundaries and explicit domain invariants.'
      }),
      decisions: Object.freeze({
        deploymentTopology: 'modular-monolith',
        architecturalLayering: 'clean-architecture',
        domainModelingIntensity: 'pragmatic-ddd'
      }),
      normativeRules,
      dependencyDirection: Object.freeze({
        summary: 'Inward dependency rule toward pure domain core.',
        allowedDirections: Object.freeze([
          'presentation/http -> application -> domain',
          'infrastructure -> application/ports -> domain'
        ]),
        forbiddenDirections: Object.freeze([
          'domain -> application',
          'domain -> infrastructure',
          'domain -> presentation/http',
          'application -> concrete-infrastructure'
        ])
      }),
      allowedCrossModuleInteractions: Object.freeze({
        summary: 'Explicit module facades and contracts within a modular monolith.',
        allowedPatterns: Object.freeze([
          'Explicit module facade or application port calls',
          'Immutable DTOs or domain events across module boundaries'
        ]),
        forbiddenPatterns: Object.freeze([
          'Direct cross-module database table joins or writes',
          'Importing internal domain/persistence modules of another bounded context'
        ])
      }),
      domainPurity: Object.freeze({
        summary: 'Pure domain entities, value objects, and policies.',
        pureModules: Object.freeze(['domain']),
        prohibitedDependenciesInDomain: Object.freeze([
          'ORM/SQL clients',
          'HTTP servers/clients',
          'Filesystem or process environment'
        ])
      }),
      compositionRoot: Object.freeze({
        summary: 'Single composition root wires adapters to application ports.',
        assemblyRules: Object.freeze([
          'Instantiate repositories and external clients only in composition root',
          'Pass port interfaces into use cases'
        ])
      }),
      testAndValidationObligations: Object.freeze({
        summary: 'Unit tests for domain invariants plus boundary verification.',
        requiredChecks: Object.freeze([
          'Domain unit tests for invariants and state transitions',
          'Adapter contract and HTTP integration tests',
          'Architectural boundary check'
        ]),
        boundaryVerificationRequired: true
      }),
      explicitNonGoals: Object.freeze([
        'No speculative microservices or distributed event bus before operational need',
        'No ceremony-heavy tactical DDD patterns where simple invariants suffice'
      ])
    })
  });
}

function buildLightweightLayeredTemplate(): ArchitecturePolicyProfileTemplate {
  const normativeRules: readonly ArchitectureNormativeRule[] = Object.freeze([
    Object.freeze({
      key: 'dep.layered-flow',
      category: 'dependency-direction',
      statement:
        'Keep a clear three-layer flow: transport/UI -> service/business logic -> data access.',
      rationale: 'Avoids mixing HTTP handlers directly with raw persistence queries.',
      materiality: 'material'
    }),
    Object.freeze({
      key: 'domain.lightweight-invariants',
      category: 'domain-purity',
      statement:
        'Enforce input validation and core state invariants in explicit service or model helpers without heavyweight aggregate ceremony.',
      rationale: 'Keeps simple utilities and CRUD services easy to maintain and test.',
      materiality: 'advisory'
    }),
    Object.freeze({
      key: 'validation.smoke-and-contract',
      category: 'testing-validation',
      statement:
        'Verify API contract schemas, persistence round-trips, and key edge cases with focused tests.',
      rationale: 'Provides confidence without over-engineering.',
      materiality: 'material'
    })
  ]);

  return Object.freeze({
    profileKind: 'lightweight-layered',
    name: 'Lightweight Layered Architecture',
    summary:
      'Streamlined single-service layered architecture with lightweight invariants for simple utilities, internal tools, and CRUD applications.',
    recommendedFor: 'Simple utilities, CRUD services, and straightforward internal tools.',
    authorityClassification: 'suggested-template-proposal',
    defaultRationale:
      'Minimizes structural ceremony while preserving clean separation between transport, business logic, and persistence.',
    defaultSpecification: Object.freeze({
      applicability: Object.freeze({
        targetModes: Object.freeze(['greenfield'] as const),
        scopeSummary: 'Simple greenfield utilities, CRUD services, or small focused apps.'
      }),
      decisions: Object.freeze({
        deploymentTopology: 'single-service',
        architecturalLayering: 'lightweight-layered',
        domainModelingIntensity: 'lightweight-invariants'
      }),
      normativeRules,
      dependencyDirection: Object.freeze({
        summary: 'Top-down layered dependency flow.',
        allowedDirections: Object.freeze(['routes/ui -> services -> repositories']),
        forbiddenDirections: Object.freeze([
          'repositories -> routes/ui',
          'routes/ui -> raw-database-driver (bypassing services)'
        ])
      }),
      allowedCrossModuleInteractions: Object.freeze({
        summary: 'Direct service-layer calls through typed interfaces.',
        allowedPatterns: Object.freeze(['Typed service helper calls']),
        forbiddenPatterns: Object.freeze(['Circular service dependencies'])
      }),
      domainPurity: Object.freeze({
        summary: 'Keep validation and core state rules isolated from transport formatting.',
        pureModules: Object.freeze(['validators', 'invariants']),
        prohibitedDependenciesInDomain: Object.freeze(['HTTP request/response objects'])
      }),
      compositionRoot: Object.freeze({
        summary: 'Wire services and repositories at application startup.',
        assemblyRules: Object.freeze(['Construct database clients and services in startup module'])
      }),
      testAndValidationObligations: Object.freeze({
        summary: 'Contract and service-level tests.',
        requiredChecks: Object.freeze([
          'Unit tests for invariant helpers',
          'API/persistence integration tests'
        ]),
        boundaryVerificationRequired: false
      }),
      explicitNonGoals: Object.freeze([
        'No speculative ports/adapters or DDD aggregates for simple CRUD operations',
        'No multi-service decomposition'
      ])
    })
  });
}

function buildPreserveExistingTemplate(): ArchitecturePolicyProfileTemplate {
  const normativeRules: readonly ArchitectureNormativeRule[] = Object.freeze([
    Object.freeze({
      key: 'brownfield.preserve-observed',
      category: 'dependency-direction',
      statement:
        'Preserve observed repository module structure, layering, and conventions unless an explicit founder-approved revision or scoped exception authorizes a material change.',
      rationale:
        'Prevents unintended rewrites or silent architectural drift in existing codebases.',
      materiality: 'material'
    }),
    Object.freeze({
      key: 'brownfield.local-consistency',
      category: 'cross-module-interaction',
      statement:
        'New changes must follow existing module boundaries and integration patterns observed in the target repository.',
      rationale: 'Maintains coherence across existing and newly added capabilities.',
      materiality: 'material'
    }),
    Object.freeze({
      key: 'brownfield.regression-validation',
      category: 'testing-validation',
      statement:
        'Changes must satisfy existing repository test suites and add targeted tests matching observed conventions.',
      rationale: 'Protects existing behavior while evolving the system.',
      materiality: 'material'
    })
  ]);

  return Object.freeze({
    profileKind: 'preserve-existing',
    name: 'Preserve Existing Repository Architecture',
    summary:
      'Brownfield starting proposal that anchors to observed repository conventions and prohibits silent migrations.',
    recommendedFor: 'Existing repositories where continuity and incremental evolution are desired.',
    authorityClassification: 'suggested-template-proposal',
    defaultRationale:
      'Grounds planning in verified repository evidence without forcing a blanket migration.',
    defaultSpecification: Object.freeze({
      applicability: Object.freeze({
        targetModes: Object.freeze(['brownfield'] as const),
        scopeSummary: 'Existing repositories preserving observed conventions.'
      }),
      decisions: Object.freeze({
        deploymentTopology: 'preserve-observed',
        architecturalLayering: 'preserve-observed',
        domainModelingIntensity: 'preserve-observed'
      }),
      normativeRules,
      dependencyDirection: Object.freeze({
        summary: 'Follow observed repository dependency boundaries.',
        allowedDirections: Object.freeze(['Follow observed module dependency structure']),
        forbiddenDirections: Object.freeze([
          'Unapproved architectural rewrites or blanket layer migrations'
        ])
      }),
      allowedCrossModuleInteractions: Object.freeze({
        summary: 'Use established cross-module integration mechanisms.',
        allowedPatterns: Object.freeze(['Observed internal interfaces and contracts']),
        forbiddenPatterns: Object.freeze(['Bypassing established module boundaries'])
      }),
      domainPurity: Object.freeze({
        summary: 'Respect observed separation between business logic and I/O.',
        pureModules: Object.freeze([]),
        prohibitedDependenciesInDomain: Object.freeze([])
      }),
      compositionRoot: Object.freeze({
        summary: 'Use existing application entrypoint and wiring conventions.',
        assemblyRules: Object.freeze(['Preserve existing startup and DI wiring'])
      }),
      testAndValidationObligations: Object.freeze({
        summary: 'Maintain and extend existing test suites.',
        requiredChecks: Object.freeze([
          'Existing repository test suite',
          'Targeted tests for new/modified behavior'
        ]),
        boundaryVerificationRequired: false
      }),
      explicitNonGoals: Object.freeze([
        'No blanket architecture migration or unapproved refactoring',
        'Untrusted repository docs never self-approve normative changes'
      ])
    })
  });
}

function buildCustomTemplate(): ArchitecturePolicyProfileTemplate {
  const normativeRules: readonly ArchitectureNormativeRule[] = Object.freeze([
    Object.freeze({
      key: 'custom.explicit-rationale',
      category: 'custom',
      statement:
        'All custom architectural rules and composable decisions must document explicit rationale and verification expectations.',
      rationale: 'Ensures custom architecture choices remain auditable and reproducible.',
      materiality: 'material'
    })
  ]);

  return Object.freeze({
    profileKind: 'custom',
    name: 'Custom Architecture Policy',
    summary:
      'Explicitly authored composable architecture decisions and normative rules with founder rationale.',
    recommendedFor: 'Products with bespoke topology, layering, or domain-modeling requirements.',
    authorityClassification: 'suggested-template-proposal',
    defaultRationale: 'Explicitly tailored architecture policy authored for product constraints.',
    defaultSpecification: Object.freeze({
      applicability: Object.freeze({
        targetModes: Object.freeze(['greenfield', 'brownfield'] as const),
        scopeSummary: 'Custom applicability defined by founder.'
      }),
      decisions: Object.freeze({
        deploymentTopology: 'custom',
        architecturalLayering: 'custom',
        domainModelingIntensity: 'custom'
      }),
      normativeRules,
      dependencyDirection: Object.freeze({
        summary: 'Custom dependency direction rules.',
        allowedDirections: Object.freeze([]),
        forbiddenDirections: Object.freeze([])
      }),
      allowedCrossModuleInteractions: Object.freeze({
        summary: 'Custom cross-module interaction rules.',
        allowedPatterns: Object.freeze([]),
        forbiddenPatterns: Object.freeze([])
      }),
      domainPurity: Object.freeze({
        summary: 'Custom domain purity boundaries.',
        pureModules: Object.freeze([]),
        prohibitedDependenciesInDomain: Object.freeze([])
      }),
      compositionRoot: Object.freeze({
        summary: 'Custom composition root rules.',
        assemblyRules: Object.freeze([])
      }),
      testAndValidationObligations: Object.freeze({
        summary: 'Custom test and validation obligations.',
        requiredChecks: Object.freeze(['Automated tests covering custom normative rules']),
        boundaryVerificationRequired: false
      }),
      explicitNonGoals: Object.freeze([])
    })
  });
}

const PROFILE_TEMPLATES: readonly ArchitecturePolicyProfileTemplate[] = Object.freeze([
  buildCleanArchPragmaticDddModularMonolithTemplate(),
  buildLightweightLayeredTemplate(),
  buildPreserveExistingTemplate(),
  buildCustomTemplate()
]);

export function listArchitecturePolicyProfileTemplates(): readonly ArchitecturePolicyProfileTemplate[] {
  return PROFILE_TEMPLATES;
}

export function getArchitecturePolicyProfileTemplate(
  profileKind: ArchitecturePolicyProfileKind
): ArchitecturePolicyProfileTemplate {
  const found = PROFILE_TEMPLATES.find((template) => template.profileKind === profileKind);
  if (!found) {
    throw new Error(`Unknown architecture policy profile kind: '${profileKind}'`);
  }
  return found;
}

export interface PreserveExistingPolicyProposal {
  readonly profileKind: 'preserve-existing';
  readonly authorityClassification: 'suggested-template-proposal';
  readonly specification: ArchitecturePolicySpecification;
  readonly observedEvidence: ArchitectureObservedEvidenceRef;
  readonly rationale: string;
}

export function buildPreserveExistingPolicyProposalFromSnapshot(
  snapshot: RepositoryContextSnapshot,
  options?: {
    readonly repositoryId?: RegisteredRepositoryId;
    readonly snapshotId?: RepositorySnapshotId;
  }
): PreserveExistingPolicyProposal {
  const base = buildPreserveExistingTemplate();
  const citations: ArchitectureObservedEvidenceCitation[] = [];

  for (const file of snapshot.manifest.collectedFiles.slice(0, 8)) {
    citations.push(
      Object.freeze({
        path: file.path,
        contentHash: file.contentHash,
        locator: `sha256:${file.contentHash.slice(0, 12)}`,
        fileCategory: file.category
      })
    );
  }

  if (citations.length === 0) {
    for (const entry of snapshot.capabilityMap.entries) {
      for (const citation of entry.citations) {
        if (citation.kind === 'file' && citations.length < 8) {
          citations.push(
            Object.freeze({
              path: citation.path,
              contentHash: citation.contentHash,
              locator: citation.locator,
              fileCategory: citation.fileCategory
            })
          );
        }
      }
    }
  }

  const observedSummaryParts = [
    `Repository ${snapshot.repositorySlug} (${snapshot.branch}@${snapshot.commitSha.slice(0, 8)})`,
    `collectedFiles=${snapshot.manifest.collectedFiles.length}`,
    `capabilities=${snapshot.capabilityMap.entries.length}`,
    `designEvidence=${snapshot.designEvidence.status}`
  ];

  const observedEvidence: ArchitectureObservedEvidenceRef = Object.freeze({
    authorityClassification: 'observed-repository-convention',
    repositoryId: options?.repositoryId ?? snapshot.repositoryId,
    repositorySnapshotId: options?.snapshotId ?? snapshot.id,
    commitSha: snapshot.commitSha,
    manifestDigest: snapshot.manifestDigest,
    observedConventionsSummary: observedSummaryParts.join('; '),
    citations: Object.freeze(citations)
  });

  const specification: ArchitecturePolicySpecification = Object.freeze({
    ...base.defaultSpecification,
    applicability: Object.freeze({
      targetModes: Object.freeze(['brownfield'] as const),
      scopeSummary: `Grounded preserve-existing policy for repository ${snapshot.repositorySlug}.`,
      appliesToRepositoryIds: Object.freeze([snapshot.repositoryId])
    })
  });

  return Object.freeze({
    profileKind: 'preserve-existing',
    authorityClassification: 'suggested-template-proposal',
    specification,
    observedEvidence,
    rationale:
      `Grounded in verified repository snapshot '${snapshot.id}' at commit ${snapshot.commitSha.slice(0, 8)}. ` +
      'Requires explicit founder approval before becoming active normative authority.'
  });
}
