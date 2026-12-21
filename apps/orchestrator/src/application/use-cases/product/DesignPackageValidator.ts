import { createHash } from 'node:crypto';
import {
  ALLOWED_DESIGN_EVIDENCE_MIME_TYPES,
  assertUniqueDesignAssetPaths,
  buildDesignEvidenceLocators,
  DesignMimeMismatchError,
  DesignPackageLimitExceededError,
  DesignPackageValidationError,
  IMAGE_DESIGN_MIME_TYPES,
  TEXT_DESIGN_MIME_TYPES,
  UnsafeDesignContentError,
  UnsupportedDesignAssetFormatError,
  validateDesignRelativePath,
  type DesignArtifactKind,
  type DesignAssetRole,
  type DesignEvidenceMimeType,
  type DesignImageDimensions,
  type DesignOverrideDeclaration,
  type DesignScreenMetadata,
  type DesignSourceTool,
  type PinnedProductDesignSystemRef
} from '@solutions-studio/domain';

export interface DesignIntakeLimits {
  readonly maxFilesPerPackage: number;
  readonly maxFileBytes: number;
  readonly maxTextFileBytes: number;
  readonly maxTotalBytesPerPackage: number;
  readonly maxDesignArtifactsPerProduct: number;
  readonly maxRevisionsPerDesignArtifact: number;
  readonly maxImageWidth: number;
  readonly maxImageHeight: number;
  readonly maxImagePixels: number;
}

export const DEFAULT_DESIGN_INTAKE_LIMITS: DesignIntakeLimits = {
  maxFilesPerPackage: 50,
  maxFileBytes: 5 * 1024 * 1024,
  maxTextFileBytes: 1 * 1024 * 1024,
  maxTotalBytesPerPackage: 25 * 1024 * 1024,
  maxDesignArtifactsPerProduct: 50,
  maxRevisionsPerDesignArtifact: 100,
  maxImageWidth: 8192,
  maxImageHeight: 8192,
  maxImagePixels: 25_000_000
};

function parsePositiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function resolveDesignIntakeLimits(
  overrides?: Partial<DesignIntakeLimits>
): DesignIntakeLimits {
  return {
    maxFilesPerPackage:
      overrides?.maxFilesPerPackage ??
      parsePositiveIntEnv(
        'MAX_DESIGN_FILES_PER_PACKAGE',
        DEFAULT_DESIGN_INTAKE_LIMITS.maxFilesPerPackage
      ),
    maxFileBytes:
      overrides?.maxFileBytes ??
      parsePositiveIntEnv('MAX_DESIGN_FILE_BYTES', DEFAULT_DESIGN_INTAKE_LIMITS.maxFileBytes),
    maxTextFileBytes:
      overrides?.maxTextFileBytes ??
      parsePositiveIntEnv(
        'MAX_DESIGN_TEXT_FILE_BYTES',
        DEFAULT_DESIGN_INTAKE_LIMITS.maxTextFileBytes
      ),
    maxTotalBytesPerPackage:
      overrides?.maxTotalBytesPerPackage ??
      parsePositiveIntEnv(
        'MAX_DESIGN_TOTAL_BYTES_PER_PACKAGE',
        DEFAULT_DESIGN_INTAKE_LIMITS.maxTotalBytesPerPackage
      ),
    maxDesignArtifactsPerProduct:
      overrides?.maxDesignArtifactsPerProduct ??
      parsePositiveIntEnv(
        'MAX_DESIGN_ARTIFACTS_PER_PRODUCT',
        DEFAULT_DESIGN_INTAKE_LIMITS.maxDesignArtifactsPerProduct
      ),
    maxRevisionsPerDesignArtifact:
      overrides?.maxRevisionsPerDesignArtifact ??
      parsePositiveIntEnv(
        'MAX_REVISIONS_PER_DESIGN_ARTIFACT',
        DEFAULT_DESIGN_INTAKE_LIMITS.maxRevisionsPerDesignArtifact
      ),
    maxImageWidth:
      overrides?.maxImageWidth ??
      parsePositiveIntEnv('MAX_DESIGN_IMAGE_WIDTH', DEFAULT_DESIGN_INTAKE_LIMITS.maxImageWidth),
    maxImageHeight:
      overrides?.maxImageHeight ??
      parsePositiveIntEnv('MAX_DESIGN_IMAGE_HEIGHT', DEFAULT_DESIGN_INTAKE_LIMITS.maxImageHeight),
    maxImagePixels:
      overrides?.maxImagePixels ??
      parsePositiveIntEnv('MAX_DESIGN_IMAGE_PIXELS', DEFAULT_DESIGN_INTAKE_LIMITS.maxImagePixels)
  };
}

