import type { ISODate, MentorRunInput } from '@rm/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../index';
import { qk } from './keys';
import { unwrap } from './unwrap';

export function useMentorFeedback(roadmapId: string | undefined, date: ISODate | undefined) {
  return useQuery({
    queryKey: qk.mentor(roadmapId ?? 'none', date ?? 'none'),
    enabled: Boolean(roadmapId && date),
    queryFn: async () => {
      if (!roadmapId || !date) throw new Error('No date selected');
      return unwrap(await api.mentor.get(roadmapId, date));
    },
  });
}

export function useMentorHistory(roadmapId: string | undefined) {
  return useQuery({
    queryKey: qk.mentorHistory(roadmapId ?? 'none'),
    enabled: Boolean(roadmapId),
    queryFn: async () => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.mentor.history(roadmapId, 20));
    },
  });
}

export function useMentorPreview() {
  return useMutation({
    mutationFn: async (input: MentorRunInput) => unwrap(await api.mentor.preview(input)),
  });
}

export function useRunMentor() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: MentorRunInput) => unwrap(await api.mentor.run(input)),
    onSuccess: (feedback) => {
      client.setQueryData(qk.mentor(feedback.roadmapId, feedback.date), feedback);
      void client.invalidateQueries({ queryKey: qk.mentorHistory(feedback.roadmapId) });
      void client.invalidateQueries({ queryKey: qk.memory(feedback.roadmapId) });
      void client.invalidateQueries({ queryKey: qk.reportList(feedback.roadmapId) });
    },
  });
}

export function useDecideAdjustment(roadmapId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { adjustmentId: string; decision: 'accepted' | 'rejected' }) =>
      unwrap(await api.mentor.decide(input.adjustmentId, input.decision)),
    onSuccess: () => {
      if (!roadmapId) return;
      void client.invalidateQueries({ queryKey: ['mentor', roadmapId] });
    },
  });
}

export function useMentorMemory(roadmapId: string | undefined) {
  return useQuery({
    queryKey: qk.memory(roadmapId ?? 'none'),
    enabled: Boolean(roadmapId),
    queryFn: async () => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.mentor.memory.get(roadmapId));
    },
  });
}

export function useSaveMentorMemory(roadmapId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (summaryMd: string) => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.mentor.memory.save(roadmapId, summaryMd));
    },
    onSuccess: (memory) => {
      client.setQueryData(qk.memory(memory.roadmapId), memory);
    },
  });
}
