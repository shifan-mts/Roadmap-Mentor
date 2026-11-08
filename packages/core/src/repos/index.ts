import type { Clock, MentorRepo, ReportRepo, SettingsRepo, SourceCacheRepo } from '@rm/contracts';

import type { Db } from '../db';
import { createMentorRepo } from './mentorRepo';
import { createReportRepo } from './reportRepo';
import { createSettingsRepo } from './settingsRepo';
import { createSourceCacheRepo } from './sourceCacheRepo';

export { CoreError } from './error';

export interface CoreRepos {
  reports: ReportRepo;
  mentor: MentorRepo;
  settings: SettingsRepo;
  sourceCache: SourceCacheRepo;
}

export function createRepos(db: Db, clock: Clock): CoreRepos {
  return {
    reports: createReportRepo(db, clock),
    mentor: createMentorRepo(db, clock),
    settings: createSettingsRepo(db),
    sourceCache: createSourceCacheRepo(db, clock),
  };
}
