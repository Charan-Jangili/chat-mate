import React, { useState } from 'react';
import { X, Search, UserPlus, Users, Phone } from 'lucide-react';
import { Avatar } from './SharedUI';
import { formatPhoneDisplay, isValidPhoneNumber } from '../utils/helpers';
import {
  addContact,
  createGroupConversation,
  lookupUserByPhone,
  startDirectConversation,
} from '../services/firestoreService';
import type { Contact, PhoneDirectoryEntry, UserPrivate } from '../types/chatmate';

export function AddFriendModal({
  me,
  onClose,
  onStartedChat,
  onNotify,
}: {
  me: UserPrivate;
  onClose: () => void;
  onStartedChat: (convId: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error' | 'success') => void;
}) {
  const [phone, setPhone] = useState('');
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<PhoneDirectoryEntry | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setResult(null);
    setNotFound(false);

    if (!isValidPhoneNumber(phone)) {
      setError('Enter a valid phone number (7–15 digits including country code).');
      return;
    }

    setSearching(true);
    try {
      const found = await lookupUserByPhone(phone);
      if (!found) {
        setNotFound(true);
      } else if (found.uid === me.uid) {
        setError('That phone number belongs to your own account.');
      } else {
        setResult(found);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lookup failed.');
    } finally {
      setSearching(false);
    }
  }

  async function handleAddAndChat() {
    if (!result) return;
    setAdding(true);
    setError('');
    try {
      const formatted = formatPhoneDisplay(result.phoneKey);
      await addContact(me.uid, {
        contactUid: result.uid,
        displayName: result.displayName,
        username: result.username,
        phoneNumber: formatted,
        photoUrl: result.photoUrl,
        about: result.about,
      });
      const convId = await startDirectConversation(me, {
        uid: result.uid,
        displayName: result.displayName,
        phoneNumber: formatted,
        photoUrl: result.photoUrl,
      });
      onNotify(`Added ${result.displayName} and opened chat`, 'success');
      onStartedChat(convId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start chat.');
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <UserPlus className="w-5 h-5 text-teal-700 dark:text-teal-400" />
            <h2 className="text-base font-semibold font-display">Add friend by number</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleLookup} className="space-y-3">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            Friend’s phone number (exact match with country code)
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full pl-9 pr-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
            >
              <Search className="w-4 h-4" />
              {searching ? 'Finding' : 'Find'}
            </button>
          </div>
        </form>

        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        {notFound && (
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <p className="font-medium text-slate-800 dark:text-slate-100">No account found for that number.</p>
            <p>
              Ask your friend to sign into ChatMate AI and register with the exact same phone number (including country code).
            </p>
          </div>
        )}

        {result && (
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Avatar name={result.displayName} src={result.photoUrl} size="md" />
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{result.displayName}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                  {formatPhoneDisplay(result.phoneKey)}
                </p>
              </div>
            </div>
            <button
              onClick={handleAddAndChat}
              disabled={adding}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
            >
              {adding ? 'Adding...' : 'Message'}
            </button>
          </div>
        )}

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          Your own discoverable number:{' '}
          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{me.phoneNumber}</span>
        </div>
      </div>
    </div>
  );
}

export function NewGroupModal({
  me,
  contacts,
  onClose,
  onCreated,
  onNotify,
}: {
  me: UserPrivate;
  contacts: Contact[];
  onClose: () => void;
  onCreated: (convId: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error' | 'success') => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  function toggle(uid: string) {
    setSelected((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!title.trim()) {
      setError('Enter a group name.');
      return;
    }
    const members = contacts.filter((c) => selected.includes(c.contactUid));
    setCreating(true);
    try {
      const convId = await createGroupConversation({ me, title, description, members });
      onNotify(`Created group "${title.trim()}"`, 'success');
      onCreated(convId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create group.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <form
        onSubmit={handleCreate}
        className="w-full max-w-md bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-teal-700 dark:text-teal-400" />
            <h2 className="text-base font-semibold font-display">Create new group</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={100}
            required
            placeholder="Group name (e.g. Capstone Project Team)"
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/40"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={500}
            rows={2}
            placeholder="Group description (optional)"
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/40 resize-none"
          />
        </div>

        <div>
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
            Add members ({selected.length} selected)
          </p>
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg">
            {contacts.filter((c) => !c.blocked).length === 0 ? (
              <p className="p-4 text-xs text-slate-500 text-center">
                No contacts yet. You can still create the group and add friends later.
              </p>
            ) : (
              contacts
                .filter((c) => !c.blocked)
                .map((c) => {
                  const checked = selected.includes(c.contactUid);
                  return (
                    <button
                      type="button"
                      key={c.contactUid}
                      onClick={() => toggle(c.contactUid)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 text-left transition-colors ${
                        checked
                          ? 'bg-teal-50 dark:bg-teal-900/25'
                          : 'hover:bg-slate-50 dark:hover:bg-[#202C33]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={c.displayName} src={c.photoUrl} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{c.displayName}</p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums truncate">{c.phoneNumber}</p>
                        </div>
                      </div>
                      <input type="checkbox" checked={checked} readOnly className="accent-teal-700 w-4 h-4" />
                    </button>
                  );
                })
            )}
          </div>
        </div>

        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={creating}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg"
          >
            {creating ? 'Creating...' : 'Create group'}
          </button>
        </div>
      </form>
    </div>
  );
}
