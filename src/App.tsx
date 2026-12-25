import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bell,
  Bot,
  Calendar,
  CheckSquare,
  MessageSquare,
  Moon,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import { auth, testConnection } from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { OnboardingScreen } from './components/OnboardingScreen';
import { Avatar, BrandLogo, Toast } from './components/SharedUI';
import { ChatListPanel } from './components/ChatListPanel';
import { ChatWindow } from './components/ChatWindow';
import { RightInspector } from './components/RightInspector';
import { AddFriendModal, NewGroupModal } from './components/Modals';
import { TasksDashboard } from './components/TasksDashboard';
import { CalendarView } from './components/CalendarView';
import { AgentsDashboard } from './components/AgentsDashboard';
import { AssistantView } from './components/AssistantView';
import { NotificationsView, SettingsView } from './components/NotificationsAndSettings';
import {
  createEvent,
  createExtraction,
  createSelfNotification,
  createTask,
  editMessageText,
  fetchAllUserWorkspaceData,
  getUserPrivate,
  removeContact,
  sendMessage,
  setTypingStatus,
  softDeleteMessage,
  startDirectConversation,
  subscribeAgentLogs,
  subscribeAgents,
  subscribeContacts,
  subscribeConversation,
  subscribeConversationRefs,
  subscribeEvents,
  subscribeExtractions,
  subscribeMembers,
  subscribeMessages,
  subscribeNotifications,
  subscribeTasks,
  toggleBlockContact,
  toggleMessageReaction,
  togglePinMessage,
  updateConversationRefState,
  updateUserPreferences,
} from './services/firestoreService';
import { extractFromMessage } from './services/aiService';
import { seedSampleWorkspace } from './services/demoSeed';
import type {
  AgentConfig,
  AgentLog,
  AppNotification,
  CalendarEvent,
  Contact,
  Conversation,
  ConversationMember,
  ConversationRef,
  ExtractionSuggestion,
  Message,
  MessageType,
  NavSection,
  RightPanelTab,
  TaskItem,
  ThemeMode,
  UserPrivate,
} from './types/chatmate';

