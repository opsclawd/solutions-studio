import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  StructuredGenerationExhaustedError,
  StructuredGenerationRunner,
  extractJsonPayload
} from '../../../src/application/generation/index.js';
import type {
  GenerationRequest,
  IGenerationGateway
} from '../../../src/application/ports/generation/IGenerationGateway.js';
import type {
  IOperationalLogger,
  OperationalEvent
} from '../../../src/application/ports/observability/IOperationalLogger.js';

interface LoggedEvent {
  readonly event: OperationalEvent;
  readonly details: Record<string, unknown>;
  readonly options?: { level?: 'info' | 'warn' | 'error' };
}

function createMockLogger(): { logger: IOperationalLogger; events: LoggedEvent[] } {
  const events: LoggedEvent[] = [];
  return {
    events,
    logger: {
      log(event, details, options) {
        events.push({ event, details, options });
      }
    }
  };
}

const SampleSchema = z.object({
  title: z.string().trim().min(1),
  severity: z.enum(['low', 'high'])
});

describe('extractJsonPayload', () => {
  it('parses raw JSON, markdown-fenced JSON, and prose-wrapped JSON', () => {
    expect(extractJsonPayload('{"a":1}')).toEqual({
      ok: true,
      value: { a: 1 },
      jsonText: '{"a":1}'
    });

    expect(extractJsonPayload('```json\n{"a":2}\n```')).toEqual({
      ok: true,
      value: { a: 2 },
      jsonText: '{"a":2}'
    });

    expect(extractJsonPayload('```\n{"a":3}\n```')).toEqual({
      ok: true,
      value: { a: 3 },
      jsonText: '{"a":3}'
    });

    expect(extractJsonPayload('Here is the result:\n{"a":4}\nDone.')).toEqual({
      ok: true,
      value: { a: 4 },
      jsonText: '{"a":4}'
    });
  });

  it('returns an actionable error for empty or invalid JSON', () => {
    const emptyRes = extractJsonPayload('   ');
    expect(emptyRes.ok).toBe(false);

    const invalidRes = extractJsonPayload('not json at all');
    expect(invalidRes.ok).toBe(false);
    if (!invalidRes.ok) {
      expect(invalidRes.error).toContain('Output is not valid JSON');
    }
  });
});

