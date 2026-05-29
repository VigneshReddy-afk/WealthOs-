import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';

export interface User {
  id: string;
  phone: string | null;
  email: string | null;
  full_name: string;
  subscription_tier: 'free' | 'pro' | 'enterprise';
  preferred_language: string;
  is_verified: boolean;
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: User | null;
  hasProfile: boolean;
  isLoaded: boolean;

  loadFromStorage: () => Promise<void>;
  setTokens: (accessToken: string, refreshToken: string) => void;
  setUser: (user: User) => void;
  setHasProfile: (v: boolean) => void;
  logout: () => void;
  isAuthenticated: () => boolean;
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  accessToken: null,
  refreshToken: null,
  user: null,
  hasProfile: false,
  isLoaded: false,

  loadFromStorage: async () => {
    const [accessToken, refreshToken, userStr, hasProfileStr] = await Promise.all([
      SecureStore.getItemAsync('access_token'),
      SecureStore.getItemAsync('refresh_token'),
      SecureStore.getItemAsync('user'),
      SecureStore.getItemAsync('has_profile'),
    ]);
    set({
      accessToken,
      refreshToken,
      user: userStr ? (JSON.parse(userStr) as User) : null,
      hasProfile: hasProfileStr === 'true',
      isLoaded: true,
    });
  },

  setTokens: (accessToken, refreshToken) => {
    set({ accessToken, refreshToken });
    void SecureStore.setItemAsync('access_token', accessToken);
    void SecureStore.setItemAsync('refresh_token', refreshToken);
  },

  setUser: (user) => {
    set({ user });
    void SecureStore.setItemAsync('user', JSON.stringify(user));
  },

  setHasProfile: (v) => {
    set({ hasProfile: v });
    void SecureStore.setItemAsync('has_profile', String(v));
  },

  logout: () => {
    set({ accessToken: null, refreshToken: null, user: null, hasProfile: false });
    void SecureStore.deleteItemAsync('access_token');
    void SecureStore.deleteItemAsync('refresh_token');
    void SecureStore.deleteItemAsync('user');
    void SecureStore.deleteItemAsync('has_profile');
  },

  isAuthenticated: () => get().accessToken !== null,
}));
