import type {
  IGenerationGateway,
  GenerationRequest,
  GenerationResult
} from '../../application/ports/generation/IGenerationGateway.js';

export class DeterministicFallbackGateway implements IGenerationGateway {
  private defaultResponse: string =
    'graph TD;\n  Start([Start Request]) --> Step1[Validate];\n  Step1 --> Complete([Complete]);';

  constructor(defaultResponse?: string) {
    if (defaultResponse) {
      this.defaultResponse = defaultResponse;
    }
  }

  async generate(request: GenerationRequest): Promise<GenerationResult> {
    const isFeatureInventoryExtraction = request.prompt.includes('FEATURE_INVENTORY_EXTRACTION_V1');
    const isClarificationProposal = request.prompt.includes('CLARIFICATION_PROPOSAL_GENERATION_V1');
    const isCrossSourceAnalysis = request.prompt.includes(
      'CROSS_SOURCE_GAP_AND_CONTRADICTION_ANALYSIS_V1'
    );
    const isRequirementsCompiler =
      !isFeatureInventoryExtraction &&
      !isClarificationProposal &&
      !isCrossSourceAnalysis &&
      request.prompt.toLowerCase().includes('requirements compiler');

    const isStory =
      request.prompt.toLowerCase().includes('gherkin') ||
      request.prompt.toLowerCase().includes('user story') ||
      request.prompt.toLowerCase().includes('story projection') ||
      request.prompt.toLowerCase().includes('acceptance criteria');

    const isOpenApi =
      request.prompt.toLowerCase().includes('openapi') ||
      request.prompt.toLowerCase().includes('api specification') ||
      request.prompt.toLowerCase().includes('api contract');

    const isSql =
      request.prompt.toLowerCase().includes('postgresql') ||
      request.prompt.toLowerCase().includes('sql ddl') ||
      request.prompt.toLowerCase().includes('relational schema');

    const isPrototype =
      request.prompt.toLowerCase().includes('prototype') ||
      request.prompt.toLowerCase().includes('@baseline');

    const isStateDiagram =
      request.prompt.toLowerCase().includes('state-diagram') ||
      request.prompt.toLowerCase().includes('state diagram');

    let text: string;
    if (isFeatureInventoryExtraction) {
      text = this.buildFeatureInventoryExtractionResponse(request.prompt);
    } else if (isClarificationProposal) {
      text = this.buildClarificationProposalResponse(request.prompt);
    } else if (isCrossSourceAnalysis) {
      text = JSON.stringify({ findings: [] });
    } else if (isRequirementsCompiler) {
      text = this.buildRequirementsCompilerResponse(request.prompt);
    } else if (isStory) {
      const baselineMatch = request.prompt.match(/baseline\s+([A-Za-z0-9_-]+)/i);
      const baselineId = baselineMatch ? baselineMatch[1] : 'BASE-001';
      const reqMatches = [...request.prompt.matchAll(/-\s*\[([A-Za-z0-9_-]+)\]/g)].map((m) => m[1]);
      const revisions = reqMatches.length > 0 ? reqMatches : ['REQ-001-R1'];

      const polMatches = [
        ...request.prompt.matchAll(/(?:#|--)?\s*@policy-constraints\s+([^\r\n]+)/g)
      ];
      let polHeader = '';
      let firstPol = '';
      if (polMatches.length > 0) {
        const rawPols = polMatches[0][1].trim();
        polHeader = `\n# @policy-constraints ${rawPols}`;
        firstPol = rawPols.split(/[\s,]+/)[0];
      }

      const edMatches = [
        ...request.prompt.matchAll(/(?:#|--)?\s*@engineering-decisions\s+([^\r\n]+)/g)
      ];
      let edHeader = '';
      if (edMatches.length > 0) {
        edHeader = `\n# @engineering-decisions ${edMatches[0][1].trim()}`;
      }

      const polTag = firstPol ? ` @policy-constraints:${firstPol}` : '';
      const scenario2 =
        revisions.length > 1
          ? `\n  @requirements:${revisions[1]}\n  Scenario: Secondary execution path\n    Given the prerequisites are satisfied\n    When the secondary operation is requested\n    Then the operation completes without error`
          : '';

      text = [
        '```gherkin',
        `# @baseline ${baselineId}`,
        `# @requirements ${revisions.join(', ')}${polHeader}${edHeader}`,
        '',
        'Feature: Auto-Generated Baseline Story',
        '  As a verified actor',
        '  I want to execute required baseline capabilities',
        '  So that business intent and constraints are fulfilled',
        '',
        `  @requirements:${revisions[0]}${polTag}`,
        '  Scenario: Primary execution path',
        '    Given the system is in a valid state',
        '    When the primary workflow is triggered',
        '    Then expected results are produced successfully' + scenario2,
        '```'
      ].join('\n');
    } else if (isOpenApi) {
      const baselineMatch = request.prompt.match(/baseline\s+([A-Za-z0-9_-]+)/i);
      const baselineId = baselineMatch ? baselineMatch[1] : 'BASE-001';
      const reqMatches = [...request.prompt.matchAll(/-\s*\[([A-Za-z0-9_-]+)\]/g)].map((m) => m[1]);
      const revisions = reqMatches.length > 0 ? reqMatches.join(', ') : 'REQ-001-R1';

      const polMatches = [...request.prompt.matchAll(/#\s*@policy-constraints\s+([^\r\n]+)/g)];
      let polHeader = '';
      if (polMatches.length > 0) {
        polHeader = `\n# @policy-constraints ${polMatches[0][1].trim()}`;
      }

      const edMatches = [...request.prompt.matchAll(/#\s*@engineering-decisions\s+([^\r\n]+)/g)];
      let edHeader = '';
      if (edMatches.length > 0) {
        edHeader = `\n# @engineering-decisions ${edMatches[0][1].trim()}`;
      }

      text = [
        '```yaml',
        `# @baseline ${baselineId}`,
        `# @requirements ${revisions}${polHeader}${edHeader}`,
        'openapi: 3.1.0',
        'info:',
        '  title: Auto-Generated Baseline API',
        '  version: 1.0.0',
        'paths:',
        '  /health:',
        '    get:',
        '      operationId: getHealthStatus',
        '      responses:',
        "        '200':",
        '          description: Health check OK',
        '          content:',
        '            application/json:',
        '              schema:',
        '                type: object',
        '                properties:',
        '                  status:',
        '                    type: string',
        '```'
      ].join('\n');
    } else if (isSql) {
      const baselineMatch = request.prompt.match(/baseline\s+([A-Za-z0-9_-]+)/i);
      const baselineId = baselineMatch ? baselineMatch[1] : 'BASE-001';
      const reqMatches = [...request.prompt.matchAll(/-\s*\[([A-Za-z0-9_-]+)\]/g)].map((m) => m[1]);
      const revisions = reqMatches.length > 0 ? reqMatches.join(', ') : 'REQ-001-R1';

      const polMatches = [...request.prompt.matchAll(/--\s*@policy-constraints\s+([^\r\n]+)/g)];
      let polHeader = '';
      if (polMatches.length > 0) {
        polHeader = `\n-- @policy-constraints ${polMatches[0][1].trim()}`;
      }

      const edMatches = [...request.prompt.matchAll(/--\s*@engineering-decisions\s+([^\r\n]+)/g)];
      let edHeader = '';
      if (edMatches.length > 0) {
        edHeader = `\n-- @engineering-decisions ${edMatches[0][1].trim()}`;
      }

      text = [
        '```sql',
        `-- @baseline ${baselineId}`,
        `-- @requirements ${revisions}${polHeader}${edHeader}`,
        'CREATE TABLE accounts (',
        '  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),',
        '  email TEXT NOT NULL UNIQUE',
        ');',
        '```'
      ].join('\n');
    } else if (isPrototype) {
      const baselineMatch = request.prompt.match(/baseline\s+([A-Za-z0-9_-]+)/i);
      const baselineId = baselineMatch ? baselineMatch[1] : 'BASE-001';
      const reqMatches = [...request.prompt.matchAll(/-\s*\[([A-Za-z0-9_-]+)\]/g)].map((m) => m[1]);
      const revisions = reqMatches.length > 0 ? reqMatches.join(', ') : 'REQ-001-R1';

      text = [
        '/**',
        ` * @baseline ${baselineId}`,
        ` * @requirements ${revisions}`,
        ' */',
        "import React, { useState } from 'react';",
        '',
        'export default function PrototypeComponent() {',
        '  const [count, setCount] = useState(0);',
        '  return (',
        '    <div className="p-4 bg-white rounded shadow">',
        '      <h1 className="text-lg font-bold">Interactive Prototype</h1>',
        '      <p className="text-sm text-gray-600">Counter: {count}</p>',
        '      <button',
        '        onClick={() => setCount((c) => c + 1)}',
        '        className="mt-2 px-3 py-1 bg-blue-600 text-white rounded text-sm"',
        '      >',
        '        Increment',
        '      </button>',
        '    </div>',
        '  );',
        '}'
      ].join('\n');
    } else if (isStateDiagram) {
      text =
        'stateDiagram-v2\n  [*] --> Idle\n  Idle --> Processing: Submit\n  Processing --> Success: Complete\n  Success --> [*]';
    } else {
      text = this.defaultResponse;
    }

    return {
      text,
      metadata: {
        provider: 'fake',
        model: 'deterministic-fallback',
        durationMs: 1
      }
    };
  }

  async checkHealth(): Promise<{
    status: 'healthy';
    provider: string;
    available: boolean;
    mode: 'fixture';
    model: string;
  }> {
    return {
      status: 'healthy',
      provider: 'fake',
      available: true,
      mode: 'fixture',
      model: 'deterministic-fallback'
    };
  }

  private buildClarificationProposalResponse(prompt: string): string {
    const startIdx = prompt.indexOf('<<<UNTRUSTED_EVIDENCE>>>');
    const endIdx = prompt.lastIndexOf('<<<UNTRUSTED_EVIDENCE>>>');
    if (startIdx === -1 || endIdx <= startIdx) {
      return JSON.stringify({ proposals: [] });
    }
    const rawJson = prompt.slice(startIdx + '<<<UNTRUSTED_EVIDENCE>>>'.length, endIdx).trim();
    try {
      const parsed = JSON.parse(rawJson) as {
        groups?: Array<{
          groupKey: string;
          findings: Array<{
            id: string;
            type: string;
            impact?: string;
            rationale?: string;
            affectedRequirementRevisions?: string[];
            evidence?: Array<{ sourceRevisionId: string; locator: string }>;
          }>;
          affectedRequirements?: Array<{ id: string; statement: string }>;
          designReferences?: Array<{
            designArtifactId: string;
            designRevisionId: string;
            revisionNumber: number;
            screenId?: string;
            regionRef?: string;
          }>;
        }>;
      };

      const proposals = (parsed.groups ?? []).map((g, idx) => {
        const findingIds = g.findings.map((f) => f.id);
        const allEvidence = g.findings.flatMap((f) => f.evidence ?? []);
        const firstEvidence = allEvidence[0] ?? {
          sourceRevisionId: 'src-unknown',
          locator: '#L1'
        };
        const reqIds = Array.from(
          new Set(g.findings.flatMap((f) => f.affectedRequirementRevisions ?? []))
        );
        const designRefs = g.designReferences ?? [];
        const isDesignRelated =
          designRefs.length > 0 ||
          g.findings.some(
            (f) => f.type === 'design-conflict' || f.type === 'design-interaction-ambiguity'
          );

        const primaryType = g.findings[0]?.type ?? 'contradiction';
        const question = isDesignRelated
          ? `How should the design conflict (${primaryType}) be resolved between visual intent and canonical behavior?`
          : `How should the blocking ${primaryType} across ${findingIds.length} finding(s) be resolved?`;

        return {
          groupKey: g.groupKey,
          findingIds,
          affectedRequirementRevisionIds: reqIds,
          affectedScopeSummary:
            reqIds.length > 0
              ? `Affects requirement revision(s): ${reqIds.join(', ')}`
              : `Affects ${findingIds.length} blocking finding(s)`,
          authorityClass: 'material-product-decision',
          requiresFounderDecision: true,
          question,
          whyMaterial:
            g.findings[0]?.impact ??
            g.findings[0]?.rationale ??
            `Resolving ${primaryType} is required before baseline approval.`,
          alternatives: [
            {
              id: `alt-${idx + 1}-a`,
              label: isDesignRelated
                ? 'Align canonical behavior to match design'
                : 'Enforce strict canonical rule',
              description: isDesignRelated
                ? 'Update requirement behavior to match the referenced design artifact.'
                : 'Adopt the stricter policy/requirement constraint and update conflicting sources.',
              tradeoffs: ['Preserves existing visual or strict policy intent; may require rework.'],
              ...(isDesignRelated ? { designAction: 'change-behavior' } : {})
            },
            {
              id: `alt-${idx + 1}-b`,
              label: isDesignRelated
                ? 'Update design to match canonical behavior'
                : 'Relax or scope exception explicitly',
              description: isDesignRelated
                ? 'Revise the design artifact to align with canonical product requirements.'
                : 'Document an explicit scoped exception with founder sign-off.',
              tradeoffs: ['Requires design or policy revision; avoids downstream ambiguity.'],
              ...(isDesignRelated ? { designAction: 'change-design' } : {})
            }
          ],
          recommendedAlternativeId: `alt-${idx + 1}-a`,
          recommendationRationale:
            'Recommended option minimizes cross-source divergence while keeping scope bounded.',
          recommendationTradeoffs: ['Requires explicit founder confirmation before baseline lock.'],
          evidence: allEvidence.length > 0 ? allEvidence : [firstEvidence],
          establishedFacts: [
            {
              statement: `Finding(s) ${findingIds.join(', ')} flagged ${primaryType} against grounded evidence.`,
              evidence: [firstEvidence]
            }
          ],
          explicitAssumptions: [
            'Assumes current pinned context manifest reflects the intended release scope.'
          ],
          isDesignRelated,
          ...(isDesignRelated ? { designResolutionImpact: 'both' } : {}),
          designReferences: designRefs
        };
      });

      return JSON.stringify({ proposals });
    } catch {
      return JSON.stringify({ proposals: [] });
    }
  }

  private buildRequirementsCompilerResponse(prompt: string): string {
    const sections = prompt.split(
      /(?=^### (?:Source Revision|Design Companion Source Revision|Repository Snapshot): )/m
    );
    const requirements: Array<Record<string, unknown>> = [];
    let counter = 1;

    for (const section of sections) {
      const headerMatch = section.match(
        /^### (?:Source Revision|Design Companion Source Revision|Repository Snapshot): ([^\r\n]+)/m
      );
      if (!headerMatch) continue;
      const sourceRevisionId = headerMatch[1].trim();
      const availIdx = section.indexOf('Available Locators:');
      if (availIdx === -1) continue;
      const afterAvail = section.slice(availIdx);
      const endIdx = afterAvail.search(/\r?\n(?:<<<|###|Binary Assets)/);
      const locBlock = endIdx === -1 ? afterAvail : afterAvail.slice(0, endIdx);

      const locMatches = [
        ...locBlock.matchAll(/^\s*-\s*Locator:\s*"([^"]+)"[^\r\n]*?:\s*"([^"]*)"/gm)
      ];
      for (const m of locMatches.slice(0, 2)) {
        const locator = m[1];
        const excerpt = m[2].trim() || `Requirement from ${locator}`;
        let origin: 'EXPLICIT' | 'INFERRED' = 'EXPLICIT';
        let evidenceBasis = 'explicit-source';

        if (locator.includes('#observation:')) {
          origin = 'EXPLICIT';
          evidenceBasis = 'design-observed-element';
        } else if (locator.startsWith('design:') && locator.includes(':file:')) {
          origin = 'EXPLICIT';
          evidenceBasis = 'design-observed-element';
        } else if (locator.startsWith('design:')) {
          origin = 'INFERRED';
          evidenceBasis = 'design-inferred-behavior';
        } else if (locator.startsWith('repo:')) {
          origin = 'INFERRED';
          evidenceBasis = 'inferred-from-evidence';
        }

        requirements.push({
          requirementKey: `REQ-DET-${counter++}`,
          statement: excerpt.length >= 8 ? excerpt : `System must satisfy: ${excerpt}`,
          category: 'business-rule',
          origin,
          evidenceBasis,
          evidence: [{ sourceRevisionId, locator }],
          rationale: `Compiled deterministically from ${locator}`
        });
      }
    }

    if (requirements.length === 0) {
      requirements.push({
        requirementKey: 'REQ-DET-1',
        statement: 'System shall support the requested feature intent with traceable scope.',
        category: 'business-rule',
        origin: 'GENERATED_PROPOSAL',
        evidenceBasis: 'proposed-default',
        evidence: [],
        rationale: 'Fallback proposal when no locators were extracted'
      });
    }

    return JSON.stringify({ requirements, findings: [] }, null, 2);
  }

  private buildFeatureInventoryExtractionResponse(prompt: string): string {
    const blockRegex =
      /\[BLOCK\s+sourceRevisionId="([^"]+)"\s+locator="([^"]+)"\s+heading="([^"]*)"\s+lines="[^"]*"\]\r?\n([\s\S]*?)\r?\n\[\/BLOCK\]/g;
    const features: Array<{
      title: string;
      conciseOutcome: string;
      targetUsers: string[];
      proposedGroup?: string;
      sourcePriority?: {
        statedLabel: string;
        sourceRevisionId: string;
        locator: string;
        sourceExcerpt: string;
      } | null;
      confidence: 'high' | 'medium' | 'low';
      unknowns: string[];
      evidence: Array<{
        sourceRevisionId: string;
        locator: string;
        sourceWording: string;
      }>;
    }> = [];

    for (const match of prompt.matchAll(blockRegex)) {
      const sourceRevisionId = match[1]!;
      const locator = match[2]!;
      const heading = match[3] || 'General';
      const body = match[4]!;
      const lines = body
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.startsWith('#'));

      for (const line of lines) {
        const cleaned = line.replace(/^[-*•\d.)]+\s*/, '').trim();
        if (cleaned.length < 4) {
          continue;
        }
        const priorityMatch = /\bPriority:\s*([A-Za-z0-9_-]+)/i.exec(cleaned);
        const targetUserMatch = /\b(?:for|as\s+an?)\s+([A-Za-z][A-Za-z0-9\s-]{2,30})/i.exec(
          cleaned
        );
        const isSparse = cleaned.split(/\s+/).length < 5;
        const titleBase = cleaned.replace(/[.\s]*\bPriority:\s*[A-Za-z0-9_-]+/gi, '').trim();
        const title = titleBase.length > 80 ? `${titleBase.slice(0, 77).trim()}...` : titleBase;
        features.push({
          title,
          conciseOutcome: cleaned,
          targetUsers: targetUserMatch ? [targetUserMatch[1]!.trim()] : [],
          proposedGroup: heading !== 'Document' ? heading : undefined,
          sourcePriority: priorityMatch
            ? {
                statedLabel: priorityMatch[1]!,
                sourceRevisionId,
                locator,
                sourceExcerpt: cleaned
              }
            : null,
          confidence: isSparse ? 'low' : 'medium',
          unknowns: isSparse
            ? ['Sparse wish list item; scope and target users need clarification']
            : [],
          evidence: [
            {
              sourceRevisionId,
              locator,
              sourceWording: cleaned
            }
          ]
        });
      }
    }

    return JSON.stringify({ features, overlaps: [], warnings: [] }, null, 2);
  }
}
