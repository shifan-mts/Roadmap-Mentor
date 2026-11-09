import type { Core } from '@rm/core';
import { wrapHandler, validateInput } from './handlers';
import type { Dialogs } from '../dialogs';
import { z } from 'zod';

const IdSchema = z.string().min(1);
const DateSchema = z.string().min(1);
const FormatSchema = z.enum(['markdown', 'json', 'compact']);

export function makeReportHandlers(core: Core, dialogs: Dialogs) {
  return {
    build: wrapHandler(async (roadmapId: unknown, date: unknown) => {
      const idInput = validateInput(IdSchema, roadmapId);
      if (!idInput.ok) return idInput;
      const dateInput = validateInput(DateSchema, date);
      if (!dateInput.ok) return dateInput;
      return core.reports.build(idInput.data, dateInput.data);
    }),
    render: wrapHandler(async (roadmapId: unknown, date: unknown, format: unknown) => {
      const idInput = validateInput(IdSchema, roadmapId);
      if (!idInput.ok) return idInput;
      const dateInput = validateInput(DateSchema, date);
      if (!dateInput.ok) return dateInput;
      const formatInput = validateInput(FormatSchema, format);
      if (!formatInput.ok) return formatInput;
      const report = core.reports.build(idInput.data, dateInput.data);
      if (!report.ok) return report;
      return core.reports.render(report.data, formatInput.data);
    }),
    list: wrapHandler(async (roadmapId: unknown) => {
      const idInput = validateInput(IdSchema, roadmapId);
      if (!idInput.ok) return idInput;
      const recent = core.repos.reports.recent(idInput.data, 30);
      return recent.map((r) => ({
        date: r.date,
        pctToday: r.pctToday,
        hasFeedback: false,
      }));
    }),
    exportToFolder: wrapHandler<[unknown, unknown, unknown], { path: string } | null>(
      async (roadmapId: unknown, date: unknown, format: unknown) => {
        const idInput = validateInput(IdSchema, roadmapId);
        if (!idInput.ok) return idInput;
        const dateInput = validateInput(DateSchema, date);
        if (!dateInput.ok) return dateInput;
        const formatInput = validateInput(FormatSchema, format);
        if (!formatInput.ok) return formatInput;
        const picked = await dialogs.pickFolder();
        if (!picked) return { ok: true, data: null };
        return core.reports.exportToFile(
          idInput.data,
          dateInput.data,
          formatInput.data,
          picked.path,
        );
      },
    ),
    exportAll: wrapHandler<[unknown], { path: string; files: number } | null>(
      async (roadmapId: unknown) => {
        const idInput = validateInput(IdSchema, roadmapId);
        if (!idInput.ok) return idInput;
        const picked = await dialogs.pickFolder();
        if (!picked) return { ok: true, data: null };
        return core.reports.exportAll(idInput.data, picked.path);
      },
    ),
    backup: wrapHandler<[], { path: string } | null>(async () => {
      const picked = await dialogs.saveFile('roadmap-mentor-backup.db');
      if (!picked) return { ok: true, data: null };
      return core.reports.backup(picked.path);
    }),
  };
}

export type ReportHandlers = ReturnType<typeof makeReportHandlers>;
