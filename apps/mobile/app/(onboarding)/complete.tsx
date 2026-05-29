import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { api, getApiError } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { C } from '@/constants/colors';

const STEPS = [
  'Saving your profile…',
  'Analysing your income & expenses…',
  'Calculating your net worth…',
  'Building your AI roadmap…',
  'All done!',
];

export default function CompleteScreen() {
  const router = useRouter();
  const { data, reset } = useOnboardingStore();
  const { setHasProfile } = useAuthStore();
  const [stepIndex, setStepIndex] = useState(0);
  const [error, setError] = useState('');
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const submit = async () => {
      try {
        await api.post('/users/me/financial-profile', {
          monthly_income: data.monthly_income ?? '0',
          income_type: data.income_type ?? 'salaried',
          employer_name: data.employer_name || null,
          job_title: data.job_title || null,
          industry: data.industry || null,
          monthly_expenses: data.monthly_expenses || null,
          monthly_emi: data.monthly_emi || null,
          dependents: data.dependents ?? 0,
          city: data.city || null,
          risk_appetite: data.risk_appetite ?? 'moderate',
        });

        for (const goalType of data.goal_types ?? []) {
          try {
            await api.post('/goals', {
              goal_type: goalType,
              name: goalType.charAt(0).toUpperCase() + goalType.slice(1).replace('_', ' '),
              target_amount: '1000000',
              current_amount: '0',
              target_date: new Date(Date.now() + 5 * 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
            });
          } catch {
            // non-critical if a goal fails
          }
        }

        try {
          await api.post('/roadmap/generate', {});
        } catch {
          // non-critical
        }

        reset();
        setHasProfile(true);
      } catch (e) {
        setError(getApiError(e));
      }
    };

    Animated.timing(progress, {
      toValue: 1,
      duration: 3500,
      useNativeDriver: false,
    }).start(async ({ finished }) => {
      if (finished) {
        setStepIndex(STEPS.length - 1);
        await submit();
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setTimeout(() => router.replace('/(tabs)/'), 800);
      }
    });

    const interval = setInterval(() => {
      setStepIndex((i) => Math.min(i + 1, STEPS.length - 2));
    }, 700);

    return () => clearInterval(interval);
  }, []);

  const barWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>Building your roadmap</Text>
        <Text style={styles.subtitle}>Personalised for your income, goals and risk profile</Text>

        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressBar, { width: barWidth }]} />
        </View>

        <Text style={styles.step}>{STEPS[stepIndex]}</Text>

        {error ? (
          <Text style={styles.error}>{error}</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  content: { width: '100%', alignItems: 'center' },
  title: { color: C.white, fontSize: 26, fontWeight: '700', textAlign: 'center', marginBottom: 10 },
  subtitle: { color: C.slate400, fontSize: 14, textAlign: 'center', marginBottom: 40 },
  progressTrack: {
    width: '100%',
    height: 6,
    backgroundColor: C.slate800,
    borderRadius: 3,
    marginBottom: 20,
    overflow: 'hidden',
  },
  progressBar: {
    height: 6,
    backgroundColor: C.indigo,
    borderRadius: 3,
  },
  step: { color: C.slate400, fontSize: 14 },
  error: { color: C.red, fontSize: 13, textAlign: 'center', marginTop: 20 },
});
