import { describe, it, expect } from 'vitest';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import {
  EvaluationManifestDtoSchema,
  EvaluationFixtureDtoSchema
} from '@solutions-studio/contracts';
import { EvaluateRequirementsCompilerUseCase } from '../../../src/application/evaluation/EvaluateRequirementsCompilerUseCase.js';
import { loadManifest } from '../../../src/infrastructure/evaluation/loadManifest.js';
import { FilesystemRequirementsRepository } from '../../../src/infrastructure/persistence/filesystem/FilesystemRequirementsRepository.js';
import type { IGenerationGateway } from '../../../src/application/ports/generation/IGenerationGateway.js';

describe('Evaluation Corpus v3 (Adversarial Cross-Source Gap & Design Analysis)', () => {
  const manifestPath = path.resolve(process.cwd(), 'test/evaluation/manifests/corpus.v3.json');

  it('validates corpus.v3.json manifest and all 22 fixtures against contracts schemas', async () => {
    const rawManifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
    const manifest = EvaluationManifestDtoSchema.parse(rawManifest);
    expect(manifest.corpusVersion).toBe('v3.0');
    expect(manifest.fixtures.length).toBe(22);

    const manifestDir = path.dirname(manifestPath);
    for (const entry of manifest.fixtures) {
      const expectedPath = path.resolve(manifestDir, '..', entry.path, 'expected.json');
      const rawExpected = JSON.parse(await fs.readFile(expectedPath, 'utf8'));
      const fixture = EvaluationFixtureDtoSchema.parse(rawExpected);
      expect(fixture.fixtureId).toBe(entry.fixtureId);
    }
  });

  it('runs deterministic evaluation on v3 fixtures, enforces negative non-finding traps, and includes non-exhaustiveness statement', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'eval-v3-'));
    try {
      const useCase = new EvaluateRequirementsCompilerUseCase({
        corpusLoader: loadManifest,
        fixtureRepositoryFactory: async (_storeDir: string, fixtureId: string) => {
          const dir = path.join(tempDir, fixtureId);
          await fs.mkdir(dir, { recursive: true });
          return new FilesystemRequirementsRepository({ baseDir: dir });
        },
        gatewayFactory: async ({ fixture, lineageMap }) => {
          const gateway: IGenerationGateway = {
            async generate() {
              const requirements = fixture.expectedRequirements.map((req) => ({
                requirementKey: req.requirementKey,
                statement:
                  req.requirementKey === 'REQ-CAP-01'
                    ? 'The system must implement a webhook delivery retry queue worker for outbound webhook events.'
                    : req.requirementKey === 'REQ-INT-01'
                      ? 'The billing service integrates with the external ERP API to sync invoices.'
                      : req.requirementKey === 'REQ-NFR-01'
                        ? 'Invoice sync operations must be fast and highly available.'
                        : req.requirementKey === 'REQ-DIST-01'
                          ? 'The system must generate downloadable PDF invoice statements.'
                          : `Requirement ${req.requirementKey}`,
                category: req.category,
                origin: req.origin,
                evidence: req.evidence.map((e) => ({
                  sourceRevisionId:
                    lineageMap.declaredToCaptured.get(e.sourceRevisionId) ?? e.sourceRevisionId,
                  locator: e.locator
                }))
              }));
              return {
                text: JSON.stringify({ requirements, findings: [] })
              };
            }
          };
          return gateway;
        }
      });

      const result = await useCase.execute({
        manifestPath,
        provider: 'fixture-replay',
        storeDir: tempDir,
        runCrossSourceGapAnalysis: true
      });

      expect(result.report.corpusVersion).toBe('v3.0');
      const failed = result.report.fixtureResults.filter((f) => f.status === 'failed');
      expect(failed).toEqual([]);
      expect(result.report.aggregateScores.completedFixtures).toBe(22);
      expect(result.humanReport).toContain('no claim of exhaustive defect detection');

      const positiveV3FixtureIds = [
        'design-destructive-control-ambiguity',
        'design-policy-override-conflict',
        'capability-overlap-existing-repo',
        'cross-source-integration-and-nfr-gaps'
      ];
      for (const fixtureId of positiveV3FixtureIds) {
        const res = result.report.fixtureResults.find((f) => f.fixtureId === fixtureId);
        expect(res?.status).toBe('completed');
        if (res?.status === 'completed') {
          expect(res.executed.acceptedFindingCount).toBeGreaterThanOrEqual(1);
          const totalTp = Object.values(res.measured.score.findingsByCategory).reduce(
            (sum, c) => sum + c.truePositives,
            0
          );
          expect(totalTp, `Expected >= 1 TP for ${fixtureId}`).toBeGreaterThanOrEqual(1);
        }
      }

      const compliantTrap = result.report.fixtureResults.find(
        (f) => f.fixtureId === 'false-positive-design-compliant-destructive-control'
      );
      expect(compliantTrap?.status).toBe('completed');
      if (compliantTrap?.status === 'completed') {
        expect(compliantTrap.executed.acceptedFindingCount).toBe(0);
        const totalFp = Object.values(compliantTrap.measured.score.findingsByCategory).reduce(
          (sum, c) => sum + c.falsePositives,
          0
        );
        expect(totalFp).toBe(0);
        expect(compliantTrap.measured.score.unclassifiedFindingsCount).toBe(0);
      }

      const distinctCapTrap = result.report.fixtureResults.find(
        (f) => f.fixtureId === 'false-positive-distinct-capability-non-overlap'
      );
      expect(distinctCapTrap?.status).toBe('completed');
      if (distinctCapTrap?.status === 'completed') {
        expect(distinctCapTrap.executed.acceptedFindingCount).toBe(0);
        const totalFp = Object.values(distinctCapTrap.measured.score.findingsByCategory).reduce(
          (sum, c) => sum + c.falsePositives,
          0
        );
        expect(totalFp).toBe(0);
        expect(distinctCapTrap.measured.score.unclassifiedFindingsCount).toBe(0);
      }
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });
});
