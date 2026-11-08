import type { CustomTaskInput, TaskOverride, TaskStatus } from '@rm/contracts';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { api } from '../index';
import { qk } from './keys';
import { unwrap } from './unwrap';

function invalidateTasks(client: QueryClient, roadmapId: string) {
  void client.invalidateQueries({ queryKey: qk.today(roadmapId) });
  void client.invalidateQueries({ queryKey: ['tasks', roadmapId] });
  void client.invalidateQueries({ queryKey: qk.overview(roadmapId) });
  void client.invalidateQueries({ queryKey: qk.series(roadmapId) });
  void client.invalidateQueries({ queryKey: qk.reportList(roadmapId) });
}

export function useToday(roadmapId: string | undefined) {
  return useQuery({
    queryKey: qk.today(roadmapId ?? 'none'),
    enabled: Boolean(roadmapId),
    queryFn: async () => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.tasks.today(roadmapId));
    },
  });
}

export function useDayTasks(roadmapId: string | undefined, dayNumber: number | undefined) {
  return useQuery({
    queryKey: qk.forDay(roadmapId ?? 'none', dayNumber ?? 0),
    enabled: Boolean(roadmapId && dayNumber),
    queryFn: async () => {
      if (!roadmapId || !dayNumber) throw new Error('No day selected');
      return unwrap(await api.tasks.forDay(roadmapId, dayNumber));
    },
  });
}

export function useSetTaskStatus(roadmapId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { taskKey: string; status: TaskStatus }) => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.tasks.setStatus(roadmapId, input.taskKey, input.status));
    },
    onSuccess: () => {
      if (roadmapId) invalidateTasks(client, roadmapId);
    },
  });
}

export function useOverrideTask(roadmapId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { taskKey: string; override: TaskOverride }) => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.tasks.override(roadmapId, input.taskKey, input.override));
    },
    onSuccess: () => {
      if (roadmapId) invalidateTasks(client, roadmapId);
    },
  });
}

export function useAddCustomTask(roadmapId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: Omit<CustomTaskInput, 'roadmapId'>) => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.tasks.addCustom({ ...input, roadmapId }));
    },
    onSuccess: () => {
      if (roadmapId) invalidateTasks(client, roadmapId);
    },
  });
}
