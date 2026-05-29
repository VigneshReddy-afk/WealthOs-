import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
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
        {Array(total).fill(null).map((_, i) => (
          <View key={i} style={[styles.dot, i < step ? styles.dotActive : styles.dotInactive]} />
        ))}
      </View>
      <Text style={styles.stepLabel}>Step {step} of {total}</Text>
      <Text style={styles.stepTitle}>{title}</Text>
    </View>
  );
}

export default function Step3() {
  const router = useRouter();
  const { data, merge } = useOnboardingStore();
  const [expenses, setExpenses] = useState(data.monthly_expenses ?? '');
  const [emi, setEmi] = useState(data.monthly_emi ?? '');
  const [dependents, setDependents] = useState(String(data.dependents ?? 0));

  const handleNext = () => {
    merge({
      monthly_expenses: expenses || '0',
      monthly_emi: emi || '0',
      dependents: parseInt(dependents, 10) || 0,
    });
    router.push('/(onboarding)/step-4');
  };

  const depCount = parseInt(dependents, 10) || 0;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <StepHeader step={3} total={5} title="Expenses & liabilities" />

        <View style={styles.form}>
          <Input
            label="Monthly Expenses (₹)"
            value={expenses}
            onChangeText={(t) => setExpenses(t.replace(/\D/g, ''))}
            keyboardType="number-pad"
            placeholder="30000"
            containerStyle={styles.field}
          />
          <Input
            label="Existing EMIs per month (₹)"
            value={emi}
            onChangeText={(t) => setEmi(t.replace(/\D/g, ''))}
            keyboardType="number-pad"
            placeholder="0"
            containerStyle={styles.field}
          />

          <View style={styles.field}>
            <Text style={styles.label}>Number of Dependents</Text>
            <View style={styles.counterRow}>
              <TouchableOpacity
                onPress={() => setDependents(String(Math.max(0, depCount - 1)))}
                style={styles.counterBtn}
              >
                <Text style={styles.counterBtnText}>−</Text>
              </TouchableOpacity>
              <Text style={styles.counterValue}>{depCount}</Text>
              <TouchableOpacity
                onPress={() => setDependents(String(depCount + 1))}
                style={styles.counterBtn}
              >
                <Text style={styles.counterBtnText}>+</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <Button title="Continue" onPress={handleNext} style={styles.btn} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.bg },
  container: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 60, paddingBottom: 40 },
  stepHeader: { marginBottom: 36 },
  progressRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  dot: { height: 4, flex: 1, borderRadius: 2 },
  dotActive: { backgroundColor: C.indigo },
  dotInactive: { backgroundColor: C.slate700 },
  stepLabel: { color: C.slate500, fontSize: 13, marginBottom: 8 },
  stepTitle: { color: C.white, fontSize: 24, fontWeight: '700' },
  form: { flex: 1 },
  field: { marginBottom: 24 },
  label: { color: C.slate400, fontSize: 13, fontWeight: '500', marginBottom: 10 },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    paddingVertical: 4,
  },
  counterBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterBtnText: { color: C.white, fontSize: 22, lineHeight: 26 },
  counterValue: { color: C.white, fontSize: 24, fontWeight: '700', minWidth: 32, textAlign: 'center' },
  btn: { marginTop: 12 },
});