function ChatMateShell() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [me, setMe] = useState<UserPrivate | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'light';
    return window.localStorage.getItem('chatmate-theme') === 'dark' ? 'dark' : 'light';
  });

  const [nav, setNav] = useState<NavSection>('chats');
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>('info');

  const [showAddFriend, setShowAddFriend] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [extractingMsgId, setExtractingMsgId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'info' | 'error' | 'success' } | null>(null);

  // User-level live data
  const [convRefs, setConvRefs] = useState<ConversationRef[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Active conversation live data
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [members, setMembers] = useState<ConversationMember[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [agents, setAgents] = useState<AgentConfig[]>([]);
  const [agentLogs, setAgentLogs] = useState<AgentLog[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [extractions, setExtractions] = useState<ExtractionSuggestion[]>([]);

  // Aggregated workspace data (for Tasks dashboard, Calendar, Agents, Assistant)
  const [allTasks, setAllTasks] = useState<TaskItem[]>([]);
  const [allEvents, setAllEvents] = useState<CalendarEvent[]>([]);
  const [allAgents, setAllAgents] = useState<AgentConfig[]>([]);
  const [allAgentLogs, setAllAgentLogs] = useState<AgentLog[]>([]);
  const [allMessages, setAllMessages] = useState<Message[]>([]);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((message: string, tone: 'info' | 'error' | 'success' = 'info') => {
    setToast({ message, tone });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  // Theme sync
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('chatmate-theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Initial Firestore connectivity check + auth listener
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setProfileLoading(true);
        try {
          const prof = await getUserPrivate(user.uid);
          setMe(prof);
          if (prof?.theme) setTheme(prof.theme);
        } catch (err) {
          console.error(err);
        } finally {
          setProfileLoading(false);
        }
      } else {
        setMe(null);
        setConvRefs([]);
        setContacts([]);
        setNotifications([]);
        setSelectedConvId(null);
      }
    });
    return unsub;
  }, []);

  // Subscribe to user-level collections
  const uid = me?.onboardingComplete ? me.uid : null;
  useEffect(() => {
    if (!uid) return;
    const u1 = subscribeConversationRefs(uid, setConvRefs);
    const u2 = subscribeContacts(uid, setContacts);
    const u3 = subscribeNotifications(uid, setNotifications);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [uid]);

  // Auto-select first conversation on desktop when available
  useEffect(() => {
    if (!selectedConvId && convRefs.length > 0 && window.innerWidth >= 768) {
      setSelectedConvId(convRefs[0].conversationId);
    }
  }, [convRefs, selectedConvId]);

  // Subscribe to active conversation subcollections
  useEffect(() => {
    if (!uid || !selectedConvId) {
      setActiveConv(null);
      setMembers([]);
      setMessages([]);
      setAgents([]);
      setAgentLogs([]);
      setTasks([]);
      setEvents([]);
      setExtractions([]);
      return;
    }

    const u1 = subscribeConversation(selectedConvId, setActiveConv);
    const u2 = subscribeMembers(selectedConvId, setMembers);
    const u3 = subscribeMessages(selectedConvId, setMessages);
    const u4 = subscribeAgents(selectedConvId, setAgents);
    const u5 = subscribeAgentLogs(selectedConvId, uid, setAgentLogs);
    const u6 = subscribeTasks(selectedConvId, setTasks);
    const u7 = subscribeEvents(selectedConvId, setEvents);
    const u8 = subscribeExtractions(selectedConvId, setExtractions);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
      u7();
      u8();
    };
  }, [uid, selectedConvId]);

  // Load workspace-wide data when switching to dashboard views
  const refreshWorkspace = useCallback(async () => {
    if (!uid || convRefs.length === 0) {
      setAllTasks([]);
      setAllEvents([]);
      setAllAgents([]);
      setAllAgentLogs([]);
      setAllMessages([]);
      return;
    }
    const data = await fetchAllUserWorkspaceData(
      uid,
      convRefs.map((r) => r.conversationId)
    );
    setAllTasks(data.tasks);
    setAllEvents(data.events);
    setAllAgents(data.agents);
    setAllAgentLogs(data.agentLogs);
    setAllMessages(data.recentMessages);
  }, [uid, convRefs]);

  useEffect(() => {
    if (nav === 'tasks' || nav === 'calendar' || nav === 'agents' || nav === 'assistant') {
      refreshWorkspace();
    }
  }, [nav, refreshWorkspace]);

  const myAgent = useMemo(
    () => agents.find((a) => a.ownerId === me?.uid),
    [agents, me?.uid]
  );

  const unreadNotifications = notifications.filter((n) => !n.read).length;
  const totalUnreadChats = convRefs.reduce((acc, r) => acc + (r.archived ? 0 : r.unreadCount || 0), 0);

  const handleSelectConv = useCallback(
    async (convId: string) => {
      setSelectedConvId(convId);
      setNav('chats');
      const ref = convRefs.find((r) => r.conversationId === convId);
      if (me && ref && ref.unreadCount > 0) {
        updateConversationRefState(me.uid, convId, { unreadCount: 0 }).catch(() => {});
      }
    },
    [convRefs, me]
  );

  const handleSeedDemo = async () => {
    if (!me || seedingDemo) return;
    setSeedingDemo(true);
    try {
      const { primaryConvId } = await seedSampleWorkspace(me);
      setMe({ ...me, demoSeeded: true });
      setSelectedConvId(primaryConvId);
      showToast('Sample workspace loaded with AI agent, group tasks, and events.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load sample workspace.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  const handleExtractMessage = async (msg: Message) => {
    if (!me || !activeConv) return;
    setExtractingMsgId(msg.id);
    try {
      const result = await extractFromMessage({
        messageText: msg.text,
        senderName: msg.senderName,
        messageTimestampIso: msg.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        timezone: me.timezone || 'Asia/Kolkata',
        members: members.map((m) => ({ displayName: m.displayName })),
        existingTasks: tasks
          .filter((t) => t.status !== 'completed' && t.status !== 'cancelled')
          .map((t) => ({
            id: t.id,
            title: t.title,
            assignedToName: t.assignedToName,
            status: t.status,
          })),
      });

      const mode = activeConv.extractionMode || me.extractionMode || 'hybrid';
      let createdCount = 0;

      for (const task of result.tasks || []) {
        const unambiguous = !task.isAmbiguous && task.confidence >= 0.8 && Boolean(task.deadlineIso);
        if (mode === 'automatic' || (mode === 'hybrid' && unambiguous)) {
          const matchedMember = members.find(
            (m) =>
              task.responsibleName &&
              m.displayName.toLowerCase().includes(task.responsibleName.toLowerCase().split(' ')[0])
          );
          await createTask(activeConv.id, {
            title: task.title,
            description: task.description,
            createdBy: me.uid,
            createdByName: me.displayName,
            assignedToUid: task.assignAll ? '' : matchedMember?.uid || '',
            assignedToName: task.assignAll ? 'Everyone' : matchedMember?.displayName || task.responsibleName,
            deadlineIso: task.deadlineIso,
            deadlinePhrase: task.deadlinePhrase,
            priority: task.priority,
            sourceMessageId: msg.id,
            sourceMessageText: msg.text,
            extractionConfidence: task.confidence,
            aiExtracted: true,
          });
          await createSelfNotification(me.uid, {
            type: 'task_extracted',
            title: `Task created · ${task.title}`,
            body: `${task.responsibleName || 'Unassigned'} · ${task.deadlinePhrase || 'No deadline'}`,
            conversationId: activeConv.id,
            messageId: msg.id,
          });
        } else {
          await createExtraction(activeConv.id, {
            kind: 'task',
            sourceMessageId: msg.id,
            sourceMessageText: msg.text,
            title: task.title,
            description: task.description,
            responsibleName: task.responsibleName,
            datePhrase: task.deadlinePhrase,
            resolvedIso: task.deadlineIso,
            priority: task.priority,
            confidence: task.confidence,
            reason: task.reason,
            status: 'pending',
            createdBy: me.uid,
          });
        }
        createdCount++;
      }

      for (const ev of result.events || []) {
        const unambiguous = !ev.isAmbiguous && ev.confidence >= 0.8 && Boolean(ev.eventDateIso);
        if (mode === 'automatic' || (mode === 'hybrid' && unambiguous)) {
          await createEvent(activeConv.id, {
            title: ev.title,
            description: ev.description,
            eventDateIso: ev.eventDateIso,
            startTime: ev.startTime,
            endTime: ev.endTime,
            timezone: me.timezone || 'Asia/Kolkata',
            location: ev.location,
            category: ev.category,
            sourceMessageId: msg.id,
            sourceMessageText: msg.text,
            datePhrase: ev.datePhrase,
            createdBy: me.uid,
            aiExtracted: true,
          });
          await createSelfNotification(me.uid, {
            type: 'event_extracted',
            title: `Event added · ${ev.title}`,
            body: `${ev.datePhrase}${ev.location ? ` · ${ev.location}` : ''}`,
            conversationId: activeConv.id,
            messageId: msg.id,
          });
        } else {
          await createExtraction(activeConv.id, {
            kind: 'event',
            sourceMessageId: msg.id,
            sourceMessageText: msg.text,
            title: ev.title,
            description: ev.description,
            datePhrase: ev.datePhrase,
            resolvedIso: ev.eventDateIso,
            startTime: ev.startTime,
            location: ev.location,
            category: ev.category,
            confidence: ev.confidence,
            reason: ev.reason,
            status: 'pending',
            createdBy: me.uid,
          });
        }
        createdCount++;
      }

      for (const comp of result.completions || []) {
        await createExtraction(activeConv.id, {
          kind: 'completion',
          sourceMessageId: msg.id,
          sourceMessageText: msg.text,
          title: `Mark done: ${comp.taskTitle}`,
          matchedTaskId: comp.taskId,
          confidence: comp.confidence,
          reason: comp.reason,
          status: 'pending',
          createdBy: me.uid,
        });
        createdCount++;
      }

      if (createdCount === 0) {
        showToast('No actionable tasks, dates, or events detected in that message.', 'info');
      } else {
        setRightPanelOpen(true);
        setRightPanelTab('tasks');
        showToast(`Extracted ${createdCount} item${createdCount > 1 ? 's' : ''} from message.`, 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Smart extraction failed.', 'error');
    } finally {
      setExtractingMsgId(null);
    }
  };

  if (!authReady || profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B141A]">
        <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300 text-sm">
          <BrandLogo className="w-7 h-7" />
          <span>Loading ChatMate AI...</span>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthScreen theme={theme} onToggleTheme={toggleTheme} />;
  }

  if (!me || !me.onboardingComplete) {
    return (
      <OnboardingScreen
        firebaseUser={{
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          displayName: firebaseUser.displayName || '',
          photoURL: firebaseUser.photoURL || '',
        }}
        theme={theme}
        onComplete={(profile) => {
          setMe(profile);
          showToast('Welcome to ChatMate AI! Your phone number is ready.', 'success');
        }}
      />
    );
  }

  const navItems: { id: NavSection; label: string; icon: typeof MessageSquare; badge?: number }[] = [
    { id: 'chats', label: 'Chats', icon: MessageSquare, badge: totalUnreadChats },
    { id: 'tasks', label: 'Tasks', icon: CheckSquare },
    { id: 'calendar', label: 'Calendar', icon: Calendar },
    { id: 'agents', label: 'Agents', icon: Bot },
    { id: 'assistant', label: 'Assistant', icon: Sparkles },
    { id: 'notifications', label: 'Alerts', icon: Bell, badge: unreadNotifications },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="h-screen w-screen flex flex-col md:flex-row overflow-hidden bg-white dark:bg-[#0B141A] text-slate-900 dark:text-slate-100">
      {/* Desktop Vertical Rail */}
      <nav
        aria-label="Primary navigation"
        className="hidden md:flex w-[64px] shrink-0 flex-col items-center justify-between py-4 bg-slate-50 dark:bg-[#111B21] border-r border-slate-200 dark:border-slate-800"
      >
        <div className="flex flex-col items-center gap-4">
          <button onClick={() => setNav('chats')} title="ChatMate AI" className="mb-1">
            <BrandLogo className="w-8 h-8" />
          </button>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = nav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setNav(item.id)}
                title={item.label}
                className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                  active
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-[#202C33]'
                }`}
              >
                <Icon className="w-5 h-5" />
                {item.badge && item.badge > 0 ? (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold tabular-nums flex items-center justify-center">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col items-center gap-3">
          <button
            onClick={() => {
              toggleTheme();
              updateUserPreferences(me.uid, { theme: theme === 'dark' ? 'light' : 'dark' }).catch(() => {});
            }}
            title="Toggle light/dark mode"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-200/70 dark:hover:bg-[#202C33]"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button onClick={() => setNav('settings')} title={me.displayName}>
            <Avatar name={me.displayName} src={me.photoUrl} size="sm" />
          </button>
        </div>
      </nav>

      {/* Main Content */}
      <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
        {nav === 'chats' && (
          <>
            <div className={`${selectedConvId ? 'hidden md:flex' : 'flex'} w-full md:w-auto h-full`}>
              <ChatListPanel
                refs={convRefs}
                contacts={contacts}
                selectedConvId={selectedConvId}
                onSelectConv={handleSelectConv}
                onOpenAddFriend={() => setShowAddFriend(true)}
                onOpenNewGroup={() => setShowNewGroup(true)}
                onTogglePin={(r) => updateConversationRefState(me.uid, r.conversationId, { pinned: !r.pinned })}
                onToggleArchive={(r) => updateConversationRefState(me.uid, r.conversationId, { archived: !r.archived })}
                onStartChatWithContact={async (c) => {
                  const id = await startDirectConversation(me, {
                    uid: c.contactUid,
                    displayName: c.displayName,
                    phoneNumber: c.phoneNumber,
                    photoUrl: c.photoUrl,
                    isDemo: c.isDemo,
                  });
                  handleSelectConv(id);
                }}
                onToggleBlockContact={(c) => toggleBlockContact(me.uid, c.contactUid, !c.blocked)}
                onDeleteContact={(c) => removeContact(me.uid, c.contactUid)}
                onSeedDemo={handleSeedDemo}
                seedingDemo={seedingDemo}
                demoSeeded={Boolean(me.demoSeeded)}
              />
            </div>

            {selectedConvId && activeConv ? (
              <div className="flex-1 flex min-w-0 h-full overflow-hidden">
                <ChatWindow
                  me={me}
                  conversation={activeConv}
                  members={members}
                  messages={messages}
                  activeAgent={myAgent}
                  allRefs={convRefs}
                  showBackOnMobile
                  onBack={() => setSelectedConvId(null)}
                  rightPanelOpen={rightPanelOpen}
                  rightPanelTab={rightPanelTab}
                  onOpenInspector={(tab) => {
                    if (rightPanelOpen && rightPanelTab === tab) {
                      setRightPanelOpen(false);
                    } else {
                      setRightPanelTab(tab);
                      setRightPanelOpen(true);
                    }
                  }}
                  onSendMessage={async (payload) => {
                    await sendMessage({
                      convId: activeConv.id,
                      senderId: me.uid,
                      senderName: me.displayName,
                      senderPhotoUrl: me.photoUrl,
                      type: payload.type || 'text',
                      text: payload.text,
                      replyTo: payload.replyTo,
                      attachmentName: payload.attachmentName,
                      attachmentUrl: payload.attachmentUrl,
                      locationLabel: payload.locationLabel,
                      memberUids: members.map((m) => m.uid),
                      demoMemberUids: members.filter((m) => m.isDemoMember).map((m) => m.uid),
                    });
                  }}
                  onEditMessage={(id, text) => editMessageText(activeConv.id, id, text)}
                  onDeleteMessage={(id) => softDeleteMessage(activeConv.id, id)}
                  onTogglePin={(m) => togglePinMessage(activeConv.id, m.id, !m.pinned)}
                  onReact={(m, emoji) => toggleMessageReaction(activeConv.id, m, emoji)}
                  onExtractMessage={handleExtractMessage}
                  onForwardMessage={async (m, targetId) => {
                    await sendMessage({
                      convId: targetId,
                      senderId: me.uid,
                      senderName: me.displayName,
                      senderPhotoUrl: me.photoUrl,
                      type: m.type === 'ai_reply' ? 'text' : m.type,
                      text: m.text,
                      forwardedFrom: m.senderName,
                    });
                    showToast('Message forwarded', 'success');
                  }}
                  onTypingChange={(typing) => setTypingStatus(activeConv.id, me.uid, typing)}
                  extractingMsgId={extractingMsgId}
                />

                {rightPanelOpen && (
                  <div className="hidden lg:flex h-full">
                    <RightInspector
                      me={me}
                      tab={rightPanelTab}
                      onChangeTab={setRightPanelTab}
                      onClose={() => setRightPanelOpen(false)}
                      conversation={activeConv}
                      members={members}
                      contacts={contacts}
                      messages={messages}
                      myAgent={myAgent}
                      agentLogs={agentLogs}
                      tasks={tasks}
                      events={events}
                      extractions={extractions}
                      onNotify={showToast}
                    />
                  </div>
                )}

                {/* Mobile slide-over inspector */}
                {rightPanelOpen && (
                  <div className="lg:hidden fixed inset-0 z-40 bg-black/40 flex justify-end">
                    <div className="w-full max-w-sm h-full">
                      <RightInspector
                        me={me}
                        tab={rightPanelTab}
                        onChangeTab={setRightPanelTab}
                        onClose={() => setRightPanelOpen(false)}
                        conversation={activeConv}
                        members={members}
                        contacts={contacts}
                        messages={messages}
                        myAgent={myAgent}
                        agentLogs={agentLogs}
                        tasks={tasks}
                        events={events}
                        extractions={extractions}
                        onNotify={showToast}
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden md:flex flex-1 flex-col items-center justify-center bg-slate-50 dark:bg-[#0B141A] p-8 text-center">
                <BrandLogo className="w-12 h-12 mb-4" />
                <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white">
                  ChatMate AI
                </h2>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 max-w-sm">
                  Select a conversation, add a friend using their phone number ({me.phoneNumber}), or load the sample workspace to test AI auto-replies and task extraction.
                </p>
                <div className="mt-6 flex items-center gap-3">
                  <button
                    onClick={() => setShowAddFriend(true)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                  >
                    Add friend by number
                  </button>
                  {!me.demoSeeded && (
                    <button
                      onClick={handleSeedDemo}
                      disabled={seedingDemo}
                      className="px-4 py-2 text-xs font-medium text-teal-700 dark:text-teal-300 border border-teal-700/30 dark:border-teal-500/40 hover:bg-teal-50 dark:hover:bg-teal-900/20 rounded-lg"
                    >
                      {seedingDemo ? 'Loading...' : 'Load sample workspace'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {nav === 'tasks' && (
          <TasksDashboard
            me={me}
            tasks={allTasks}
            convRefs={convRefs}
            onRefresh={refreshWorkspace}
            onOpenConversation={handleSelectConv}
            onNotify={showToast}
          />
        )}

        {nav === 'calendar' && (
          <CalendarView
            me={me}
            events={allEvents}
            convRefs={convRefs}
            onRefresh={refreshWorkspace}
            onOpenConversation={handleSelectConv}
            onNotify={showToast}
          />
        )}

        {nav === 'agents' && (
          <AgentsDashboard
            agents={allAgents}
            agentLogs={allAgentLogs}
            convRefs={convRefs}
            onConfigureAgent={(convId) => {
              handleSelectConv(convId);
              setRightPanelTab('agent');
              setRightPanelOpen(true);
            }}
          />
        )}

        {nav === 'assistant' && (
          <AssistantView
            me={me}
            messages={allMessages}
            tasks={allTasks}
            events={allEvents}
            onOpenConversation={handleSelectConv}
          />
        )}

        {nav === 'notifications' && (
          <NotificationsView
            ownerUid={me.uid}
            notifications={notifications}
            onOpenConversation={handleSelectConv}
          />
        )}

        {nav === 'settings' && (
          <SettingsView
            me={me}
            theme={theme}
            onToggleTheme={toggleTheme}
            onProfileUpdated={setMe}
            onNotify={showToast}
          />
        )}
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden h-14 px-2 flex items-center justify-around bg-white dark:bg-[#111B21] border-t border-slate-200 dark:border-slate-800 shrink-0">
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = nav === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setNav(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                active ? 'text-teal-700 dark:text-teal-300' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {showAddFriend && (
        <AddFriendModal
          me={me}
          onClose={() => setShowAddFriend(false)}
          onStartedChat={handleSelectConv}
          onNotify={showToast}
        />
      )}

      {showNewGroup && (
        <NewGroupModal
          me={me}
          contacts={contacts}
          onClose={() => setShowNewGroup(false)}
          onCreated={handleSelectConv}
          onNotify={showToast}
        />
      )}

      {toast && <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ChatMateShell />
    </ErrorBoundary>
  );
}
