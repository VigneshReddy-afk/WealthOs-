import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { C } from '@/constants/colors';

function StepHeader({ step, total, title }: { step: number; total: number; title: string }) {
  return (
    <View style={styles.stepHeader}>
      <View style={styles.progressRow}>
        {Array(total)
          .fill(null)
          .map((_, i) => (
            <View
              key={i}
              style={[styles.dot, i < step ? styles.dotActive : styles.dotInactive]}
            />
          ))}
      </View>
      <Text style={styles.stepLabel}>Step {step} of {total}</Text>
      <Text style={styles.stepTitle}>{title}</Text>
    </View>
  );
}

export default function Step1() {
  const router = useRouter();
  const { data, merge } = useOnboardingStore();
  const [fullName, setFullName] = useState(data.full_name ?? '');
  const [city, setCity] = useState(data.city ?? '');
  const [error, setError] = useState('');

  const handleNext = () => {
    if (fullName.trim().length < 2) {
      setError('Enter your full name');
      return;
    }
    merge({ full_name: fullName.trim(), city: city.trim() });
    router.push('/(onboarding)/step-2');
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.flex}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <StepHeader step={1} total={5} title="Let's get to know you" />

        <View style={styles.form}>
          <Input
            label="Full Name"
            value={fullName}
            onChangeText={(t) => { setFullName(t); setError(''); }}
            placeholder="Vignesh Reddy"
            autoCapitalize="words"
            error={error}
            containerStyle={styles.field}
          />
          <Input
            label="City (optional)"
            value={city}
            onChangeText={setCity}
            placeholder="Bengaluru"
            autoCapitalize="words"
            containerStyle={styles.field}
          />
        </View>

        <Button title="Continue" onPress={handleNext} style={styles.btn} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.bg },
  container: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 60, paddingBottom: 40 },
  stepHeader: { marginBottom: 40 },
  progressRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  dot: { height: 4, flex: 1, borderRadius: 2 },
  dotActive: { backgroundColor: C.indigo },
  dotInactive: { backgroundColor: C.slate700 },
  stepLabel: { color: C.slate500, fontSize: 13, marginBottom: 8 },
  stepTitle: { color: C.white, fontSize: 24, fontWeight: '700' },
  form: { flex: 1 },
  field: { marginBottom: 20 },
  btn: { marginTop: 12 },
});
