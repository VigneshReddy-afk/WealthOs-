import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  Platform,
  KeyboardAvoidingView,
  RefreshControl,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { api } from '@/lib/api';
import { Skeleton } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { C } from '@/constants/colors';
import { formatCompact, formatCurrency } from '@/lib/formatters';
import type { ApiResponse, Goal } from '@/types/api';

const GOAL_TYPES = [
  { value: 'home', label: 'Home', emoji: '🏠' },
  { value: 'car', label: 'Car', emoji: '🚗' },
  { value: 'education', label: 'Education', emoji: '🎓' },
  { value: 'emergency', label: 'Emergency', emoji: '🛡️' },
  { value: 'travel', label: 'Travel', emoji: '✈️' },
  { value: 'retirement', label: 'Retirement', emoji: '🏖️' },
  { value: 'other', label: 'Other', emoji: '⭐' },
];

function emojiFor(type: string): string {
  return GOAL_TYPES.find((g) => g.value === type)?.emoji ?? '⭐';
}

function GoalCard({ goal, onContribute }: { goal: Goal; onContribute: (id: string) => void }) {
  const current = parseFloat(goal.current_amount);
  const target = parseFloat(goal.target_amount);
  const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
  const barColor = pct >= 100 ? C.emerald : pct >= 30 ? C.indigo : C.amber;

  return (
    <View style={styles.goalCard}>
      <View style={styles.goalHeader}>
        <View style={styles.goalIconWrap}>
          <Text style={styles.goalEmoji}>{emojiFor(goal.goal_type)}</Text>
        </View>
        <View style={styles.goalInfo}>
          <Text style={styles.goalName} numberOfLines={1}>{goal.name}</Text>
          <Text style={styles.goalType}>{goal.goal_type}</Text>
        </View>
        <Text style={styles.goalPct}>{pct}%</Text>
      </View>

      <View style={styles.goalBarTrack}>
        <View style={[styles.goalBarFill, { width: `${pct}%`, backgroundColor: barColor }]} />
      </View>

      <View style={styles.goalFooter}>
        <Text style={styles.goalSaved}>{formatCompact(goal.current_amount)} of {formatCurrency(goal.target_amount)}</Text>
        <TouchableOpacity onPress={() => onContribute(goal.id)} style={styles.contributeBtn}>
          <Ionicons name="add" size={14} color={C.indigo} />
          <Text style={styles.contributeBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      {goal.monthly_required && (
        <Text style={styles.goalMonthly}>
          Save {formatCompact(goal.monthly_required)}/mo to reach target
        </Text>
      )}
    </View>
  );
}

function CreateModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [goalType, setGoalType] = useState('');
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [date, setDate] = useState('');
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      api.post('/goals', {
        goal_type: goalType,
        name: name || goalType,
        target_amount: target,
        current_amount: '0',
        target_date: date,
      }),
    onSuccess: async () => {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void qc.invalidateQueries({ queryKey: ['goals'] });
      onClose();
      setGoalType(''); setName(''); setTarget(''); setDate(''); setError('');
    },
    onError: () => setError('Failed to create goal. Try again.'),
  });

  const handleSave = () => {
    if (!goalType) { setError('Pick a goal type'); return; }
    if (!target || parseFloat(target) <= 0) { setError('Enter target amount'); return; }
    if (!date) { setError('Enter target date (YYYY-MM-DD)'); return; }
    setError('');
    mutation.mutate();
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalFlex}>
        <ScrollView contentContainerStyle={styles.modal} keyboardShouldPersistTaps="handled">
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Create Goal</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color={C.slate400} />
            </TouchableOpacity>
          </View>

          <Text style={styles.fieldLabel}>Goal Type</Text>
          <View style={styles.typeGrid}>
            {GOAL_TYPES.map((g) => (
              <TouchableOpacity
                key={g.value}
                onPress={() => { setGoalType(g.value); setError(''); }}
                style={[styles.typeBtn, goalType === g.value && styles.typeBtnActive]}
              >
                <Text style={styles.typeEmoji}>{g.emoji}</Text>
                <Text style={[styles.typeLabel, goalType === g.value && styles.typeLabelActive]}>{g.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.fieldLabel}>Goal Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Buy a house"
            placeholderTextColor={C.slate600}
            style={styles.textInput}
          />

          <Text style={styles.fieldLabel}>Target Amount (₹)</Text>
          <TextInput
            value={target}
            onChangeText={(t) => setTarget(t.replace(/\D/g, ''))}
            keyboardType="number-pad"
            placeholder="5000000"
            placeholderTextColor={C.slate600}
            style={styles.textInput}
          />

          <Text style={styles.fieldLabel}>Target Date (YYYY-MM-DD)</Text>
          <TextInput
            value={date}
            onChangeText={setDate}
            placeholder="2030-01-01"
            placeholderTextColor={C.slate600}
            style={styles.textInput}
          />

          {error ? <Text style={styles.fieldError}>{error}</Text> : null}

          <Button title="Create Goal" onPress={handleSave} loading={mutation.isPending} style={styles.saveBtn} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ContributeModal({
  goalId,
  onClose,
}: {
  goalId: string | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () => api.post(`/goals/${goalId}/contribute`, { amount }),
    onSuccess: async () => {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void qc.invalidateQueries({ queryKey: ['goals'] });
      void qc.invalidateQueries({ queryKey: ['networth'] });
      setAmount(''); setError('');
      onClose();
    },
    onError: () => setError('Failed. Try again.'),
  });

  const handleSave = () => {
    if (!amount || parseFloat(amount) <= 0) { setError('Enter a valid amount'); return; }
    mutation.mutate();
  };

  return (
    <Modal visible={goalId !== null} animationType="slide" presentationStyle="formSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalFlex}>
        <View style={styles.modal}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Add Contribution</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color={C.slate400} />
            </TouchableOpacity>
          </View>
          <Text style={styles.fieldLabel}>Amount (₹)</Text>
          <TextInput
            value={amount}
            onChangeText={(t) => setAmount(t.replace(/\D/g, ''))}
            keyboardType="number-pad"
            placeholder="5000"
            placeholderTextColor={C.slate600}
            style={styles.textInput}
            autoFocus
          />
          {error ? <Text style={styles.fieldError}>{error}</Text> : null}
          <Button title="Add" onPress={handleSave} loading={mutation.isPending} style={styles.saveBtn} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default function GoalsScreen() {
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [contributeGoalId, setContributeGoalId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const { data: goals = [], isLoading, refetch } = useQuery({
    queryKey: ['goals'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<Goal[]>>('/goals');
      return data.data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const active = goals.filter((g) => g.is_active);

  return (
    <View style={styles.flex}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={C.indigo} />
        }
      >
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Goals</Text>
          <TouchableOpacity onPress={() => setShowCreate(true)} style={styles.addBtn}>
            <Ionicons name="add" size={20} color={C.indigo} />
            <Text style={styles.addBtnText}>Add</Text>
          </TouchableOpacity>
        </View>

        {isLoading ? (
          <View style={styles.gap}>
            {[1, 2, 3].map((i) => <Skeleton key={i} height={140} borderRadius={16} style={styles.skeleton} />)}
          </View>
        ) : active.length === 0 ? (
          <TouchableOpacity style={styles.emptyCard} onPress={() => setShowCreate(true)}>
            <Text style={styles.emptyEmoji}>🎯</Text>
            <Text style={styles.emptyTitle}>No goals yet</Text>
            <Text style={styles.emptyText}>Tap to set your first financial goal</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.gap}>
            {active.map((goal) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                onContribute={(id) => setContributeGoalId(id)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      <CreateModal visible={showCreate} onClose={() => setShowCreate(false)} />
      <ContributeModal goalId={contributeGoalId} onClose={() => setContributeGoalId(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.bg },
  container: { paddingHorizontal: 20, paddingTop: 60, paddingBottom: 32 },
  pageHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  pageTitle: { color: C.white, fontSize: 26, fontWeight: '700' },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addBtnText: { color: C.indigo, fontSize: 14 },
  gap: { gap: 14 },
  skeleton: { marginBottom: 0 },
  emptyCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: C.border,
    borderStyle: 'dashed',
    padding: 40,
    alignItems: 'center',
    gap: 10,
  },
  emptyEmoji: { fontSize: 40 },
  emptyTitle: { color: C.white, fontSize: 18, fontWeight: '600' },
  emptyText: { color: C.slate500, fontSize: 14, textAlign: 'center' },
  goalCard: {
    backgroundColor: C.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
  },
  goalHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, gap: 12 },
  goalIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: C.indigoDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalEmoji: { fontSize: 22 },
  goalInfo: { flex: 1 },
  goalName: { color: C.white, fontSize: 15, fontWeight: '600' },
  goalType: { color: C.slate500, fontSize: 12, textTransform: 'capitalize', marginTop: 2 },
  goalPct: { color: C.indigo, fontSize: 16, fontWeight: '700' },
  goalBarTrack: { height: 6, backgroundColor: C.slate700, borderRadius: 3, overflow: 'hidden', marginBottom: 12 },
  goalBarFill: { height: 6, borderRadius: 3 },
  goalFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  goalSaved: { color: C.slate400, fontSize: 12 },
  contributeBtn: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  contributeBtnText: { color: C.indigo, fontSize: 13, fontWeight: '600' },
  goalMonthly: { color: C.indigoLight, fontSize: 12, marginTop: 8 },
  modalFlex: { flex: 1, backgroundColor: C.bg },
  modal: { padding: 24, flexGrow: 1, backgroundColor: C.bg },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  modalTitle: { color: C.white, fontSize: 20, fontWeight: '700' },
  fieldLabel: { color: C.slate400, fontSize: 13, fontWeight: '500', marginBottom: 8 },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  typeBtn: {
    width: '29%',
    aspectRatio: 1.1,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: C.border,
    backgroundColor: C.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  typeBtnActive: { borderColor: C.indigo, backgroundColor: C.indigoDim },
  typeEmoji: { fontSize: 24 },
  typeLabel: { color: C.slate400, fontSize: 10, fontWeight: '500' },
  typeLabelActive: { color: C.indigoLight },
  textInput: {
    backgroundColor: C.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 14,
    height: 48,
    color: C.white,
    fontSize: 15,
    marginBottom: 16,
  },
  fieldError: { color: C.red, fontSize: 13, marginBottom: 12 },
  saveBtn: { marginTop: 8 },
});
