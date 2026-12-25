import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, CalendarCheck, CheckSquare, MessageSquare, Bot, Sun, Moon } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { BrandLogo } from './SharedUI';
import type { ThemeMode } from '../types/chatmate';

const HERO_IMG = '/src/assets/images/auth_hero_workspace_1798190545506.jpg';

export function AuthScreen({ theme, onToggleTheme }: { theme: ThemeMode; onToggleTheme: () => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleGoogleSignIn() {
    setError('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed. Please try again.';
      setError(msg.replace('Firebase: ', ''));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#0B141A] text-slate-900 dark:text-slate-100">
      <header className="flex items-center justify-between gap-8 px-6 md:px-10 py-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <BrandLogo className="w-7 h-7" />
          <span className="text-lg font-bold tracking-tight font-display">ChatMate AI</span>
        </div>
        <button
          onClick={onToggleTheme}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          {theme === 'dark' ? 'Light mode' : 'Dark mode'}
        </button>
      </header>

      <main className="flex-1 grid lg:grid-cols-12 items-stretch">
        <section className="lg:col-span-6 flex flex-col justify-center px-6 sm:px-12 lg:px-16 py-12 max-w-2xl mx-auto w-full">
          <h1
            className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.12] font-display text-slate-900 dark:text-white"
            style={{ textWrap: 'balance' }}
          >
            Messaging that remembers every task, date, and reply
          </h1>
          <p className="mt-4 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
            Sign in, claim your phone number, add friends directly by number, and collaborate across real-time chats with personal auto-reply agents, smart task boards, and event calendars.
          </p>

          <div className="mt-8 space-y-3">
            <button
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            {error && (
              <p className="text-sm text-rose-600 dark:text-rose-400" role="alert">
                {error}
              </p>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400">
              After signing in, you will link your mobile number so friends can find and message you.
            </p>
          </div>

          <div className="mt-12 pt-8 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="flex items-start gap-3">
              <MessageSquare className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold font-display">Phone-Number Discovery</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Exact-match friend lookup keeps directories private while enabling instant private and group chats.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Bot className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold font-display">Personal AI Agents</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Configure per-chat context, facts, restricted topics, schedules, and instant manual takeover.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CheckSquare className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold font-display">Smart Task Extraction</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Turn messages into assigned tasks with deadlines, Kanban boards, and completion tracking.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CalendarCheck className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold font-display">Event Calendar & Reminders</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Detect meetings, reviews, and exams in natural language with day, week, month views and ICS export.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="hidden lg:block lg:col-span-6 relative overflow-hidden bg-slate-100 dark:bg-slate-900">
          <img
            src={HERO_IMG}
            alt="Minimal modern workspace representing calm real-time messaging"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent flex flex-col justify-end p-12 text-white">
            <p className="text-xs font-medium tracking-wide text-teal-200">ChatMate AI Workspace</p>
            <p className="mt-2 text-2xl font-semibold font-display max-w-md leading-snug">
              Keep conversations, group tasks, and schedules synchronized across every device.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
