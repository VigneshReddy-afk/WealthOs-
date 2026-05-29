'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { ApiResponse, Recommendation } from '@/types/api';

export function useRecommendations() {
  return useQuery({
    queryKey: ['recommendations'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Recommendation[]>>('/recommendations');
      return data.data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });
}
