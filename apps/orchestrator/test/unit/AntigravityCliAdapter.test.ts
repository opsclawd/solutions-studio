import { describe, it, expect } from 'vitest';
import { AntigravityCliAdapter } from '../../src/infrastructure/generation/AntigravityCliAdapter.js';
import {
  ExecutableNotFoundError,
  AuthenticationOrConfigError,
  NonZeroExitError,
  MalformedOutputError,
  CliExecutionTimeoutError
} from '../../src/application/ports/generation/GenerationErrors.js';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';

describe('AntigravityCliAdapter', () => {
  it('throws ExecutableNotFoundError when binary does not exist', async () => {
    const adapter = new AntigravityCliAdapter({
      executablePath: '/tmp/non-existent-agy-binary-xyz'
    });

    await expect(adapter.generate({ prompt: 'test' })).rejects.toThrow(ExecutableNotFoundError);
  });

  it('parses valid JSON response from agy CLI', async () => {
    // Create a mock executable script that outputs valid agy JSON
    const tempScript = path.join(os.tmpdir(), `mock-agy-success-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
cat << 'EOF'
{"conversation_id":"mock-123","status":"SUCCESS","response":"graph TD; A-->B;","duration_seconds":1.2,"usage":{"input_tokens":10,"output_tokens":20,"total_tokens":30}}
EOF
exit 0
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new AntigravityCliAdapter({
        executablePath: tempScript
      });

      const result = await adapter.generate({ prompt: 'test' });
      expect(result.text).toBe('graph TD; A-->B;');
      expect(result.metadata?.provider).toBe('antigravity-cli');
      expect(result.metadata?.durationMs).toBe(1200);
      expect(result.metadata?.tokens?.total).toBe(30);
    } finally {
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('throws MalformedOutputError when output is invalid JSON', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-agy-badjson-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
echo "This is not JSON"
exit 0
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new AntigravityCliAdapter({
        executablePath: tempScript
      });

      await expect(adapter.generate({ prompt: 'test' })).rejects.toThrow(MalformedOutputError);
    } finally {
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('throws AuthenticationOrConfigError when auth error is in output', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-agy-auth-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
echo "Error: Unauthorized - invalid api key provided" >&2
exit 1
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new AntigravityCliAdapter({
        executablePath: tempScript
      });

      await expect(adapter.generate({ prompt: 'test' })).rejects.toThrow(
        AuthenticationOrConfigError
      );
    } finally {
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('throws NonZeroExitError on unexpected exit code', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-agy-nonzero-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
echo "Internal server error" >&2
exit 42
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new AntigravityCliAdapter({
        executablePath: tempScript
      });

      await expect(adapter.generate({ prompt: 'test' })).rejects.toThrow(NonZeroExitError);
    } finally {
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('throws CliExecutionTimeoutError when execution exceeds timeoutMs', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-agy-sleep-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
sleep 2
exit 0
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new AntigravityCliAdapter({
        executablePath: tempScript,
        defaultTimeoutMs: 100
      });

      await expect(adapter.generate({ prompt: 'test' })).rejects.toThrow(CliExecutionTimeoutError);
    } finally {
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('passes --model flag to spawned CLI args and populates metadata.model when model option is set', async () => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const tempScript = path.join(os.tmpdir(), `mock-agy-model-${id}.sh`);
    const captureFile = path.join(os.tmpdir(), `mock-agy-args-${id}.txt`);
    const scriptContent = `#!/bin/sh
for arg in "$@"; do
  printf '%s\\n' "$arg" >> "${captureFile}"
done
cat << 'EOF'
{"conversation_id":"mock-123","status":"SUCCESS","response":"graph TD; A-->B;","duration_seconds":1.2}
EOF
exit 0
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new AntigravityCliAdapter({
        executablePath: tempScript,
        model: 'gemini-3.1-pro-high'
      });

      const result = await adapter.generate({ prompt: 'generate diagram' });

      expect(result.text).toBe('graph TD; A-->B;');
      expect(result.metadata?.model).toBe('gemini-3.1-pro-high');

      const capturedRaw = await fs.readFile(captureFile, 'utf-8');
      const capturedArgs = capturedRaw.trim().split('\n');

      expect(capturedArgs).toContain('--model');
      const modelIndex = capturedArgs.indexOf('--model');
      expect(capturedArgs[modelIndex + 1]).toBe('gemini-3.1-pro-high');
      const pIndex = capturedArgs.indexOf('-p');
      expect(modelIndex).toBeLessThan(pIndex);
    } finally {
      await fs.unlink(tempScript).catch(() => {});
      await fs.unlink(captureFile).catch(() => {});
    }
  });

  it('does not pass --model flag and leaves metadata.model undefined when model option is unset', async () => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const tempScript = path.join(os.tmpdir(), `mock-agy-nomodel-${id}.sh`);
    const captureFile = path.join(os.tmpdir(), `mock-agy-args-${id}.txt`);
    const scriptContent = `#!/bin/sh
for arg in "$@"; do
  printf '%s\\n' "$arg" >> "${captureFile}"
done
cat << 'EOF'
{"conversation_id":"mock-123","status":"SUCCESS","response":"graph TD; A-->B;","duration_seconds":1.2}
EOF
exit 0
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new AntigravityCliAdapter({
        executablePath: tempScript
      });

      const result = await adapter.generate({ prompt: 'generate diagram' });

      expect(result.text).toBe('graph TD; A-->B;');
      expect(result.metadata?.model).toBeUndefined();

      const capturedRaw = await fs.readFile(captureFile, 'utf-8');
      const capturedArgs = capturedRaw.trim().split('\n');

      expect(capturedArgs).not.toContain('--model');
    } finally {
      await fs.unlink(tempScript).catch(() => {});
      await fs.unlink(captureFile).catch(() => {});
    }
  });

  it('populates metadata.model from CLI JSON output response when present', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-agy-outputmodel-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
cat << 'EOF'
{"conversation_id":"mock-123","status":"SUCCESS","response":"graph TD; A-->B;","model":"gemini-3.1-pro-from-output","duration_seconds":1.2}
EOF
exit 0
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new AntigravityCliAdapter({
        executablePath: tempScript,
        model: 'gemini-3.1-pro-configured'
      });

      const result = await adapter.generate({ prompt: 'test' });
      expect(result.metadata?.model).toBe('gemini-3.1-pro-from-output');
    } finally {
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('throws GenerationQuotaExceededError on 429 / RESOURCE_EXHAUSTED and parses retry-after', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-agy-quota-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
echo "Error 429 RESOURCE_EXHAUSTED: quota exceeded. Retry-After: 45" >&2
exit 1
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new AntigravityCliAdapter({ executablePath: tempScript });
      await expect(adapter.generate({ prompt: 'test' })).rejects.toMatchObject({
        name: 'GenerationQuotaExceededError',
        retryAfterSeconds: 45,
        provider: 'agy'
      });
    } finally {
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('redacts leaked API keys in CLI stderr error messages', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-agy-secret-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
echo "Auth failed for key AIzaSyDummySecretKeyValue1234567890" >&2
exit 1
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new AntigravityCliAdapter({ executablePath: tempScript });
      try {
        await adapter.generate({ prompt: 'test' });
        expect.unreachable('Expected AuthenticationOrConfigError');
      } catch (err) {
        expect(err).toBeInstanceOf(AuthenticationOrConfigError);
        expect((err as Error).message).not.toContain('AIzaSyDummySecretKeyValue1234567890');
        expect((err as Error).message).toContain('[REDACTED_KEY]');
      }
    } finally {
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('reports healthy checkHealth with model and mode for valid executable and unhealthy for missing binary', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-agy-health-${Date.now()}.sh`);
    await fs.writeFile(tempScript, '#!/bin/sh\necho "agy 1.0.0"\nexit 0\n', { mode: 0o755 });
    const prevKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'test-dummy-key-for-health-check';

    try {
      const healthyAdapter = new AntigravityCliAdapter({
        executablePath: tempScript,
        model: 'gemini-3.8-flash-high'
      });
      const healthy = await healthyAdapter.checkHealth();
      expect(healthy.status).toBe('healthy');
      expect(healthy.available).toBe(true);
      expect(healthy.provider).toBe('agy');
      expect(healthy.model).toBe('gemini-3.8-flash-high');
      expect(healthy.mode).toBe('live');

      const missingAdapter = new AntigravityCliAdapter({
        executablePath: '/tmp/non-existent-agy-health-bin',
        model: 'gemini-3.8-flash-high'
      });
      const unhealthy = await missingAdapter.checkHealth();
      expect(unhealthy.status).toBe('unhealthy');
      expect(unhealthy.available).toBe(false);
    } finally {
      if (prevKey === undefined) {
        delete process.env.GEMINI_API_KEY;
      } else {
        process.env.GEMINI_API_KEY = prevKey;
      }
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('inspectVisuals stages images into a temp dir passed via --add-dir, parses JSON observations, preserves hashes, and cleans up temp dir', async () => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const tempScript = path.join(os.tmpdir(), `mock-agy-vision-${id}.sh`);
    const captureFile = path.join(os.tmpdir(), `mock-agy-vision-args-${id}.txt`);
    const scriptContent = `#!/bin/sh
for arg in "$@"; do
  printf '%s\\n' "$arg" >> "${captureFile}"
done
cat << 'EOF'
{"conversation_id":"vis-1","status":"SUCCESS","response":"{\\"summary\\":\\"Inspected Morning dashboard screenshot.\\",\\"observations\\":[{\\"observationKey\\":\\"obs-morning\\",\\"screenId\\":\\"morning\\",\\"assetRelativePath\\":\\"Morning.png\\",\\"assetContentHash\\":\\"mutated-by-llm\\",\\"observedElements\\":[\\"Header sync status badge\\",\\"Do these first top-5 task list\\"],\\"potentialIssues\\":[\\"Check empty state copy\\"]}]}","duration_seconds":1.5}
EOF
exit 0
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new AntigravityCliAdapter({
        executablePath: tempScript,
        model: 'gemini-4-neon-high'
      });

      const expectedHash = 'a'.repeat(64);
      const pngBytes = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64'
      );

      const res = await adapter.inspectVisuals({
        prompt: 'Inspect screenshot',
        consentId: 'visconsent-1',
        images: [
          {
            assetId: 'asset-morning',
            relativePath: 'Morning.png',
            mimeType: 'image/png',
            contentHash: expectedHash,
            byteCount: pngBytes.byteLength,
            bytes: pngBytes
          }
        ]
      });

      expect(res.providerName).toBe('antigravity-cli');
      expect(res.providerMode).toBe('live');
      expect(res.summary).toBe('Inspected Morning dashboard screenshot.');
      expect(res.observations).toHaveLength(1);
      expect(res.observations[0]?.screenId).toBe('morning');
      expect(res.observations[0]?.assetRelativePath).toBe('Morning.png');
      // Always preserves authoritative input contentHash, never LLM-mutated hash
      expect(res.observations[0]?.assetContentHash).toBe(expectedHash);
      expect(res.observations[0]?.observedElements).toEqual([
        'Header sync status badge',
        'Do these first top-5 task list'
      ]);

      const capturedArgs = (await fs.readFile(captureFile, 'utf-8')).trim().split('\n');
      const addDirIdx = capturedArgs.indexOf('--add-dir');
      expect(addDirIdx).toBeGreaterThanOrEqual(0);
      const stagedDir = capturedArgs[addDirIdx + 1]!;
      expect(stagedDir).toContain('solutions-studio-visual-');
      // Verify temp directory was cleaned up in finally
      await expect(fs.access(stagedDir)).rejects.toThrow();
    } finally {
      await fs.unlink(tempScript).catch(() => {});
      await fs.unlink(captureFile).catch(() => {});
    }
  });
});
