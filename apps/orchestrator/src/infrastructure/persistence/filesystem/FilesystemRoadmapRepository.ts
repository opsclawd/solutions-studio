import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  RoadmapRevisionImmutabilityError,
  type InitiativeId,
  type InitiativeSelectionRecord,
  type ProductId,
  type ProductRoadmap,
  type RoadmapApprovalAuditRecord,
  type RoadmapEpicId,
  type RoadmapGenerationRun,
  type RoadmapGenerationRunId,
  type RoadmapRevision,
  type RoadmapRevisionId
} from '@solutions-studio/domain';
import type { IRoadmapRepository } from '../../../application/ports/persistence/IRoadmapRepository.js';
import { RoadmapConcurrencyError } from '../../../application/use-cases/roadmap/RoadmapGenerationErrors.js';

async function readJsonIfExists<T>(filePath: string): Promise<T | undefined> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined;
    }
    throw err;
  }
}

async function writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${randomUUID()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmpPath, filePath);
}

export class FilesystemRoadmapRepository implements IRoadmapRepository {
  constructor(private readonly baseDir: string) {}

  private productDir(productId: ProductId): string {
    return path.join(this.baseDir, 'products', productId, 'roadmap');
  }

  private runPath(productId: ProductId, runId: RoadmapGenerationRunId): string {
    return path.join(this.productDir(productId), 'runs', `${runId}.json`);
  }

  private roadmapPath(productId: ProductId): string {
    return path.join(this.productDir(productId), 'roadmap.json');
  }

  private revisionPath(productId: ProductId, revisionId: RoadmapRevisionId): string {
    return path.join(this.productDir(productId), 'revisions', `${revisionId}.json`);
  }

  async saveGenerationRun(run: RoadmapGenerationRun): Promise<void> {
    await writeJsonAtomic(this.runPath(run.productId, run.id), run);
  }

  async updateGenerationRun(run: RoadmapGenerationRun): Promise<void> {
    await writeJsonAtomic(this.runPath(run.productId, run.id), run);
  }

  async getGenerationRun(
    productId: ProductId,
    runId: RoadmapGenerationRunId
  ): Promise<RoadmapGenerationRun | undefined> {
    return readJsonIfExists<RoadmapGenerationRun>(this.runPath(productId, runId));
  }

