import { createHash } from 'node:crypto';
import {
  checkDesignMarkupInertness,
  formatExternalDesignLocatorRef,
  validateImmutableArtifactUri,
  type ExternalDesignAssetVerificationOutcome
} from '@solutions-studio/domain';
import type {
  IExternalArtifactVerifierPort,
  VerifyExternalDesignLocatorParams
} from '../../application/ports/epic-compilation/IExternalArtifactVerifierPort.js';
import type { IRepositoryReaderPort } from '../../application/ports/repository/IRepositoryReaderPort.js';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ExternalArtifactVerifierOptions {
  readonly repositoryReader?: IRepositoryReaderPort;
  readonly fetchImpl?: FetchLike;
  readonly timeoutMs?: number;
  readonly defaultMaxBytes?: number;
}

export class ExternalArtifactVerifierAdapter implements IExternalArtifactVerifierPort {
  private readonly repositoryReader?: IRepositoryReaderPort;
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;
  private readonly defaultMaxBytes: number;

  constructor(options: ExternalArtifactVerifierOptions = {}) {
    this.repositoryReader = options.repositoryReader;
    this.fetchImpl = options.fetchImpl ?? ((url, init) => fetch(url, init));
    this.timeoutMs = options.timeoutMs ?? 8000;
    this.defaultMaxBytes = options.defaultMaxBytes ?? 5 * 1024 * 1024;
  }

