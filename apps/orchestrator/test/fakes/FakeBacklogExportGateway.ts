import type {
  IBacklogExportGateway,
  ExportWorkItemParams,
  ExportWorkItemResult,
  RemoteWorkItemSnapshot,
  TargetPermissionCheckResult
} from '../../src/application/ports/backlog/IBacklogExportGateway.js';
import {
  buildStableExportMarker,
  computeRemoteIssueContentHash,
  escapeMarkdownHeadingText,
  renderSdlcGitHubIssue,
  type BacklogExportMapping
} from '@solutions-studio/domain';

function parseProvenance(body: string): Record<string, unknown> | undefined {
  const match =
    /<!--\s*solutions-studio-provenance:start\s*([\s\S]*?)\s*solutions-studio-provenance:end\s*-->/.exec(
      body
    );
  if (!match?.[1]) return undefined;
  try {
    const parsed = JSON.parse(match[1]);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

export class FakeBacklogExportGateway implements IBacklogExportGateway {
  public readonly providerId: string;
  public createCalls: ExportWorkItemParams[] = [];
  public updateCalls: (ExportWorkItemParams & { existingMapping: BacklogExportMapping })[] = [];
  public existingRemoteItems = new Map<string, ExportWorkItemResult>();

  private nextWorkItemId = 100;
  private queuedErrors: Error[] = [];
  private cannedResults = new Map<string, ExportWorkItemResult>();
  private remoteSnapshots = new Map<string, RemoteWorkItemSnapshot>();
  private remoteByMarker = new Map<string, string>();
  private targetPermissionOverride: TargetPermissionCheckResult | undefined;
  private getWorkItemError: Error | undefined;
  private commitThenFailMap = new Map<string, Error>();

  constructor(providerId = 'fake') {
    this.providerId = providerId;
  }

  queueError(error: Error): void {
    this.queuedErrors.push(error);
  }

  queueCommitThenFailCreate(storyId: string, error: Error): void {
    this.commitThenFailMap.set(storyId, error);
  }

  setResultForStory(storyId: string, result: ExportWorkItemResult): void {
    this.cannedResults.set(storyId, result);
  }

  setTargetPermissions(result: TargetPermissionCheckResult | undefined): void {
    this.targetPermissionOverride = result;
  }

  setGetWorkItemError(error: Error | undefined): void {
    this.getWorkItemError = error;
  }

  editRemoteIssue(
    externalWorkItemId: string,
    patch: { readonly title?: string; readonly body?: string; readonly state?: 'open' | 'closed' }
  ): void {
    const existing = this.remoteSnapshots.get(externalWorkItemId);
    if (!existing) {
      throw new Error(`No fake remote issue '${externalWorkItemId}' to edit`);
    }
    const title = patch.title ?? existing.title;
    const body = patch.body ?? existing.body;
    const state = patch.state ?? existing.state;
    this.remoteSnapshots.set(externalWorkItemId, {
      ...existing,
      title,
      body,
      state,
      remoteContentSha256: computeRemoteIssueContentHash(title, body),
      parsedProvenance: parseProvenance(body)
    });
  }

  deleteRemoteIssue(externalWorkItemId: string): void {
    this.remoteSnapshots.delete(externalWorkItemId);
  }

  seedRemoteIssue(snapshot: RemoteWorkItemSnapshot, exportMarker?: string): void {
    this.remoteSnapshots.set(snapshot.externalWorkItemId, snapshot);
    const marker =
      exportMarker ??
      (typeof snapshot.parsedProvenance?.exportMarker === 'string'
        ? snapshot.parsedProvenance.exportMarker
        : undefined);
    if (marker) {
      this.remoteByMarker.set(marker, snapshot.externalWorkItemId);
    }
  }

  private renderTitleAndBody(params: ExportWorkItemParams): {
    title: string;
    body: string;
    exportMarker?: string;
  } {
    const sdlc = params.payload.sdlcContext;
    if (sdlc) {
      const rendered = renderSdlcGitHubIssue(
        {
          targetContainer: params.targetContainer,
          story: params.payload.story,
          baseline: params.payload.baseline,
          requirements: params.payload.requirements,
          policyConstraints: params.payload.policyConstraints,
          engineeringDecisions: params.payload.engineeringDecisions,
          prerequisites: params.payload.prerequisites.map((p) => ({
            storyId: p.storyId,
            externalWorkItemId: p.externalWorkItemId,
            externalContainer: p.externalContainer,
            isHumanGateOrTracker: p.isHumanGateOrTracker,
            title: p.title
          })),
          storyContentHash: params.payload.contentHash,
          sdlcContext: sdlc
        },
        { mode: 'executable' }
      );
      const marker =
        sdlc.exportMarker ??
        (sdlc.productId && sdlc.initiativeId
          ? buildStableExportMarker({
              productId: sdlc.productId,
              initiativeId: sdlc.initiativeId,
              storyId: params.payload.story.id
            })
          : undefined);
      return {
        title: rendered.title,
        body: rendered.body,
        exportMarker: marker
      };
    }

    const title = `[${params.payload.story.id}] ${escapeMarkdownHeadingText(params.payload.story.title)}`;
    const body = `${params.payload.story.gherkinText}\n<!-- contentHash:${params.payload.contentHash} -->`;
    return { title, body };
  }

  async createWorkItem(params: ExportWorkItemParams): Promise<ExportWorkItemResult> {
    this.createCalls.push(params);

    if (this.queuedErrors.length > 0) {
      const error = this.queuedErrors.shift()!;
      throw error;
    }

    const { title, body, exportMarker } = this.renderTitleAndBody(params);

    if (this.commitThenFailMap.has(params.payload.story.id)) {
      const idNum = ++this.nextWorkItemId;
      const extId = String(idNum);
      const url = `https://fake-backlog.test/${params.targetContainer}/items/${idNum}`;
      const sha = computeRemoteIssueContentHash(title, body);
      this.seedRemoteIssue(
        {
          externalWorkItemId: extId,
          externalUrl: url,
          state: 'open',
          title,
          body,
          remoteContentSha256: sha,
          parsedProvenance: parseProvenance(body)
        },
        exportMarker
      );
      const err = this.commitThenFailMap.get(params.payload.story.id)!;
      this.commitThenFailMap.delete(params.payload.story.id);
      throw err;
    }

    if (this.cannedResults.has(params.payload.story.id)) {
      return this.cannedResults.get(params.payload.story.id)!;
    }

    const idNum = ++this.nextWorkItemId;
    const extId = String(idNum);
    const url = `https://fake-backlog.test/${params.targetContainer}/items/${idNum}`;
    const sha = computeRemoteIssueContentHash(title, body);
    this.seedRemoteIssue(
      {
        externalWorkItemId: extId,
        externalUrl: url,
        state: 'open',
        title,
        body,
        remoteContentSha256: sha,
        parsedProvenance: parseProvenance(body)
      },
      exportMarker
    );

    return {
      externalWorkItemId: extId,
      externalUrl: url,
      title,
      body,
      remoteContentSha256: sha,
      metadata: { issueNumber: idNum }
    };
  }

  async updateWorkItem(
    params: ExportWorkItemParams & { readonly existingMapping: BacklogExportMapping }
  ): Promise<ExportWorkItemResult> {
    this.updateCalls.push(params);

    if (this.queuedErrors.length > 0) {
      const error = this.queuedErrors.shift()!;
      throw error;
    }

    if (this.cannedResults.has(params.payload.story.id)) {
      return this.cannedResults.get(params.payload.story.id)!;
    }

    const { title, body, exportMarker } = this.renderTitleAndBody(params);
    const extId = params.existingMapping.externalWorkItemId;
    const url =
      params.existingMapping.externalUrl ??
      `https://fake-backlog.test/${params.targetContainer}/items/${extId}`;
    const sha = computeRemoteIssueContentHash(title, body);
    this.seedRemoteIssue(
      {
        externalWorkItemId: extId,
        externalUrl: url,
        state: 'open',
        title,
        body,
        remoteContentSha256: sha,
        parsedProvenance: parseProvenance(body)
      },
      exportMarker
    );

    return {
      externalWorkItemId: extId,
      externalUrl: url,
      title,
      body,
      remoteContentSha256: sha,
      metadata: { updated: true }
    };
  }

  async findWorkItem(params: ExportWorkItemParams): Promise<ExportWorkItemResult | undefined> {
    const sdlc = params.payload.sdlcContext;
    const marker =
      sdlc?.exportMarker ??
      (sdlc?.productId && sdlc?.initiativeId
        ? buildStableExportMarker({
            productId: sdlc.productId,
            initiativeId: sdlc.initiativeId,
            storyId: params.payload.story.id
          })
        : undefined);
    if (marker) {
      const found = await this.findWorkItemByMarker({
        targetContainer: params.targetContainer,
        exportMarker: marker,
        storyId: params.payload.story.id,
        baselineId: params.payload.baseline.id
      });
      if (found) {
        return {
          externalWorkItemId: found.externalWorkItemId,
          externalUrl: found.externalUrl,
          title: found.title,
          body: found.body,
          remoteContentSha256: found.remoteContentSha256,
          metadata: { issueNumber: Number(found.externalWorkItemId), state: found.state }
        };
      }
    }
    return this.existingRemoteItems.get(params.payload.story.id);
  }

  async getWorkItem(params: {
    readonly targetContainer: string;
    readonly externalWorkItemId: string;
  }): Promise<RemoteWorkItemSnapshot | undefined> {
    if (this.getWorkItemError) {
      throw this.getWorkItemError;
    }
    return this.remoteSnapshots.get(params.externalWorkItemId);
  }

  async findWorkItemByMarker(params: {
    readonly targetContainer: string;
    readonly exportMarker: string;
    readonly storyId?: string;
    readonly baselineId?: string;
  }): Promise<RemoteWorkItemSnapshot | undefined> {
    const id = this.remoteByMarker.get(params.exportMarker);
    if (id) {
      return this.remoteSnapshots.get(id);
    }
    for (const snapshot of this.remoteSnapshots.values()) {
      if (snapshot.parsedProvenance?.exportMarker === params.exportMarker) {
        return snapshot;
      }
    }
    return undefined;
  }

  async verifyTargetPermissions(params: {
    readonly targetContainer: string;
  }): Promise<TargetPermissionCheckResult> {
    if (this.targetPermissionOverride) {
      return this.targetPermissionOverride;
    }
    return {
      permitted: true,
      repositorySlug: params.targetContainer,
      permissions: { push: true, triage: true, maintain: true, admin: false }
    };
  }

  async checkHealth(): Promise<{
    status: 'healthy' | 'degraded' | 'unhealthy';
    provider: string;
    reachable: boolean;
  }> {
    return {
      status: 'healthy',
      provider: this.providerId,
      reachable: true
    };
  }

  reset(): void {
    this.createCalls = [];
    this.updateCalls = [];
    this.queuedErrors = [];
    this.cannedResults.clear();
    this.existingRemoteItems.clear();
    this.remoteSnapshots.clear();
    this.remoteByMarker.clear();
    this.targetPermissionOverride = undefined;
    this.getWorkItemError = undefined;
    this.commitThenFailMap.clear();
  }
}
