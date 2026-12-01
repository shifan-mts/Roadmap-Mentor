import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../index';
import { qk } from './keys';
import { unwrap } from './unwrap';

export function useRoadmaps() {
  return useQuery({
    queryKey: qk.roadmaps,
    queryFn: async () => {
      const result = await api.roadmap.list();
      return unwrap(result);
    },
    retry: false,
  });
}

export function useRoadmap(id: string | undefined) {
  return useQuery({
    queryKey: qk.roadmap(id ?? 'none'),
    enabled: Boolean(id),
    queryFn: async () => {
      if (!id) throw new Error('No roadmap selected');
      return unwrap(await api.roadmap.get(id));
    },
  });
}

export function useRoadmapShifts(id: string | undefined) {
  return useQuery({
    queryKey: qk.roadmapShifts(id ?? 'none'),
    enabled: Boolean(id),
    queryFn: async () => {
      if (!id) throw new Error('No roadmap selected');
      return unwrap(await api.roadmap.shifts(id));
    },
  });
}

export function useValidateRoadmap() {
  return useMutation({
    mutationFn: async (markdown: string) => unwrap(await api.roadmap.validate(markdown)),
  });
}

export function useImportRoadmap() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (markdown: string) => unwrap(await api.roadmap.import(markdown)),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: qk.roadmaps });
      void client.invalidateQueries({ queryKey: qk.settings });
    },
  });
}

export function useArchiveRoadmap() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => unwrap(await api.roadmap.archive(id)),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: qk.roadmaps });
      void client.invalidateQueries({ queryKey: qk.settings });
    },
  });
}

export function useDeleteRoadmap() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => unwrap(await api.roadmap.delete(id)),
    onSuccess: (_data, id) => {
      void client.invalidateQueries({ queryKey: qk.roadmaps });
      void client.invalidateQueries({ queryKey: qk.settings });
      void client.removeQueries({ queryKey: qk.roadmap(id) });
      void client.removeQueries({ queryKey: qk.roadmapShifts(id) });
    },
  });
}

export function useShiftSchedule() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { roadmapId: string; fromDay: number; days: number }) =>
      unwrap(await api.roadmap.shiftSchedule(input.roadmapId, input.fromDay, input.days)),
    onSuccess: (_data, input) => {
      void client.invalidateQueries({ queryKey: qk.roadmap(input.roadmapId) });
      void client.invalidateQueries({ queryKey: qk.roadmapShifts(input.roadmapId) });
      void client.invalidateQueries({ queryKey: qk.today(input.roadmapId) });
      void client.invalidateQueries({ queryKey: qk.overview(input.roadmapId) });
    },
  });
}

export function useClearShifts() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => unwrap(await api.roadmap.clearShifts(id)),
    onSuccess: (_data, id) => {
      void client.invalidateQueries({ queryKey: qk.roadmaps });
      void client.invalidateQueries({ queryKey: qk.roadmap(id) });
      void client.invalidateQueries({ queryKey: qk.roadmapShifts(id) });
      void client.invalidateQueries({ queryKey: qk.today(id) });
      void client.invalidateQueries({ queryKey: qk.overview(id) });
    },
  });
}
