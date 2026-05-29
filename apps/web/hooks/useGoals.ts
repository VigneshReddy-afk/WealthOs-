'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { ApiResponse, Goal } from '@/types/api';

export function useGoals() {
  return useQuery({
    queryKey: ['goals'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Goal[]>>('/goals');
      return data.data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });
}
