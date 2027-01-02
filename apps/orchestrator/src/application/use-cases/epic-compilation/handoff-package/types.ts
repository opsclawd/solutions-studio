import { createHash } from 'node:crypto';
import {
  validateSafePackagePath,
  type EpicCompilationCandidate,
  type EpicCompilationReadinessReport,
  type EpicHandoffPackageManifest,
  type ExternalDesignAssetVerificationOutcome,
  type HandoffDisclosureClassification,
  type HandoffEntryCategory,
  type HandoffExcludedItem,
  type HandoffPackageBlocker,
  type HandoffPackageKind,
  type SecretScanFinding
} from '@solutions-studio/domain';

export interface AssembledPackageBinaryEntry {
  readonly path: string;
  readonly category: HandoffEntryCategory;
  readonly mimeType: string;
  readonly disclosureClassification: HandoffDisclosureClassification;
  readonly data: Buffer;
  readonly sha256: string;
  readonly byteCount: number;
}

export interface AssembledEpicHandoffPackage {
  readonly candidate: EpicCompilationCandidate;
  readonly candidateDigest: string;
  readonly liveReadiness: EpicCompilationReadinessReport;
  readonly packageKind: HandoffPackageKind;
  readonly isExportReady: boolean;
  readonly isPlanningDownloadable: boolean;
  readonly packageDigest: string;
  readonly disclosurePreviewDigest: string;
  readonly manifest: EpicHandoffPackageManifest;
  readonly entries: readonly AssembledPackageBinaryEntry[];
  readonly excludedItems: readonly HandoffExcludedItem[];
  readonly secretFindings: readonly SecretScanFinding[];
  readonly externalDesignVerifications: readonly ExternalDesignAssetVerificationOutcome[];
  readonly blockers: readonly HandoffPackageBlocker[];
}

export function sha256Buffer(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

export function makeTextEntry(params: {
  readonly path: string;
  readonly category: HandoffEntryCategory;
  readonly mimeType: string;
  readonly disclosureClassification: HandoffDisclosureClassification;
  readonly content: string;
}): AssembledPackageBinaryEntry {
  const safePath = validateSafePackagePath(params.path);
  const data = Buffer.from(params.content, 'utf8');
  return {
    path: safePath,
    category: params.category,
    mimeType: params.mimeType,
    disclosureClassification: params.disclosureClassification,
    data,
    sha256: sha256Buffer(data),
    byteCount: data.byteLength
  };
}

export function isTextBearingMimeType(mimeType: string): boolean {
  const normalized = mimeType.toLowerCase().split(';')[0]!.trim();
  return (
    normalized.startsWith('text/') ||
    normalized === 'application/json' ||
    normalized === 'application/yaml' ||
    normalized === 'application/x-yaml' ||
    normalized === 'application/xml' ||
    normalized === 'application/javascript' ||
    normalized === 'application/sql' ||
    normalized.endsWith('+json') ||
    normalized.endsWith('+xml')
  );
}
