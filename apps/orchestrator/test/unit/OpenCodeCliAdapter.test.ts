import { describe, it, expect } from 'vitest';
import { OpenCodeCliAdapter } from '../../src/infrastructure/generation/OpenCodeCliAdapter.js';
import {
  ExecutableNotFoundError,
  AuthenticationOrConfigError,
  GenerationQuotaExceededError,
  NonZeroExitError,
  MalformedOutputError,
  CliExecutionTimeoutError
} from '../../src/application/ports/generation/GenerationErrors.js';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';

describe('OpenCodeCliAdapter', () => {
  it('throws ExecutableNotFoundError when binary does not exist', async () => {
    const adapter = new OpenCodeCliAdapter({
      executablePath: '/tmp/non-existent-opencode-binary-xyz'
    });

    await expect(adapter.generate({ prompt: 'test' })).rejects.toThrow(ExecutableNotFoundError);
  });

  it('parses NDJSON stream and strips <think> blocks', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-opencode-ndjson-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
cat << 'EOF'
{"type":"step_start","timestamp":100}
{"type":"text","part":{"type":"text","text":"<think>Internal reasoning</think>\\ngraph TD;\\n  A-->B;"}}
{"type":"step_finish","part":{"tokens":{"input":15,"output":25,"total":40}}}
EOF
exit 0
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new OpenCodeCliAdapter({
        executablePath: tempScript
      });

      const result = await adapter.generate({ prompt: 'test' });
      expect(result.text).toBe('graph TD;\n  A-->B;');
      expect(result.metadata?.provider).toBe('opencode-cli');
      expect(result.metadata?.tokens?.total).toBe(40);
    } finally {
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('throws MalformedOutputError when structured NDJSON contains no text event', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-opencode-notext-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
cat << 'EOF'
{"type":"step_start","timestamp":100}
{"type":"step_finish","part":{"tokens":{"input":15,"output":0,"total":15}}}
EOF
exit 0
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new OpenCodeCliAdapter({
        executablePath: tempScript
      });

      await expect(adapter.generate({ prompt: 'test' })).rejects.toThrow(MalformedOutputError);
    } finally {
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('throws MalformedOutputError when text event contains only thinking tags and no usable text', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-opencode-onlythink-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
cat << 'EOF'
{"type":"step_start","timestamp":100}
{"type":"text","part":{"type":"text","text":"<think>Only thinking here, no response text</think>"}}
{"type":"step_finish","part":{"tokens":{"input":15,"output":10,"total":25}}}
EOF
exit 0
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new OpenCodeCliAdapter({
        executablePath: tempScript
      });

      await expect(adapter.generate({ prompt: 'test' })).rejects.toThrow(MalformedOutputError);
    } finally {
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('throws MalformedOutputError when output is empty', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-opencode-empty-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
exit 0
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new OpenCodeCliAdapter({
        executablePath: tempScript
      });

      await expect(adapter.generate({ prompt: 'test' })).rejects.toThrow(MalformedOutputError);
    } finally {
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('throws AuthenticationOrConfigError on credentials error', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-opencode-auth-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
echo "Error: authentication failed for provider. Token missing." >&2
exit 1
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new OpenCodeCliAdapter({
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
    const tempScript = path.join(os.tmpdir(), `mock-opencode-fail-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
echo "Unhandled crash" >&2
exit 99
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new OpenCodeCliAdapter({
        executablePath: tempScript
      });

      await expect(adapter.generate({ prompt: 'test' })).rejects.toThrow(NonZeroExitError);
    } finally {
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('throws CliExecutionTimeoutError when execution exceeds timeoutMs', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-opencode-sleep-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
sleep 2
exit 0
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new OpenCodeCliAdapter({
        executablePath: tempScript,
        defaultTimeoutMs: 100
      });

      await expect(adapter.generate({ prompt: 'test' })).rejects.toThrow(CliExecutionTimeoutError);
    } finally {
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('passes -m flag to spawned CLI args and populates metadata.model when model option is set', async () => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const tempScript = path.join(os.tmpdir(), `mock-opencode-model-${id}.sh`);
    const captureFile = path.join(os.tmpdir(), `mock-opencode-args-${id}.txt`);
    const scriptContent = `#!/bin/sh
for arg in "$@"; do
  printf '%s\\n' "$arg" >> "${captureFile}"
done
cat << 'EOF'
{"type":"step_start","timestamp":100}
{"type":"text","part":{"type":"text","text":"graph TD;\\n  A-->B;"}}
{"type":"step_finish","part":{"tokens":{"input":15,"output":25,"total":40}}}
EOF
exit 0
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new OpenCodeCliAdapter({
        executablePath: tempScript,
        model: 'minimax-coding-plan/MiniMax-M3'
      });

      const result = await adapter.generate({ prompt: 'generate diagram' });

      expect(result.text).toBe('graph TD;\n  A-->B;');
      expect(result.metadata?.model).toBe('minimax-coding-plan/MiniMax-M3');

      const capturedRaw = await fs.readFile(captureFile, 'utf-8');
      const capturedArgs = capturedRaw.trim().split('\n');

      expect(capturedArgs).toContain('-m');
      const mIndex = capturedArgs.indexOf('-m');
      expect(capturedArgs[mIndex + 1]).toBe('minimax-coding-plan/MiniMax-M3');
      // prompt is the last argument after -m <model>
      expect(capturedArgs.length).toBeGreaterThan(mIndex + 1);
    } finally {
      await fs.unlink(tempScript).catch(() => {});
      await fs.unlink(captureFile).catch(() => {});
    }
  });

  it('does not pass -m flag and leaves metadata.model undefined when model option is unset', async () => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const tempScript = path.join(os.tmpdir(), `mock-opencode-nomodel-${id}.sh`);
    const captureFile = path.join(os.tmpdir(), `mock-opencode-args-${id}.txt`);
    const scriptContent = `#!/bin/sh
for arg in "$@"; do
  printf '%s\\n' "$arg" >> "${captureFile}"
done
cat << 'EOF'
{"type":"step_start","timestamp":100}
{"type":"text","part":{"type":"text","text":"graph TD;\\n  A-->B;"}}
{"type":"step_finish","part":{"tokens":{"input":15,"output":25,"total":40}}}
EOF
exit 0
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new OpenCodeCliAdapter({
        executablePath: tempScript
      });

      const result = await adapter.generate({ prompt: 'generate diagram' });

      expect(result.text).toBe('graph TD;\n  A-->B;');
      expect(result.metadata?.model).toBeUndefined();

      const capturedRaw = await fs.readFile(captureFile, 'utf-8');
      const capturedArgs = capturedRaw.trim().split('\n');

      expect(capturedArgs).not.toContain('-m');
    } finally {
      await fs.unlink(tempScript).catch(() => {});
      await fs.unlink(captureFile).catch(() => {});
    }
  });

  it('populates metadata.model from NDJSON events when present', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-opencode-eventmodel-${Date.now()}.sh`);
    const scriptContent = `#!/bin/sh
cat << 'EOF'
{"type":"step_start","timestamp":100,"model":"streamed-provider/streamed-model-v2"}
{"type":"text","part":{"type":"text","text":"graph TD;\\n  A-->B;"}}
{"type":"step_finish","part":{"tokens":{"input":15,"output":25,"total":40}}}
EOF
exit 0
`;
    await fs.writeFile(tempScript, scriptContent, { mode: 0o755 });

    try {
      const adapter = new OpenCodeCliAdapter({
        executablePath: tempScript,
        model: 'configured-fallback-model'
      });

      const result = await adapter.generate({ prompt: 'generate diagram' });
      expect(result.metadata?.model).toBe('streamed-provider/streamed-model-v2');
    } finally {
      await fs.unlink(tempScript).catch(() => {});
    }
  });

  it('classifies NDJSON type=error events into GenerationQuotaExceededError and AuthenticationOrConfigError', async () => {
    const quotaScript = path.join(os.tmpdir(), `mock-opencode-ndjson-quota-${Date.now()}.sh`);
    await fs.writeFile(
      quotaScript,
      `#!/bin/sh
echo '{"type":"error","error":{"message":"429 insufficient_quota: rate limit reached"}}'
exit 0
`,
      { mode: 0o755 }
    );

    const authScript = path.join(os.tmpdir(), `mock-opencode-ndjson-auth-${Date.now()}.sh`);
    await fs.writeFile(
      authScript,
      `#!/bin/sh
echo '{"type":"error","error":{"data":{"message":"401 unauthorized: invalid api key sk-test1234567890abcdef"}}}'
exit 0
`,
      { mode: 0o755 }
    );

    try {
      const quotaAdapter = new OpenCodeCliAdapter({ executablePath: quotaScript });
      await expect(quotaAdapter.generate({ prompt: 'test' })).rejects.toThrow(
        GenerationQuotaExceededError
      );

      const authAdapter = new OpenCodeCliAdapter({ executablePath: authScript });
      try {
        await authAdapter.generate({ prompt: 'test' });
        expect.unreachable('Expected AuthenticationOrConfigError');
      } catch (err) {
        expect(err).toBeInstanceOf(AuthenticationOrConfigError);
        expect((err as Error).message).not.toContain('sk-test1234567890abcdef');
        expect((err as Error).message).toContain('[REDACTED_KEY]');
      }
    } finally {
      await fs.unlink(quotaScript).catch(() => {});
      await fs.unlink(authScript).catch(() => {});
    }
  });

  it('reports checkHealth status, model, and mode for opencode executable', async () => {
    const tempScript = path.join(os.tmpdir(), `mock-opencode-health-${Date.now()}.sh`);
    await fs.writeFile(tempScript, '#!/bin/sh\necho "opencode 0.1.0"\nexit 0\n', {
      mode: 0o755
    });
    const prevKey = process.env.OPENCODE_API_KEY;
    process.env.OPENCODE_API_KEY = 'test-dummy-key-for-health-check';

    try {
      const adapter = new OpenCodeCliAdapter({
        executablePath: tempScript,
        model: 'minimax-coding-plan/MiniMax-M3'
      });
      const report = await adapter.checkHealth();
      expect(report.status).toBe('healthy');
      expect(report.available).toBe(true);
      expect(report.provider).toBe('opencode');
      expect(report.model).toBe('minimax-coding-plan/MiniMax-M3');
      expect(report.mode).toBe('live');
    } finally {
      if (prevKey === undefined) {
        delete process.env.OPENCODE_API_KEY;
      } else {
        process.env.OPENCODE_API_KEY = prevKey;
      }
      await fs.unlink(tempScript).catch(() => {});
    }
  });
});
