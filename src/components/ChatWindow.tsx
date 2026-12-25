import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Calendar,
  Check,
  CheckCheck,
  CheckSquare,
  Edit2,
  Forward,
  Info,
  MapPin,
  Mic,
  Paperclip,
  Pin,
  Reply,
  Search,
  Send,
  Smile,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Avatar } from './SharedUI';
import { formatMessageTime, safeUrl } from '../utils/helpers';
import type {
  AgentConfig,
  Conversation,
  ConversationMember,
  ConversationRef,
  Message,
  MessageType,
  RightPanelTab,
  UserPrivate,
} from '../types/chatmate';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '🙏', '🔥', '✅', '🎉', '👀'];

export function ChatWindow({
  me,
  conversation,
  members,
  messages,
  activeAgent,
  allRefs,
  showBackOnMobile,
  onBack,
  onOpenInspector,
  rightPanelOpen,
  rightPanelTab,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onTogglePin,
  onReact,
  onExtractMessage,
  onForwardMessage,
  onTypingChange,
  extractingMsgId,
}: {
  me: UserPrivate;
  conversation: Conversation;
  members: ConversationMember[];
  messages: Message[];
  activeAgent?: AgentConfig;
  allRefs: ConversationRef[];
  showBackOnMobile?: boolean;
  onBack?: () => void;
  onOpenInspector: (tab: RightPanelTab) => void;
  rightPanelOpen: boolean;
  rightPanelTab: RightPanelTab;
  onSendMessage: (payload: {
    text: string;
    type?: MessageType;
    replyTo?: Message | null;
    attachmentName?: string;
    attachmentUrl?: string;
    locationLabel?: string;
  }) => Promise<void>;
  onEditMessage: (msgId: string, text: string) => Promise<void>;
  onDeleteMessage: (msgId: string) => Promise<void>;
  onTogglePin: (msg: Message) => Promise<void>;
  onReact: (msg: Message, emoji: string) => Promise<void>;
  onExtractMessage: (msg: Message) => Promise<void>;
  onForwardMessage: (msg: Message, targetConvId: string) => Promise<void>;
  onTypingChange: (typing: boolean) => void;
  extractingMsgId: string | null;
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [attachModal, setAttachModal] = useState<'file' | 'location' | null>(null);
  const [attachName, setAttachName] = useState('');
  const [attachUrl, setAttachUrl] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [forwardMsg, setForwardMsg] = useState<Message | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [activeReactMsgId, setActiveReactMsgId] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, conversation.id]);

  useEffect(() => {
    if (!recording) {
      setRecordSeconds(0);
      return;
    }
    const timer = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [recording]);

  const typingMembers = useMemo(
    () => members.filter((m) => m.uid !== me.uid && m.typing),
    [members, me.uid]
  );

  const pinnedMessage = useMemo(
    () => messages.find((m) => m.pinned) || null,
    [messages]
  );

  const displayedMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) => m.text.toLowerCase().includes(q) || m.senderName.toLowerCase().includes(q)
    );
  }, [messages, searchQuery]);

  function handleDraftChange(val: string) {
    setDraft(val);
    onTypingChange(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => onTypingChange(false), 1800);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;

    setSending(true);
    onTypingChange(false);
    try {
      if (editingMsg) {
        await onEditMessage(editingMsg.id, text);
        setEditingMsg(null);
      } else {
        await onSendMessage({ text, type: 'text', replyTo });
        setReplyTo(null);
      }
      setDraft('');
    } finally {
      setSending(false);
    }
  }

  async function handleSendAttachment() {
    if (attachModal === 'location' && locationLabel.trim()) {
      await onSendMessage({
        type: 'location',
        text: `Shared location: ${locationLabel.trim()}`,
        locationLabel: locationLabel.trim(),
      });
      setLocationLabel('');
      setAttachModal(null);
    } else if (attachModal === 'file' && attachName.trim()) {
      const lower = attachName.toLowerCase();
      const type: MessageType = /\.(png|jpg|jpeg|webp|gif)$/.test(lower)
        ? 'image'
        : /\.(mp4|mov|webm)$/.test(lower)
        ? 'video'
        : /\.(mp3|wav|ogg|m4a)$/.test(lower)
        ? 'audio'
        : 'document';
      await onSendMessage({
        type,
        text: attachName.trim(),
        attachmentName: attachName.trim(),
        attachmentUrl: safeUrl(attachUrl) || undefined,
      });
      setAttachName('');
      setAttachUrl('');
      setAttachModal(null);
    }
  }

  async function handleStopVoiceAndSend() {
    const duration = Math.max(1, recordSeconds);
    setRecording(false);
    await onSendMessage({
      type: 'voice',
      text: `Voice note (${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, '0')})`,
      attachmentName: `voice-note-${duration}s.webm`,
    });
  }

  const subtitleText =
    typingMembers.length > 0
      ? `${typingMembers[0].displayName} is typing...`
      : conversation.type === 'group'
      ? `${conversation.memberCount} members · ${conversation.extractionMode} extraction`
      : activeAgent?.enabled && !activeAgent.manualTakeover
      ? `AI Agent: ${activeAgent.name} (${activeAgent.status})`
      : 'Private conversation';

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-white dark:bg-[#0B141A]">
      {/* Header */}
      <header className="h-16 px-4 flex items-center justify-between gap-3 bg-white dark:bg-[#111B21] border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {showBackOnMobile && (
            <button
              onClick={onBack}
              className="md:hidden p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              aria-label="Back to chats"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <Avatar
            name={conversation.title}
            src={conversation.photoUrl}
            size="md"
            isGroup={conversation.type === 'group'}
          />
          <button
            onClick={() => onOpenInspector('info')}
            className="min-w-0 text-left hover:opacity-85 transition-opacity"
          >
            <h2 className="text-sm font-semibold font-display text-slate-900 dark:text-white truncate">
              {conversation.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{subtitleText}</p>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setSearchOpen((v) => !v)}
            title="Search messages"
            className={`p-2 rounded-lg transition-colors ${
              searchOpen
                ? 'bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            onClick={() => onOpenInspector('agent')}
            title="AI Auto-Reply Agent"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              rightPanelOpen && rightPanelTab === 'agent'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Bot className="w-4 h-4" />
            <span className="hidden lg:inline">Agent</span>
          </button>
          <button
            onClick={() => onOpenInspector('tasks')}
            title="Conversation Tasks"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              rightPanelOpen && rightPanelTab === 'tasks'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <CheckSquare className="w-4 h-4" />
            <span className="hidden lg:inline">Tasks</span>
          </button>
          <button
            onClick={() => onOpenInspector('events')}
            title="Events"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              rightPanelOpen && rightPanelTab === 'events'
                ? 'bg-teal-700 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span className="hidden lg:inline">Events</span>
          </button>
          <button
            onClick={() => onOpenInspector('info')}
            title="Conversation Info"
            className={`p-2 rounded-lg transition-colors ${
              rightPanelOpen && rightPanelTab === 'info'
                ? 'bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300'
                : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Info className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Search bar */}
      {searchOpen && (
        <div className="px-4 py-2 bg-slate-50 dark:bg-[#111B21] border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search inside this conversation..."
            className="flex-1 text-sm bg-transparent focus:outline-none text-slate-900 dark:text-slate-100"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} className="text-xs text-slate-500 hover:text-slate-700">
              Clear
            </button>
          )}
          <button onClick={() => { setSearchOpen(false); setSearchQuery(''); }} className="p-1 text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pinned message banner */}
      {pinnedMessage && (
        <div className="px-4 py-2 bg-teal-50/90 dark:bg-[#1A292E] border-b border-teal-200/60 dark:border-slate-700 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Pin className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
            <span className="font-semibold text-teal-900 dark:text-teal-200 shrink-0">Pinned</span>
            <span className="text-slate-700 dark:text-slate-300 truncate">{pinnedMessage.text}</span>
          </div>
          <button
            onClick={() => onTogglePin(pinnedMessage)}
            className="text-slate-500 hover:text-slate-800 dark:hover:text-white shrink-0"
          >
            Unpin
          </button>
        </div>
      )}

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 md:px-8 py-5 space-y-3 chat-wallpaper-light chat-wallpaper-dark">
        {displayedMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {searchQuery ? 'No matching messages' : 'Say hello to start this conversation'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
              Try mentioning a task or date, e.g. “Please finish the API slides by Friday at 5 PM”.
            </p>
          </div>
        ) : (
          displayedMessages.map((m) => {
            if (m.type === 'system') {
              return (
                <div key={m.id} className="flex justify-center my-2">
                  <div className="max-w-md px-3.5 py-1.5 rounded-lg bg-white/90 dark:bg-[#182229] border border-slate-200/80 dark:border-slate-700/80 text-xs text-slate-600 dark:text-slate-300 text-center">
                    {m.text}
                  </div>
                </div>
              );
            }

            const isMine = m.senderId === me.uid && !m.senderName.includes('(Sample)');
            const isSampleIncoming = m.senderName.includes('(Sample)');
            const bubbleRight = isMine && !isSampleIncoming;

            return (
              <div
                key={m.id}
                className={`group flex flex-col ${bubbleRight ? 'items-end' : 'items-start'}`}
              >
                <div className={`flex items-end gap-2 max-w-[82%] md:max-w-[68%] ${bubbleRight ? 'flex-row-reverse' : 'flex-row'}`}>
                  {!bubbleRight && conversation.type === 'group' && (
                    <Avatar name={m.senderName} src={m.senderPhotoUrl} size="xs" />
                  )}

                  <div
                    className={`relative rounded-2xl px-3.5 py-2.5 shadow-sm border ${
                      bubbleRight
                        ? 'bg-teal-700 text-white border-teal-700 rounded-br-sm'
                        : m.isAiGenerated
                        ? 'bg-emerald-50 dark:bg-[#14302C] text-slate-900 dark:text-slate-100 border-emerald-200 dark:border-teal-800 rounded-bl-sm'
                        : 'bg-white dark:bg-[#202C33] text-slate-900 dark:text-slate-100 border-slate-200/80 dark:border-slate-700/80 rounded-bl-sm'
                    }`}
                  >
                    {/* Sender & AI metadata */}
                    {(!bubbleRight || m.isAiGenerated) && (
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold mb-1 opacity-90">
                        <span className={bubbleRight ? 'text-teal-100' : 'text-teal-700 dark:text-teal-300'}>
                          {m.isAiGenerated ? m.aiAgentName || 'AI Assistant' : m.senderName}
                        </span>
                        {m.isAiGenerated && (
                          <span className={bubbleRight ? 'text-teal-200 font-normal' : 'text-slate-500 dark:text-slate-400 font-normal'}>
                            · Auto-reply
                          </span>
                        )}
                      </div>
                    )}

                    {m.forwardedFrom && (
                      <p className={`text-[11px] italic mb-1 ${bubbleRight ? 'text-teal-100/80' : 'text-slate-400'}`}>
                        Forwarded from {m.forwardedFrom}
                      </p>
                    )}

                    {m.replyToText && (
                      <div
                        className={`mb-2 px-2.5 py-1.5 rounded-lg text-xs ${
                          bubbleRight
                            ? 'bg-teal-800/70 text-teal-50'
                            : 'bg-slate-100 dark:bg-[#111B21] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <p className="font-semibold text-[11px]">{m.replyToSender || 'Reply'}</p>
                        <p className="truncate max-w-[260px]">{m.replyToText}</p>
                      </div>
                    )}

                    {/* Attachment / Location / Voice body */}
                    {m.type === 'location' && (
                      <div className="flex items-center gap-2 text-sm mb-1 font-medium">
                        <MapPin className="w-4 h-4 shrink-0" />
                        <span>{m.locationLabel || m.text}</span>
                      </div>
                    )}

                    {m.type === 'voice' && (
                      <div className="flex items-center gap-2.5 py-1">
                        <Mic className="w-4 h-4 shrink-0" />
                        <div className="h-1.5 w-28 rounded-full bg-current/25 overflow-hidden">
                          <div className="h-full w-2/3 bg-current/80 rounded-full" />
                        </div>
                        <span className="text-xs font-mono tabular-nums">{m.text.replace('Voice note ', '')}</span>
                      </div>
                    )}

                    {m.type === 'image' && safeUrl(m.attachmentUrl) && (
                      <img
                        src={safeUrl(m.attachmentUrl)}
                        alt={m.attachmentName || 'Shared image'}
                        referrerPolicy="no-referrer"
                        className="rounded-lg max-h-56 w-auto mb-1.5 object-cover"
                      />
                    )}

                    {m.type === 'document' && m.attachmentName && (
                      <div className={`text-xs font-medium mb-1 underline-offset-2 ${safeUrl(m.attachmentUrl) ? 'underline' : ''}`}>
                        {safeUrl(m.attachmentUrl) ? (
                          <a href={safeUrl(m.attachmentUrl)} target="_blank" rel="noreferrer">
                            {m.attachmentName}
                          </a>
                        ) : (
                          m.attachmentName
                        )}
                      </div>
                    )}

                    {m.type !== 'voice' && (
                      <p className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${m.deleted ? 'italic opacity-70' : ''}`}>
                        {m.text}
                      </p>
                    )}

                    <div
                      className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] font-mono tabular-nums ${
                        bubbleRight ? 'text-teal-100/85' : 'text-slate-400'
                      }`}
                    >
                      {m.edited && !m.deleted && <span>edited</span>}
                      {m.pinned && <Pin className="w-2.5 h-2.5" />}
                      <span>{formatMessageTime(m.createdAt)}</span>
                      {bubbleRight &&
                        (m.status === 'read' ? (
                          <CheckCheck className="w-3.5 h-3.5 text-teal-200" />
                        ) : (
                          <Check className="w-3 h-3" />
                        ))}
                    </div>
                  </div>
                </div>

                {/* Reactions */}
                {m.reactions && m.reactions.length > 0 && (
                  <div className={`flex items-center gap-1 mt-1 ${bubbleRight ? 'mr-2' : 'ml-2'}`}>
                    {m.reactions.map((emoji) => (
                      <button
                        key={emoji}
                        onClick={() => onReact(m, emoji)}
                        className="px-1.5 py-0.5 text-xs bg-white dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-full hover:scale-105 transition-transform"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}

                {/* Hover action toolbar */}
                {!m.deleted && (
                  <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex items-center gap-0.5 mt-1 px-1 py-0.5 bg-white/95 dark:bg-[#182229] border border-slate-200 dark:border-slate-700 rounded-lg transition-opacity">
                    <button
                      onClick={() => setActiveReactMsgId(activeReactMsgId === m.id ? null : m.id)}
                      title="React"
                      className="p-1 text-slate-500 hover:text-teal-700 dark:hover:text-teal-300"
                    >
                      <Smile className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setReplyTo(m)}
                      title="Reply"
                      className="p-1 text-slate-500 hover:text-teal-700 dark:hover:text-teal-300"
                    >
                      <Reply className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onExtractMessage(m)}
                      disabled={extractingMsgId === m.id}
                      title="Extract task or event with AI"
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-900/30 rounded disabled:opacity-50"
                    >
                      <Sparkles className="w-3 h-3" />
                      {extractingMsgId === m.id ? 'Scanning...' : 'Extract'}
                    </button>
                    <button
                      onClick={() => onTogglePin(m)}
                      title={m.pinned ? 'Unpin' : 'Pin message'}
                      className="p-1 text-slate-500 hover:text-teal-700 dark:hover:text-teal-300"
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setForwardMsg(m)}
                      title="Forward"
                      className="p-1 text-slate-500 hover:text-teal-700 dark:hover:text-teal-300"
                    >
                      <Forward className="w-3.5 h-3.5" />
                    </button>
                    {m.senderId === me.uid && (
                      <>
                        <button
                          onClick={() => {
                            setEditingMsg(m);
                            setDraft(m.text);
                          }}
                          title="Edit"
                          className="p-1 text-slate-500 hover:text-teal-700 dark:hover:text-teal-300"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onDeleteMessage(m.id)}
                          title="Delete"
                          className="p-1 text-slate-500 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                )}

                {activeReactMsgId === m.id && (
                  <div className="mt-1 flex items-center gap-1 px-2 py-1 bg-white dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm">
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        onClick={() => {
                          onReact(m, em);
                          setActiveReactMsgId(null);
                        }}
                        className="text-base hover:scale-125 transition-transform px-0.5"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Reply / Edit preview */}
      {(replyTo || editingMsg) && (
        <div className="px-4 py-2 bg-slate-50 dark:bg-[#111B21] border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-teal-700 dark:text-teal-300">
              {editingMsg ? 'Editing message' : `Replying to ${replyTo?.senderName}`}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {editingMsg ? editingMsg.text : replyTo?.text}
            </p>
          </div>
          <button
            onClick={() => {
              setReplyTo(null);
              setEditingMsg(null);
              setDraft('');
            }}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="relative px-3 md:px-4 py-3 bg-white dark:bg-[#111B21] border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0"
      >
        {showEmojiPicker && (
          <div className="absolute bottom-16 left-3 p-2 bg-white dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg flex items-center gap-1.5 z-20">
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => {
                  setDraft((d) => d + em);
                  setShowEmojiPicker(false);
                }}
                className="text-xl p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        {showAttachMenu && (
          <div className="absolute bottom-16 left-12 p-1.5 w-44 bg-white dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-20 space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setAttachModal('file');
                setShowAttachMenu(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-left rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              <Paperclip className="w-4 h-4 text-teal-600" />
              Document / Media URL
            </button>
            <button
              type="button"
              onClick={() => {
                setAttachModal('location');
                setShowAttachMenu(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-left rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              <MapPin className="w-4 h-4 text-amber-600" />
              Share location
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setShowEmojiPicker((v) => !v);
            setShowAttachMenu(false);
          }}
          className="p-2 text-slate-500 hover:text-teal-700 dark:hover:text-teal-300 rounded-lg"
          title="Emoji"
        >
          <Smile className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            setShowAttachMenu((v) => !v);
            setShowEmojiPicker(false);
          }}
          className="p-2 text-slate-500 hover:text-teal-700 dark:hover:text-teal-300 rounded-lg"
          title="Attach"
        >
          <Paperclip className="w-5 h-5" />
        </button>

        {recording ? (
          <div className="flex-1 flex items-center justify-between px-4 py-2 bg-rose-50 dark:bg-rose-900/25 border border-rose-200 dark:border-rose-800 rounded-lg text-sm">
            <span className="text-rose-700 dark:text-rose-300 font-mono tabular-nums">
              Recording {Math.floor(recordSeconds / 60)}:{String(recordSeconds % 60).padStart(2, '0')}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRecording(false)}
                className="text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleStopVoiceAndSend}
                className="px-3 py-1 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md"
              >
                Send voice note
              </button>
            </div>
          </div>
        ) : (
          <input
            type="text"
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            maxLength={4000}
            placeholder="Message (mention tasks or dates for smart extraction)..."
            className="flex-1 px-4 py-2.5 text-sm bg-slate-100 dark:bg-[#202C33] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/30"
          />
        )}

        {draft.trim() || editingMsg ? (
          <button
            type="submit"
            disabled={sending}
            className="p-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white rounded-lg transition-colors shrink-0"
            title={editingMsg ? 'Save edit' : 'Send message'}
          >
            <Send className="w-4 h-4" />
          </button>
        ) : (
          !recording && (
            <button
              type="button"
              onClick={() => setRecording(true)}
              className="p-2.5 text-slate-500 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg shrink-0"
              title="Record voice note"
            >
              <Mic className="w-4 h-4" />
            </button>
          )
        )}
      </form>

      {/* Attachment Modal */}
      {attachModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold font-display">
              {attachModal === 'location' ? 'Share location' : 'Attach document or media'}
            </h3>
            {attachModal === 'location' ? (
              <input
                type="text"
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                placeholder="e.g. Seminar Hall B, Block 3"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            ) : (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={attachName}
                  onChange={(e) => setAttachName(e.target.value)}
                  placeholder="File name (e.g. Final_Report.pdf)"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <input
                  type="url"
                  value={attachUrl}
                  onChange={(e) => setAttachUrl(e.target.value)}
                  placeholder="Optional HTTPS link to file or image"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setAttachModal(null)}
                className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                onClick={handleSendAttachment}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Forward Modal */}
      {forwardMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold font-display">Forward message to</h3>
              <button onClick={() => setForwardMsg(null)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 bg-slate-50 dark:bg-[#202C33] p-2 rounded">
              {forwardMsg.text}
            </p>
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {allRefs
                .filter((r) => r.conversationId !== conversation.id)
                .map((r) => (
                  <button
                    key={r.conversationId}
                    onClick={async () => {
                      await onForwardMessage(forwardMsg, r.conversationId);
                      setForwardMsg(null);
                    }}
                    className="w-full flex items-center gap-3 py-2.5 px-2 text-left hover:bg-slate-50 dark:hover:bg-[#202C33] rounded-lg"
                  >
                    <Avatar name={r.title} src={r.photoUrl} size="sm" isGroup={r.type === 'group'} />
                    <span className="text-sm font-medium truncate">{r.title}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
