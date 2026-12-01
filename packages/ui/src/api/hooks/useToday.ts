import type { CustomTaskInput, TaskOverride, TaskStatus, TaskView, TodayView } from '@rm/contracts';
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

function applyStatus(task: TaskView, status: TaskStatus, today: string): TaskView {
  return {
    ...task,
    status,
    completedAt: status === 'done' ? new Date().toISOString() : undefined,
    overdue: status === 'pending' && task.scheduledDate < today,
  };
}

export function useSetTaskStatus(roadmapId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { taskKey: string; status: TaskStatus }) => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.tasks.setStatus(roadmapId, input.taskKey, input.status));
    },
    onMutate: async (input) => {
      if (!roadmapId) return { previous: undefined };
      const key = qk.today(roadmapId);
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<TodayView>(key);
      client.setQueryData<TodayView>(key, (current) => {
        if (!current) return current;
        const update = (task: TaskView) =>
          task.key === input.taskKey ? applyStatus(task, input.status, current.date) : task;
        return {
          ...current,
          tasks: current.tasks.map(update),
          overdue:
            input.status === 'pending'
              ? current.overdue.map(update)
              : current.overdue.filter((task) => task.key !== input.taskKey),
        };
      });
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (roadmapId && context?.previous) {
        client.setQueryData(qk.today(roadmapId), context.previous);
      }
    },
    onSettled: () => {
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

export function useRemoveCustomTask(roadmapId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (taskKey: string) => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.tasks.removeCustom(roadmapId, taskKey));
    },
    onSuccess: () => {
      if (roadmapId) invalidateTasks(client, roadmapId);
    },
  });
}
