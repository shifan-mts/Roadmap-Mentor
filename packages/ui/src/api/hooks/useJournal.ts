import type { JournalInput } from '@rm/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../index';
import { qk, type JournalFilter } from './keys';
import { unwrap } from './unwrap';

export function useJournalEntry(roadmapId: string | undefined, taskKey: string | undefined) {
  return useQuery({
    queryKey: qk.journalEntry(roadmapId ?? 'none', taskKey ?? 'none'),
    enabled: Boolean(roadmapId && taskKey),
    queryFn: async () => {
      if (!roadmapId || !taskKey) throw new Error('No task selected');
      return unwrap(await api.journal.get(roadmapId, taskKey));
    },
  });
}

export function useJournalList(roadmapId: string | undefined, filter?: JournalFilter) {
  return useQuery({
    queryKey: [...qk.journal(roadmapId ?? 'none'), filter ?? {}],
    enabled: Boolean(roadmapId),
    queryFn: async () => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.journal.list(roadmapId, filter));
    },
  });
}

export function useSaveJournal(roadmapId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: JournalInput) => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.journal.save(roadmapId, input));
    },
    onSuccess: (entry) => {
      if (!roadmapId) return;
      client.setQueryData(qk.journalEntry(roadmapId, entry.taskKey), entry);
      void client.invalidateQueries({ queryKey: qk.journal(roadmapId) });
      void client.invalidateQueries({ queryKey: qk.today(roadmapId) });
      void client.invalidateQueries({ queryKey: qk.reportList(roadmapId) });
    },
  });
}
