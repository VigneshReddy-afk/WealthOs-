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

const INCOME_TYPES = [
  { value: 'salaried', label: 'Salaried' },
  { value: 'self_employed', label: 'Self Employed' },
  { value: 'business', label: 'Business' },
  { value: 'freelance', label: 'Freelance' },
] as const;

type IncomeType = typeof INCOME_TYPES[number]['value'];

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

export default function Step2() {
  const router = useRouter();
  const { data, merge } = useOnboardingStore();
  const [incomeType, setIncomeType] = useState<IncomeType>(data.income_type ?? 'salaried');
  const [income, setIncome] = useState(data.monthly_income ?? '');
  const [employer, setEmployer] = useState(data.employer_name ?? '');
  const [jobTitle, setJobTitle] = useState(data.job_title ?? '');
  const [error, setError] = useState('');

  const handleNext = () => {
    if (!income || parseFloat(income) <= 0) {
      setError('Enter your monthly income');
      return;
    }
    merge({
      income_type: incomeType,
      monthly_income: income,
      employer_name: employer.trim(),
      job_title: jobTitle.trim(),
    });
    router.push('/(onboarding)/step-3');
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <StepHeader step={2} total={5} title="Your income" />

        <View style={styles.form}>
          <Text style={styles.sectionLabel}>Income Type</Text>
          <View style={styles.typeGrid}>
            {INCOME_TYPES.map((t) => (
              <TouchableOpacity
                key={t.value}
                onPress={() => setIncomeType(t.value)}
                style={[styles.typeBtn, incomeType === t.value && styles.typeBtnActive]}
              >
                <Text style={[styles.typeBtnText, incomeType === t.value && styles.typeBtnTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Input
            label="Monthly Income (₹)"
            value={income}
            onChangeText={(t) => { setIncome(t.replace(/\D/g, '')); setError(''); }}
            keyboardType="number-pad"
            placeholder="75000"
            error={error}
            containerStyle={styles.field}
          />
          <Input
            label={incomeType === 'salaried' ? 'Employer Name (optional)' : 'Business Name (optional)'}
            value={employer}
            onChangeText={setEmployer}
            placeholder="e.g. Infosys"
            autoCapitalize="words"
            containerStyle={styles.field}
          />
          <Input
            label="Job Title (optional)"
            value={jobTitle}
            onChangeText={setJobTitle}
            placeholder="e.g. Software Engineer"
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
  stepHeader: { marginBottom: 36 },
  progressRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  dot: { height: 4, flex: 1, borderRadius: 2 },
  dotActive: { backgroundColor: C.indigo },
  dotInactive: { backgroundColor: C.slate700 },
  stepLabel: { color: C.slate500, fontSize: 13, marginBottom: 8 },
  stepTitle: { color: C.white, fontSize: 24, fontWeight: '700' },
  form: { flex: 1 },
  sectionLabel: { color: C.slate400, fontSize: 13, fontWeight: '500', marginBottom: 10 },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 24 },
  typeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
  },
  typeBtnActive: { borderColor: C.indigo, backgroundColor: C.indigoDim },
  typeBtnText: { color: C.slate400, fontSize: 13, fontWeight: '500' },
  typeBtnTextActive: { color: C.indigoLight },
  field: { marginBottom: 18 },
  btn: { marginTop: 12 },
});
