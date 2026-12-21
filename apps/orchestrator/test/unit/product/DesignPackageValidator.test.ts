import { describe, expect, it } from 'vitest';
import {
  DesignMimeMismatchError,
  DesignPackageLimitExceededError,
  DesignPackageValidationError,
  UnsafeDesignContentError,
  UnsafeDesignPathError,
  UnsupportedDesignAssetFormatError
} from '@solutions-studio/domain';
import {
  resolveDesignIntakeLimits,
  validateDesignPackageFiles
} from '../../../src/application/use-cases/product/DesignPackageValidator.js';

export function buildMinimalPng(width = 16, height = 16): Uint8Array {
  const buf = new Uint8Array(24);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  buf.set([0x00, 0x00, 0x00, 0x0d], 8);
  buf.set([0x49, 0x48, 0x44, 0x52], 12); // IHDR
  const view = new DataView(buf.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return buf;
}

export function buildMinimalJpeg(width = 32, height = 24): Uint8Array {
  const buf = new Uint8Array(15);
  buf[0] = 0xff;
  buf[1] = 0xd8; // SOI
  buf[2] = 0xff;
  buf[3] = 0xc0; // SOF0
  const view = new DataView(buf.buffer);
  view.setUint16(4, 11, false); // segment length
  buf[6] = 8; // precision
  view.setUint16(7, height, false);
  view.setUint16(9, width, false);
  buf[11] = 3; // components
  buf[13] = 0xff;
  buf[14] = 0xd9; // EOI
  return buf;
}

export function buildMinimalWebp(width = 64, height = 48): Uint8Array {
  const buf = new Uint8Array(30);
  buf.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  buf.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  buf.set([0x56, 0x50, 0x38, 0x20], 12); // 'VP8 '
  buf[23] = 0x9d;
  buf[24] = 0x01;
  buf[25] = 0x2a;
  const view = new DataView(buf.buffer);
  view.setUint16(26, width, true);
  view.setUint16(28, height, true);
  return buf;
}

export function buildMinimalWebpVp8l(width = 64, height = 48): Uint8Array {
  const buf = new Uint8Array(25);
  buf.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  buf.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  buf.set([0x56, 0x50, 0x38, 0x4c], 12); // 'VP8L'
  buf[20] = 0x2f; // VP8L signature byte
  const packed = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14);
  const view = new DataView(buf.buffer);
  view.setUint32(21, packed, true);
  return buf;
}

describe('DesignPackageValidator', () => {
  it('accepts valid PNG, JPEG, WebP, Markdown, inert HTML/CSS, and JSON', () => {
    const res = validateDesignPackageFiles({
      sourceTool: 'claude-design',
      screens: [{ screenId: 'home', label: 'Home', assetPaths: ['screens/home.png'] }],
      files: [
        { relativePath: 'DESIGN.md', bytes: Buffer.from('# Rules\nUse spacing 8px', 'utf8') },
        { relativePath: 'screens/home.png', bytes: buildMinimalPng(120, 80) },
        { relativePath: 'screens/alt.jpg', bytes: buildMinimalJpeg(64, 48) },
        { relativePath: 'screens/hero.webp', bytes: buildMinimalWebp(320, 200) },
        { relativePath: 'screens/lossless.webp', bytes: buildMinimalWebpVp8l(128, 96) },
        {
          relativePath: 'ref/home.html',
          bytes: Buffer.from('<main class="hero"><h1>Hello</h1></main>', 'utf8')
        },
        { relativePath: 'ref/styles.css', bytes: Buffer.from('.hero { color: #111; }', 'utf8') },
        { relativePath: 'screen-manifest.json', bytes: Buffer.from('{"screens":[]}', 'utf8') }
      ]
    });
    expect(res.assets).toHaveLength(8);
    expect(res.assets.find((a) => a.relativePath === 'screens/home.png')?.imageDimensions).toEqual({
      width: 120,
      height: 80
    });
    expect(
      res.assets.find((a) => a.relativePath === 'screens/lossless.webp')?.imageDimensions
    ).toEqual({
      width: 128,
      height: 96
    });
    expect(res.manifestDigest).toMatch(/^[a-f0-9]{64}$/);
  });

  it('blocks SVG, JS, ZIP, path traversal, and duplicate paths', () => {
    expect(() =>
      validateDesignPackageFiles({
        sourceTool: 'manual',
        screens: [],
        files: [{ relativePath: 'icon.svg', bytes: Buffer.from('<svg></svg>', 'utf8') }]
      })
    ).toThrow(UnsupportedDesignAssetFormatError);

    expect(() =>
      validateDesignPackageFiles({
        sourceTool: 'manual',
        screens: [],
        files: [{ relativePath: 'app.js', bytes: Buffer.from('console.log(1)', 'utf8') }]
      })
    ).toThrow(UnsupportedDesignAssetFormatError);

    expect(() =>
      validateDesignPackageFiles({
        sourceTool: 'manual',
        screens: [],
        files: [{ relativePath: 'bundle.zip', bytes: Buffer.from('PK\x03\x04', 'utf8') }]
      })
    ).toThrow(UnsupportedDesignAssetFormatError);

    expect(() =>
      validateDesignPackageFiles({
        sourceTool: 'manual',
        screens: [],
        files: [{ relativePath: '../evil.md', bytes: Buffer.from('# hi', 'utf8') }]
      })
    ).toThrow(UnsafeDesignPathError);

    expect(() =>
      validateDesignPackageFiles({
        sourceTool: 'manual',
        screens: [],
        files: [
          { relativePath: 'DESIGN.md', bytes: Buffer.from('# a', 'utf8') },
          { relativePath: 'design.md', bytes: Buffer.from('# b', 'utf8') }
        ]
      })
    ).toThrow(DesignPackageValidationError);
  });

  it('rejects MIME mismatches and decompression bomb image dimensions', () => {
    expect(() =>
      validateDesignPackageFiles({
        sourceTool: 'manual',
        screens: [],
        files: [{ relativePath: 'fake.png', bytes: Buffer.from('not a png', 'utf8') }]
      })
    ).toThrow(DesignMimeMismatchError);

    expect(() =>
      validateDesignPackageFiles({
        sourceTool: 'manual',
        screens: [],
        files: [{ relativePath: 'huge.png', bytes: buildMinimalPng(20000, 20000) }],
        limits: resolveDesignIntakeLimits({ maxImageWidth: 8192, maxImagePixels: 25_000_000 })
      })
    ).toThrow(DesignPackageLimitExceededError);
  });

  it('rejects active HTML/CSS and remote resource fetches', () => {
    expect(() =>
      validateDesignPackageFiles({
        sourceTool: 'manual',
        screens: [],
        files: [
          { relativePath: 'xss.html', bytes: Buffer.from('<script>alert(1)</script>', 'utf8') }
        ]
      })
    ).toThrow(UnsafeDesignContentError);

    expect(() =>
      validateDesignPackageFiles({
        sourceTool: 'manual',
        screens: [],
        files: [
          {
            relativePath: 'remote.html',
            bytes: Buffer.from('<img src="https://evil.example/x.png">', 'utf8')
          }
        ]
      })
    ).toThrow(UnsafeDesignContentError);

    expect(() =>
      validateDesignPackageFiles({
        sourceTool: 'manual',
        screens: [],
        files: [
          {
            relativePath: 'remote.css',
            bytes: Buffer.from('@import url("https://evil.example/a.css");', 'utf8')
          }
        ]
      })
    ).toThrow(UnsafeDesignContentError);
  });
});
