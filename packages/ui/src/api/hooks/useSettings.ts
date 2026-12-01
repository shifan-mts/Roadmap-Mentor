import type { AppSettings, ProviderId } from '@rm/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../index';
import { qk } from './keys';
import { unwrap } from './unwrap';

export function useSettings() {
  return useQuery({
    queryKey: qk.settings,
    queryFn: async () => unwrap(await api.settings.get()),
  });
}

export function useUpdateSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<AppSettings>) => unwrap(await api.settings.patch(patch)),
    onSuccess: (data, patch) => {
      client.setQueryData(qk.settings, data);
      void client.invalidateQueries({ queryKey: qk.providerStatus });
      if ('activeRoadmapId' in patch) {
        const oldId = 'none';
        const newId = data?.activeRoadmapId ?? 'none';
        // Invalidate both old (none) and new query keys
        void client.invalidateQueries({ queryKey: qk.today(oldId) });
        void client.invalidateQueries({ queryKey: qk.today(newId) });
        void client.invalidateQueries({ queryKey: qk.overview(oldId) });
        void client.invalidateQueries({ queryKey: qk.overview(newId) });
        void client.invalidateQueries({ queryKey: qk.journal(oldId) });
        void client.invalidateQueries({ queryKey: qk.journal(newId) });
        void client.invalidateQueries({ queryKey: qk.series(oldId) });
        void client.invalidateQueries({ queryKey: qk.series(newId) });
        void client.invalidateQueries({ queryKey: qk.mentorHistory(oldId) });
        void client.invalidateQueries({ queryKey: qk.mentorHistory(newId) });
      }
    },
  });
}

export function useProviderStatus() {
  return useQuery({
    queryKey: qk.providerStatus,
    queryFn: async () => unwrap(await api.settings.providerStatus()),
  });
}

export function useModels(provider: ProviderId | undefined) {
  return useQuery({
    queryKey: qk.models(provider ?? 'none'),
    enabled: Boolean(provider),
    queryFn: async () => {
      if (!provider) return [];
      return unwrap(await api.settings.listModels(provider));
    },
  });
}

export function useSetApiKey() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { provider: Exclude<ProviderId, 'ollama'>; key: string }) =>
      unwrap(await api.settings.setApiKey(input.provider, input.key)),
    onSuccess: () => client.invalidateQueries({ queryKey: qk.providerStatus }),
  });
}

export function useClearApiKey() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (provider: Exclude<ProviderId, 'ollama'>) =>
      unwrap(await api.settings.clearApiKey(provider)),
    onSuccess: () => client.invalidateQueries({ queryKey: qk.providerStatus }),
  });
}

export function useSetActiveRoadmap() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (roadmapId: string | undefined) =>
      unwrap(await api.settings.patch({ activeRoadmapId: roadmapId })),
    onSuccess: (data) => {
      client.setQueryData(qk.settings, data);
      const id = data?.activeRoadmapId ?? 'none';
      void client.invalidateQueries({ queryKey: qk.today(id) });
      void client.invalidateQueries({ queryKey: qk.overview(id) });
      void client.invalidateQueries({ queryKey: qk.journal(id) });
      void client.invalidateQueries({ queryKey: qk.series(id) });
      void client.invalidateQueries({ queryKey: qk.mentorHistory(id) });
    },
  });
}
