import axios, { AxiosInstance } from 'axios';
import { useAuthStore } from '@/stores/authStore';

type QueueEntry = { resolve: (token: string) => void; reject: (err: unknown) => void };

let isRefreshing = false;
let refreshQueue: QueueEntry[] = [];

const BASE_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000') + '/v1';

// Dedicated client for the refresh call — no interceptors, so a 401 from /auth/refresh
// never re-enters the retry logic and causes a deadlock.
const refreshClient = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

const createApiClient = (): AxiosInstance => {
  const client = axios.create({
    baseURL: BASE_URL,
    timeout: 15000,
    headers: {
      'Content-Type': 'application/json',
      'X-Client': 'web',
      'X-App-Version': process.env.NEXT_PUBLIC_VERSION ?? '0.1.0',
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

      if (error.response?.status !== 401 || original._retry) {
        return Promise.reject(error);
      }

      original._retry = true;

      // Another refresh is in flight — queue this request and wait for the new token.
      if (isRefreshing) {
        return new Promise<string>((resolve, reject) => {
          refreshQueue.push({ resolve, reject });
        }).then((token) => {
          original.headers.Authorization = `Bearer ${token}`;
          return client(original);
        });
      }

      isRefreshing = true;
      let newToken: string | null = null;

      try {
        const currentRefreshToken = useAuthStore.getState().refreshToken;
        const { data } = await refreshClient.post('/auth/refresh', {
          refresh_token: currentRefreshToken,
        });
        newToken = data.data.access_token as string;
        // Backend only returns access_token on refresh; keep the existing refresh token.
        const newRefresh: string = (data.data.refresh_token as string | undefined) ?? currentRefreshToken ?? '';
        useAuthStore.getState().setTokens(newToken, newRefresh);
        refreshQueue.forEach(({ resolve }) => resolve(newToken!));
        refreshQueue = [];
      } catch (refreshError) {
        // Refresh failed — reject all queued requests and log the user out.
        refreshQueue.forEach(({ reject }) => reject(refreshError));
        refreshQueue = [];
        useAuthStore.getState().logout();
        if (typeof window !== 'undefined') {
          window.location.href = '/login';
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }

      // Retry the original request with the new token.
      // Done outside the try/catch so a failure here propagates normally,
      // not as a logout-triggering refresh error.
      original.headers.Authorization = `Bearer ${newToken}`;
      return client(original);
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
