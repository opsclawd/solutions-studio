import type {
  IGenerationGateway,
  GenerationRequest,
  GenerationResult
} from '../../application/ports/generation/IGenerationGateway.js';

export class DeterministicFallbackGateway implements IGenerationGateway {
  readonly capabilities = Object.freeze({ supportsImageInput: false as const });
  private defaultResponse: string =
    'graph TD;\n  Start([Start Request]) --> Step1[Validate];\n  Step1 --> Complete([Complete]);';

  constructor(defaultResponse?: string) {
    if (defaultResponse) {
      this.defaultResponse = defaultResponse;
    }
  }

  async generate(request: GenerationRequest): Promise<GenerationResult> {
    const isEpicIndependentReview = request.prompt.includes('EPIC_INDEPENDENT_REVIEW_V1');
    const isEpicBoundedRemediation = request.prompt.includes('EPIC_BOUNDED_REMEDIATION_V1');
    const isEpicStorySetDecomposition = request.prompt.includes('EPIC_STORY_SET_DECOMPOSITION_V1');
    const isEpicBehavioralSpec = request.prompt.includes('EPIC_BEHAVIORAL_SPEC_COMPILATION_V1');
    const isFeatureInventoryExtraction = request.prompt.includes('FEATURE_INVENTORY_EXTRACTION_V1');
    const isCapabilityBacklogAlignment = request.prompt.includes('CAPABILITY_BACKLOG_ALIGNMENT_V1');
    const isFeaturePrioritization = request.prompt.includes(
      'FEATURE_PRIORITY_DEPENDENCY_PROPOSAL_V1'
    );
    const isRoadmapGeneration = request.prompt.includes('ROADMAP_GENERATION_V1');
    const isClarificationProposal = request.prompt.includes('CLARIFICATION_PROPOSAL_GENERATION_V1');
    const isCrossSourceAnalysis = request.prompt.includes(
      'CROSS_SOURCE_GAP_AND_CONTRADICTION_ANALYSIS_V1'
    );
    const isRequirementsCompiler =
      !isFeatureInventoryExtraction &&
      !isCapabilityBacklogAlignment &&
      !isFeaturePrioritization &&
      !isRoadmapGeneration &&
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
    if (isEpicIndependentReview) {
      text = JSON.stringify({ findings: [] });
    } else if (isEpicBoundedRemediation) {
      text = JSON.stringify({ repairs: [] });
    } else if (isEpicStorySetDecomposition) {
      text = this.buildEpicStorySetDecompositionResponse(request.prompt);
    } else if (isEpicBehavioralSpec) {
      text = this.buildEpicBehavioralSpecResponse(request.prompt);
    } else if (isFeatureInventoryExtraction) {
      text = this.buildFeatureInventoryExtractionResponse(request.prompt);
    } else if (isCapabilityBacklogAlignment) {
      text = this.buildCapabilityBacklogAlignmentResponse(request.prompt);
    } else if (isFeaturePrioritization) {
      text = this.buildFeaturePrioritizationResponse(request.prompt);
    } else if (isRoadmapGeneration) {
      text = this.buildRoadmapGenerationResponse(request.prompt);
    } else if (isClarificationProposal) {
      text = this.buildClarificationProposalResponse(request.prompt);
    } else if (isCrossSourceAnalysis) {
      text = JSON.stringify({ findings: [] });
    } else if (isRequirementsCompiler) {
      text = this.buildRequirementsCompilerResponse(request.prompt);
    } else if (isStory) {
      const baselineMatch = request.prompt.match(/baseline(?:\s+id)?[:\s]+([A-Za-z0-9_-]+)/i);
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
      const baselineMatch = request.prompt.match(/baseline(?:\s+id)?[:\s]+([A-Za-z0-9_-]+)/i);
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
      const baselineMatch = request.prompt.match(/baseline(?:\s+id)?[:\s]+([A-Za-z0-9_-]+)/i);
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
      const baselineMatch = request.prompt.match(/baseline(?:\s+id)?[:\s]+([A-Za-z0-9_-]+)/i);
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

  private buildCapabilityBacklogAlignmentResponse(prompt: string): string {
    const availabilityMatch = /SNAPSHOT_AVAILABILITY:\s*(\S+)/.exec(prompt);
    const snapshotAvailability = availabilityMatch?.[1] ?? 'partial';

    const capRegex =
      /^- \[([^\]]+)\]\s+\(([^)]+)\)\s+([^:]+):\s*([^\n]+)\s+\[citations:\s*([^\]]*)\]/gm;
    const capabilities: Array<{
      id: string;
      classification: string;
      name: string;
      summary: string;
      citationsRaw: string;
    }> = [];
    for (const m of prompt.matchAll(capRegex)) {
      capabilities.push({
        id: m[1]!,
        classification: m[2]!,
        name: m[3]!,
        summary: m[4]!,
        citationsRaw: m[5]!
      });
    }

