import { useQuery } from '@tanstack/react-query';

import { api } from '../index';
import { qk } from './keys';
import { unwrap } from './unwrap';

export function useProgressOverview(roadmapId: string | undefined) {
  return useQuery({
    queryKey: qk.overview(roadmapId ?? 'none'),
    enabled: Boolean(roadmapId),
    queryFn: async () => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.progress.overview(roadmapId));
    },
  });
}

export function useProgressSeries(roadmapId: string | undefined) {
  return useQuery({
    queryKey: qk.series(roadmapId ?? 'none'),
    enabled: Boolean(roadmapId),
    queryFn: async () => {
      if (!roadmapId) throw new Error('No roadmap selected');
      return unwrap(await api.progress.series(roadmapId));
    },
  });
}
