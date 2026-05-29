'use client';

import { useState } from 'react';
import { MessageSquarePlus, X, Send, CheckCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

type FeedbackType = 'bug' | 'feature' | 'general';

const TYPES: { value: FeedbackType; label: string }[] = [
  { value: 'bug', label: 'Bug' },
  { value: 'feature', label: 'Feature request' },
  { value: 'general', label: 'General' },
];

export default function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<FeedbackType>('general');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim()) return;
    setSending(true);

    // POST to core-api feedback endpoint (or fallback: mailto)
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, message }),
      });
      if (!res.ok) throw new Error('failed');
    } catch {
      // Fallback: open mailto with feedback pre-filled
      window.open(
        `mailto:feedback@wealthos.in?subject=WealthOS+Feedback+(${type})&body=${encodeURIComponent(message)}`,
        '_blank'
      );
    }

    setSent(true);
    setSending(false);
    setTimeout(() => {
      setOpen(false);
      setSent(false);
      setMessage('');
      setType('general');
    }, 2000);
  }

  return (
    <>
      {/* Floating trigger button */}
      <button
        onClick={() => setOpen(true)}
        aria-label="Send feedback"
        className={cn(
          'fixed bottom-24 right-4 lg:bottom-6 lg:right-6 z-40',
          'flex items-center gap-2 px-3 py-2.5 rounded-full shadow-lg',
          'bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium',
          'transition-all duration-200',
          open && 'opacity-0 pointer-events-none'
        )}
      >
        <MessageSquarePlus className="w-4 h-4" />
        <span className="hidden sm:inline">Feedback</span>
      </button>

      {/* Modal */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />

          <div className="relative w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-white font-semibold">Send Feedback</h2>
              <button
                onClick={() => setOpen(false)}
                className="text-slate-500 hover:text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sent ? (
              <div className="flex flex-col items-center gap-3 py-6">
                <CheckCircle className="w-10 h-10 text-emerald-400" />
                <p className="text-white font-medium">Thanks for the feedback!</p>
                <p className="text-slate-400 text-sm text-center">We read every message and use it to improve WealthOS.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Type selector */}
                <div className="flex gap-2">
                  {TYPES.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => setType(t.value)}
                      className={cn(
                        'flex-1 py-1.5 rounded-lg text-xs font-medium border transition-colors',
                        type === t.value
                          ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                          : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Message */}
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={
                    type === 'bug'
                      ? 'Describe what happened and how to reproduce it…'
                      : type === 'feature'
                      ? 'What would you like to see in WealthOS?'
                      : 'Share your thoughts…'
                  }
                  rows={4}
                  maxLength={1000}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 resize-none focus:outline-none focus:border-indigo-500"
                />
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 text-xs">{message.length}/1000</span>
                  <button
                    type="submit"
                    disabled={!message.trim() || sending}
                    className={cn(
                      'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                      message.trim() && !sending
                        ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                        : 'bg-slate-700 text-slate-500 cursor-not-allowed'
                    )}
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sending ? 'Sending…' : 'Send'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
