import type {
  DesignBriefDisclosurePreview,
  EpicDesignBriefRevisionId,
  ProductId
} from '@solutions-studio/domain';
import { EpicDesignBriefNotFoundError } from '@solutions-studio/domain';
import type { IEpicCompilationRepository } from '../../ports/persistence/IEpicCompilationRepository.js';

export interface ExportEpicDesignBriefMarkdownResult {
  readonly revisionId: EpicDesignBriefRevisionId;
  readonly briefId: string;
  readonly revisionNumber: number;
  readonly briefContentDigest: string;
  readonly fileName: string;
  readonly markdown: string;
  readonly disclosurePreview: DesignBriefDisclosurePreview;
}

export class ExportEpicDesignBriefMarkdownUseCase {
  constructor(private readonly epicCompilationRepo: IEpicCompilationRepository) {}

  async execute(input: {
    readonly productId: ProductId;
    readonly revisionId: EpicDesignBriefRevisionId;
  }): Promise<ExportEpicDesignBriefMarkdownResult> {
    const revision = await this.epicCompilationRepo.getDesignBriefRevision(
      input.revisionId,
      input.productId
    );
    if (!revision) {
      throw new EpicDesignBriefNotFoundError(input.revisionId, input.productId);
    }

    return {
      revisionId: revision.id,
      briefId: revision.briefId,
      revisionNumber: revision.revisionNumber,
      briefContentDigest: revision.briefContentDigest,
      fileName: `design-brief-${revision.initiativeId}-r${revision.revisionNumber}.md`,
      markdown: revision.briefMarkdown,
      disclosurePreview: revision.disclosurePreview
    };
  }
}