const EXTENSION_TO_MIME: Readonly<Record<string, DesignEvidenceMimeType>> = {
  '.md': 'text/markdown',
  '.markdown': 'text/markdown',
  '.txt': 'text/plain',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
};

const BLOCKED_EXTENSIONS = new Set([
  '.svg',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.jsx',
  '.wasm',
  '.sh',
  '.bash',
  '.bat',
  '.cmd',
  '.ps1',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.zip',
  '.tar',
  '.gz',
  '.tgz',
  '.bz2',
  '.xz',
  '.7z',
  '.rar',
  '.fig',
  '.sketch',
  '.xd',
  '.psd',
  '.ai',
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx'
]);

// eslint-disable-next-line no-control-regex
const DISALLOWED_TEXT_CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

function getLowerExtension(relativePath: string): string {
  const lastSlash = relativePath.lastIndexOf('/');
  const basename = lastSlash >= 0 ? relativePath.slice(lastSlash + 1) : relativePath;
  const dot = basename.lastIndexOf('.');
  return dot >= 0 ? basename.slice(dot).toLowerCase() : '';
}

function sniffImageFormatAndDimensions(
  bytes: Uint8Array,
  limits: DesignIntakeLimits
):
  | { mimeType: 'image/png' | 'image/jpeg' | 'image/webp'; dimensions: DesignImageDimensions }
  | undefined {
  if (bytes.byteLength >= 24) {
    // PNG: 89 50 4E 47 0D 0A 1A 0A + IHDR
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      const chunkType = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
      if (chunkType !== 'IHDR') {
        throw new DesignPackageValidationError('Malformed PNG: first chunk must be IHDR');
      }
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const width = view.getUint32(16, false);
      const height = view.getUint32(20, false);
      assertImageDimensionsWithinBounds(width, height, limits, 'PNG');
      return { mimeType: 'image/png', dimensions: { width, height } };
    }
  }

  // WebP: RIFF....WEBP
  if (
    bytes.byteLength >= 20 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let width = 0;
    let height = 0;
    if (chunk === 'VP8 ') {
      if (bytes.byteLength < 30) {
        throw new DesignPackageValidationError('Malformed WebP VP8 payload: truncated header');
      }
      if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) {
        throw new DesignPackageValidationError('Malformed WebP VP8 keyframe header');
      }
      width = view.getUint16(26, true) & 0x3fff;
      height = view.getUint16(28, true) & 0x3fff;
    } else if (chunk === 'VP8L') {
      if (bytes.byteLength < 25) {
        throw new DesignPackageValidationError('Malformed WebP VP8L payload: truncated header');
      }
      if (bytes[20] !== 0x2f) {
        throw new DesignPackageValidationError('Malformed WebP VP8L header');
      }
      const bits = view.getUint32(21, true);
      width = (bits & 0x3fff) + 1;
      height = ((bits >> 14) & 0x3fff) + 1;
    } else if (chunk === 'VP8X') {
      if (bytes.byteLength < 30) {
        throw new DesignPackageValidationError('Malformed WebP VP8X payload: truncated header');
      }
      width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    } else {
      throw new DesignPackageValidationError(`Unsupported WebP chunk '${chunk}'`);
    }
    assertImageDimensionsWithinBounds(width, height, limits, 'WebP');
    return { mimeType: 'image/webp', dimensions: { width, height } };
  }

  // JPEG: FF D8
  if (bytes.byteLength >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    while (offset + 4 <= bytes.byteLength) {
      if (bytes[offset] !== 0xff) {
        throw new DesignPackageValidationError('Malformed JPEG marker stream');
      }
      while (offset < bytes.byteLength && bytes[offset] === 0xff) {
        offset++;
      }
      if (offset >= bytes.byteLength) break;
      const marker = bytes[offset];
      offset++;
      // Standalone markers (TEM, RST0-7, SOI, EOI)
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
        if (marker === 0xd9) break;
        continue;
      }
      if (offset + 2 > bytes.byteLength) {
        throw new DesignPackageValidationError('Truncated JPEG segment length');
      }
      const segLen = view.getUint16(offset, false);
      if (segLen < 2 || offset + segLen > bytes.byteLength) {
        throw new DesignPackageValidationError('Invalid JPEG segment length');
      }
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof) {
        if (segLen < 7) {
          throw new DesignPackageValidationError('Truncated JPEG SOF frame');
        }
        const height = view.getUint16(offset + 3, false);
        const width = view.getUint16(offset + 5, false);
        assertImageDimensionsWithinBounds(width, height, limits, 'JPEG');
        return { mimeType: 'image/jpeg', dimensions: { width, height } };
      }
      offset += segLen;
    }
    throw new DesignPackageValidationError('Malformed JPEG: no SOF dimension frame found');
  }

  return undefined;
}