  async verifyDesignAssetLocator(
    params: VerifyExternalDesignLocatorParams
  ): Promise<ExternalDesignAssetVerificationOutcome> {
    const { locator } = params;
    const locatorRef = formatExternalDesignLocatorRef(locator.target);
    const maxBytes = params.maxBytes ?? this.defaultMaxBytes;

    if (locator.target.kind === 'git-commit-path') {
      const allowedSet = new Set(params.allowedRepositorySlugs.map((s) => s.toLowerCase()));
      if (!allowedSet.has(locator.target.repositorySlug.toLowerCase())) {
        return {
          assetRelativePath: locator.assetRelativePath,
          designArtifactId: locator.designArtifactId,
          designRevisionId: locator.designRevisionId,
          expectedContentHash: locator.expectedContentHash,
          status: 'unauthorized_location',
          locatorRef,
          target: locator.target,
          message: `Repository '${locator.target.repositorySlug}' is not the target repo or an authorized artifact repository`
        };
      }
      if (!this.repositoryReader) {
        return {
          assetRelativePath: locator.assetRelativePath,
          designArtifactId: locator.designArtifactId,
          designRevisionId: locator.designRevisionId,
          expectedContentHash: locator.expectedContentHash,
          status: 'inaccessible',
          locatorRef,
          target: locator.target,
          message: 'No read-only repository reader configured to verify external GitHub asset'
        };
      }

      try {
        const res = await this.repositoryReader.readBinaryFileAtCommit({
          repositorySlug: locator.target.repositorySlug,
          commitSha: locator.target.commitSha,
          path: locator.target.path,
          maxBytes
        });
        if (!res.found || !res.content || !res.contentHash) {
          return {
            assetRelativePath: locator.assetRelativePath,
            designArtifactId: locator.designArtifactId,
            designRevisionId: locator.designRevisionId,
            expectedContentHash: locator.expectedContentHash,
            status:
              res.omittedReason === 'too_large'
                ? 'size_exceeded'
                : res.omittedReason === 'secret_path_blocked'
                  ? 'unauthorized_location'
                  : 'not_found',
            locatorRef,
            target: locator.target,
            observedByteCount: res.byteCount,
            message: `External asset '${locatorRef}' unavailable (${res.omittedReason ?? 'not_found'})`
          };
        }

        return this.verifyDownloadedBytes({
          locator,
          locatorRef,
          bytes: res.content,
          observedHash: res.contentHash,
          expectedMimeType: params.expectedMimeType
        });
      } catch (err) {
        return {
          assetRelativePath: locator.assetRelativePath,
          designArtifactId: locator.designArtifactId,
          designRevisionId: locator.designRevisionId,
          expectedContentHash: locator.expectedContentHash,
          status: 'inaccessible',
          locatorRef,
          target: locator.target,
          message: `Failed to read external asset '${locatorRef}': ${err instanceof Error ? err.message : String(err)}`
        };
      }
    }

    // immutable-artifact-uri
    let validatedUrl: URL;
    try {
      validatedUrl = new URL(validateImmutableArtifactUri(locator.target.uri));
    } catch (err) {
      return {
        assetRelativePath: locator.assetRelativePath,
        designArtifactId: locator.designArtifactId,
        designRevisionId: locator.designRevisionId,
        expectedContentHash: locator.expectedContentHash,
        status: 'unauthorized_location',
        locatorRef,
        target: locator.target,
        message: err instanceof Error ? err.message : String(err)
      };
    }

    const allowedOrigins = new Set(params.allowedArtifactOrigins.map((o) => o.toLowerCase()));
    if (!allowedOrigins.has(validatedUrl.origin.toLowerCase())) {
      return {
        assetRelativePath: locator.assetRelativePath,
        designArtifactId: locator.designArtifactId,
        designRevisionId: locator.designRevisionId,
        expectedContentHash: locator.expectedContentHash,
        status: 'unauthorized_location',
        locatorRef,
        target: locator.target,
        message: `Artifact origin '${validatedUrl.origin}' is not in the operator-configured allowlist`
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(validatedUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal
      });
      if (!response.ok) {
        return {
          assetRelativePath: locator.assetRelativePath,
          designArtifactId: locator.designArtifactId,
          designRevisionId: locator.designRevisionId,
          expectedContentHash: locator.expectedContentHash,
          status: response.status === 404 ? 'not_found' : 'inaccessible',
          locatorRef,
          target: locator.target,
          message: `External artifact URI returned HTTP ${response.status}`
        };
      }

      const contentLengthHeader = response.headers?.get('content-length');
      if (contentLengthHeader) {
        const declaredLength = Number(contentLengthHeader);
        if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
          controller.abort();
          return {
            assetRelativePath: locator.assetRelativePath,
            designArtifactId: locator.designArtifactId,
            designRevisionId: locator.designRevisionId,
            expectedContentHash: locator.expectedContentHash,
            status: 'size_exceeded',
            locatorRef,
            target: locator.target,
            observedByteCount: declaredLength,
            message: `External artifact exceeds max size of ${maxBytes} bytes`
          };
        }
      }

      let buf: Buffer;
      if (response.body && typeof response.body.getReader === 'function') {
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let totalBytes = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            totalBytes += value.byteLength;
            if (totalBytes > maxBytes) {
              controller.abort();
              try {
                await reader.cancel();
              } catch {
                // ignore cancel error after abort
              }
              return {
                assetRelativePath: locator.assetRelativePath,
                designArtifactId: locator.designArtifactId,
                designRevisionId: locator.designRevisionId,
                expectedContentHash: locator.expectedContentHash,
                status: 'size_exceeded',
                locatorRef,
                target: locator.target,
                observedByteCount: totalBytes,
                message: `External artifact exceeds max size of ${maxBytes} bytes`
              };
            }
            chunks.push(value);
          }
        }
        buf = Buffer.concat(chunks);
      } else {
        buf = Buffer.from(await response.arrayBuffer());
        if (buf.byteLength > maxBytes) {
          return {
            assetRelativePath: locator.assetRelativePath,
            designArtifactId: locator.designArtifactId,
            designRevisionId: locator.designRevisionId,
            expectedContentHash: locator.expectedContentHash,
            status: 'size_exceeded',
            locatorRef,
            target: locator.target,
            observedByteCount: buf.byteLength,
            message: `External artifact exceeds max size of ${maxBytes} bytes`
          };
        }
      }

      const observedHash = createHash('sha256').update(buf).digest('hex');
      return this.verifyDownloadedBytes({
        locator,
        locatorRef,
        bytes: buf,
        observedHash,
        expectedMimeType: params.expectedMimeType
      });
    } catch (err) {
      return {
        assetRelativePath: locator.assetRelativePath,
        designArtifactId: locator.designArtifactId,
        designRevisionId: locator.designRevisionId,
        expectedContentHash: locator.expectedContentHash,
        status: 'inaccessible',
        locatorRef,
        target: locator.target,
        message: `Failed to fetch '${locatorRef}': ${err instanceof Error ? err.message : String(err)}`
      };
    } finally {
      clearTimeout(timer);
    }
  }

  private verifyDownloadedBytes(input: {
    readonly locator: VerifyExternalDesignLocatorParams['locator'];
    readonly locatorRef: string;
    readonly bytes: Buffer;
    readonly observedHash: string;
    readonly expectedMimeType: string;
  }): ExternalDesignAssetVerificationOutcome {
    const { locator, locatorRef, bytes, observedHash, expectedMimeType } = input;
    if (observedHash !== locator.expectedContentHash) {
      return {
        assetRelativePath: locator.assetRelativePath,
        designArtifactId: locator.designArtifactId,
        designRevisionId: locator.designRevisionId,
        expectedContentHash: locator.expectedContentHash,
        status: 'hash_mismatch',
        locatorRef,
        target: locator.target,
        observedContentHash: observedHash,
        observedByteCount: bytes.byteLength,
        message: `External asset '${locatorRef}' SHA-256 mismatch: expected '${locator.expectedContentHash}', got '${observedHash}'`
      };
    }

    if (expectedMimeType === 'text/html' || expectedMimeType === 'text/css') {
      const inert = checkDesignMarkupInertness(bytes.toString('utf8'), expectedMimeType);
      if (!inert.safe) {
        return {
          assetRelativePath: locator.assetRelativePath,
          designArtifactId: locator.designArtifactId,
          designRevisionId: locator.designRevisionId,
          expectedContentHash: locator.expectedContentHash,
          status: 'unsafe_content',
          locatorRef,
          target: locator.target,
          observedContentHash: observedHash,
          observedByteCount: bytes.byteLength,
          message: `External asset '${locatorRef}' failed inertness check: ${inert.reasons.join('; ')}`
        };
      }
    }

    return {
      assetRelativePath: locator.assetRelativePath,
      designArtifactId: locator.designArtifactId,
      designRevisionId: locator.designRevisionId,
      expectedContentHash: locator.expectedContentHash,
      status: 'verified',
      locatorRef,
      target: locator.target,
      observedContentHash: observedHash,
      observedByteCount: bytes.byteLength,
      message: `Verified '${locatorRef}' (${bytes.byteLength} bytes, sha256=${observedHash})`
    };
  }
}
