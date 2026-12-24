import type {
  Story,
  StoryId,
  RequirementsBaseline,
  RequirementRevision,
  PolicyConstraintRevision,
  EngineeringDecision,
  BacklogExportMapping,
  BacklogExportHistoryEntry,
  SdlcGitHubIssueContext
} from '@solutions-studio/domain';

export interface BacklogExportPrerequisiteRef {
  readonly storyId: StoryId;
  readonly externalWorkItemId?: string;
  readonly externalContainer?: string;
  readonly isHumanGateOrTracker?: boolean;
  readonly title?: string;
}

export interface BacklogExportPayload {
  readonly story: Story;
  readonly baseline: RequirementsBaseline;
  readonly requirements: readonly RequirementRevision[];
  readonly policyConstraints: readonly PolicyConstraintRevision[];
  readonly engineeringDecisions: readonly EngineeringDecision[];
  readonly contentHash: string;
  readonly targetContainer: string;
  readonly prerequisites: readonly BacklogExportPrerequisiteRef[];
  readonly exportVersion?: number;
  readonly history?: readonly BacklogExportHistoryEntry[];
  readonly sdlcContext?: SdlcGitHubIssueContext;
}

export interface ExportWorkItemParams {
  readonly targetContainer: string;
  readonly payload: BacklogExportPayload;
  readonly credentials?: {
    readonly token?: string;
  };
}

export interface ExportWorkItemResult {
  readonly externalWorkItemId: string;
  readonly externalUrl?: string;
  readonly title?: string;
  readonly body?: string;
  readonly remoteContentSha256?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface RemoteWorkItemSnapshot {
  readonly externalWorkItemId: string;
  readonly externalUrl?: string;
  readonly state: 'open' | 'closed';
  readonly title: string;
  readonly body: string;
  readonly remoteContentSha256: string;
  readonly parsedProvenance?: Readonly<Record<string, unknown>>;
}

export interface TargetPermissionCheckResult {
  readonly permitted: boolean;
  readonly reason?: string;
  readonly blockerCode?:
    'EXPORT_CREDENTIALS_UNCONFIGURED' | 'REAL_MUTATION_FORBIDDEN' | 'TARGET_PERMISSION_DENIED';
  readonly repositorySlug: string;
  readonly permissions?: Readonly<Record<string, boolean>>;
}

export interface BacklogHealthReport {
  readonly status: 'healthy' | 'unhealthy' | 'degraded' | 'unconfigured';
  readonly provider?: string;
  readonly reachable?: boolean;
  readonly latencyMs?: number;
  readonly writeEnabled?: boolean;
  readonly credentials?: {
    readonly readConfigured: boolean;
    readonly exportConfigured: boolean;
    readonly separated: boolean;
  };
  readonly targetRepo?: string;
  readonly verifiedEndpoint?: string;
  readonly error?: string;
}

export interface IBacklogExportGateway {
  readonly providerId: string;
  createWorkItem(params: ExportWorkItemParams): Promise<ExportWorkItemResult>;
  updateWorkItem(
    params: ExportWorkItemParams & { readonly existingMapping: BacklogExportMapping }
  ): Promise<ExportWorkItemResult>;
  findWorkItem?(params: ExportWorkItemParams): Promise<ExportWorkItemResult | undefined>;
  getWorkItem?(params: {
    readonly targetContainer: string;
    readonly externalWorkItemId: string;
    readonly credentials?: { readonly token?: string };
  }): Promise<RemoteWorkItemSnapshot | undefined>;
  findWorkItemByMarker?(params: {
    readonly targetContainer: string;
    readonly exportMarker: string;
    readonly storyId?: string;
    readonly baselineId?: string;
    readonly credentials?: { readonly token?: string };
  }): Promise<RemoteWorkItemSnapshot | undefined>;
  verifyTargetPermissions?(params: {
    readonly targetContainer: string;
    readonly credentials?: { readonly token?: string };
  }): Promise<TargetPermissionCheckResult>;
  checkHealth?(): Promise<BacklogHealthReport>;
}
