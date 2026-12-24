import { gunzipSync, gzipSync } from 'node:zlib';
import {
  assertUniqueSafePackagePaths,
  UnsafeHandoffPackagePathError,
  validateSafePackagePath
} from '@solutions-studio/domain';

export interface TarGzEntryInput {
  readonly path: string;
  readonly data: Uint8Array;
}

export interface ExtractedTarEntry {
  readonly path: string;
  readonly data: Buffer;
}

function writeOctal(target: Buffer, offset: number, length: number, value: number): void {
  const oct = value.toString(8).padStart(length - 1, '0');
  target.write(oct.slice(-(length - 1)), offset, length - 1, 'ascii');
  target[offset + length - 1] = 0;
}

function splitTarPath(safePath: string): { readonly name: string; readonly prefix: string } {
  const bytes = Buffer.byteLength(safePath, 'utf8');
  if (bytes <= 100) {
    return { name: safePath, prefix: '' };
  }
  const slashIdx = safePath.lastIndexOf('/');
  if (slashIdx > 0) {
    const prefix = safePath.slice(0, slashIdx);
    const name = safePath.slice(slashIdx + 1);
    if (Buffer.byteLength(prefix, 'utf8') <= 155 && Buffer.byteLength(name, 'utf8') <= 100) {
      return { name, prefix };
    }
  }
  throw new UnsafeHandoffPackagePathError(safePath, 'Path exceeds POSIX ustar header limits');
}

function buildUstarHeader(safePath: string, size: number): Buffer {
  const header = Buffer.alloc(512, 0);
  const { name, prefix } = splitTarPath(safePath);

  header.write(name, 0, 100, 'utf8');
  writeOctal(header, 100, 8, 0o644);
  writeOctal(header, 108, 8, 0);
  writeOctal(header, 116, 8, 0);
  writeOctal(header, 124, 12, size);
  writeOctal(header, 136, 12, 0);
  header.fill(0x20, 148, 156); // checksum placeholder (8 spaces)
  header.write('0', 156, 1, 'ascii'); // regular file
  header.write('ustar\0', 257, 6, 'ascii');
  header.write('00', 263, 2, 'ascii');
  if (prefix.length > 0) {
    header.write(prefix, 345, 155, 'utf8');
  }

  let checksum = 0;
  for (let i = 0; i < 512; i++) {
    checksum += header[i]!;
  }
  const chkStr = checksum.toString(8).padStart(6, '0');
  header.write(chkStr, 148, 6, 'ascii');
  header[154] = 0;
  header[155] = 0x20;
  return header;
}

/**
 * Builds a bit-for-bit deterministic POSIX ustar .tar.gz archive.
 * - Entries are sorted lexicographically by safe UTF-8 path.
 * - All header timestamps, uid, gid, and uname/gname are zeroed.
 * - Gzip MTIME (bytes 4..7) and OS (byte 9) are normalized.
 */
export function buildDeterministicTarGz(entries: readonly TarGzEntryInput[]): Buffer {
  assertUniqueSafePackagePaths(entries.map((e) => e.path));

  const sorted = [...entries].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const chunks: Buffer[] = [];

  for (const entry of sorted) {
    const safePath = validateSafePackagePath(entry.path);
    const dataBuf = Buffer.from(entry.data);
    chunks.push(buildUstarHeader(safePath, dataBuf.byteLength));
    chunks.push(dataBuf);
    const remainder = dataBuf.byteLength % 512;
    if (remainder !== 0) {
      chunks.push(Buffer.alloc(512 - remainder, 0));
    }
  }

  // Two 512-byte zero blocks mark end-of-archive
  chunks.push(Buffer.alloc(1024, 0));

  const tarBuffer = Buffer.concat(chunks);
  const gz = Buffer.from(gzipSync(tarBuffer, { level: 9 }));

  // Normalize gzip header MTIME [4..7] = 0 and OS [9] = 0xff for cross-platform determinism
  if (gz.byteLength >= 10 && gz[0] === 0x1f && gz[1] === 0x8b) {
    gz[4] = 0;
    gz[5] = 0;
    gz[6] = 0;
    gz[7] = 0;
    gz[9] = 0xff;
  }

  return gz;
}

/**
 * Extracts entries from a .tar.gz archive while enforcing safe relative paths
 * and rejecting symlinks or malformed headers.
 */
export function extractTarGzEntries(gzBuffer: Uint8Array): readonly ExtractedTarEntry[] {
  const tar = gunzipSync(Buffer.from(gzBuffer));
  const results: ExtractedTarEntry[] = [];
  let offset = 0;

  while (offset + 512 <= tar.byteLength) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((b) => b === 0)) {
      break;
    }
    const typeFlag = String.fromCharCode(header[156]!);
    if (typeFlag !== '0' && typeFlag !== '\0') {
      throw new UnsafeHandoffPackagePathError(
        header.subarray(0, 100).toString('utf8').replace(/\0.*$/, ''),
        `Unsupported tar entry type '${typeFlag}'`
      );
    }

    const nameRaw = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const prefixRaw = header.subarray(345, 500).toString('utf8').replace(/\0.*$/, '');
    const fullPath = prefixRaw.length > 0 ? `${prefixRaw}/${nameRaw}` : nameRaw;
    const safePath = validateSafePackagePath(fullPath);

    const sizeOct = header.subarray(124, 136).toString('ascii').replace(/\0.*$/, '').trim();
    const size = sizeOct.length > 0 ? Number.parseInt(sizeOct, 8) : 0;
    if (!Number.isFinite(size) || size < 0 || offset + 512 + size > tar.byteLength) {
      throw new UnsafeHandoffPackagePathError(safePath, 'Invalid tar entry size');
    }

    const data = Buffer.from(tar.subarray(offset + 512, offset + 512 + size));
    results.push({ path: safePath, data });

    const padded = Math.ceil(size / 512) * 512;
    offset += 512 + padded;
  }

  return results;
}
