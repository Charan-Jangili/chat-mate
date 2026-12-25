import React, { useState } from 'react';
import { ArrowRight, Send, Sparkles } from 'lucide-react';
import { askAssistant } from '../services/aiService';
import type {
  AssistantCitation,
  CalendarEvent,
  Message,
  TaskItem,
  UserPrivate,
} from '../types/chatmate';

interface Turn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citations?: AssistantCitation[];
}

const SUGGESTED_PROMPTS = [
  'What tasks were assigned to me?',
  'Which tasks are overdue right now?',
  'Summarize upcoming meetings and events.',
  'What did the group agree to submit?',
];

export function AssistantView({
  me,
  messages,
  tasks,
  events,
  onOpenConversation,
}: {
  me: UserPrivate;
  messages: Message[];
  tasks: TaskItem[];
  events: CalendarEvent[];
  onOpenConversation: (convId: string) => void;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleAsk(question: string) {
    const q = question.trim();
    if (!q || loading) return;
    setError('');
    setTurns((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', text: q }]);
    setInput('');
    setLoading(true);
    try {
      const res = await askAssistant({
        question: q,
        currentUserName: me.displayName,
        timezone: me.timezone || 'Asia/Kolkata',
        messages: messages.slice(0, 60).map((m) => ({
          id: m.id,
          conversationId: m.conversationId,
          senderName: m.senderName,
          text: m.text,
          createdAt: m.createdAt?.toDate?.()?.toISOString?.() || '',
        })),
        tasks: tasks.slice(0, 60).map((t) => ({
          id: t.id,
          conversationId: t.conversationId,
          title: t.title,
          assignedToName: t.assignedToName,
          deadlineIso: t.deadlineIso,
          deadlinePhrase: t.deadlinePhrase,
          status: t.status,
          priority: t.priority,
        })),
        events: events.slice(0, 40).map((e) => ({
          id: e.id,
          conversationId: e.conversationId,
          title: e.title,
          eventDateIso: e.eventDateIso,
          startTime: e.startTime,
          location: e.location,
          category: e.category,
        })),
      });
      setTurns((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'assistant', text: res.answer, citations: res.citations },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex-1 h-full flex flex-col bg-slate-50 dark:bg-[#0B141A]">
      <header className="px-6 py-4 bg-white dark:bg-[#111B21] border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-lg font-bold font-display text-slate-900 dark:text-white">
          AI Workspace Assistant
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Answers strictly from your authorized messages ({messages.length}), tasks ({tasks.length}), and events ({events.length}).
        </p>
      </header>

      <div className="flex-1 overflow-y-auto p-6 space-y-4 max-w-3xl w-full mx-auto">
        {turns.length === 0 ? (
          <div className="py-12 space-y-6 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-teal-700/10 text-teal-700 dark:text-teal-300 flex items-center justify-center">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold font-display">Ask anything about your chats</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Every answer cites the real message, task, or event it came from.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl mx-auto text-left">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => handleAsk(prompt)}
                  className="p-3 rounded-xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 hover:border-teal-600/40 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          turns.map((turn) => (
            <div
              key={turn.id}
              className={`flex flex-col ${turn.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed border ${
                  turn.role === 'user'
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white dark:bg-[#111B21] text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-800'
                }`}
              >
                <p className="whitespace-pre-wrap">{turn.text}</p>
                {turn.citations && turn.citations.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700 space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Sources</p>
                    {turn.citations.map((c, idx) => (
                      <button
                        key={idx}
                        onClick={() => onOpenConversation(c.conversationId)}
                        className="w-full flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-[#202C33] hover:bg-teal-50 dark:hover:bg-teal-900/20 text-left text-xs transition-colors"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-teal-700 dark:text-teal-300 capitalize">{c.type}: </span>
                          <span className="font-medium">{c.label}</span>
                          <p className="text-[11px] text-slate-500 truncate">{c.snippet}</p>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className="text-xs text-slate-500 italic">Searching authorized conversations, tasks, and events...</div>
        )}
        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk(input);
        }}
        className="px-6 py-4 bg-white dark:bg-[#111B21] border-t border-slate-200 dark:border-slate-800"
      >
        <div className="max-w-3xl mx-auto flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about deadlines, overdue tasks, meetings, or decisions..."
            className="flex-1 px-4 py-2.5 text-sm bg-slate-100 dark:bg-[#202C33] rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/30"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="p-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
