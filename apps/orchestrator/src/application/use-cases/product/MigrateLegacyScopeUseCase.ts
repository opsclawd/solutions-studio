import {
  createActorId,
  createInitiativeId,
  createProductId,
  CrossScopeOwnershipError,
  LEGACY_INITIATIVE_SCOPE,
  LegacyScopeAssignmentError,
  now,
  validateLegacyScopeMigration,
  validatePlanningScope,
  type ActorId,
  type InitiativeId,
  type Instant,
  type LegacyScopeMigrationPlan,
  type PlanningScope,
  type ProductId
} from '@solutions-studio/domain';
import type {
  IRequirementsRepository,
  LegacyMigrationCounts
} from '../../ports/persistence/IRequirementsRepository.js';
import { UnknownInitiativeError, UnknownProductError } from './ProductErrors.js';

export interface MigrateLegacyScopeInput {
  readonly sourceScope?: PlanningScope;
  readonly targetProductId: ProductId | string;
  readonly targetInitiativeId?: InitiativeId | string;
  readonly preservedEntityIds?: readonly string[];
  readonly migrateAll?: boolean;
  readonly migratedBy: ActorId | string;
  readonly migratedAt?: Instant;
  readonly rationale: string;
}

export interface MigrateLegacyScopeResult {
  readonly plan: LegacyScopeMigrationPlan;
  readonly migratedCounts: LegacyMigrationCounts;
}

export class MigrateLegacyScopeUseCase {
  constructor(private readonly repository: IRequirementsRepository) {}

  async execute(input: MigrateLegacyScopeInput): Promise<MigrateLegacyScopeResult> {
    const sourceScope = input.sourceScope
      ? validatePlanningScope(input.sourceScope)
      : LEGACY_INITIATIVE_SCOPE;

    const targetProductId = createProductId(input.targetProductId);
    const targetProduct = await this.repository.getProduct(targetProductId);
    if (!targetProduct) {
      throw new UnknownProductError(targetProductId);
    }

    let targetInitiative;
    if (input.targetInitiativeId !== undefined) {
      const targetInitiativeId = createInitiativeId(input.targetInitiativeId);
      const initiative = await this.repository.getInitiative(targetInitiativeId);
      if (!initiative) {
        throw new UnknownInitiativeError(targetInitiativeId, targetProductId);
      }
      if (initiative.productId !== targetProductId) {
        throw new CrossScopeOwnershipError(
          `Initiative '${targetInitiativeId}' belongs to product '${initiative.productId}', not '${targetProductId}'`
        );
      }
      targetInitiative = {
        id: initiative.id,
        productId: initiative.productId,
        lifecycleState: initiative.lifecycleState,
        isLegacy: initiative.isLegacy
      };
    }

    let preservedEntityIds: readonly string[];
    if (input.migrateAll === true) {
      preservedEntityIds = await this.repository.listLegacyEntityIds(sourceScope);
      if (preservedEntityIds.length === 0) {
        throw new LegacyScopeAssignmentError(
          `No legacy records found in sourceScope '${sourceScope.kind}:${sourceScope.productId}' to migrate`
        );
      }
    } else {
      preservedEntityIds = input.preservedEntityIds ?? [];
    }

    const plan = validateLegacyScopeMigration({
      sourceScope,
      targetProduct: {
        id: targetProduct.id,
        lifecycleState: targetProduct.lifecycleState,
        isLegacy: targetProduct.isLegacy
      },
      ...(targetInitiative ? { targetInitiative } : {}),
      preservedEntityIds,
      migratedBy: createActorId(input.migratedBy),
      migratedAt: input.migratedAt ?? now(),
      rationale: input.rationale
    });

    const migratedCounts = await this.repository.migrateLegacyRecordsToScope(plan);
    return { plan, migratedCounts };
  }
}
