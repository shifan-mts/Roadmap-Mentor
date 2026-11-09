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
    onSuccess: (data) => {
      client.setQueryData(qk.settings, data);
      void client.invalidateQueries({ queryKey: qk.providerStatus });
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