    const fileRegex = /^- (\S+)\s+\[([^\]]+)\]/gm;
    const files: Array<{ path: string; category: string }> = [];
    for (const m of prompt.matchAll(fileRegex)) {
      files.push({ path: m[1]!, category: m[2]! });
    }
    const implCategories = new Set([
      'schema',
      'api',
      'test',
      'source',
      'design_tokens',
      'design_theme',
      'ui_component',
      'ui_route',
      'ui_test',
      'package_manifest'
    ]);

    const featureRegex = /\[FEATURE id="([^"]+)"\]\r?\n([\s\S]*?)\r?\n\[\/FEATURE\]/g;
    const alignments: Array<Record<string, unknown>> = [];

    for (const m of prompt.matchAll(featureRegex)) {
      const featureId = m[1]!;
      const body = m[2]!;
      const title = /^title:\s*(.+)$/m.exec(body)?.[1]?.trim() ?? '';
      const outcome = /^outcome:\s*(.+)$/m.exec(body)?.[1]?.trim() ?? '';
      const tokens = `${title} ${outcome}`
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length > 3);

      const matchedCap = capabilities.find((c) => {
        const capText = `${c.name} ${c.summary}`.toLowerCase();
        return tokens.filter((t) => capText.includes(t)).length >= 2;
      });

      const matchedImplFiles = files.filter(
        (f) =>
          implCategories.has(f.category) && tokens.some((t) => f.path.toLowerCase().includes(t))
      );

      const openIssueMatch = /\* issue#(\d+)\s+\[open\]/i.exec(body);
      const closedIssueMatch = /\* issue#(\d+)\s+\[closed\]/i.exec(body);

      if (matchedCap && matchedCap.classification === 'observed_implementation') {
        const citations: Array<Record<string, unknown>> = [
          { kind: 'capability-entry', entryId: matchedCap.id }
        ];
        if (matchedImplFiles[0]) {
          citations.push({ kind: 'file', path: matchedImplFiles[0].path });
        }
        const isPartial =
          matchedCap.summary.toLowerCase().includes('partial') ||
          outcome.toLowerCase().includes('audit') ||
          outcome.toLowerCase().includes('export');
        if (isPartial) {
          alignments.push({
            featureId,
            classification: 'partial',
            confidence: 'medium',
            rationale: `Observed capability '${matchedCap.name}' partially implements '${title}'.`,
            gaps: [`Remaining scope from '${title}' not yet covered by '${matchedCap.name}'.`],
            suggestedDelta: `Extend '${matchedCap.name}' to cover remaining gaps for '${title}'.`,
            uncertaintyReasons: [],
            citations,
            disagreements: [],
            trackerOverlaps: []
          });
        } else {
          alignments.push({
            featureId,
            classification: 'implemented',
            confidence: 'high',
            rationale: `Observed capability '${matchedCap.name}' matches '${title}' with implementation evidence.`,
            gaps: [],
            uncertaintyReasons: [],
            citations,
            disagreements: [],
            trackerOverlaps: []
          });
        }
      } else if (openIssueMatch) {
        const issueNum = Number(openIssueMatch[1]);
        alignments.push({
          featureId,
          classification: 'planned',
          confidence: 'medium',
          rationale: `Open tracker issue #${issueNum} plans work matching '${title}'.`,
          gaps: [],
          uncertaintyReasons: [],
          citations: [{ kind: 'issue', number: issueNum }],
          disagreements: [],
          trackerOverlaps: []
        });
      } else if (closedIssueMatch) {
        const issueNum = Number(closedIssueMatch[1]);
        alignments.push({
          featureId,
          classification: 'unknown',
          confidence: 'low',
          rationale: `Closed issue #${issueNum} mentions '${title}', but no observed implementation evidence was found.`,
          gaps: [],
          uncertaintyReasons: [
            `Closed issue #${issueNum} without observed code/test evidence cannot prove implementation.`
          ],
          citations: [{ kind: 'issue', number: issueNum }],
          disagreements: [
            {
              kind: 'closed-issue-vs-code',
              summary: `Issue #${issueNum} is closed, but no implementation file evidence was observed.`,
              severity: 'medium'
            }
          ],
          trackerOverlaps: []
        });
      } else if (snapshotAvailability === 'complete') {
        alignments.push({
          featureId,
          classification: 'new',
          confidence: 'medium',
          rationale: `No existing capability or open tracker item matched '${title}' in the complete snapshot.`,
          gaps: [],
          suggestedDelta: `Implement '${title}': ${outcome}`,
          uncertaintyReasons: [],
          citations: [],
          disagreements: [],
          trackerOverlaps: []
        });
      } else {
        alignments.push({
          featureId,
          classification: 'unknown',
          confidence: 'low',
          rationale: `Snapshot availability is '${snapshotAvailability}'; cannot rule out existing implementation.`,
          gaps: [],
          uncertaintyReasons: [
            `Snapshot availability is '${snapshotAvailability}'; missing coverage prevents classifying as new.`
          ],
          citations: [],
          disagreements: [],
          trackerOverlaps: []
        });
      }
    }

    return JSON.stringify({ alignments }, null, 2);
  }

  private buildFeaturePrioritizationResponse(prompt: string): string {
    const goalsSection =
      prompt.split('BUSINESS GOALS:\n')[1]?.split('\n\nSTRATEGY & FEEDBACK SOURCES:')[0] ?? '';
    const sourcesSection =
      prompt.split('STRATEGY & FEEDBACK SOURCES:\n')[1]?.split('\n\nFEATURES:')[0] ?? '';
    const featuresSection =
      prompt.split('FEATURES:\n')[1]?.split('\n<<<END_UNTRUSTED_PRODUCT_DATA>>>')[0] ?? '';

    const goalIds = [...goalsSection.matchAll(/^- \[([^\]]+)\]/gm)].map((m) => m[1]);
    const sourceRevIds = [...sourcesSection.matchAll(/^- \[([^\]]+)\]/gm)].map((m) => m[1]);
    const featureEntries = [
      ...featuresSection.matchAll(/^- \[([^\]]+)\]\s+([^:]+):\s+([^\n]+)/gm)
    ].map((m) => ({
      featureId: m[1],
      title: m[2].trim(),
      details: m[3].trim()
    }));

    const hasCycleFixture = prompt.includes('@fixture-cycle');
    const hasFinancialFixture = prompt.includes('@fixture-financial');
    const hasTradeoffFixture = prompt.includes('@fixture-tradeoff');
    const hasGoalOrSource = goalIds.length > 0 || sourceRevIds.length > 0;

    const priorities = featureEntries.map((f, idx) => {
      const rank = idx + 1;
      const tier = idx === 0 ? 'must-have' : idx === 1 ? 'high' : 'medium';
      const baseRationale =
        hasFinancialFixture && idx === 0
          ? `Expected $1.5M ARR and 250% ROI in Q4 2026 for '${f.title}'.`
          : `Advisory rank ${rank} for '${f.title}' based on ${hasGoalOrSource ? 'pinned business goals and strategy sources' : 'feature outcome description with missing goal evidence'}.`;

      return {
        featureId: f.featureId,
        priorityTier: tier,
        proposedRank: rank,
        qualitativeEffort: idx === 0 ? 'm' : 's',
        uncertaintyLevel: hasGoalOrSource ? 'medium' : 'high',
        confidence: hasGoalOrSource ? 'medium' : 'low',
        rationale: baseRationale,
        scoringDimensions: {
          businessGoalAlignment: {
            level: goalIds.length > 0 ? 'strong' : 'unknown',
            citedGoalIds: goalIds.slice(0, 2),
            citedSourceRevisionIds: sourceRevIds.slice(0, 1),
            rationale:
              goalIds.length > 0
                ? `Supports business goal(s): ${goalIds.slice(0, 2).join(', ')}.`
                : 'No active business goals supplied.'
          },
          customerNeed: {
            level: sourceRevIds.length > 0 ? 'high' : 'unknown',
            citedSourceRevisionIds: sourceRevIds.slice(0, 1),
            rationale:
              sourceRevIds.length > 0
                ? 'Grounded in active product source feedback.'
                : 'No customer feedback source revision cited.'
          },
          riskProfile: {
            level: 'medium',
            rationale: 'Qualitative delivery and integration risk assessed without numeric dates.'
          },
          strategicValue: {
            level: idx === 0 ? 'high' : 'medium',
            rationale: 'Strategic foundation for downstream product capabilities.'
          },
          capabilityGapSummary: 'Aligned against current capability inventory.',
          explicitConstraints: []
        },
        missingEvidence: hasGoalOrSource
          ? []
          : ['No active business goals or strategy sources provided'],
        explicitAssumptions: []
      };
    });

    const dependencies: {
      prerequisiteFeatureId: string;
      dependentFeatureId: string;
      edgeType: string;
      rationale: string;
      citedGoalIds: string[];
      citedSourceRevisionIds: string[];
      missingEvidence: string[];
      confidence: string;
    }[] = [];

    if (featureEntries.length >= 2) {
      dependencies.push({
        prerequisiteFeatureId: featureEntries[0].featureId,
        dependentFeatureId: featureEntries[1].featureId,
        edgeType: 'hard-prerequisite',
        rationale: `'${featureEntries[0].title}' provides foundational capability required by '${featureEntries[1].title}'.`,
        citedGoalIds: goalIds.slice(0, 1),
        citedSourceRevisionIds: sourceRevIds.slice(0, 1),
        missingEvidence: hasGoalOrSource ? [] : ['No strategy source cited for prerequisite'],
        confidence: hasGoalOrSource ? 'medium' : 'low'
      });

      if (hasCycleFixture) {
        dependencies.push({
          prerequisiteFeatureId: featureEntries[1].featureId,
          dependentFeatureId: featureEntries[0].featureId,
          edgeType: 'hard-prerequisite',
          rationale: `Fixture cyclic dependency from '${featureEntries[1].title}' back to '${featureEntries[0].title}'.`,
          citedGoalIds: goalIds.slice(0, 1),
          citedSourceRevisionIds: sourceRevIds.slice(0, 1),
          missingEvidence: hasGoalOrSource ? [] : ['No strategy source cited'],
          confidence: 'low'
        });
      }
    }

    const materialTradeoffs =
      hasTradeoffFixture && featureEntries.length >= 2
        ? [
            {
              kind: 'priority-goal-conflict',
              affectedFeatureIds: [featureEntries[0].featureId, featureEntries[1].featureId],
              title:
                'Conflicting priority between foundational capability and customer-facing feature',
              question: `Which feature should take precedence if capacity is constrained: '${featureEntries[0].title}' or '${featureEntries[1].title}'?`,
              whyMaterial:
                'Both features align with competing business goals and require a founder tradeoff decision.',
              alternatives: [
                {
                  id: 'prioritize-foundation',
                  label: `Prioritize ${featureEntries[0].title} first`,
                  description: 'Complete foundational prerequisite before downstream feature.',
                  tradeoffs: ['Delays immediate user-facing value']
                },
                {
                  id: 'parallel-minimal-slice',
                  label: `Deliver minimal slice of ${featureEntries[1].title} alongside foundation`,
                  description: 'Scope down initial delivery to satisfy both goals.',
                  tradeoffs: ['Increases coordination overhead']
                }
              ],
              recommendedAlternativeId: 'prioritize-foundation',
              recommendationRationale: 'Respects hard-prerequisite ordering cleanly.',
              recommendationTradeoffs: ['Defers downstream feature to subsequent step']
            }
          ]
        : [];

    return JSON.stringify({ priorities, dependencies, materialTradeoffs }, null, 2);
  }

  private buildRoadmapGenerationResponse(prompt: string): string {
    const markerIdx = prompt.indexOf('"marker": "ROADMAP_GENERATION_V1"');
    const jsonStart = markerIdx >= 0 ? prompt.lastIndexOf('{', markerIdx) : -1;
    if (jsonStart < 0) {
      return JSON.stringify({ epics: [], unassignedFeatures: [], epicDependencies: [] });
    }
    const payload = JSON.parse(prompt.slice(jsonStart)) as {
      repositories?: { id: string; slug: string }[];
      existingInitiatives?: {
        initiativeId: string;
        slug: string;
        name: string;
        selectedRepositoryId?: string;
      }[];
      features?: {
        featureId: string;
        title: string;
        summary: string;
        lifecycleState: string;
        priorityTier?: string;
        proposedRank?: number;
        alignments?: { repositoryId?: string; classification: string }[];
      }[];
      featureDependencyEdges?: {
        prerequisiteFeatureId: string;
        dependentFeatureId: string;
        edgeType: string;
      }[];
    };

    const repos = payload.repositories ?? [];
    const features = payload.features ?? [];
    const existingInitiatives = payload.existingInitiatives ?? [];

    const unassignedFeatures: {
      featureId: string;
      reasonKind: string;
      rationale: string;
    }[] = [];

    // Group accepted features by target repositoryId (defaulting to first repo if single-repo or unaligned)
    const groups = new Map<string, typeof features>();
    for (const f of features) {
      if (f.lifecycleState === 'deferred' || f.priorityTier === 'deferred') {
        unassignedFeatures.push({
          featureId: f.featureId,
          reasonKind:
            f.lifecycleState === 'deferred' ? 'deferred-in-inventory' : 'deferred-by-priority',
          rationale: `Feature '${f.title}' is deferred and excluded from active release waves.`
        });
        continue;
      }

      const alignedRepoIds = [
        ...new Set(
          (f.alignments ?? [])
            .filter(
              (a) =>
                a.repositoryId !== undefined &&
                (a.classification === 'new' || a.classification === 'partial')
            )
            .map((a) => a.repositoryId!)
        )
      ];

      const targetRepoId =
        alignedRepoIds.length === 1
          ? alignedRepoIds[0]!
          : alignedRepoIds.length === 0 && repos.length >= 1
            ? repos[0]!.id
            : (alignedRepoIds[0] ?? 'unassigned');

      const list = groups.get(targetRepoId) ?? [];
      list.push(f);
      groups.set(targetRepoId, list);
    }

    const epics: Record<string, unknown>[] = [];
    const epicKeyByFeature = new Map<string, string>();
    let seq = 1;

    for (const [repoId, groupFeatures] of groups.entries()) {
      const repo = repos.find((r) => r.id === repoId);
      const foundationFeatures = groupFeatures.filter(
        (f) =>
          f.title.toLowerCase().includes('foundation') ||
          f.title.toLowerCase().includes('auth') ||
          f.title.toLowerCase().includes('schema') ||
          f.priorityTier === 'must-have'
      );
      const deliveryFeatures = groupFeatures.filter((f) => !foundationFeatures.includes(f));

      const buckets: { kind: string; suffix: string; items: typeof groupFeatures; wave: number }[] =
        [];
      if (foundationFeatures.length > 0) {
        buckets.push({
          kind: 'shared-foundation',
          suffix: 'foundation',
          items: foundationFeatures,
          wave: 1
        });
      }
      if (deliveryFeatures.length > 0) {
        buckets.push({
          kind: 'feature-delivery',
          suffix: 'delivery',
          items: deliveryFeatures,
          wave: foundationFeatures.length > 0 ? 2 : 1
        });
      }

      for (const bucket of buckets) {
        const slugBase = repo ? repo.slug.replace(/[^a-z0-9]+/gi, '-').toLowerCase() : 'core';
        const epicKey = `${slugBase}-${bucket.suffix}`;
        const matchedInit = existingInitiatives.find(
          (i) => i.slug.toLowerCase() === epicKey || i.selectedRepositoryId === repoId
        );
        for (const f of bucket.items) {
          epicKeyByFeature.set(f.featureId, epicKey);
        }
        epics.push({
          epicKey,
          ...(matchedInit ? { initiativeId: matchedInit.initiativeId } : {}),
          title:
            bucket.kind === 'shared-foundation'
              ? `${repo?.slug ?? 'Core'} Shared Foundation`
              : `${repo?.slug ?? 'Core'} Feature Delivery`,
          outcome: `Deliver ${bucket.items.map((i) => i.title).join(', ')} in ${repo?.slug ?? 'target repository'}.`,
          rationale: `Coherent single-repository grouping of ${bucket.items.length} accepted feature(s).`,
          epicKind: bucket.kind,
          ...(repo ? { targetRepositoryId: repo.id } : {}),
          sequenceOrder: seq++,
          releaseWave: bucket.wave,
          riskLevel: bucket.kind === 'shared-foundation' ? 'medium' : 'low',
          riskSummary:
            'Validate prerequisite alignment and repository boundaries before execution.',
          featureMappings: bucket.items.map((f, idx) => ({
            featureId: f.featureId,
            roleInEpic:
              bucket.kind === 'shared-foundation'
                ? 'foundation'
                : idx === 0
                  ? 'primary'
                  : 'supporting',
            rationale: `Grouped into ${epicKey} based on repository alignment and priority tier.`
          }))
        });
      }
    }

    const epicDependencies: Record<string, unknown>[] = [];
    const seenPairs = new Set<string>();
    for (const edge of payload.featureDependencyEdges ?? []) {
      const pKey = epicKeyByFeature.get(edge.prerequisiteFeatureId);
      const dKey = epicKeyByFeature.get(edge.dependentFeatureId);
      if (pKey && dKey && pKey !== dKey && !seenPairs.has(`${pKey}->${dKey}`)) {
        seenPairs.add(`${pKey}->${dKey}`);
        epicDependencies.push({
          prerequisiteEpicKey: pKey,
          dependentEpicKey: dKey,
          kind: 'hard-prerequisite',
          rationale: `Derived from feature dependency '${edge.prerequisiteFeatureId}' -> '${edge.dependentFeatureId}'.`
        });
      }
    }

    return JSON.stringify(
      {
        epics,
        unassignedFeatures,
        epicDependencies,
        crossRepoFlags: [],
        omissionDisclosures: [],
        missingEvidenceDisclosures: []
      },
      null,
      2
    );
  }

  private buildEpicBehavioralSpecResponse(prompt: string): string {
    const extractJsonLine = <T>(prefix: string, fallback: T): T => {
      const line = prompt.split('\n').find((l) => l.startsWith(prefix));
      if (!line) return fallback;
      try {
        return JSON.parse(line.slice(prefix.length).trim()) as T;
      } catch {
        return fallback;
      }
    };

    const planningMode = prompt.includes('PlanningMode: brownfield-delta')
      ? 'brownfield-delta'
      : 'greenfield-planning-only';
    const uiApplicability = prompt.includes('UiApplicability: applicable')
      ? 'applicable'
      : 'not-applicable';

    const targetContext = extractJsonLine<{
      repositorySnapshotId?: string;
      commitSha?: string;
      hasObservedImplementation?: boolean;
    }>('TargetContext:', {});
    const reqs = extractJsonLine<
      Array<{
        revisionId: string;
        requirementId: string;
        statement: string;
        evidence?: Array<{ sourceRevisionId: string; locator: string }>;
      }>
    >('AcceptedRequirements:', []);
    const policies = extractJsonLine<Array<{ revisionId: string; statement: string }>>(
      'AcceptedPolicies:',
      []
    );
    const designRefs = extractJsonLine<
      Array<{
        designArtifactId: string;
        designRevisionId: string;
        screenId?: string;
      }>
    >('DesignReferences:', []);
    const confirmedObs = extractJsonLine<
      Array<{
        observationId: string;
        designArtifactId: string;
        designRevisionId: string;
        screenId: string;
        regionRef?: string;
        observedElement: string;
        behavioralNote?: string;
      }>
    >('ConfirmedDesignObservations:', []);

    const firstReq = reqs[0];
    const reqIds = firstReq ? [firstReq.revisionId] : [];
    const firstPolIds = policies[0] ? [policies[0].revisionId] : [];
    const firstSourceRefs = firstReq?.evidence ?? [];
    const authorityStatus =
      reqIds.length > 0 || firstPolIds.length > 0 ? 'canonical-approved' : 'proposed-derived';

    const observedRepoRefs =
      planningMode === 'brownfield-delta' &&
      targetContext.repositorySnapshotId &&
      targetContext.commitSha
        ? [
            {
              snapshotId: targetContext.repositorySnapshotId,
              commitSha: targetContext.commitSha,
              filePath: 'src/index.ts'
            }
          ]
        : [];

    const makeClause = (clauseId: string, statement: string, extra?: Record<string, unknown>) => ({
      clauseId,
      statement,
      behaviorChangeKind:
        planningMode === 'brownfield-delta' && observedRepoRefs.length > 0
          ? 'changed-delta'
          : 'new-planned',
      ...(planningMode === 'brownfield-delta' && observedRepoRefs.length > 0
        ? {
            observedBehaviorSummary: `Observed baseline implementation in snapshot ${targetContext.repositorySnapshotId}`,
            observedRepoRefs
          }
        : { observedRepoRefs: [] }),
      authorityStatus,
      requirementRevisionIds: reqIds,
      policyConstraintRevisionIds: firstPolIds,
      sourceRefs: firstSourceRefs,
      designRefs: [],
      ...extra
    });

    const frClauses =
      reqs.length > 0
        ? reqs.map((r, idx) => ({
            clauseId: `fr-${idx + 1}`,
            statement: r.statement,
            behaviorChangeKind:
              planningMode === 'brownfield-delta' && observedRepoRefs.length > 0
                ? 'changed-delta'
                : 'new-planned',
            ...(planningMode === 'brownfield-delta' && observedRepoRefs.length > 0
              ? {
                  observedBehaviorSummary: `Observed existing behavior prior to delta for ${r.requirementId}`,
                  observedRepoRefs
                }
              : { observedRepoRefs: [] }),
            authorityStatus: 'canonical-approved',
            requirementRevisionIds: [r.revisionId],
            policyConstraintRevisionIds: firstPolIds,
            sourceRefs: r.evidence ?? [],
            designRefs: [],
            actors: ['founder', 'operator'],
            failureAndRecoveryPaths: [
              'Surface actionable validation error and preserve prior state'
            ]
          }))
        : [
            makeClause('fr-draft-1', 'Pending canonical requirement definition for epic scope.', {
              actors: ['founder'],
              failureAndRecoveryPaths: ['Block approval until canonical requirements are accepted']
            })
          ];

    const sections = [
      {
        sectionKey: 'objective',
        applicability: 'applicable',
        summary: 'Epic behavioral objective grounded in pinned initiative scope.',
        clauses: [
          makeClause('obj-1', 'Deliver verified epic scope grounded in canonical authority.')
        ]
      },
      {
        sectionKey: 'actors',
        applicability: 'applicable',
        summary: 'Authorized actors and role boundaries.',
        clauses: [
          makeClause(
            'act-1',
            'Authenticated founder and operator actors hold explicit role permissions.',
            {
              actors: ['founder', 'operator']
            }
          )
        ]
      },
      {
        sectionKey: 'journeys',
        applicability: 'applicable',
        summary: 'Primary end-to-end behavioral journeys.',
        clauses: [
          makeClause(
            'jrn-1',
            'Authorized actor executes epic workflow and receives verified state outcome.',
            {
              actors: ['founder', 'operator'],
              failureAndRecoveryPaths: ['On failure, roll back and display recovery guidance']
            }
          )
        ]
      },
      {
        sectionKey: 'business-rules',
        applicability: 'applicable',
        summary: 'Deterministic business rules and policy constraints.',
        clauses: [
          makeClause(
            'br-1',
            policies[0]?.statement ??
              'All normative behavior requires canonical requirement or policy backing.',
            { behaviorChangeKind: 'constraint', observedRepoRefs: [] }
          )
        ]
      },
      {
        sectionKey: 'functional-requirements',
        applicability: 'applicable',
        summary: 'Normative functional requirements mapped to canonical revisions.',
        clauses: frClauses
      },
      {
        sectionKey: 'scope-and-exclusions',
        applicability: 'applicable',
        summary: 'Explicit scope boundaries and exclusions.',
        clauses: [
          makeClause(
            'scope-1',
            'Exclude unrequested external side effects and unapproved implementation code generation.',
            { behaviorChangeKind: 'constraint', observedRepoRefs: [], isExplicitExclusion: true }
          )
        ]
      },
      {
        sectionKey: 'state-data-permission-error-recovery',
        applicability: 'applicable',
        summary: 'State transitions, data integrity, permissions, error handling, and recovery.',
        clauses: [
          makeClause(
            'sdper-1',
            'Enforce authenticated actor permission checks; on error or failure, preserve state and provide recovery retry.',
            {
              actors: ['founder', 'operator'],
              failureAndRecoveryPaths: ['Preserve immutable state and allow safe retry']
            }
          )
        ]
      },
      {
        sectionKey: 'nfrs',
        applicability: 'applicable',
        summary: 'Auditability, determinism, and scope isolation NFRs.',
        clauses: [
          makeClause(
            'nfr-1',
            'All specification revisions and approvals are immutable and product/initiative scoped.',
            { behaviorChangeKind: 'constraint', observedRepoRefs: [] }
          )
        ]
      },
      {
        sectionKey: 'risks',
        applicability: 'applicable',
        summary: 'Identified specification and staleness risks.',
        clauses: [
          makeClause(
            'risk-1',
            'Upstream source, baseline, or design changes mark the specification stale until recompiled.',
            { behaviorChangeKind: 'constraint', observedRepoRefs: [] }
          )
        ]
      },
      {
        sectionKey: 'measurable-outcomes',
        applicability: 'applicable',
        summary: 'Measurable verification outcomes.',
        clauses: [
          makeClause(
            'mo-1',
            'Zero unresolved blocking findings or unaccepted assumptions remain at approval.',
            { behaviorChangeKind: 'constraint', observedRepoRefs: [] }
          )
        ]
      }
    ];

    const uiContext =
      uiApplicability === 'not-applicable'
        ? {
            uiApplicability: 'not-applicable',
            notApplicableRationale: 'Non-UI epic; no design artifacts are required.',
            knownInteractions: [],
            unresolvedBehavioralGaps: []
          }
        : {
            uiApplicability: 'applicable',
            knownInteractions: confirmedObs.map((o, idx) => ({
              interactionId: `ui-int-${idx + 1}`,
              screenId: o.screenId,
              ...(o.regionRef ? { regionRef: o.regionRef } : {}),
              trigger: `Interact with ${o.observedElement}`,
              expectedBehavior:
                o.behavioralNote ?? `Handle ${o.observedElement} per canonical requirement`,
              stateRequirements: ['loading', 'empty', 'error', 'permission-denied'],
              authorityStatus:
                reqIds.length > 0 ? 'canonical-approved' : 'proposed-design-observation',
              confirmedObservationId: o.observationId,
              requirementRevisionIds: reqIds
            })),
            unresolvedBehavioralGaps:
              designRefs.length > 0 && confirmedObs.length === 0
                ? [
                    {
                      gapId: 'ui-gap-missing-observations',
                      kind: 'ungrounded-design-behavior',
                      ...(designRefs[0]?.screenId ? { screenId: designRefs[0].screenId } : {}),
                      description:
                        'Design artifact is attached without confirmed design observations or canonical UI interaction states.'
                    }
                  ]
                : []
          };

    return JSON.stringify({
      sections,
      uiContext,
      assumptions: []
    });
  }

  private buildEpicStorySetDecompositionResponse(prompt: string): string {
    const reqMatches = [...prompt.matchAll(/^- ([A-Za-z0-9_.-]+):\s*(.+)$/gm)];
    const reqIds = reqMatches.length > 0 ? reqMatches.map((m) => m[1]!) : ['REQ-1-R1'];

    const foundationModeMatch = prompt.match(/^Architecture Foundation Mode:\s*(.+)$/m);
    const foundationMode = foundationModeMatch?.[1]?.trim();

    const excludedSeedMatch = prompt.match(/^Excluded Operator Seed Tasks:\s*(.+)$/m);
    const excludedOperatorSeedTaskIds = excludedSeedMatch
      ? excludedSeedMatch[1]!
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const execFoundationMatch = prompt.match(/^Executable Foundation Stories:\s*(.+)$/m);
    const execFoundationStories = execFoundationMatch
      ? execFoundationMatch[1]!
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .map((entry) => {
            const m = entry.match(/^([^\s(]+)\s*\(([^)]+)\)$/);
            return m
              ? { storyKey: m[1]!.trim(), boundedContextKey: m[2]!.trim() }
              : { storyKey: entry, boundedContextKey: 'core-domain' };
          })
      : [];

    const visualScreensMatch = prompt.match(/^Visual Intent Screens:\s*(.+)$/m);
    const visualScreens = visualScreensMatch
      ? visualScreensMatch[1]!
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean)
          .map((entry) => {
            const m = entry.match(/^([^\s[]+)\s*\[([^\]]*)\]$/);
            if (!m) return { screenId: entry, states: ['default'] };
            const states = m[2]!
              .split(',')
              .map((st) => st.trim())
              .filter(Boolean);
            return {
              screenId: m[1]!.trim(),
              states: states.length > 0 ? states : ['default']
            };
          })
      : [];

    const strategy =
      foundationMode === 'greenfield-foundation'
        ? 'greenfield-foundation-then-capabilities'
        : 'brownfield-capability-slices';

    const slices: Record<string, unknown>[] = [];
    const baseTraceability = (boundedContextKey?: string, execKey?: string) => ({
      ...(execKey ? { executableFoundationStoryKey: execKey } : {}),
      ...(boundedContextKey ? { boundedContextKey } : {}),
      layerScope: ['domain', 'application'],
      requiredPolicyRuleKeys: ['clean-architecture-boundaries']
    });

    if (foundationMode === 'greenfield-foundation' && execFoundationStories.length > 0) {
      const foundationKeys: string[] = [];
      if (reqIds.length <= execFoundationStories.length) {
        execFoundationStories.forEach((es, idx) => {
          const sliceKey = `foundation-${idx + 1}`;
          foundationKeys.push(sliceKey);
          const assignedReqs =
            idx === 0
              ? reqIds.slice(0, Math.max(1, reqIds.length - (execFoundationStories.length - 1)))
              : [reqIds[Math.min(idx, reqIds.length - 1)]!];
          slices.push({
            sliceKey,
            title: `Foundation: ${es.storyKey}`,
            sliceKind: 'foundation',
            postSeedOnly: true,
            objective: `Establish ${es.boundedContextKey} foundation for ${es.storyKey}`,
            inScope: [`${es.storyKey} domain and application foundation`],
            outOfScope: ['Operator bootstrap tasks', 'Unrelated capabilities'],
            requirementRevisionIds: assignedReqs,
            prerequisiteSliceKeys: [],
            independentVerificationSummary: `Verify ${es.storyKey} foundation contract`,
            architectureTraceability: baseTraceability(es.boundedContextKey, es.storyKey)
          });
        });
      } else {
        const es = execFoundationStories[0]!;
        const fKey = 'foundation-1';
        foundationKeys.push(fKey);
        slices.push({
          sliceKey: fKey,
          title: `Foundation: ${es.storyKey}`,
          sliceKind: 'foundation',
          postSeedOnly: true,
          objective: `Establish ${es.boundedContextKey} foundation for ${es.storyKey}`,
          inScope: [`${es.storyKey} domain and application foundation`],
          outOfScope: ['Operator bootstrap tasks', 'Consumer feature capabilities'],
          requirementRevisionIds: [reqIds[0]!],
          prerequisiteSliceKeys: [],
          independentVerificationSummary: `Verify ${es.storyKey} foundation contract`,
          architectureTraceability: baseTraceability(es.boundedContextKey, es.storyKey)
        });
        reqIds.slice(1).forEach((reqId, idx) => {
          slices.push({
            sliceKey: `capability-${idx + 1}`,
            title: `Capability Slice ${idx + 1}`,
            sliceKind: 'domain-capability',
            objective: `Deliver capability for ${reqId}`,
            inScope: [`Implement ${reqId}`],
            outOfScope: ['Foundation bootstrap', 'Other capability slices'],
            requirementRevisionIds: [reqId],
            prerequisiteSliceKeys: foundationKeys,
            independentVerificationSummary: `Verify ${reqId} independently`,
            architectureTraceability: baseTraceability(es.boundedContextKey)
          });
        });
      }
    } else {
      reqIds.forEach((reqId, idx) => {
        slices.push({
          sliceKey: `capability-${idx + 1}`,
          title: `Capability Slice ${idx + 1}`,
          sliceKind: 'domain-capability',
          objective: `Deliver capability for ${reqId}`,
          inScope: [`Implement ${reqId}`],
          outOfScope: ['Other capability slices'],
          requirementRevisionIds: [reqId],
          prerequisiteSliceKeys: [],
          independentVerificationSummary: `Verify ${reqId} independently`,
          architectureTraceability: baseTraceability('core-domain')
        });
      });
    }

    if (visualScreens.length > 0 && slices.length > 0) {
      const targetSlice = slices[slices.length - 1]!;
      targetSlice.sliceKind = 'ui-capability';
      targetSlice.uiDesignRefs = {
        screenRefs: visualScreens.map((s) => ({
          screenId: s.screenId,
          coveredStates: s.states,
          assetHashes: []
        })),
        sharedComponentTokenRuleKeys: []
      };
    }

    return JSON.stringify({
      strategy,
      slicingRationale:
        'Coherent deterministic capability decomposition aligned with pinned scope.',
      slices,
      uncoveredRequirements: [],
      excludedOperatorSeedTaskIds,
      splitDecisions: []
    });
  }
}
