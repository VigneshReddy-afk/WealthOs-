'use client';

import { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Send, Plus, Bot, User, ChevronLeft } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { Skeleton } from '@/components/ui/skeleton';
import type { ApiResponse, ChatSession, ChatSessionDetail, ChatMessage } from '@/types/api';

const SUGGESTED_PROMPTS = [
  'What should I do with ₹50,000?',
  'How to reach ₹1 crore faster?',
  'Should I prepay my home loan?',
  'Best SIP funds for me right now?',
  'How much insurance do I need?',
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

function MessageBubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === 'user';
  return (
    <div className={`flex items-end gap-2 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
      <div
        className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${
          isUser ? 'bg-indigo-600' : 'bg-slate-700'
        }`}
      >
        {isUser ? <User className="w-3.5 h-3.5 text-white" /> : <Bot className="w-3.5 h-3.5 text-indigo-300" />}
      </div>
      <div
        className={`max-w-[78%] rounded-2xl px-4 py-3 text-sm ${
          isUser
            ? 'bg-indigo-600 text-white rounded-br-sm'
            : 'bg-slate-800 text-slate-200 rounded-bl-sm'
        }`}
      >
        <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
        <p className={`text-xs mt-1.5 ${isUser ? 'text-indigo-300' : 'text-slate-500'}`}>
          {new Date(msg.created_at).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </p>
      </div>
    </div>
  );
}

function ChatWindow({
  sessionId,
  onBack,
}: {
  sessionId: string;
  onBack: () => void;
}) {
  const qc = useQueryClient();
  const [input, setInput] = useState('');
  const [optimisticMessages, setOptimisticMessages] = useState<ChatMessage[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const user = useAuthStore((s) => s.user);

  const { data: session, isLoading } = useSessionDetail(sessionId);

  const allMessages = [
    ...(session?.messages ?? []),
    ...optimisticMessages,
  ];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [allMessages.length]);

  const sendMutation = useMutation({
    mutationFn: async (message: string) => {
      const { data } = await api.post<ApiResponse<ChatMessage>>(
        `/chat/sessions/${sessionId}/messages`,
        { message }
      );
      return data.data!;
    },
    onSuccess: (reply) => {
      setOptimisticMessages((prev) =>
        prev.slice(0, -1).concat(reply)
      );
      void qc.invalidateQueries({ queryKey: ['chat', 'session', sessionId] });
    },
  });

  const handleSend = () => {
    const text = input.trim();
    if (!text || sendMutation.isPending) return;
    setInput('');

    const optimistic: ChatMessage = {
      id: `opt-${Date.now()}`,
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };
    setOptimisticMessages((prev) => [...prev, optimistic]);

    sendMutation.mutate(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const isFree = user?.subscription_tier === 'free';

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] lg:h-screen">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-4 border-b border-slate-800 bg-[#080e1e]">
        <button onClick={onBack} className="text-slate-400 hover:text-white transition-colors lg:hidden">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="w-8 h-8 rounded-full bg-indigo-900 flex items-center justify-center">
          <Bot className="w-4 h-4 text-indigo-300" />
        </div>
        <div>
          <p className="text-white text-sm font-medium">WealthOS AI</p>
          <p className="text-slate-500 text-xs">Personalized advisor</p>
        </div>
        {isFree && (
          <span className="ml-auto text-xs text-amber-400 bg-amber-900/20 border border-amber-800/40 px-2 py-0.5 rounded-full">
            Free tier
          </span>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {isLoading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <Skeleton key={i} className="h-16 rounded-2xl" />
            ))}
          </div>
        ) : allMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-4">
            <div className="w-16 h-16 rounded-full bg-indigo-900/40 flex items-center justify-center">
              <Bot className="w-8 h-8 text-indigo-300" />
            </div>
            <div className="text-center">
              <p className="text-white font-medium mb-1">Ask me anything</p>
              <p className="text-slate-400 text-sm">
                I have full context of your financial profile.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 justify-center max-w-sm">
              {SUGGESTED_PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => { setInput(p); textareaRef.current?.focus(); }}
                  className="text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 px-3 py-1.5 rounded-full transition-colors"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {allMessages.map((msg) => (
              <MessageBubble key={msg.id} msg={msg} />
            ))}
            {sendMutation.isPending && (
              <div className="flex items-end gap-2">
                <div className="w-7 h-7 rounded-full bg-slate-700 flex items-center justify-center">
                  <Bot className="w-3.5 h-3.5 text-indigo-300" />
                </div>
                <div className="bg-slate-800 rounded-2xl rounded-bl-sm px-4 py-3">
                  <div className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className="w-1.5 h-1.5 bg-slate-500 rounded-full animate-bounce"
                        style={{ animationDelay: `${i * 150}ms` }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </>
        )}
      </div>

      {/* Disclaimer */}
      <p className="text-center text-slate-600 text-xs px-4 py-1">
        Powered by AI · Not financial advice · Investments subject to market risk
      </p>

      {/* Input */}
      <div className="px-4 py-3 border-t border-slate-800 bg-[#080e1e]">
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder="Ask your advisor..."
            className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm placeholder-slate-500 focus:outline-none focus:border-indigo-500 resize-none max-h-32"
            style={{ height: 'auto' }}
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || sendMutation.isPending}
            className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center disabled:opacity-40 hover:bg-indigo-500 transition-colors flex-shrink-0"
          >
            <Send className="w-4 h-4 text-white" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AiAdvisorPage() {
  const qc = useQueryClient();
  const [activeSession, setActiveSession] = useState<string | null>(null);

  const { data: sessions = [], isLoading: sessionsLoading } = useSessions();

  const createSession = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<ApiResponse<ChatSession>>('/chat/sessions', {});
      return data.data!;
    },
    onSuccess: (session) => {
      void qc.invalidateQueries({ queryKey: ['chat', 'sessions'] });
      setActiveSession(session.id);
    },
  });

  useEffect(() => {
    if (sessions.length > 0 && activeSession === null) {
      setActiveSession(sessions[0].id);
    }
  }, [sessions, activeSession]);

  if (activeSession !== null) {
    return (
      <div className="h-full">
        <ChatWindow sessionId={activeSession} onBack={() => setActiveSession(null)} />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">AI Advisor</h1>
        <button
          onClick={() => createSession.mutate()}
          disabled={createSession.isPending}
          className="flex items-center gap-1.5 text-indigo-400 text-sm hover:text-indigo-300 transition-colors disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          New Chat
        </button>
      </div>

      {sessionsLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
        </div>
      ) : sessions.length === 0 ? (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-10 text-center">
          <div className="w-16 h-16 rounded-full bg-indigo-900/30 flex items-center justify-center mx-auto mb-4">
            <Bot className="w-8 h-8 text-indigo-300" />
          </div>
          <p className="text-white font-semibold mb-2">Your AI Wealth Advisor</p>
          <p className="text-slate-400 text-sm mb-5">
            Get personalized financial advice based on your actual portfolio, goals, and income.
          </p>
          <div className="flex flex-wrap gap-2 justify-center mb-5">
            {SUGGESTED_PROMPTS.slice(0, 3).map((p) => (
              <span key={p} className="text-xs bg-slate-800 border border-slate-700 text-slate-400 px-3 py-1.5 rounded-full">
                {p}
              </span>
            ))}
          </div>
          <button
            onClick={() => createSession.mutate()}
            disabled={createSession.isPending}
            className="bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-colors disabled:opacity-50"
          >
            {createSession.isPending ? 'Starting...' : 'Start a Conversation'}
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {sessions.map((s) => (
            <button
              key={s.id}
              onClick={() => setActiveSession(s.id)}
              className="w-full rounded-xl bg-slate-900 border border-slate-800 px-4 py-4 text-left hover:border-indigo-700 transition-colors"
            >
              <p className="text-white text-sm font-medium">
                {s.title ?? 'Untitled conversation'}
              </p>
              <div className="flex items-center gap-3 mt-1 text-xs text-slate-500">
                <span>{s.message_count} messages</span>
                <span>
                  {new Date(s.created_at).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                  })}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
