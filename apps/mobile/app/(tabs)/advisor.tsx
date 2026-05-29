import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  FlatList,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { api, getApiError } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { Skeleton } from '@/components/ui/Skeleton';
import { C } from '@/constants/colors';
import type { ApiResponse, ChatSession, ChatSessionDetail, ChatMessage } from '@/types/api';

const SUGGESTED = [
  'What should I do with ₹50,000?',
  'How to reach ₹1 crore faster?',
  'Should I prepay my home loan?',
  'Best SIP funds for me right now?',
];

function useSessions() {
  return useQuery({
    queryKey: ['chat', 'sessions'],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<ChatSession[]>>('/chat/sessions');
      return data.data ?? [];
    },
  });
}

function useSessionDetail(id: string | null) {
  return useQuery({
    queryKey: ['chat', 'session', id],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<ChatSessionDetail>>(`/chat/sessions/${id}`);
      return data.data!;
    },
    enabled: id !== null,
  });
}

function Bubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === 'user';
  return (
    <View style={[styles.bubbleRow, isUser && styles.bubbleRowUser]}>
      {!isUser && (
        <View style={styles.avatar}>
          <Ionicons name="sparkles" size={14} color={C.indigoLight} />
        </View>
      )}
      <View style={[styles.bubble, isUser ? styles.bubbleUser : styles.bubbleAi]}>
        <Text style={[styles.bubbleText, isUser && styles.bubbleTextUser]}>{msg.content}</Text>
        <Text style={[styles.bubbleTime, isUser && styles.bubbleTimeUser]}>
          {new Date(msg.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
        </Text>
      </View>
    </View>
  );
}

function ChatView({
  sessionId,
  onBack,
}: {
  sessionId: string;
  onBack: () => void;
}) {
  const qc = useQueryClient();
  const flatRef = useRef<FlatList>(null);
  const [input, setInput] = useState('');
  const [optimistic, setOptimistic] = useState<ChatMessage[]>([]);
  const user = useAuthStore((s) => s.user);

  const { data: session, isLoading } = useSessionDetail(sessionId);

  const allMessages: ChatMessage[] = [
    ...(session?.messages ?? []),
    ...optimistic,
  ];

  const sendMutation = useMutation({
    mutationFn: async (message: string) => {
      const { data } = await api.post<ApiResponse<ChatMessage>>(
        `/chat/sessions/${sessionId}/messages`,
        { message }
      );
      return data.data!;
    },
    onSuccess: async (reply) => {
      setOptimistic((prev) => prev.slice(0, -1).concat(reply));
      void qc.invalidateQueries({ queryKey: ['chat', 'session', sessionId] });
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    },
  });

  const handleSend = (text?: string) => {
    const msg = (text ?? input).trim();
    if (!msg || sendMutation.isPending) return;
    setInput('');
    const opt: ChatMessage = {
      id: `opt-${Date.now()}`,
      role: 'user',
      content: msg,
      created_at: new Date().toISOString(),
    };
    setOptimistic((prev) => [...prev, opt]);
    sendMutation.mutate(msg);
  };

  useEffect(() => {
    if (allMessages.length > 0) {
      setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [allMessages.length]);

  const isFree = user?.subscription_tier === 'free';

  return (
    <KeyboardAvoidingView
      style={styles.chatFlex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
    >
      <View style={styles.chatHeader}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={C.slate400} />
        </TouchableOpacity>
        <View style={styles.chatTitleWrap}>
          <View style={styles.aiAvatar}>
            <Ionicons name="sparkles" size={16} color={C.indigoLight} />
          </View>
          <View>
            <Text style={styles.chatTitle}>WealthOS AI</Text>
            <Text style={styles.chatSubtitle}>Personalized advisor</Text>
          </View>
        </View>
        {isFree && (
          <View style={styles.freeBadge}>
            <Text style={styles.freeBadgeText}>Free</Text>
          </View>
        )}
      </View>

      {isLoading ? (
        <View style={styles.loadingChat}>
          <Skeleton height={60} borderRadius={14} style={{ marginBottom: 10 }} />
          <Skeleton height={40} width="60%" borderRadius={14} />
        </View>
      ) : allMessages.length === 0 ? (
        <ScrollView contentContainerStyle={styles.emptyChat}>
          <View style={styles.emptyAiIcon}>
            <Ionicons name="sparkles" size={32} color={C.indigoLight} />
          </View>
          <Text style={styles.emptyTitle}>Ask me anything</Text>
          <Text style={styles.emptySubtitle}>
            I have full context of your financial profile.
          </Text>
          <View style={styles.suggestedChips}>
            {SUGGESTED.map((s) => (
              <TouchableOpacity
                key={s}
                onPress={() => handleSend(s)}
                style={styles.chip}
              >
                <Text style={styles.chipText}>{s}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      ) : (
        <FlatList
          ref={flatRef}
          data={allMessages}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => <Bubble msg={item} />}
          contentContainerStyle={styles.messagesList}
          onLayout={() => flatRef.current?.scrollToEnd({ animated: false })}
          ListFooterComponent={
            sendMutation.isPending ? (
              <View style={styles.bubbleRow}>
                <View style={styles.avatar}>
                  <Ionicons name="sparkles" size={14} color={C.indigoLight} />
                </View>
                <View style={[styles.bubble, styles.bubbleAi]}>
                  <Text style={styles.typing}>●●●</Text>
                </View>
              </View>
            ) : null
          }
        />
      )}

      <Text style={styles.disclaimer}>
        Powered by AI · Not financial advice
      </Text>

      <View style={styles.inputRow}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Ask your advisor..."
          placeholderTextColor={C.slate600}
          style={styles.messageInput}
          multiline
          maxLength={500}
          returnKeyType="send"
          onSubmitEditing={() => handleSend()}
          blurOnSubmit={false}
        />
        <TouchableOpacity
          onPress={() => handleSend()}
          disabled={!input.trim() || sendMutation.isPending}
          style={[styles.sendBtn, (!input.trim() || sendMutation.isPending) && styles.sendBtnDisabled]}
        >
          <Ionicons name="send" size={18} color={C.white} />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

export default function AdvisorScreen() {
  const qc = useQueryClient();
  const [activeSession, setActiveSession] = useState<string | null>(null);
  const { data: sessions = [], isLoading } = useSessions();

  const createSession = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<ApiResponse<ChatSession>>('/chat/sessions', {});
      return data.data!;
    },
    onSuccess: (s) => {
      void qc.invalidateQueries({ queryKey: ['chat', 'sessions'] });
      setActiveSession(s.id);
    },
  });

  useEffect(() => {
    if (sessions.length > 0 && activeSession === null) {
      setActiveSession(sessions[0].id);
    }
  }, [sessions, activeSession]);

  if (activeSession !== null) {
    return <ChatView sessionId={activeSession} onBack={() => setActiveSession(null)} />;
  }

  return (
    <View style={styles.flex}>
      <View style={styles.container}>
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>AI Advisor</Text>
          <TouchableOpacity
            onPress={() => createSession.mutate()}
            disabled={createSession.isPending}
            style={styles.newBtn}
          >
            <Ionicons name="add" size={18} color={C.indigo} />
            <Text style={styles.newBtnText}>New Chat</Text>
          </TouchableOpacity>
        </View>

        {isLoading ? (
          <View style={styles.gap}>
            {[1, 2].map((i) => <Skeleton key={i} height={64} borderRadius={14} />)}
          </View>
        ) : sessions.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Ionicons name="sparkles" size={36} color={C.indigoLight} />
            </View>
            <Text style={styles.emptyStateTitle}>Your AI Wealth Advisor</Text>
            <Text style={styles.emptyStateText}>
              Personalised advice based on your actual portfolio, goals, and income.
            </Text>
            <View style={styles.suggestedChips}>
              {SUGGESTED.map((s) => (
                <View key={s} style={styles.chipPreview}>
                  <Text style={styles.chipPreviewText}>{s}</Text>
                </View>
              ))}
            </View>
            <TouchableOpacity
              onPress={() => createSession.mutate()}
              disabled={createSession.isPending}
              style={styles.startBtn}
            >
              <Text style={styles.startBtnText}>
                {createSession.isPending ? 'Starting…' : 'Start a Conversation'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.gap}>
            {sessions.map((s) => (
              <TouchableOpacity
                key={s.id}
                onPress={() => setActiveSession(s.id)}
                style={styles.sessionCard}
                activeOpacity={0.8}
              >
                <Text style={styles.sessionTitle} numberOfLines={1}>
                  {s.title ?? 'Conversation'}
                </Text>
                <Text style={styles.sessionMeta}>
                  {s.message_count} messages ·{' '}
                  {new Date(s.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: C.bg },
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 60 },
  pageHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  pageTitle: { color: C.white, fontSize: 26, fontWeight: '700' },
  newBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  newBtnText: { color: C.indigo, fontSize: 14 },
  gap: { gap: 10 },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 60 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: C.indigoDim,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyStateTitle: { color: C.white, fontSize: 20, fontWeight: '700', marginBottom: 8 },
  emptyStateText: { color: C.slate400, fontSize: 14, textAlign: 'center', marginBottom: 20, lineHeight: 20 },
  suggestedChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginBottom: 24 },
  chipPreview: {
    backgroundColor: C.card,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: C.border,
  },
  chipPreviewText: { color: C.slate400, fontSize: 12 },
  startBtn: {
    backgroundColor: C.indigo,
    borderRadius: 14,
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  startBtnText: { color: C.white, fontSize: 15, fontWeight: '600' },
  sessionCard: {
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
  },
  sessionTitle: { color: C.white, fontSize: 14, fontWeight: '600' },
  sessionMeta: { color: C.slate500, fontSize: 12, marginTop: 4 },
  chatFlex: { flex: 1, backgroundColor: C.bg },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 54 : 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    gap: 12,
  },
  backBtn: { padding: 4 },
  chatTitleWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  aiAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.indigoDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatTitle: { color: C.white, fontSize: 15, fontWeight: '600' },
  chatSubtitle: { color: C.slate500, fontSize: 11 },
  freeBadge: {
    backgroundColor: '#3d2e08',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#6b4f0f',
  },
  freeBadgeText: { color: C.amber, fontSize: 11, fontWeight: '600' },
  loadingChat: { flex: 1, padding: 20, paddingTop: 30 },
  emptyChat: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  emptyAiIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.indigoDim,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { color: C.white, fontSize: 20, fontWeight: '700' },
  emptySubtitle: { color: C.slate400, fontSize: 14, textAlign: 'center' },
  chip: {
    backgroundColor: C.card,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: C.border,
  },
  chipText: { color: C.slate300, fontSize: 13 },
  messagesList: { padding: 16, gap: 12 },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  bubbleRowUser: { flexDirection: 'row-reverse' },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: C.indigoDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    maxWidth: '78%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleAi: { backgroundColor: C.card, borderBottomLeftRadius: 4 },
  bubbleUser: { backgroundColor: C.indigo, borderBottomRightRadius: 4 },
  bubbleText: { color: C.slate100, fontSize: 14, lineHeight: 20 },
  bubbleTextUser: { color: C.white },
  bubbleTime: { color: C.slate500, fontSize: 10, marginTop: 4 },
  bubbleTimeUser: { color: 'rgba(255,255,255,0.6)', textAlign: 'right' },
  typing: { color: C.slate400, fontSize: 16, letterSpacing: 2 },
  disclaimer: { color: C.slate700, fontSize: 11, textAlign: 'center', paddingVertical: 4 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
  },
  messageInput: {
    flex: 1,
    backgroundColor: C.card,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: C.white,
    fontSize: 15,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: C.border,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: C.indigo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { opacity: 0.4 },
});
