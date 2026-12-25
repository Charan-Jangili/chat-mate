import React, { useEffect, useState } from 'react';
import {
  Bot,
  Calendar,
  Check,
  CheckSquare,
  Download,
  Info,
  Play,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { Avatar } from './SharedUI';
import { evaluateAgentReply, summarizeConversation } from '../services/aiService';
import {
  addAgentLog,
  addMemberToGroup,
  createEvent,
  createSelfNotification,
  createTask,
  deleteEvent,
  deleteTask,
  removeMemberFromGroup,
  saveAgentConfig,
  sendMessage,
  updateEventStatus,
  updateExtractionStatus,
  updateGroupSettings,
  updateMemberRole,
  updateTaskStatus,
} from '../services/firestoreService';
import { exportEventsToIcs, formatDeadlineLabel } from '../utils/helpers';
import type {
  AgentConfig,
  AgentLog,
  AgentTone,
  CalendarEvent,
  Contact,
  Conversation,
  ConversationMember,
  ConversationSummaryResult,
  EventCategory,
  ExtractionMode,
  ExtractionSuggestion,
  Message,
  RightPanelTab,
  TaskItem,
  TaskPriority,
  UserPrivate,
} from '../types/chatmate';

export function RightInspector({
  me,
  tab,
  onChangeTab,
  onClose,
  conversation,
  members,
  contacts,
  messages,
  myAgent,
  agentLogs,
  tasks,
  events,
  extractions,
  onNotify,
}: {
  me: UserPrivate;
  tab: RightPanelTab;
  onChangeTab: (t: RightPanelTab) => void;
  onClose: () => void;
  conversation: Conversation;
  members: ConversationMember[];
  contacts: Contact[];
  messages: Message[];
  myAgent?: AgentConfig;
  agentLogs: AgentLog[];
  tasks: TaskItem[];
  events: CalendarEvent[];
  extractions: ExtractionSuggestion[];
  onNotify: (msg: string, tone?: 'info' | 'error' | 'success') => void;
}) {
  const myRole = members.find((m) => m.uid === me.uid)?.role || 'member';
  const isAdmin = myRole === 'owner' || myRole === 'admin';

  // Summary state
  const [summary, setSummary] = useState<ConversationSummaryResult | null>(null);
  const [summarizing, setSummarizing] = useState(false);

  // Add group member
  const [showAddMember, setShowAddMember] = useState(false);

  // Agent form state
  const [agentName, setAgentName] = useState('Personal Assistant');
  const [enabled, setEnabled] = useState(false);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [expiresAt, setExpiresAt] = useState('');
  const [context, setContext] = useState('');
  const [knownFacts, setKnownFacts] = useState('');
  const [faqs, setFaqs] = useState('');
  const [allowedTopics, setAllowedTopics] = useState('');
  const [restrictedTopics, setRestrictedTopics] = useState('');
  const [responseLanguage, setResponseLanguage] = useState('English');
  const [responseTone, setResponseTone] = useState<AgentTone>('professional');
  const [unknownFallback, setUnknownFallback] = useState('I am currently unavailable and will follow up soon.');
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.65);
  const [maxReplies, setMaxReplies] = useState(10);
  const [manualTakeover, setManualTakeover] = useState(false);
  const [discloseAi, setDiscloseAi] = useState(true);
  const [savingAgent, setSavingAgent] = useState(false);
  const [testMessage, setTestMessage] = useState('Have you completed the project submission?');
  const [testingAgent, setTestingAgent] = useState(false);

  // Quick Task
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState('');
  const [newTaskDue, setNewTaskDue] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('medium');

  // Quick Event
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDate, setNewEventDate] = useState('');
  const [newEventLocation, setNewEventLocation] = useState('');
  const [newEventCategory, setNewEventCategory] = useState<EventCategory>('meeting');

  useEffect(() => {
    setSummary(null);
  }, [conversation.id]);

  useEffect(() => {
    if (myAgent) {
      setAgentName(myAgent.name);
      setEnabled(myAgent.enabled);
      setStartTime(myAgent.startTime || '09:00');
      setEndTime(myAgent.endTime || '18:00');
      setExpiresAt(myAgent.expiresAt ? myAgent.expiresAt.slice(0, 16) : '');
      setContext(myAgent.context || '');
      setKnownFacts(myAgent.knownFacts || '');
      setFaqs(myAgent.faqs || '');
      setAllowedTopics(myAgent.allowedTopics || '');
      setRestrictedTopics(myAgent.restrictedTopics || '');
      setResponseLanguage(myAgent.responseLanguage || 'English');
      setResponseTone(myAgent.responseTone || 'professional');
      setUnknownFallback(myAgent.unknownFallback || 'I am currently unavailable and will follow up soon.');
      setConfidenceThreshold(myAgent.confidenceThreshold ?? 0.65);
      setMaxReplies(myAgent.maxReplies ?? 10);
      setManualTakeover(Boolean(myAgent.manualTakeover));
      setDiscloseAi(Boolean(myAgent.discloseAi));
    } else {
      setAgentName('Personal Assistant');
      setEnabled(false);
      setContext('');
      setKnownFacts('');
      setFaqs('');
      setAllowedTopics('');
      setRestrictedTopics('');
      setManualTakeover(false);
    }
  }, [myAgent, conversation.id]);

  async function handleSaveAgent(overrideTakeover?: boolean) {
    setSavingAgent(true);
    try {
      const takeoverVal = overrideTakeover !== undefined ? overrideTakeover : manualTakeover;
      if (overrideTakeover !== undefined) setManualTakeover(overrideTakeover);
      await saveAgentConfig(conversation.id, me.uid, {
        id: myAgent?.id,
        name: agentName,
        enabled,
        startTime,
        endTime,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : '',
        context,
        knownFacts,
        faqs,
        allowedTopics,
        restrictedTopics,
        responseLanguage,
        responseTone,
        unknownFallback,
        confidenceThreshold,
        maxReplies,
        replyCount: myAgent?.replyCount || 0,
        manualTakeover: takeoverVal,
        discloseAi,
        status: takeoverVal ? 'takeover' : enabled ? 'active' : 'paused',
      });
      onNotify(takeoverVal ? 'Manual takeover enabled — agent paused' : 'AI agent settings saved', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save agent.', 'error');
    } finally {
      setSavingAgent(false);
    }
  }

  async function handleTestAgent() {
    if (!testMessage.trim()) return;
    setTestingAgent(true);
    try {
      const agentId = myAgent?.id || `agent_${me.uid.slice(0, 12)}`;
      if (manualTakeover || !enabled) {
        await addAgentLog(conversation.id, me.uid, agentId, {
          incomingText: testMessage,
          outcome: manualTakeover ? 'takeover' : 'expired',
          confidence: 0,
          reason: manualTakeover ? 'Manual takeover is active' : 'Agent is disabled',
          needsHumanAttention: true,
        });
        onNotify('Agent did not reply because it is paused or in manual takeover.', 'info');
        return;
      }

      if (expiresAt && new Date(expiresAt).getTime() < Date.now()) {
        await addAgentLog(conversation.id, me.uid, agentId, {
          incomingText: testMessage,
          outcome: 'expired',
          confidence: 0,
          reason: 'Agent expiration time passed',
          needsHumanAttention: true,
        });
        onNotify('Agent has expired.', 'info');
        return;
      }

      const currentReplies = myAgent?.replyCount || 0;
      if (currentReplies >= maxReplies) {
        await addAgentLog(conversation.id, me.uid, agentId, {
          incomingText: testMessage,
          outcome: 'max_replies',
          confidence: 0,
          reason: `Reached maximum replies limit (${maxReplies})`,
          needsHumanAttention: true,
        });
        onNotify('Agent hit its maximum replies limit.', 'info');
        return;
      }

      const activeConfig: AgentConfig = {
        id: agentId,
        conversationId: conversation.id,
        ownerId: me.uid,
        name: agentName,
        enabled,
        context,
        knownFacts,
        faqs,
        allowedTopics,
        restrictedTopics,
        responseLanguage,
        responseTone,
        unknownFallback,
        confidenceThreshold,
        maxReplies,
        replyCount: currentReplies,
        manualTakeover,
        discloseAi,
        status: 'active',
      };

      const res = await evaluateAgentReply({
        agent: activeConfig,
        incomingMessage: testMessage,
        senderName: 'Test Contact',
        conversationTitle: conversation.title,
      });

      const meetsThreshold = res.confidence >= confidenceThreshold;
      const outcome = res.blockedTopic
        ? 'blocked_topic'
        : !meetsThreshold
        ? 'low_confidence'
        : res.shouldReply
        ? 'replied'
        : 'fallback';

      const finalText =
        outcome === 'replied' ? res.replyText : unknownFallback;

      await addAgentLog(conversation.id, me.uid, agentId, {
        incomingText: testMessage,
        replyText: finalText,
        outcome,
        confidence: res.confidence,
        reason: res.reason,
        needsHumanAttention: Boolean(res.needsHumanIntervention || outcome !== 'replied'),
      });

      await saveAgentConfig(conversation.id, me.uid, {
        ...activeConfig,
        replyCount: currentReplies + 1,
      });

      if (outcome === 'replied') {
        await sendMessage({
          convId: conversation.id,
          senderId: me.uid,
          senderName: me.displayName,
          senderPhotoUrl: me.photoUrl,
          type: 'ai_reply',
          text: finalText,
          isAiGenerated: true,
          aiAgentName: agentName,
          memberUids: members.map((m) => m.uid),
          demoMemberUids: members.filter((m) => m.isDemoMember).map((m) => m.uid),
        });
        onNotify('AI Agent sent a grounded auto-reply.', 'success');
      } else {
        await createSelfNotification(me.uid, {
          type: 'human_intervention',
          title: `Agent needs review · ${conversation.title}`,
          body: `${res.reason} — "${testMessage.slice(0, 120)}"`,
          conversationId: conversation.id,
        });
        onNotify(`Human intervention needed (${outcome.replace('_', ' ')}).`, 'info');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Agent evaluation failed.', 'error');
    } finally {
      setTestingAgent(false);
    }
  }

  async function handleGenerateSummary() {
    setSummarizing(true);
    try {
      const payload = messages
        .filter((m) => !m.deleted && m.type !== 'system')
        .slice(-60)
        .map((m) => ({
          senderName: m.senderName,
          text: m.text,
          createdAt: m.createdAt?.toDate?.()?.toISOString?.() || '',
        }));
      const result = await summarizeConversation({
        conversationTitle: conversation.title,
        messages: payload,
      });
      setSummary(result);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Summary failed.', 'error');
    } finally {
      setSummarizing(false);
    }
  }

  async function handleAcceptExtraction(ex: ExtractionSuggestion) {
    try {
      if (ex.kind === 'completion' && ex.matchedTaskId) {
        await updateTaskStatus(conversation.id, ex.matchedTaskId, 'completed', {
          uid: me.uid,
          displayName: me.displayName,
        }, 'Completed via chat update');
      } else if (ex.kind === 'event') {
        await createEvent(conversation.id, {
          title: ex.title,
          description: ex.description,
          eventDateIso: ex.resolvedIso || new Date(Date.now() + 86400000).toISOString(),
          startTime: ex.startTime || '',
          timezone: me.timezone || 'Asia/Kolkata',
          location: ex.location || '',
          category: (ex.category as EventCategory) || 'meeting',
          sourceMessageId: ex.sourceMessageId,
          sourceMessageText: ex.sourceMessageText,
          datePhrase: ex.datePhrase,
          createdBy: me.uid,
          aiExtracted: true,
        });
      } else {
        const matchedMember = members.find((m) =>
          ex.responsibleName &&
          m.displayName.toLowerCase().includes(ex.responsibleName.toLowerCase().split(' ')[0])
        );
        await createTask(conversation.id, {
          title: ex.title,
          description: ex.description,
          createdBy: me.uid,
          createdByName: me.displayName,
          assignedToUid: matchedMember?.uid || '',
          assignedToName: matchedMember?.displayName || ex.responsibleName || '',
          deadlineIso: ex.resolvedIso || '',
          deadlinePhrase: ex.datePhrase || '',
          priority: ex.priority || 'medium',
          sourceMessageId: ex.sourceMessageId,
          sourceMessageText: ex.sourceMessageText,
          extractionConfidence: ex.confidence,
          aiExtracted: true,
        });
      }
      await updateExtractionStatus(conversation.id, ex.id, 'accepted');
      onNotify(`Accepted ${ex.kind}: ${ex.title}`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to accept suggestion.', 'error');
    }
  }

  async function handleAddQuickTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const assigned = members.find((m) => m.uid === newTaskAssignee);
    try {
      await createTask(conversation.id, {
        title: newTaskTitle.trim(),
        createdBy: me.uid,
        createdByName: me.displayName,
        assignedToUid: assigned?.uid || '',
        assignedToName: assigned?.displayName || '',
        deadlineIso: newTaskDue ? new Date(newTaskDue).toISOString() : '',
        deadlinePhrase: newTaskDue ? newTaskDue.replace('T', ' ') : '',
        priority: newTaskPriority,
      });
      setNewTaskTitle('');
      setNewTaskDue('');
      onNotify('Task created', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create task.', 'error');
    }
  }

  async function handleAddQuickEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!newEventTitle.trim() || !newEventDate) return;
    try {
      await createEvent(conversation.id, {
        title: newEventTitle.trim(),
        eventDateIso: new Date(newEventDate).toISOString(),
        timezone: me.timezone || 'Asia/Kolkata',
        location: newEventLocation.trim(),
        category: newEventCategory,
        organizerName: me.displayName,
        createdBy: me.uid,
      });
      setNewEventTitle('');
      setNewEventDate('');
      setNewEventLocation('');
      onNotify('Event added to calendar', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add event.', 'error');
    }
  }

  const pendingExtractions = extractions.filter((x) => x.status === 'pending');
  const sharedMedia = messages.filter((m) => m.attachmentName || m.type === 'image' || m.type === 'document');
  const addableContacts = contacts.filter(
    (c) => !c.blocked && !members.some((m) => m.uid === c.contactUid)
  );

  return (
    <aside className="w-full lg:w-[360px] shrink-0 h-full flex flex-col bg-white dark:bg-[#111B21] border-l border-slate-200 dark:border-slate-800">
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#202C33] rounded-lg">
          {([
            ['info', 'Info', Info],
            ['agent', 'Agent', Bot],
            ['tasks', pendingExtractions.length ? `Tasks (${pendingExtractions.length})` : 'Tasks', CheckSquare],
            ['events', 'Events', Calendar],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => onChangeTab(key)}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === key
                  ? 'bg-white dark:bg-[#111B21] text-teal-700 dark:text-teal-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
        <button
          onClick={onClose}
          className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
          aria-label="Close side panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* ---------- INFO TAB ---------- */}
        {tab === 'info' && (
          <>
            <div className="flex flex-col items-center text-center pb-4 border-b border-slate-200 dark:border-slate-800">
              <Avatar
                name={conversation.title}
                src={conversation.photoUrl}
                size="xl"
                isGroup={conversation.type === 'group'}
              />
              <h3 className="mt-3 text-base font-bold font-display text-slate-900 dark:text-white">
                {conversation.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {conversation.description || (conversation.type === 'group' ? 'Group conversation' : 'Direct message')}
              </p>
            </div>

            {isAdmin && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Task Extraction Mode
                </label>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#202C33] rounded-lg">
                  {(['hybrid', 'suggestion', 'automatic'] as ExtractionMode[]).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => updateGroupSettings(conversation.id, { extractionMode: mode })}
                      className={`py-1.5 text-xs font-medium capitalize rounded-md ${
                        conversation.extractionMode === mode
                          ? 'bg-white dark:bg-[#111B21] text-teal-700 dark:text-teal-300 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* AI Summary */}
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">Conversation Summary</h4>
                <button
                  onClick={handleGenerateSummary}
                  disabled={summarizing}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-900/30 rounded-lg disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {summarizing ? 'Summarizing...' : 'Summarize'}
                </button>
              </div>
              {summary && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#202C33] text-xs space-y-2 text-slate-700 dark:text-slate-200">
                  <p>{summary.overview}</p>
                  {summary.decisions.length > 0 && (
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">Decisions</p>
                      <ul className="list-disc pl-4 space-y-0.5 mt-1">
                        {summary.decisions.map((d, i) => <li key={i}>{d}</li>)}
                      </ul>
                    </div>
                  )}
                  {summary.tasks.length > 0 && (
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">Tasks mentioned</p>
                      <ul className="list-disc pl-4 space-y-0.5 mt-1">
                        {summary.tasks.map((d, i) => <li key={i}>{d}</li>)}
                      </ul>
                    </div>
                  )}
                  {summary.deadlines.length > 0 && (
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">Deadlines</p>
                      <ul className="list-disc pl-4 space-y-0.5 mt-1">
                        {summary.deadlines.map((d, i) => <li key={i}>{d}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Members */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Members ({members.length})
                </h4>
                {conversation.type === 'group' && isAdmin && (
                  <button
                    onClick={() => setShowAddMember((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Add
                  </button>
                )}
              </div>

              {showAddMember && (
                <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#202C33] space-y-1.5">
                  {addableContacts.length === 0 ? (
                    <p className="text-xs text-slate-500 p-1">No more contacts to add.</p>
                  ) : (
                    addableContacts.map((c) => (
                      <button
                        key={c.contactUid}
                        onClick={async () => {
                          await addMemberToGroup(conversation.id, conversation.title, c, members.length);
                          setShowAddMember(false);
                          onNotify(`Added ${c.displayName} to group`, 'success');
                        }}
                        className="w-full flex items-center justify-between px-2 py-1.5 text-xs hover:bg-white dark:hover:bg-[#111B21] rounded"
                      >
                        <span className="truncate font-medium">{c.displayName}</span>
                        <span className="text-teal-700 dark:text-teal-300">+ Add</span>
                      </button>
                    ))
                  )}
                </div>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {members.map((m) => (
                  <div key={m.uid} className="py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={m.displayName} src={m.photoUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{m.displayName}</p>
                        <p className="text-[11px] text-slate-500 capitalize">
                          {m.role}
                          {m.phoneNumber ? ` · ${m.phoneNumber}` : ''}
                        </p>
                      </div>
                    </div>
                    {conversation.type === 'group' && isAdmin && m.role !== 'owner' && m.uid !== me.uid && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => updateMemberRole(conversation.id, m.uid, m.role === 'admin' ? 'member' : 'admin')}
                          className="text-[11px] text-teal-700 dark:text-teal-300 hover:underline"
                        >
                          {m.role === 'admin' ? 'Demote' : 'Make admin'}
                        </button>
                        <button
                          onClick={() => removeMemberFromGroup(conversation.id, m.uid, members.length)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                          title="Remove member"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Shared Media */}
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Shared Files ({sharedMedia.length})
              </h4>
              {sharedMedia.length === 0 ? (
                <p className="text-xs text-slate-500">No files shared in this conversation yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {sharedMedia.map((m) => (
                    <li key={m.id} className="text-xs flex items-center justify-between gap-2 py-1 text-slate-600 dark:text-slate-300">
                      <span className="truncate font-medium">{m.attachmentName || m.text}</span>
                      <span className="text-[11px] text-slate-400 capitalize shrink-0">{m.type}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}

        {/* ---------- AI AGENT TAB ---------- */}
        {tab === 'agent' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold font-display">Personal AI Auto-Reply Agent</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Strictly scoped to this conversation only.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="accent-teal-700 w-4 h-4"
                />
                {enabled ? 'On' : 'Off'}
              </label>
            </div>

            {manualTakeover && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 flex items-start justify-between gap-2 text-xs">
                <div className="flex items-start gap-2 text-amber-800 dark:text-amber-200">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Manual takeover active. Automatic replies are paused.</span>
                </div>
                <button
                  onClick={() => handleSaveAgent(false)}
                  className="font-semibold underline shrink-0"
                >
                  Resume
                </button>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <input
                type="text"
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                maxLength={80}
                placeholder="Agent name (e.g. Interview Mode Assistant)"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
              />

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Active from</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Until</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Expiration date & time</label>
                <input
                  type="datetime-local"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Current context</label>
                <textarea
                  value={context}
                  onChange={(e) => setContext(e.target.value)}
                  rows={2}
                  maxLength={2000}
                  placeholder="e.g. I am attending an interview from 10 AM to 1 PM."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg resize-none"
                />
              </div>

              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Approved known facts</label>
                <textarea
                  value={knownFacts}
                  onChange={(e) => setKnownFacts(e.target.value)}
                  rows={3}
                  maxLength={2000}
                  placeholder="- Project submission is completed.&#10;- Available for a meeting tomorrow."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg resize-none"
                />
              </div>

              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Restricted topics (never answer)</label>
                <input
                  type="text"
                  value={restrictedTopics}
                  onChange={(e) => setRestrictedTopics(e.target.value)}
                  placeholder="salary, passwords, finances"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Tone</label>
                  <select
                    value={responseTone}
                    onChange={(e) => setResponseTone(e.target.value as AgentTone)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="professional">Professional</option>
                    <option value="friendly">Friendly</option>
                    <option value="concise">Concise</option>
                    <option value="formal">Formal</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Language</label>
                  <input
                    type="text"
                    value={responseLanguage}
                    onChange={(e) => setResponseLanguage(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] text-slate-500 block mb-1">Unknown-question fallback</label>
                <input
                  type="text"
                  value={unknownFallback}
                  onChange={(e) => setUnknownFallback(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1 tabular-nums">
                    Confidence min ({Math.round(confidenceThreshold * 100)}%)
                  </label>
                  <input
                    type="range"
                    min="0.2"
                    max="0.95"
                    step="0.05"
                    value={confidenceThreshold}
                    onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
                    className="w-full accent-teal-700"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block mb-1">Max auto-replies</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={maxReplies}
                    onChange={(e) => setMaxReplies(Number(e.target.value))}
                    className="w-full px-2.5 py-1 bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={discloseAi}
                  onChange={(e) => setDiscloseAi(e.target.checked)}
                  className="accent-teal-700"
                />
                Include automated-assistant disclosure
              </label>

              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={() => handleSaveAgent()}
                  disabled={savingAgent}
                  className="flex-1 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg"
                >
                  {savingAgent ? 'Saving...' : 'Save agent'}
                </button>
                <button
                  onClick={() => handleSaveAgent(true)}
                  className="px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-700 hover:bg-amber-50 dark:hover:bg-amber-900/20 rounded-lg whitespace-nowrap"
                >
                  Take over
                </button>
              </div>
            </div>

            {/* Live tester */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Test incoming message
              </h4>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={testMessage}
                  onChange={(e) => setTestMessage(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <button
                  onClick={handleTestAgent}
                  disabled={testingAgent}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 hover:opacity-90 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
                >
                  <Play className="w-3 h-3" />
                  {testingAgent ? 'Running' : 'Run'}
                </button>
              </div>
            </div>

            {/* Activity Logs */}
            {agentLogs.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Recent activity ({agentLogs.length})
                </h4>
                <div className="space-y-2">
                  {agentLogs.slice(0, 6).map((log) => (
                    <div key={log.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#202C33] text-[11px] space-y-1">
                      <div className="flex items-center justify-between gap-2 text-slate-500">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize">
                          {log.outcome.replace('_', ' ')}
                        </span>
                        <span className="font-mono tabular-nums">{Math.round(log.confidence * 100)}%</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 truncate">“{log.incomingText}”</p>
                      <p className="text-slate-500 dark:text-slate-400">{log.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ---------- TASKS TAB ---------- */}
        {tab === 'tasks' && (
          <div className="space-y-4">
            {pendingExtractions.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                  Pending AI suggestions ({pendingExtractions.length})
                </h4>
                {pendingExtractions.map((ex) => (
                  <div key={ex.id} className="p-3 rounded-lg bg-teal-50/70 dark:bg-[#16292B] border border-teal-200/70 dark:border-teal-800/70 space-y-2 text-xs">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">{ex.title}</span>
                      <span className="text-[11px] font-mono tabular-nums text-teal-700 dark:text-teal-300 capitalize">
                        {ex.kind} · {Math.round(ex.confidence * 100)}%
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">
                      {[ex.responsibleName, ex.datePhrase, ex.location].filter(Boolean).join(' · ') || ex.reason}
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => handleAcceptExtraction(ex)}
                        className="px-2.5 py-1 text-[11px] font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded"
                      >
                        Accept
                      </button>
                      <button
                        onClick={() => updateExtractionStatus(conversation.id, ex.id, 'rejected')}
                        className="px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800 rounded"
                      >
                        Reject
                      </button>
                      <button
                        onClick={() => updateExtractionStatus(conversation.id, ex.id, 'ignored')}
                        className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-700"
                      >
                        Ignore
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddQuickTask} className="space-y-2 pb-4 border-b border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">Add task</h4>
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Task title"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newTaskAssignee}
                  onChange={(e) => setNewTaskAssignee(e.target.value)}
                  className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.uid} value={m.uid}>{m.displayName}</option>
                  ))}
                </select>
                <select
                  value={newTaskPriority}
                  onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
                  className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="low">Low priority</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="datetime-local"
                  value={newTaskDue}
                  onChange={(e) => setNewTaskDue(e.target.value)}
                  className="flex-1 px-2 py-1.5 text-xs bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {tasks.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No tasks yet. Hover a message and click Extract, or add one above.
                </p>
              ) : (
                tasks.map((t) => {
                  const done = t.status === 'completed';
                  return (
                    <div key={t.id} className="p-3 rounded-lg bg-slate-50 dark:bg-[#202C33] space-y-1.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          onClick={() =>
                            updateTaskStatus(
                              conversation.id,
                              t.id,
                              done ? 'pending' : 'completed',
                              { uid: me.uid, displayName: me.displayName }
                            )
                          }
                          className="flex items-start gap-2 text-left flex-1 min-w-0"
                        >
                          <span
                            className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                              done
                                ? 'bg-teal-700 border-teal-700 text-white'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {done && <Check className="w-3 h-3" />}
                          </span>
                          <span className={`font-medium ${done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
                            {t.title}
                          </span>
                        </button>
                        <button
                          onClick={() => deleteTask(conversation.id, t.id)}
                          className="text-slate-400 hover:text-rose-600 shrink-0"
                          title="Delete task"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-6">
                        {[
                          t.assignedToName || 'Unassigned',
                          formatDeadlineLabel(t.deadlineIso, t.deadlinePhrase),
                          t.priority,
                        ].join(' · ')}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ---------- EVENTS TAB ---------- */}
        {tab === 'events' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Upcoming events ({events.length})
              </h4>
              {events.length > 0 && (
                <button
                  onClick={() => exportEventsToIcs(events)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .ics
                </button>
              )}
            </div>

            <form onSubmit={handleAddQuickEvent} className="space-y-2 pb-4 border-b border-slate-200 dark:border-slate-800">
              <input
                type="text"
                value={newEventTitle}
                onChange={(e) => setNewEventTitle(e.target.value)}
                placeholder="Event title (e.g. Project Review)"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="datetime-local"
                  required
                  value={newEventDate}
                  onChange={(e) => setNewEventDate(e.target.value)}
                  className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
                />
                <select
                  value={newEventCategory}
                  onChange={(e) => setNewEventCategory(e.target.value as EventCategory)}
                  className="px-2 py-1.5 text-xs bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="meeting">Meeting</option>
                  <option value="review">Project review</option>
                  <option value="interview">Interview</option>
                  <option value="exam">Exam</option>
                  <option value="submission">Submission</option>
                  <option value="appointment">Appointment</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newEventLocation}
                  onChange={(e) => setNewEventLocation(e.target.value)}
                  placeholder="Location (optional)"
                  className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </form>

            <div className="space-y-2.5">
              {events.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">No events scheduled yet.</p>
              ) : (
                events.map((ev) => (
                  <div key={ev.id} className="p-3 rounded-lg bg-slate-50 dark:bg-[#202C33] space-y-1.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <p className={`font-semibold ${ev.confirmationStatus === 'cancelled' ? 'line-through text-slate-400' : ''}`}>
                        {ev.title}
                      </p>
                      <button
                        onClick={() => deleteEvent(conversation.id, ev.id)}
                        className="text-slate-400 hover:text-rose-600 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {[
                        formatDeadlineLabel(ev.eventDateIso, ev.datePhrase),
                        ev.startTime,
                        ev.location,
                        ev.category,
                      ].filter(Boolean).join(' · ')}
                    </p>
                    {ev.confirmationStatus === 'suggested' && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          onClick={() => updateEventStatus(conversation.id, ev.id, 'confirmed')}
                          className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline"
                        >
                          Confirm event
                        </button>
                        <button
                          onClick={() => updateEventStatus(conversation.id, ev.id, 'cancelled')}
                          className="text-[11px] text-slate-500 hover:text-rose-600"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
