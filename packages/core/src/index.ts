import type { Clock, RoadmapParser } from '@rm/contracts';

import { openDatabase } from './db';
import { createJournalService, type JournalService } from './journal/service';
import { createProgressService, type ProgressService } from './progress/service';
import { parseRoadmap } from './roadmap/parser';
import { createRoadmapService, type RoadmapService } from './roadmap/service';
import { createReportService, type ReportService } from './reports/service';
import { createRepos, type CoreRepos } from './repos';
import { createTaskService, type TaskService } from './tasks/service';

export interface Core {
  parser: RoadmapParser;
  roadmaps: RoadmapService;
  tasks: TaskService;
  journal: JournalService;
  progress: ProgressService;
  reports: ReportService;
  repos: CoreRepos;
  close(): void;
}

export function createCore(options: { dbPath: string; clock: Clock }): Core {
  const { dbPath, clock } = options;
  const db = openDatabase(dbPath, { now: () => clock.now() });

  return {
    parser: { parse: parseRoadmap },
    roadmaps: createRoadmapService(db, clock),
    tasks: createTaskService(db, clock),
    journal: createJournalService(db, clock),
    progress: createProgressService(db, clock),
    reports: createReportService(db, clock),
    repos: createRepos(db, clock),
    close: () => db.close(),
  };
}

export type { CoreRepos } from './repos';
export type { JournalService } from './journal/service';
export type { ProgressService } from './progress/service';
export type { RoadmapService } from './roadmap/service';
export type { ReportService } from './reports/service';
export type { TaskService } from './tasks/service';
