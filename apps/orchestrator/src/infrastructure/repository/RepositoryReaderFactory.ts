import type { RepositoryProvider } from '@solutions-studio/domain';
import type { IRepositoryReaderPort } from '../../application/ports/repository/IRepositoryReaderPort.js';
import {
  GitHubRepositoryReaderAdapter,
  type GitHubRepositoryReaderOptions
} from './GitHubRepositoryReaderAdapter.js';

export interface RepositoryReaderFactoryOptions {
  readonly github?: GitHubRepositoryReaderOptions;
  readonly overrides?: Partial<Record<RepositoryProvider, IRepositoryReaderPort>>;
}

export class RepositoryReaderFactory {
  private readonly readers: Partial<Record<RepositoryProvider, IRepositoryReaderPort>>;

  constructor(options: RepositoryReaderFactoryOptions = {}) {
    this.readers = {
      github: options.overrides?.github ?? new GitHubRepositoryReaderAdapter(options.github),
      ...options.overrides
    };
  }

  getReader(provider: RepositoryProvider): IRepositoryReaderPort | undefined {
    return this.readers[provider];
  }
}
