import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  Users,
  Pin,
  Archive,
  MessageSquare,
  Ban,
  Trash2,
  FolderOpen,
} from 'lucide-react';
import { Avatar } from './SharedUI';
import { formatChatTime } from '../utils/helpers';
import type { Contact, ConversationRef } from '../types/chatmate';

export function ChatListPanel({
  refs,
  contacts,
  selectedConvId,
  onSelectConv,
  onOpenAddFriend,
  onOpenNewGroup,
  onTogglePin,
  onToggleArchive,
  onStartChatWithContact,
  onToggleBlockContact,
  onDeleteContact,
  onSeedDemo,
  seedingDemo,
  demoSeeded,
}: {
  refs: ConversationRef[];
  contacts: Contact[];
  selectedConvId: string | null;
  onSelectConv: (convId: string) => void;
  onOpenAddFriend: () => void;
  onOpenNewGroup: () => void;
  onTogglePin: (ref: ConversationRef) => void;
  onToggleArchive: (ref: ConversationRef) => void;
  onStartChatWithContact: (contact: Contact) => void;
  onToggleBlockContact: (contact: Contact) => void;
  onDeleteContact: (contact: Contact) => void;
  onSeedDemo: () => void;
  seedingDemo: boolean;
  demoSeeded: boolean;
}) {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'all' | 'unread' | 'groups' | 'archived' | 'contacts'>('all');

  const filteredRefs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return refs
      .filter((r) => {
        if (tab === 'archived') return r.archived;
        if (r.archived) return false;
        if (tab === 'unread') return r.unreadCount > 0;
        if (tab === 'groups') return r.type === 'group';
        return true;
      })
      .filter((r) => {
        if (!q) return true;
        return (
          r.title.toLowerCase().includes(q) ||
          (r.lastMessageText || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        const ta = a.updatedAt?.toDate?.()?.getTime?.() || 0;
        const tb = b.updatedAt?.toDate?.()?.getTime?.() || 0;
        return tb - ta;
      });
  }, [refs, search, tab]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (!q) return true;
      return (
        c.displayName.toLowerCase().includes(q) ||
        c.phoneNumber.toLowerCase().includes(q) ||
        (c.username || '').toLowerCase().includes(q)
      );
    });
  }, [contacts, search]);

  const archivedCount = refs.filter((r) => r.archived).length;

  return (
    <aside className="w-full md:w-[320px] lg:w-[340px] shrink-0 flex flex-col bg-white dark:bg-[#111B21] border-r border-slate-200 dark:border-slate-800 h-full">
      <div className="px-4 pt-4 pb-3 space-y-3 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold font-display tracking-tight text-slate-900 dark:text-white">
            Chats
          </h2>
          <div className="flex items-center gap-1">
            <button
              onClick={onOpenAddFriend}
              title="Add friend by phone number"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-900/30 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              Add
            </button>
            <button
              onClick={onOpenNewGroup}
              title="Create new group"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Users className="w-4 h-4" />
              Group
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tab === 'contacts' ? 'Search contacts or numbers' : 'Search chats or messages'}
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-100 dark:bg-[#202C33] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/30"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#202C33] rounded-lg overflow-x-auto">
          {([
            ['all', 'All'],
            ['unread', 'Unread'],
            ['groups', 'Groups'],
            ['contacts', 'Contacts'],
            ['archived', archivedCount > 0 ? `Arch (${archivedCount})` : 'Arch'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === key
                  ? 'bg-white dark:bg-[#111B21] text-teal-700 dark:text-teal-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
        {tab === 'contacts' ? (
          filteredContacts.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">No contacts yet</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add friends by their registered phone number to start real-time messaging.
              </p>
              <button
                onClick={onOpenAddFriend}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add by phone number
              </button>
            </div>
          ) : (
            filteredContacts.map((c) => (
              <div
                key={c.contactUid}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-[#202C33]/60 transition-colors"
              >
                <button
                  onClick={() => onStartChatWithContact(c)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left"
                >
                  <Avatar name={c.displayName} src={c.photoUrl} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {c.displayName}
                      {c.blocked && (
                        <span className="ml-1.5 text-xs font-normal text-rose-600 dark:text-rose-400">
                          · Blocked
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                      {c.phoneNumber}
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => onStartChatWithContact(c)}
                    title="Start chat"
                    className="p-1.5 text-slate-500 hover:text-teal-700 dark:hover:text-teal-400 rounded-md"
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onToggleBlockContact(c)}
                    title={c.blocked ? 'Unblock user' : 'Block user'}
                    className={`p-1.5 rounded-md ${
                      c.blocked ? 'text-rose-600' : 'text-slate-400 hover:text-amber-600'
                    }`}
                  >
                    <Ban className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onDeleteContact(c)}
                    title="Remove contact"
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )
        ) : filteredRefs.length === 0 ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-10 h-10 mx-auto rounded-full bg-slate-100 dark:bg-[#202C33] flex items-center justify-center text-slate-400">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {tab === 'archived'
                  ? 'No archived chats'
                  : tab === 'unread'
                  ? 'All caught up'
                  : 'No conversations yet'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add a friend using their phone number, create a group, or load a sample workspace to explore AI agents and smart tasks.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <button
                onClick={onOpenAddFriend}
                className="w-full py-2 px-3 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
              >
                Add friend by number
              </button>
              {!demoSeeded && tab === 'all' && (
                <button
                  onClick={onSeedDemo}
                  disabled={seedingDemo}
                  className="w-full py-2 px-3 text-xs font-medium text-teal-700 dark:text-teal-300 border border-teal-700/30 dark:border-teal-500/40 hover:bg-teal-50 dark:hover:bg-teal-900/20 disabled:opacity-60 rounded-lg transition-colors"
                >
                  {seedingDemo ? 'Loading sample workspace...' : 'Load sample workspace'}
                </button>
              )}
            </div>
          </div>
        ) : (
          filteredRefs.map((r) => {
            const active = selectedConvId === r.conversationId;
            return (
              <div
                key={r.conversationId}
                className={`group flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors ${
                  active
                    ? 'bg-teal-50 dark:bg-[#202C33]'
                    : 'hover:bg-slate-50 dark:hover:bg-[#202C33]/50'
                }`}
                onClick={() => onSelectConv(r.conversationId)}
              >
                <Avatar name={r.title} src={r.photoUrl} size="md" isGroup={r.type === 'group'} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {r.title}
                    </p>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                      {formatChatTime(r.lastMessageAt || r.updatedAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {r.lastMessageText || 'No messages yet'}
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {r.pinned && <Pin className="w-3 h-3 text-teal-600 dark:text-teal-400" />}
                      {r.unreadCount > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center rounded-full bg-teal-700 text-white text-[10px] font-mono font-semibold tabular-nums">
                          {r.unreadCount}
                        </span>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePin(r);
                        }}
                        title={r.pinned ? 'Unpin chat' : 'Pin chat'}
                        className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 transition-opacity"
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleArchive(r);
                        }}
                        title={r.archived ? 'Unarchive' : 'Archive'}
                        className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-opacity"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {!demoSeeded && refs.length > 0 && (
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B141A]/40">
          <button
            onClick={onSeedDemo}
            disabled={seedingDemo}
            className="w-full py-1.5 text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline disabled:opacity-60"
          >
            {seedingDemo ? 'Loading sample workspace...' : 'Load sample AI & group chats'}
          </button>
        </div>
      )}
    </aside>
  );
}
