import { app } from 'electron';
import { join } from 'node:path';
import type { Clock, ISODate } from '@rm/contracts';
import { createCore } from '@rm/core';
import { StandardProviderRegistry, createMentorService } from '@rm/ai';
import { createResearchService, HackerNewsAdapter, StackExchangeAdapter } from '@rm/research';
import type { ResearchService, MentorService, ProviderRegistry } from '@rm/contracts';
import { FileSecretStore, type SafeStorageLike } from './secrets';
import { safeStorage } from 'electron';

export class RealClock implements Clock {
  now(): Date {
    return new Date();
  }
  today(): ISODate {
    return new Date().toISOString().split('T')[0];
  }
}

export interface AppServices {
  core: ReturnType<typeof createCore>;
  clock: Clock;
  registry: ProviderRegistry;
  research: ResearchService;
  mentor: MentorService;
  secretStore: FileSecretStore;
  close(): void;
}

export interface CompositionDeps {
  dataDir: string;
  safeStorage?: SafeStorageLike;
  fetchFn?: typeof globalThis.fetch;
  clock?: Clock;
}

export function compose(deps: CompositionDeps): AppServices {
  const { dataDir, fetchFn = globalThis.fetch, clock = new RealClock() } = deps;

  const core = createCore({
    dbPath: join(dataDir, 'app.db'),
    clock,
  });
  process.stdout.write(`[roadmap-mentor] sqlite ready: ${join(dataDir, 'app.db')}\n`);

  const storage: SafeStorageLike = deps.safeStorage ?? safeStorage;
  const secretStore = new FileSecretStore(storage, dataDir);

  const registry = new StandardProviderRegistry(core.repos.settings, secretStore, fetchFn);

  const research = createResearchService({
    adapters: [
      new StackExchangeAdapter(core.repos.settings, fetchFn),
      new HackerNewsAdapter(core.repos.settings, fetchFn),
    ],
    cache: core.repos.sourceCache,
    clock,
  });

  const mentor = createMentorService({
    registry,
    researchService: research,
    reportRepo: core.repos.reports,
    mentorRepo: core.repos.mentor,
    settingsRepo: core.repos.settings,
    clock,
  });

  return {
    core,
    clock,
    registry,
    research,
    mentor,
    secretStore,
    close() {
      core.close();
    },
  };
}

export function defaultDataDir(): string {
  return app.getPath('userData');
}
