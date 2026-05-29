import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/authStore';
import { queryClient } from '@/lib/queryClient';
import { C } from '@/constants/colors';

function AuthGate() {
  const { isLoaded, accessToken, hasProfile } = useAuthStore();
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (!isLoaded) return;

    const inAuth = segments[0] === '(auth)';
    const inOnboarding = segments[0] === '(onboarding)';
    const inTabs = segments[0] === '(tabs)';

    if (!accessToken) {
      if (!inAuth) router.replace('/(auth)/login');
    } else if (!hasProfile) {
      if (!inOnboarding) router.replace('/(onboarding)/step-1');
    } else {
      if (inAuth || inOnboarding) router.replace('/(tabs)/');
    }
  }, [isLoaded, accessToken, hasProfile, segments, router]);

  return null;
}

export default function RootLayout() {
  const { loadFromStorage } = useAuthStore();

  useEffect(() => {
    void loadFromStorage();
  }, [loadFromStorage]);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthGate />
      <StatusBar style="light" backgroundColor={C.bg} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: C.bg },
          animation: 'slide_from_right',
        }}
      />
    </QueryClientProvider>
  );
}
