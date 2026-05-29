import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { Button } from '@/components/ui/Button';
import { C } from '@/constants/colors';

const QUESTIONS: Array<{
  q: string;
  options: Array<{ label: string; score: number }>;
}> = [
  {
    q: 'If your investment drops 20%, you would:',
    options: [
      { label: 'Sell everything immediately', score: 1 },
      { label: 'Worry but wait it out', score: 2 },
      { label: 'Hold and maybe buy more', score: 3 },
      { label: 'Definitely buy more', score: 4 },
    ],
  },
  {
    q: 'When do you need this money?',
    options: [
      { label: 'Within 1 year', score: 1 },
      { label: '1–3 years', score: 2 },
      { label: '3–7 years', score: 3 },
      { label: '7+ years', score: 4 },
    ],
  },
  {
    q: 'Your investment knowledge is:',
    options: [
      { label: 'None — new to this', score: 1 },
      { label: 'Basic — know FDs and MFs', score: 2 },
      { label: 'Good — follow markets', score: 3 },
      { label: 'Advanced — active investor', score: 4 },
    ],
  },
  {
    q: 'Your primary investment goal is:',
    options: [
      { label: 'Preserve capital', score: 1 },
      { label: 'Steady income', score: 2 },
      { label: 'Long-term growth', score: 3 },
      { label: 'Aggressive growth', score: 4 },
    ],
  },
  {
    q: 'Your job / income security is:',
    options: [
      { label: 'Unstable / variable', score: 1 },
      { label: 'Somewhat stable', score: 2 },
      { label: 'Stable with good benefits', score: 3 },
      { label: 'Very secure / multiple sources', score: 4 },
    ],
  },
];

function scoreToRisk(score: number): 'conservative' | 'moderate' | 'aggressive' {
  if (score <= 10) return 'conservative';
  if (score <= 16) return 'moderate';
  return 'aggressive';
}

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

export default function Step5() {
  const router = useRouter();
  const { merge } = useOnboardingStore();
  const [answers, setAnswers] = useState<number[]>(Array(QUESTIONS.length).fill(0));
  const [error, setError] = useState('');

  const allAnswered = answers.every((a) => a > 0);

  const handleAnswer = (qi: number, score: number) => {
    setError('');
    setAnswers((prev) => {
      const next = [...prev];
      next[qi] = score;
      return next;
    });
  };

  const handleNext = () => {
    if (!allAnswered) {
      setError('Please answer all questions');
      return;
    }
    const total = answers.reduce((s, a) => s + a, 0);
    const risk_appetite = scoreToRisk(total);
    merge({ risk_appetite });
    router.replace('/(onboarding)/complete');
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <StepHeader step={5} total={5} title="Your risk profile" />
      <Text style={styles.hint}>5 quick questions to understand your investment style</Text>

      {QUESTIONS.map((q, qi) => (
        <View key={qi} style={styles.questionBlock}>
          <Text style={styles.question}>{qi + 1}. {q.q}</Text>
          {q.options.map((opt) => {
            const selected = answers[qi] === opt.score;
            return (
              <TouchableOpacity
                key={opt.score}
                onPress={() => handleAnswer(qi, opt.score)}
                style={[styles.option, selected && styles.optionSelected]}
                activeOpacity={0.8}
              >
                <View style={[styles.radio, selected && styles.radioSelected]}>
                  {selected && <View style={styles.radioDot} />}
                </View>
                <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ))}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Button
        title="See My Profile"
        onPress={handleNext}
        disabled={!allAnswered}
        style={styles.btn}
      />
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
  hint: { color: C.slate400, fontSize: 14, marginTop: 8, marginBottom: 28 },
  questionBlock: { marginBottom: 28 },
  question: { color: C.white, fontSize: 15, fontWeight: '600', marginBottom: 14, lineHeight: 22 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    marginBottom: 8,
  },
  optionSelected: { borderColor: C.indigo, backgroundColor: C.indigoDim },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: C.slate600,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: { borderColor: C.indigo },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.indigo },
  optionText: { color: C.slate400, fontSize: 14, flex: 1 },
  optionTextSelected: { color: C.white },
  error: { color: C.red, fontSize: 13, textAlign: 'center', marginBottom: 12 },
  btn: { marginTop: 8 },
});