function assertImageDimensionsWithinBounds(
  width: number,
  height: number,
  limits: DesignIntakeLimits,
  format: string
): void {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new DesignPackageValidationError(
      `${format} image has invalid zero or negative dimensions`
    );
  }
  if (width > limits.maxImageWidth || height > limits.maxImageHeight) {
    throw new DesignPackageLimitExceededError(
      `${format} image dimensions (${width}x${height}) exceed maximum allowed (${limits.maxImageWidth}x${limits.maxImageHeight})`
    );
  }
  if (width * height > limits.maxImagePixels) {
    throw new DesignPackageLimitExceededError(
      `${format} image pixel count (${width * height}) exceeds maximum allowed (${limits.maxImagePixels} pixels)`
    );
  }
}

function assertSafeHtmlMarkup(html: string, relativePath: string): void {
  const checks: { re: RegExp; reason: string }[] = [
    { re: /<\s*script\b/i, reason: '<script> tags are forbidden' },
    { re: /\son[a-z]+\s*=/i, reason: 'inline event handler attributes (on*=) are forbidden' },
    { re: /(?:javascript|vbscript)\s*:/i, reason: 'javascript:/vbscript: URIs are forbidden' },
    { re: /data\s*:\s*text\/html/i, reason: 'data:text/html URIs are forbidden' },
    {
      re: /<\s*(?:iframe|object|embed|applet|base|svg)\b/i,
      reason:
        'active/embedded elements (<iframe>, <object>, <embed>, <applet>, <base>, <svg>) are forbidden'
    },
    {
      re: /<\s*meta\b[^>]*http-equiv\s*=\s*["']?refresh/i,
      reason: '<meta http-equiv="refresh"> is forbidden'
    },
    {
      re: /(?:src|href|srcset|poster|action)\s*=\s*["']?\s*(?:https?:|\/\/)/i,
      reason: 'remote resource URLs (http://, https://, //) are forbidden in reference HTML'
    }
  ];
  for (const check of checks) {
    if (check.re.test(html)) {
      throw new UnsafeDesignContentError(`Unsafe HTML in '${relativePath}': ${check.reason}`);
    }
  }
}

function assertSafeCssMarkup(css: string, relativePath: string): void {
  const checks: { re: RegExp; reason: string }[] = [
    {
      re: /@import\b[^;\n]*(?:https?:|\/\/|url\s*\(\s*["']?\s*(?:https?:|\/\/))/i,
      reason: 'remote @import URLs are forbidden in reference CSS'
    },
    {
      re: /url\s*\(\s*["']?\s*(?:https?:|\/\/|javascript:|data\s*:\s*text\/html)/i,
      reason: 'remote or active url(...) references are forbidden in reference CSS'
    },
    { re: /expression\s*\(/i, reason: 'CSS expression(...) is forbidden' },
    { re: /(?:behavior\s*:|-moz-binding\s*:)/i, reason: 'legacy active CSS bindings are forbidden' }
  ];
  for (const check of checks) {
    if (check.re.test(css)) {
      throw new UnsafeDesignContentError(`Unsafe CSS in '${relativePath}': ${check.reason}`);
    }
  }
}

function inferDefaultAssetRole(
  relativePath: string,
  mimeType: DesignEvidenceMimeType
): DesignAssetRole {
  const lower = relativePath.toLowerCase();
  if (lower.endsWith('design.md') || mimeType === 'text/markdown') {
    if (lower.includes('interaction')) return 'interaction-spec';
    return 'design-rules';
  }
  if (mimeType === 'application/json' && lower.includes('screen')) {
    return 'screen-manifest';
  }
  if (mimeType === 'text/html') return 'reference-html';
  if (mimeType === 'text/css') return 'reference-css';
  if (IMAGE_DESIGN_MIME_TYPES.has(mimeType)) {
    if (lower.includes('asset') || lower.includes('icon')) return 'raster-asset';
    return 'screenshot';
  }
  return 'other-text';
}

export interface RawDesignPackageFileInput {
  readonly relativePath: string;
  readonly assetRole?: DesignAssetRole;
  readonly declaredMimeType?: string;
  readonly bytes: Uint8Array;
}

export interface ValidatedDesignPackageAsset {
  readonly relativePath: string;
  readonly assetRole: DesignAssetRole;
  readonly mimeType: DesignEvidenceMimeType;
  readonly declaredMimeType?: string;
  readonly byteCount: number;
  readonly contentHash: string;
  readonly bytes: Uint8Array;
  readonly imageDimensions?: DesignImageDimensions;
}

export interface ValidatedDesignPackage {
  readonly assets: readonly ValidatedDesignPackageAsset[];
  readonly totalByteCount: number;
  readonly manifestDigest: string;
}

export function validateDesignPackageFiles(params: {
  readonly files: readonly RawDesignPackageFileInput[];
  readonly screens: readonly DesignScreenMetadata[];
  readonly sourceTool: DesignSourceTool;
  readonly pinnedProductDesignSystem?: PinnedProductDesignSystemRef;
  readonly overrideDeclaration?: DesignOverrideDeclaration;
  readonly limits?: DesignIntakeLimits;
}): ValidatedDesignPackage {
  const limits = params.limits ?? resolveDesignIntakeLimits();
  if (!Array.isArray(params.files) || params.files.length === 0) {
    throw new DesignPackageValidationError('Design package must include at least one file');
  }
  if (params.files.length > limits.maxFilesPerPackage) {
    throw new DesignPackageLimitExceededError(
      `Design package file count (${params.files.length}) exceeds maximum (${limits.maxFilesPerPackage})`
    );
  }

  assertUniqueDesignAssetPaths(params.files.map((f) => f.relativePath));

  let totalBytes = 0;
  const validatedAssets: ValidatedDesignPackageAsset[] = [];

  for (const file of params.files) {
    const relativePath = validateDesignRelativePath(file.relativePath);
    const ext = getLowerExtension(relativePath);
    if (BLOCKED_EXTENSIONS.has(ext)) {
      throw new UnsupportedDesignAssetFormatError(
        `File extension '${ext}' on '${relativePath}' is not allowed in design packages`
      );
    }
    const expectedMime = EXTENSION_TO_MIME[ext];
    if (!expectedMime) {
      throw new UnsupportedDesignAssetFormatError(
        `Unsupported file extension '${ext || '(none)'}' on '${relativePath}'`
      );
    }

    const declaredMime = file.declaredMimeType?.split(';')[0]?.trim().toLowerCase();
    if (declaredMime && declaredMime !== 'application/octet-stream') {
      if (!ALLOWED_DESIGN_EVIDENCE_MIME_TYPES.includes(declaredMime as DesignEvidenceMimeType)) {
        if (declaredMime === 'image/svg+xml') {
          throw new UnsupportedDesignAssetFormatError(
            `SVG ('image/svg+xml') is not allowed in MVP design packages ('${relativePath}')`
          );
        }
        throw new UnsupportedDesignAssetFormatError(
          `Unsupported declared MIME type '${declaredMime}' on '${relativePath}'`
        );
      }
      if (declaredMime !== expectedMime) {
        throw new DesignMimeMismatchError(
          `Declared MIME type '${declaredMime}' does not match extension '${ext}' (expected '${expectedMime}') on '${relativePath}'`
        );
      }
    }

    const byteCount = file.bytes.byteLength;
    if (byteCount <= 0) {
      throw new DesignPackageValidationError(`File '${relativePath}' must not be empty`);
    }
    if (byteCount > limits.maxFileBytes) {
      throw new DesignPackageLimitExceededError(
        `File '${relativePath}' (${byteCount} bytes) exceeds maxFileBytes (${limits.maxFileBytes})`
      );
    }
    totalBytes += byteCount;
    if (totalBytes > limits.maxTotalBytesPerPackage) {
      throw new DesignPackageLimitExceededError(
        `Total package size (${totalBytes} bytes) exceeds maxTotalBytesPerPackage (${limits.maxTotalBytesPerPackage})`
      );
    }

    let imageDimensions: DesignImageDimensions | undefined;
    if (IMAGE_DESIGN_MIME_TYPES.has(expectedMime)) {
      const sniffed = sniffImageFormatAndDimensions(file.bytes, limits);
      if (!sniffed) {
        throw new DesignMimeMismatchError(
          `File '${relativePath}' bytes do not match expected image signature for '${expectedMime}'`
        );
      }
      if (sniffed.mimeType !== expectedMime) {
        throw new DesignMimeMismatchError(
          `File '${relativePath}' magic bytes indicate '${sniffed.mimeType}', which does not match '${expectedMime}'`
        );
      }
      imageDimensions = sniffed.dimensions;
    } else if (TEXT_DESIGN_MIME_TYPES.has(expectedMime)) {
      if (byteCount > limits.maxTextFileBytes) {
        throw new DesignPackageLimitExceededError(
          `Text file '${relativePath}' (${byteCount} bytes) exceeds maxTextFileBytes (${limits.maxTextFileBytes})`
        );
      }
      // Reject image magic bytes masquerading as text
      if (
        file.bytes.byteLength >= 4 &&
        ((file.bytes[0] === 0x89 && file.bytes[1] === 0x50) ||
          (file.bytes[0] === 0xff && file.bytes[1] === 0xd8))
      ) {
        throw new DesignMimeMismatchError(
          `Binary image bytes cannot be uploaded as text file '${relativePath}'`
        );
      }
      let decoded: string;
      try {
        decoded = new TextDecoder('utf-8', { fatal: true }).decode(file.bytes);
      } catch {
        throw new DesignPackageValidationError(`Text file '${relativePath}' must be valid UTF-8`);
      }
      if (DISALLOWED_TEXT_CONTROL_CHARS_RE.test(decoded)) {
        throw new UnsafeDesignContentError(
          `Text file '${relativePath}' contains disallowed control characters or null bytes`
        );
      }
      if (expectedMime === 'application/json') {
        try {
          JSON.parse(decoded);
        } catch {
          throw new DesignPackageValidationError(`JSON file '${relativePath}' is not valid JSON`);
        }
      }
      if (expectedMime === 'text/html') {
        assertSafeHtmlMarkup(decoded, relativePath);
      }
      if (expectedMime === 'text/css') {
        assertSafeCssMarkup(decoded, relativePath);
      }
    }

    const contentHash = createHash('sha256').update(file.bytes).digest('hex');
    const assetRole = file.assetRole ?? inferDefaultAssetRole(relativePath, expectedMime);

    validatedAssets.push({
      relativePath,
      assetRole,
      mimeType: expectedMime,
      ...(declaredMime ? { declaredMimeType: declaredMime } : {}),
      byteCount,
      contentHash,
      bytes: file.bytes,
      ...(imageDimensions ? { imageDimensions } : {})
    });
  }

  const manifestDigest = computeDesignManifestDigest({
    sourceTool: params.sourceTool,
    pinnedProductDesignSystem: params.pinnedProductDesignSystem,
    overrideDeclaration: params.overrideDeclaration,
    assets: validatedAssets,
    screens: params.screens
  });

  return {
    assets: validatedAssets,
    totalByteCount: totalBytes,
    manifestDigest
  };
}

export function computeDesignManifestDigest(params: {
  readonly sourceTool: DesignSourceTool;
  readonly pinnedProductDesignSystem?: PinnedProductDesignSystemRef;
  readonly overrideDeclaration?: DesignOverrideDeclaration;
  readonly assets: readonly Pick<
    ValidatedDesignPackageAsset,
    'relativePath' | 'mimeType' | 'byteCount' | 'contentHash' | 'assetRole' | 'imageDimensions'
  >[];
  readonly screens: readonly DesignScreenMetadata[];
}): string {
  const canonical = {
    sourceTool: params.sourceTool,
    pinnedProductDesignSystem: params.pinnedProductDesignSystem
      ? {
          designArtifactId: params.pinnedProductDesignSystem.designArtifactId,
          revisionId: params.pinnedProductDesignSystem.revisionId
        }
      : null,
    overrideDeclaration: params.overrideDeclaration
      ? {
          declaresOverride: params.overrideDeclaration.declaresOverride,
          rationale: params.overrideDeclaration.rationale ?? null,
          overriddenRefs: [...(params.overrideDeclaration.overriddenRefs ?? [])].sort()
        }
      : null,
    assets: [...params.assets]
      .sort((a, b) => a.relativePath.localeCompare(b.relativePath))
      .map((a) => ({
        relativePath: a.relativePath,
        mimeType: a.mimeType,
        byteCount: a.byteCount,
        contentHash: a.contentHash,
        assetRole: a.assetRole,
        imageDimensions: a.imageDimensions ?? null
      })),
    screens: [...params.screens]
      .sort((a, b) => a.screenId.localeCompare(b.screenId))
      .map((s) => ({
        screenId: s.screenId,
        label: s.label,
        route: s.route ?? null,
        viewport: s.viewport ?? null,
        state: s.state ?? null,
        interactionNotes: s.interactionNotes ?? null,
        assetPaths: [...s.assetPaths].sort(),
        regions: [...(s.regions ?? [])]
          .sort((a, b) => a.regionRef.localeCompare(b.regionRef))
          .map((r) => ({
            regionRef: r.regionRef,
            label: r.label ?? null,
            notes: r.notes ?? null,
            assetPath: r.assetPath ?? null
          }))
      }))
  };

  return createHash('sha256').update(JSON.stringify(canonical), 'utf8').digest('hex');
}

export function buildCompanionSourceManifestMarkdown(params: {
  readonly designArtifactId: string;
  readonly artifactKind: DesignArtifactKind;
  readonly title: string;
  readonly revision: number;
  readonly manifestDigest: string;
  readonly sourceTool: DesignSourceTool;
  readonly pinnedProductDesignSystem?: PinnedProductDesignSystemRef;
  readonly overrideDeclaration?: DesignOverrideDeclaration;
  readonly assets: readonly Pick<
    ValidatedDesignPackageAsset,
    'relativePath' | 'assetRole' | 'mimeType' | 'byteCount' | 'contentHash' | 'imageDimensions'
  >[];
  readonly screens: readonly DesignScreenMetadata[];
}): string {
  const locators = buildDesignEvidenceLocators({
    designArtifactId: params.designArtifactId,
    revision: params.revision,
    assets: params.assets,
    screens: params.screens
  });

  const lines: string[] = [
    `# Design Manifest: ${params.title}`,
    '',
    `- **designArtifactId**: \`${params.designArtifactId}\``,
    `- **artifactKind**: \`${params.artifactKind}\``,
    `- **revision**: \`r${params.revision}\``,
    `- **manifestDigest**: \`${params.manifestDigest}\``,
    `- **sourceTool**: \`${params.sourceTool}\``,
    `- **authorityClassification**: \`proposed-visual-reference\``,
    ''
  ];

  if (params.pinnedProductDesignSystem) {
    lines.push(
      `## Pinned Product Design System`,
      `- designArtifactId: \`${params.pinnedProductDesignSystem.designArtifactId}\``,
      `- revisionId: \`${params.pinnedProductDesignSystem.revisionId}\``,
      ''
    );
  }

  if (params.overrideDeclaration) {
    lines.push(
      `## Override Declaration`,
      `- declaresOverride: \`${params.overrideDeclaration.declaresOverride}\``,
      ...(params.overrideDeclaration.rationale
        ? [`- rationale: ${params.overrideDeclaration.rationale}`]
        : []),
      ...(params.overrideDeclaration.overriddenRefs?.length
        ? [`- overriddenRefs: ${params.overrideDeclaration.overriddenRefs.join(', ')}`]
        : []),
      ''
    );
  }

  lines.push('## Assets');
  for (const asset of [...params.assets].sort((a, b) =>
    a.relativePath.localeCompare(b.relativePath)
  )) {
    const dims = asset.imageDimensions
      ? ` (${asset.imageDimensions.width}x${asset.imageDimensions.height})`
      : '';
    lines.push(
      `- \`${asset.relativePath}\` [${asset.assetRole}] ${asset.mimeType}, ${asset.byteCount} bytes${dims}, sha256:\`${asset.contentHash}\``
    );
  }

  if (params.screens.length > 0) {
    lines.push('', '## Screens');
    for (const screen of [...params.screens].sort((a, b) => a.screenId.localeCompare(b.screenId))) {
      lines.push(
        `- \`${screen.screenId}\`: ${screen.label}${screen.route ? ` (route: ${screen.route})` : ''}${screen.viewport ? ` [${screen.viewport}]` : ''}${screen.state ? ` {${screen.state}}` : ''}`
      );
    }
  }

  lines.push('', '## Evidence Locators');
  for (const loc of locators) {
    lines.push(`- \`${loc.locator}\``);
  }

  return lines.join('\n');
}