describe('StructuredGenerationRunner', () => {
  it('parses valid fenced JSON on attempt 1 and emits structured success log', async () => {
    const { logger, events } = createMockLogger();
    const gateway: IGenerationGateway = {
      async generate() {
        return {
          text: '```json\n{"title":"Valid item","severity":"low"}\n```',
          metadata: { provider: 'openai', model: 'gpt-4o-mini' }
        };
      }
    };

    const runner = new StructuredGenerationRunner(gateway, logger);
    const result = await runner.run({
      operation: 'test-op',
      prompt: 'SECRET_PROMPT_BODY',
      schema: SampleSchema
    });

    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.data).toEqual({ title: 'Valid item', severity: 'low' });
      expect(result.attempts).toBe(1);
      expect(result.repairAttempts).toBe(0);
    }

    expect(events).toHaveLength(1);
    expect(events[0]?.event).toBe('generation.call.completed');
    expect(events[0]?.details).toMatchObject({
      operation: 'test-op',
      provider: 'openai',
      model: 'gpt-4o-mini',
      attemptCount: 1,
      repairAttempts: 0,
      status: 'success'
    });
    expect(typeof events[0]?.details.durationMs).toBe('number');
    expect(JSON.stringify(events[0])).not.toContain('SECRET_PROMPT_BODY');
    expect(JSON.stringify(events[0])).not.toContain('Valid item');
  });

  it('repairs malformed JSON on retry with standardized repair prompt', async () => {
    const { logger, events } = createMockLogger();
    const requests: GenerationRequest[] = [];
    let callCount = 0;

    const gateway: IGenerationGateway = {
      async generate(req) {
        requests.push(req);
        callCount += 1;
        if (callCount === 1) {
          return {
            text: '{broken json',
            metadata: { provider: 'anthropic', model: 'claude-sonnet' }
          };
        }
        return {
          text: '{"title":"Repaired item","severity":"high"}',
          metadata: { provider: 'anthropic', model: 'claude-sonnet' }
        };
      }
    };

    const runner = new StructuredGenerationRunner(gateway, logger);
    const result = await runner.run({
      operation: 'repair-json-op',
      prompt: 'Generate sample',
      temperature: 0.4,
      repairPromptHeader: 'HEADER_V1',
      schema: SampleSchema
    });

    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.data).toEqual({ title: 'Repaired item', severity: 'high' });
      expect(result.attempts).toBe(2);
      expect(result.repairAttempts).toBe(1);
    }

    expect(requests).toHaveLength(2);
    expect(requests[0]?.temperature).toBe(0.4);
    expect(requests[1]?.temperature).toBe(0);
    expect(requests[1]?.prompt).toContain('HEADER_V1');
    expect(requests[1]?.prompt).toContain('--- REPAIR REQUIRED ---');
    expect(requests[1]?.prompt).toContain('Validation error:');
    expect(requests[1]?.prompt).toContain('{broken json');
    expect(requests[1]?.prompt).toContain('Generate sample');

    expect(events).toHaveLength(1);
    expect(events[0]?.details).toMatchObject({
      operation: 'repair-json-op',
      attemptCount: 2,
      repairAttempts: 1,
      status: 'repaired'
    });
  });

  it('repairs Zod schema violations with path-annotated errors', async () => {
    const requests: GenerationRequest[] = [];
    let callCount = 0;

    const gateway: IGenerationGateway = {
      async generate(req) {
        requests.push(req);
        callCount += 1;
        if (callCount === 1) {
          return { text: '{"title":"","severity":"invalid-enum"}' };
        }
        return { text: '{"title":"Fixed","severity":"low"}' };
      }
    };

    const runner = new StructuredGenerationRunner(gateway);
    const result = await runner.run({
      operation: 'zod-repair-op',
      prompt: 'Generate sample',
      schema: SampleSchema
    });

    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.attempts).toBe(2);
      expect(result.repairAttempts).toBe(1);
    }
    expect(requests[1]?.prompt).toContain('title:');
    expect(requests[1]?.prompt).toContain('severity:');
  });

  it('repairs semantic validation failures and succeeds on retry', async () => {
    const requests: GenerationRequest[] = [];
    let callCount = 0;

    const gateway: IGenerationGateway = {
      async generate(req) {
        requests.push(req);
        callCount += 1;
        if (callCount === 1) {
          return { text: '{"title":"forbidden-word","severity":"low"}' };
        }
        return { text: '{"title":"allowed-word","severity":"low"}' };
      }
    };

    const runner = new StructuredGenerationRunner(gateway);
    const result = await runner.run({
      operation: 'semantic-repair-op',
      prompt: 'Generate sample',
      schema: SampleSchema,
      validateSemantic: (parsed) => {
        if (parsed.title === 'forbidden-word') {
          return {
            ok: false,
            errors: ['title must not be forbidden-word'],
            retryable: true
          };
        }
        return { ok: true, value: parsed };
      }
    });

    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.data.title).toBe('allowed-word');
      expect(result.attempts).toBe(2);
    }
    expect(requests[1]?.prompt).toContain('title must not be forbidden-word');
  });

  it('aborts immediately without retry when semantic validation returns retryable=false', async () => {
    class CustomNonRetryableError extends Error {
      constructor(message: string) {
        super(message);
        this.name = 'CustomNonRetryableError';
      }
    }

    const { logger, events } = createMockLogger();
    let callCount = 0;
    const gateway: IGenerationGateway = {
      async generate() {
        callCount += 1;
        return { text: '{"title":"bad","severity":"high"}' };
      }
    };

    const runner = new StructuredGenerationRunner(gateway, logger);
    await expect(
      runner.run({
        operation: 'non-retryable-op',
        prompt: 'Generate sample',
        schema: SampleSchema,
        validateSemantic: () => ({
          ok: false,
          errors: ['Fabricated citation'],
          retryable: false,
          cause: new CustomNonRetryableError('Fabricated citation')
        })
      })
    ).rejects.toThrow(CustomNonRetryableError);

    expect(callCount).toBe(1);
    expect(events).toHaveLength(1);
    expect(events[0]?.details).toMatchObject({
      operation: 'non-retryable-op',
      status: 'failed',
      failureStage: 'non-retryable',
      errorType: 'CustomNonRetryableError'
    });
    expect(events[0]?.options?.level).toBe('error');
  });

  it('throws StructuredGenerationExhaustedError when retries are exhausted', async () => {
    const { logger, events } = createMockLogger();
    let callCount = 0;
    const gateway: IGenerationGateway = {
      async generate() {
        callCount += 1;
        return { text: '{"title":"Valid","severity":"bad"}' };
      }
    };

    const runner = new StructuredGenerationRunner(gateway, logger);
    let caught: unknown;
    try {
      await runner.run({
        operation: 'exhausted-op',
        prompt: 'Generate sample',
        maxRepairAttempts: 2,
        schema: SampleSchema
      });
    } catch (err) {
      caught = err;
    }

    expect(callCount).toBe(3);
    expect(caught).toBeInstanceOf(StructuredGenerationExhaustedError);
    const exhausted = caught as StructuredGenerationExhaustedError;
    expect(exhausted.operation).toBe('exhausted-op');
    expect(exhausted.attempts).toBe(3);
    expect(exhausted.repairAttempts).toBe(2);
    expect(exhausted.failureStage).toBe('schema-validation');
    expect(exhausted.errors.length).toBeGreaterThan(0);

    expect(events).toHaveLength(1);
    expect(events[0]?.details).toMatchObject({
      operation: 'exhausted-op',
      attemptCount: 3,
      repairAttempts: 2,
      status: 'failed',
      failureStage: 'schema-validation'
    });
  });

  it('short-circuits with bypassed status when bypassPredicate returns true on attempt 0', async () => {
    const { logger, events } = createMockLogger();
    let callCount = 0;
    const gateway: IGenerationGateway = {
      async generate() {
        callCount += 1;
        return { text: 'graph TD; A-->B;' };
      }
    };

    const runner = new StructuredGenerationRunner(gateway, logger);
    const result = await runner.run({
      operation: 'bypass-op',
      prompt: 'Generate sample',
      bypassPredicate: (raw) => raw.trim().startsWith('graph '),
      schema: SampleSchema
    });

    expect(callCount).toBe(1);
    expect(result.status).toBe('bypassed');
    expect(result.repairAttempts).toBe(0);
    expect(events[0]?.details).toMatchObject({
      operation: 'bypass-op',
      status: 'bypassed',
      attemptCount: 1,
      repairAttempts: 0
    });
  });
});