  async listGenerationRuns(productId: ProductId): Promise<readonly RoadmapGenerationRun[]> {
    const dir = path.join(this.productDir(productId), 'runs');
    let files: string[];
    try {
      files = await fs.readdir(dir);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }
    const runs: RoadmapGenerationRun[] = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const run = await readJsonIfExists<RoadmapGenerationRun>(path.join(dir, file));
      if (run && run.productId === productId) runs.push(run);
    }
    return runs.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
  }

  async findLatestSucceededGenerationRunByInputDigest(
    productId: ProductId,
    inputDigest: string
  ): Promise<RoadmapGenerationRun | undefined> {
    const runs = await this.listGenerationRuns(productId);
    return runs.find((r) => r.inputDigest === inputDigest && r.status === 'succeeded');
  }

  async saveProductRoadmapWithInitialRevision(
    roadmap: ProductRoadmap,
    initialRevision: RoadmapRevision
  ): Promise<void> {
    const revFile = this.revisionPath(roadmap.productId, initialRevision.id);
    const existingRev = await readJsonIfExists<RoadmapRevision>(revFile);
    if (existingRev) {
      throw new RoadmapRevisionImmutabilityError(
        `RoadmapRevision '${initialRevision.id}' already exists and is immutable`
      );
    }
    await writeJsonAtomic(revFile, initialRevision);
    await writeJsonAtomic(this.roadmapPath(roadmap.productId), roadmap);
  }

  async appendRoadmapRevision(params: {
    readonly roadmap: ProductRoadmap;
    readonly newRevision: RoadmapRevision;
    readonly expectedVersion?: number;
    readonly approvalAudit?: RoadmapApprovalAuditRecord;
  }): Promise<void> {
    const { roadmap, newRevision, expectedVersion, approvalAudit } = params;
    const revFile = this.revisionPath(roadmap.productId, newRevision.id);
    const existingRev = await readJsonIfExists<RoadmapRevision>(revFile);
    if (existingRev) {
      throw new RoadmapRevisionImmutabilityError(
        `RoadmapRevision '${newRevision.id}' already exists and cannot be overwritten`
      );
    }
    if (expectedVersion !== undefined) {
      const current = await this.getProductRoadmap(roadmap.productId);
      if (!current || current.version !== expectedVersion) {
        throw new RoadmapConcurrencyError(roadmap.productId);
      }
    }
    await writeJsonAtomic(revFile, newRevision);
    await writeJsonAtomic(this.roadmapPath(roadmap.productId), roadmap);
    if (approvalAudit) {
      await this.saveApprovalAuditRecord(approvalAudit);
    }
  }

  async getProductRoadmap(productId: ProductId): Promise<ProductRoadmap | undefined> {
    return readJsonIfExists<ProductRoadmap>(this.roadmapPath(productId));
  }

  async getRoadmapRevision(
    productId: ProductId,
    revisionId: RoadmapRevisionId
  ): Promise<RoadmapRevision | undefined> {
    const rev = await readJsonIfExists<RoadmapRevision>(this.revisionPath(productId, revisionId));
    return rev && rev.productId === productId ? rev : undefined;
  }

  async getLatestRoadmapRevision(productId: ProductId): Promise<RoadmapRevision | undefined> {
    const all = await this.listRoadmapRevisions(productId);
    return all[0];
  }

  async listRoadmapRevisions(productId: ProductId): Promise<readonly RoadmapRevision[]> {
    const dir = path.join(this.productDir(productId), 'revisions');
    let files: string[];
    try {
      files = await fs.readdir(dir);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }
    const revs: RoadmapRevision[] = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const rev = await readJsonIfExists<RoadmapRevision>(path.join(dir, file));
      if (rev && rev.productId === productId) revs.push(rev);
    }
    return revs.sort((a, b) => b.revisionNumber - a.revisionNumber || a.id.localeCompare(b.id));
  }

  private approvalAuditPath(productId: ProductId, auditId: string): string {
    return path.join(this.productDir(productId), 'approvals', `${auditId}.json`);
  }

  private selectionPath(productId: ProductId, selectionId: string): string {
    return path.join(this.productDir(productId), 'selections', `${selectionId}.json`);
  }

  async saveApprovalAuditRecord(record: RoadmapApprovalAuditRecord): Promise<void> {
    await writeJsonAtomic(this.approvalAuditPath(record.productId, record.id), record);
  }

  async listApprovalAuditRecords(
    productId: ProductId
  ): Promise<readonly RoadmapApprovalAuditRecord[]> {
    const dir = path.join(this.productDir(productId), 'approvals');
    let files: string[];
    try {
      files = await fs.readdir(dir);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }
    const records: RoadmapApprovalAuditRecord[] = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const rec = await readJsonIfExists<RoadmapApprovalAuditRecord>(path.join(dir, file));
      if (rec && rec.productId === productId) records.push(rec);
    }
    return records.sort(
      (a, b) => b.approvedAt.localeCompare(a.approvedAt) || a.id.localeCompare(b.id)
    );
  }

  async saveInitiativeSelection(record: InitiativeSelectionRecord): Promise<void> {
    await writeJsonAtomic(this.selectionPath(record.productId, record.id), record);
  }

  async getLatestInitiativeSelection(
    productId: ProductId,
    initiativeId: InitiativeId
  ): Promise<InitiativeSelectionRecord | undefined> {
    const all = await this.listInitiativeSelectionsByInitiative(productId, initiativeId);
    return all[0];
  }

  async listInitiativeSelectionsByProduct(
    productId: ProductId
  ): Promise<readonly InitiativeSelectionRecord[]> {
    const dir = path.join(this.productDir(productId), 'selections');
    let files: string[];
    try {
      files = await fs.readdir(dir);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }
    const records: InitiativeSelectionRecord[] = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const rec = await readJsonIfExists<InitiativeSelectionRecord>(path.join(dir, file));
      if (rec && rec.productId === productId) records.push(rec);
    }
    return records.sort(
      (a, b) => b.selectedAt.localeCompare(a.selectedAt) || a.id.localeCompare(b.id)
    );
  }

  async listInitiativeSelectionsByInitiative(
    productId: ProductId,
    initiativeId: InitiativeId
  ): Promise<readonly InitiativeSelectionRecord[]> {
    const all = await this.listInitiativeSelectionsByProduct(productId);
    return all.filter((r) => r.initiativeId === initiativeId);
  }

  async findInitiativeSelectionByRoadmapEpic(
    productId: ProductId,
    roadmapRevisionId: RoadmapRevisionId,
    roadmapEpicId: RoadmapEpicId
  ): Promise<InitiativeSelectionRecord | undefined> {
    const all = await this.listInitiativeSelectionsByProduct(productId);
    return all.find(
      (r) => r.roadmapRevisionId === roadmapRevisionId && r.roadmapEpicId === roadmapEpicId
    );
  }
}
