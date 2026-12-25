import React, { useState } from 'react';
import { Phone, User as UserIcon, Check } from 'lucide-react';
import { isValidPhoneNumber, normalizePhoneKey } from '../utils/helpers';
import { lookupUserByPhone, saveUserOnboarding } from '../services/firestoreService';
import type { ExtractionMode, ThemeMode, UserPrivate } from '../types/chatmate';
import { BrandLogo } from './SharedUI';

export function OnboardingScreen({
  firebaseUser,
  theme,
  onComplete,
}: {
  firebaseUser: { uid: string; email: string; displayName: string; photoURL: string };
  theme: ThemeMode;
  onComplete: (profile: UserPrivate) => void;
}) {
  const [displayName, setDisplayName] = useState(firebaseUser.displayName || '');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [username, setUsername] = useState(
    (firebaseUser.email.split('@')[0] || '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 24)
  );
  const [about, setAbout] = useState('Available on ChatMate AI');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [extractionMode, setExtractionMode] = useState<ExtractionMode>('hybrid');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!displayName.trim()) {
      setError('Please enter your display name.');
      return;
    }
    if (!isValidPhoneNumber(phoneNumber)) {
      setError('Enter a valid phone number (7 to 15 digits, e.g. +91 98765 43210).');
      return;
    }

    setSaving(true);
    try {
      const existing = await lookupUserByPhone(phoneNumber);
      if (existing && existing.uid !== firebaseUser.uid) {
        setError('This phone number is already linked to another ChatMate AI account.');
        setSaving(false);
        return;
      }

      const profile = await saveUserOnboarding({
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        displayName,
        phoneNumber,
        username,
        about,
        photoUrl: firebaseUser.photoURL || '',
        timezone,
        extractionMode,
        theme,
      });
      onComplete(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B141A] p-6">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 space-y-6"
      >
        <div className="flex items-center gap-3">
          <BrandLogo className="w-9 h-9" />
          <div>
            <h1 className="text-xl font-bold font-display text-slate-900 dark:text-white">Finish your profile</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Link your phone number so friends can add and message you.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Display name
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={80}
                required
                placeholder="Charan Kumar"
                className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Phone number (with country code)
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                maxLength={24}
                required
                placeholder="+91 98765 43210"
                className="w-full pl-9 pr-3 py-2.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Lookup key: <span className="font-mono tabular-nums">{normalizePhoneKey(phoneNumber) || '—'}</span> · Only exact-number matches are discoverable.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={40}
                placeholder="charan.dev"
                className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Timezone
              </label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              >
                <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                <option value="UTC">UTC</option>
                <option value="America/New_York">America/New_York (ET)</option>
                <option value="America/Los_Angeles">America/Los_Angeles (PT)</option>
                <option value="Europe/London">Europe/London (GMT)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Status message
            </label>
            <input
              type="text"
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              maxLength={200}
              className="w-full px-3 py-2.5 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/40"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Default task extraction mode
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#202C33] rounded-lg">
              {(['hybrid', 'suggestion', 'automatic'] as ExtractionMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setExtractionMode(mode)}
                  className={`py-2 px-2 text-xs font-medium rounded-md capitalize transition-colors ${
                    extractionMode === mode
                      ? 'bg-white dark:bg-[#111B21] text-teal-700 dark:text-teal-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <p className="text-sm text-rose-600 dark:text-rose-400" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors"
        >
          <Check className="w-4 h-4" />
          {saving ? 'Saving profile...' : 'Start messaging'}
        </button>
      </form>
    </div>
  );
}
