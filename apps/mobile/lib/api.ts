import axios, { AxiosInstance } from 'axios';
import { useAuthStore } from '@/stores/authStore';

let isRefreshing = false;
let refreshQueue: Array<(token: string) => void> = [];

const createApiClient = (): AxiosInstance => {
  const client = axios.create({
    baseURL: (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000') + '/v1',
    timeout: 15000,
    headers: {
      'Content-Type': 'application/json',
      'X-Client': 'mobile',
      'X-App-Version': process.env.EXPO_PUBLIC_VERSION ?? '0.1.0',
    },
  });

  client.interceptors.request.use((config) => {
    const token = useAuthStore.getState().accessToken;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  client.interceptors.response.use(
    (response) => response,
    async (error) => {
      const original = error.config as typeof error.config & { _retry?: boolean };

      if (error.response?.status === 401 && !original._retry) {
        original._retry = true;

        if (isRefreshing) {
          return new Promise<string>((resolve) => {
            refreshQueue.push(resolve);
          }).then((token) => {
            original.headers.Authorization = `Bearer ${token}`;
            return client(original);
          });
        }

        isRefreshing = true;

        try {
          const refreshToken = useAuthStore.getState().refreshToken;
          const { data } = await client.post('/auth/refresh', {
            refresh_token: refreshToken,
          });
          const newToken: string = data.data.access_token;
          useAuthStore.getState().setTokens(newToken, data.data.refresh_token);
          refreshQueue.forEach((resolve) => resolve(newToken));
          refreshQueue = [];
          original.headers.Authorization = `Bearer ${newToken}`;
          return client(original);
        } catch {
          refreshQueue = [];
          useAuthStore.getState().logout();
        } finally {
          isRefreshing = false;
        }
      }

      return Promise.reject(error);
    }
  );

  return client;
};

export const api = createApiClient();

export function getApiError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.error?.message ??
      error.message ??
      'Something went wrong'
    );
  }
  return 'Something went wrong';
}
