'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { ApiResponse, NetWorth, NetWorthSnapshot } from '@/types/api';

export function useNetWorth() {
  return useQuery({
    queryKey: ['networth'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<NetWorth>>('/networth');
      return data.data!;
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useNetWorthHistory() {
  return useQuery({
    queryKey: ['networth', 'history'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<NetWorthSnapshot[]>>('/networth/history');
      return data.data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });
}
