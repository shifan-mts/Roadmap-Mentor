import type { ExportFormat, ISODate } from '@rm/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../index';
import { qk } from './keys';
import { unwrap } from './unwrap';

export function useReportList(roadmapId: string | undefined) {
  return useQuery({
    queryKey: qk.reportList(roadmapId ?? 'none'),
    enabled: Boolean(roadmapId),
    queryFn: async () => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.reports.list(roadmapId));
    },
  });
}

export function useReport(roadmapId: string | undefined, date: ISODate | undefined) {
  return useQuery({
    queryKey: qk.report(roadmapId ?? 'none', date ?? 'none'),
    enabled: Boolean(roadmapId && date),
    queryFn: async () => {
      if (!roadmapId || !date) throw new Error('No date selected');
      return unwrap(await api.reports.build(roadmapId, date));
    },
  });
}

export function useRenderedReport(
  roadmapId: string | undefined,
  date: ISODate | undefined,
  format: ExportFormat = 'markdown',
) {
  return useQuery({
    queryKey: [...qk.report(roadmapId ?? 'none', date ?? 'none'), 'rendered', format],
    enabled: Boolean(roadmapId && date),
    queryFn: async () => {
      if (!roadmapId || !date) throw new Error('No date selected');
      return unwrap(await api.reports.render(roadmapId, date, format));
    },
  });
}

export function useRenderReport(roadmapId: string | undefined) {
  return useMutation({
    mutationFn: async (input: { date: ISODate; format: ExportFormat }) => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.reports.render(roadmapId, input.date, input.format));
    },
  });
}

export function useExportReport(roadmapId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { date: ISODate; format: ExportFormat }) => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.reports.exportToFolder(roadmapId, input.date, input.format));
    },
    onSuccess: () => {
      if (roadmapId) void client.invalidateQueries({ queryKey: qk.reportList(roadmapId) });
    },
  });
}

export function useExportAllReports(roadmapId: string | undefined) {
  return useMutation({
    mutationFn: async () => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.reports.exportAll(roadmapId));
    },
  });
}

export function useBackup() {
  return useMutation({
    mutationFn: async () => unwrap(await api.reports.backup()),
  });
}
