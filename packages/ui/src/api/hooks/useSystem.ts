import { useMutation, useQuery } from '@tanstack/react-query';

import { api } from '../index';
import { qk } from './keys';
import { unwrap } from './unwrap';

export function useAppInfo() {
  return useQuery({
    queryKey: qk.appInfo,
    queryFn: async () => unwrap(await api.system.appInfo()),
  });
}

export function usePickMarkdownFile() {
  return useMutation({
    mutationFn: async () => unwrap(await api.system.pickMarkdownFile()),
  });
}

export function useOpenExternal() {
  return useMutation({
    mutationFn: async (url: string) => unwrap(await api.system.openExternal(url)),
  });
}
