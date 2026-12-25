import React, { useState } from 'react';
import { Bell, CheckCheck, LogOut, Moon, Sun } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  lookupUserByPhone,
  markAllNotificationsRead,
  markNotificationRead,
  saveUserOnboarding,
  updateUserPreferences,
} from '../services/firestoreService';
import { formatChatTime, isValidPhoneNumber } from '../utils/helpers';
import type { AppNotification, ExtractionMode, ThemeMode, UserPrivate } from '../types/chatmate';

export function NotificationsView({
  ownerUid,
  notifications,
  onOpenConversation,
}: {
  ownerUid: string;
  notifications: AppNotification[];
  onOpenConversation: (convId: string) => void;
}) {
  const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);

  return (
    <div className="flex-1 h-full overflow-y-auto bg-slate-50 dark:bg-[#0B141A] p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 max-w-3xl mx-auto">
        <div>
          <h1 className="text-xl font-bold font-display text-slate-900 dark:text-white">Notifications & Reminders</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Task deadlines, new messages, AI agent replies, and human review requests.
          </p>
        </div>
        {unreadIds.length > 0 && (
          <button
            onClick={() => markAllNotificationsRead(ownerUid, unreadIds)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-900/20 rounded-lg"
          >
            <CheckCheck className="w-4 h-4" />
            Mark all read
          </button>
        )}
      </div>

      <div className="max-w-3xl mx-auto bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
        {notifications.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Bell className="w-7 h-7 mx-auto text-slate-400" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">No notifications yet</p>
            <p className="text-xs text-slate-500">You will be notified here when messages, tasks, or AI alerts arrive.</p>
          </div>
        ) : (
          notifications.map((n) => (
            <button
              key={n.id}
              onClick={async () => {
                if (!n.read) await markNotificationRead(ownerUid, n.id);
                if (n.conversationId) onOpenConversation(n.conversationId);
              }}
              className={`w-full text-left px-5 py-4 flex items-start justify-between gap-4 hover:bg-slate-50 dark:hover:bg-[#202C33]/60 transition-colors ${
                n.read ? 'opacity-70' : 'bg-teal-50/40 dark:bg-teal-900/10'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{n.title}</p>
                <p className="text-xs text-slate-600 dark:text-slate-300">{n.body}</p>
                <p className="text-[11px] text-slate-400 capitalize">{n.type.replace(/_/g, ' ')}</p>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                {formatChatTime(n.createdAt)}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

export function SettingsView({
  me,
  theme,
  onToggleTheme,
  onProfileUpdated,
  onNotify,
}: {
  me: UserPrivate;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onProfileUpdated: (next: UserPrivate) => void;
  onNotify: (msg: string, tone?: 'info' | 'error' | 'success') => void;
}) {
  const [displayName, setDisplayName] = useState(me.displayName);
  const [phoneNumber, setPhoneNumber] = useState(me.phoneNumber);
  const [username, setUsername] = useState(me.username || '');
  const [about, setAbout] = useState(me.about || '');
  const [timezone, setTimezone] = useState(me.timezone || 'Asia/Kolkata');
  const [extractionMode, setExtractionMode] = useState<ExtractionMode>(me.extractionMode || 'hybrid');
  const [saving, setSaving] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidPhoneNumber(phoneNumber)) {
      onNotify('Enter a valid phone number (7-15 digits).', 'error');
      return;
    }
    setSaving(true);
    try {
      const existing = await lookupUserByPhone(phoneNumber);
      if (existing && existing.uid !== me.uid) {
        onNotify('That phone number is already used by another account.', 'error');
        setSaving(false);
        return;
      }
      const next = await saveUserOnboarding({
        uid: me.uid,
        email: me.email,
        displayName,
        phoneNumber,
        username,
        about,
        photoUrl: me.photoUrl || '',
        timezone,
        extractionMode,
        theme,
        existingCreatedAt: me.createdAt || true,
        previousPhoneKey: me.phoneKey,
      });
      onProfileUpdated(next);
      onNotify('Profile settings saved', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex-1 h-full overflow-y-auto bg-slate-50 dark:bg-[#0B141A] p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-bold font-display text-slate-900 dark:text-white">Profile & Settings</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Update your discoverable phone number, status message, extraction defaults, and appearance.
          </p>
        </div>

        <form onSubmit={handleSave} className="bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Display name</label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Phone number</label>
              <input
                type="tel"
                required
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Timezone</label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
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
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Status message</label>
            <input
              type="text"
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Default task extraction mode</label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#202C33] rounded-lg">
              {(['hybrid', 'suggestion', 'automatic'] as ExtractionMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setExtractionMode(m)}
                  className={`py-2 text-xs font-medium capitalize rounded-md ${
                    extractionMode === m
                      ? 'bg-white dark:bg-[#111B21] text-teal-700 dark:text-teal-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
            <span className="text-xs text-slate-500">Signed in as {me.email}</span>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg"
            >
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>

        <div className="bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <button
            onClick={() => {
              onToggleTheme();
              updateUserPreferences(me.uid, { theme: theme === 'dark' ? 'light' : 'dark' });
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#202C33] rounded-lg"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            Switch to {theme === 'dark' ? 'light' : 'dark'} mode
          </button>

          <button
            onClick={() => signOut(auth)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-lg"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
