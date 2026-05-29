import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { Button } from '@/components/ui/Button';
import { C } from '@/constants/colors';

const GOALS = [
  { value: 'emergency', label: 'Emergency Fund', emoji: '🛡️' },
  { value: 'home', label: 'Buy a Home', emoji: '🏠' },
  { value: 'education', label: "Children's Education", emoji: '🎓' },
  { value: 'retirement', label: 'Retirement', emoji: '🏖️' },
  { value: 'travel', label: 'Travel', emoji: '✈️' },
  { value: 'car', label: 'Buy a Car', emoji: '🚗' },
  { value: 'marriage', label: 'Marriage', emoji: '💍' },
  { value: 'business', label: 'Start Business', emoji: '💼' },
  { value: 'other', label: 'Other', emoji: '⭐' },
];

function StepHeader({ step, total, title }: { step: number; total: number; title: string }) {
  return (
    <View style={styles.stepHeader}>
      <View style={styles.progressRow}>
        {Array(total).fill(null).map((_, i) => (
          <View key={i} style={[styles.dot, i < step ? styles.dotActive : styles.dotInactive]} />
        ))}
      </View>
      <Text style={styles.stepLabel}>Step {step} of {total}</Text>
      <Text style={styles.stepTitle}>{title}</Text>
    </View>
  );
}

export default function Step4() {
  const router = useRouter();
  const { data, merge } = useOnboardingStore();
  const [selected, setSelected] = useState<string[]>(data.goal_types ?? []);
  const [error, setError] = useState('');

  const toggle = (val: string) => {
    setError('');
    setSelected((prev) =>
      prev.includes(val)
        ? prev.filter((v) => v !== val)
        : prev.length < 3
        ? [...prev, val]
        : prev
    );
  };

  const handleNext = () => {
    if (selected.length === 0) {
      setError('Pick at least one goal');
      return;
    }
    merge({ goal_types: selected });
    router.push('/(onboarding)/step-5');
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <StepHeader step={4} total={5} title="What are your goals?" />
      <Text style={styles.hint}>Pick up to 3 financial goals</Text>

      <View style={styles.grid}>
        {GOALS.map((g) => {
          const active = selected.includes(g.value);
          return (
            <TouchableOpacity
              key={g.value}
              onPress={() => toggle(g.value)}
              style={[styles.goalCard, active && styles.goalCardActive]}
              activeOpacity={0.8}
            >
              <Text style={styles.emoji}>{g.emoji}</Text>
              <Text style={[styles.goalLabel, active && styles.goalLabelActive]}>{g.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Button title="Continue" onPress={handleNext} style={styles.btn} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 60, paddingBottom: 40, backgroundColor: C.bg },
  stepHeader: { marginBottom: 8 },
  progressRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  dot: { height: 4, flex: 1, borderRadius: 2 },
  dotActive: { backgroundColor: C.indigo },
  dotInactive: { backgroundColor: C.slate700 },
  stepLabel: { color: C.slate500, fontSize: 13, marginBottom: 8 },
  stepTitle: { color: C.white, fontSize: 24, fontWeight: '700' },
  hint: { color: C.slate400, fontSize: 14, marginTop: 8, marginBottom: 24 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 8 },
  goalCard: {
    width: '30%',
    aspectRatio: 1,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: C.border,
    backgroundColor: C.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 8,
  },
  goalCardActive: {
    borderColor: C.indigo,
    backgroundColor: C.indigoDim,
  },
  emoji: { fontSize: 28 },
  goalLabel: { color: C.slate400, fontSize: 11, fontWeight: '500', textAlign: 'center' },
  goalLabelActive: { color: C.indigoLight },
  error: { color: C.red, fontSize: 13, textAlign: 'center', marginBottom: 12 },
  btn: { marginTop: 16 },
});
