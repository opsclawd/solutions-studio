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
  readonly metadata?: Readonly<Record<string, unknown>>;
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
  checkHealth?(): Promise<BacklogHealthReport>;
}
