export type ExtractionMode = 'hybrid' | 'suggestion' | 'automatic';
export type ThemeMode = 'light' | 'dark';
export type ConversationType = 'direct' | 'group';
export type MemberRole = 'owner' | 'admin' | 'member';
export type MessageType =
  | 'text'
  | 'image'
  | 'video'
  | 'audio'
  | 'voice'
  | 'document'
  | 'location'
  | 'system'
  | 'ai_reply';
export type MessageStatus = 'sent' | 'delivered' | 'read';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus =
  | 'pending'
  | 'assigned'
  | 'in_progress'
  | 'blocked'
  | 'completed'
  | 'cancelled'
  | 'overdue';
export type ConfirmationStatus = 'confirmed' | 'suggested' | 'rejected';
export type EventConfirmationStatus = 'confirmed' | 'suggested' | 'cancelled';
export type EventCategory =
  | 'meeting'
  | 'interview'
  | 'review'
  | 'exam'
  | 'submission'
  | 'birthday'
  | 'appointment'
  | 'discussion'
  | 'travel'
  | 'conference'
  | 'payment'
  | 'deadline'
  | 'celebration'
  | 'other';
export type AgentTone = 'professional' | 'friendly' | 'concise' | 'formal';
export type AgentStatus = 'active' | 'paused' | 'expired' | 'takeover';
export type AgentLogOutcome =
  | 'replied'
  | 'fallback'
  | 'blocked_topic'
  | 'expired'
  | 'takeover'
  | 'max_replies'
  | 'low_confidence'
  | 'error';
export type NotificationType =
  | 'new_message'
  | 'task_assigned'
  | 'deadline_approaching'
  | 'task_overdue'
  | 'task_completed'
  | 'deadline_changed'
  | 'event_approaching'
  | 'event_updated'
  | 'task_extracted'
  | 'event_extracted'
  | 'ai_agent_reply'
  | 'human_intervention';

export type NavSection =
  | 'chats'
  | 'tasks'
  | 'calendar'
  | 'agents'
  | 'assistant'
  | 'notifications'
  | 'settings';

export type RightPanelTab = 'info' | 'agent' | 'tasks' | 'events';

export interface FirestoreTimestampLike {
  toDate: () => Date;
  seconds: number;
  nanoseconds: number;
}

export interface UserPrivate {
  uid: string;
  email: string;
  phoneNumber: string;
  phoneKey: string;
  displayName: string;
  username?: string;
  photoUrl?: string;
  about?: string;
  timezone: string;
  extractionMode: ExtractionMode;
  privacyShowLastSeen?: boolean;
  privacyReadReceipts?: boolean;
  theme?: ThemeMode;
  onboardingComplete: boolean;
  demoSeeded?: boolean;
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface PublicProfile {
  uid: string;
  displayName: string;
  username?: string;
  photoUrl?: string;
  about?: string;
  online: boolean;
  lastSeen?: FirestoreTimestampLike | null;
  isDemo?: boolean;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface PhoneDirectoryEntry {
  uid: string;
  phoneKey: string;
  displayName: string;
  username?: string;
  photoUrl?: string;
  about?: string;
}

export interface Contact {
  contactUid: string;
  displayName: string;
  username?: string;
  phoneNumber: string;
  phoneKey?: string;
  photoUrl?: string;
  about?: string;
  blocked: boolean;
  isDemo?: boolean;
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface ConversationRef {
  conversationId: string;
  userId: string;
  type: ConversationType;
  title: string;
  photoUrl?: string;
  lastMessageText?: string;
  lastMessageAt?: FirestoreTimestampLike | null;
  lastMessageSenderName?: string;
  unreadCount: number;
  pinned: boolean;
  archived: boolean;
  isDemo?: boolean;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface Conversation {
  id: string;
  type: ConversationType;
  title: string;
  description?: string;
  photoUrl?: string;
  createdBy: string;
  lastMessageText?: string;
  lastMessageAt?: FirestoreTimestampLike | null;
  lastMessageSenderName?: string;
  pinnedMessageId?: string;
  extractionMode: ExtractionMode;
  memberCount: number;
  isDemo?: boolean;
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface ConversationMember {
  uid: string;
  role: MemberRole;
  displayName: string;
  phoneNumber?: string;
  photoUrl?: string;
  typing: boolean;
  isDemoMember?: boolean;
  joinedAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderPhotoUrl?: string;
  type: MessageType;
  text: string;
  attachmentName?: string;
  attachmentUrl?: string;
  attachmentSize?: number;
  locationLabel?: string;
  replyToId?: string;
  replyToText?: string;
  replyToSender?: string;
  forwardedFrom?: string;
  reactions?: string[];
  edited: boolean;
  deleted: boolean;
  pinned: boolean;
  status: MessageStatus;
  isAiGenerated: boolean;
  aiAgentName?: string;
  clientMessageId?: string;
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface AgentConfig {
  id: string;
  conversationId: string;
  ownerId: string;
  name: string;
  enabled: boolean;
  startTime?: string;
  endTime?: string;
  expiresAt?: string;
  context: string;
  knownFacts?: string;
  faqs?: string;
  allowedTopics?: string;
  restrictedTopics?: string;
  responseLanguage: string;
  responseTone: AgentTone;
  unknownFallback: string;
  confidenceThreshold: number;
  maxReplies: number;
  replyCount: number;
  manualTakeover: boolean;
  discloseAi: boolean;
  status: AgentStatus;
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface AgentLog {
  id: string;
  agentId: string;
  conversationId: string;
  ownerId: string;
  incomingText: string;
  replyText?: string;
  outcome: AgentLogOutcome;
  confidence: number;
  reason: string;
  needsHumanAttention: boolean;
  createdAt?: FirestoreTimestampLike | null;
}

export interface TaskItem {
  id: string;
  conversationId: string;
  title: string;
  description?: string;
  createdBy: string;
  createdByName: string;
  assignedToUid?: string;
  assignedToName?: string;
  deadlineIso?: string;
  deadlinePhrase?: string;
  priority: TaskPriority;
  status: TaskStatus;
  confirmationStatus: ConfirmationStatus;
  sourceMessageId?: string;
  sourceMessageText?: string;
  extractionConfidence?: number;
  completedByUid?: string;
  completedByName?: string;
  completedAt?: string;
  completionNotes?: string;
  reminderOffsets?: string[];
  commentCount: number;
  aiExtracted: boolean;
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface TaskComment {
  id: string;
  taskId: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAt?: FirestoreTimestampLike | null;
}

export interface CalendarEvent {
  id: string;
  conversationId: string;
  title: string;
  description?: string;
  eventDateIso: string;
  startTime?: string;
  endTime?: string;
  timezone: string;
  location?: string;
  category: EventCategory;
  organizerName?: string;
  participantSummary?: string;
  sourceMessageId?: string;
  sourceMessageText?: string;
  datePhrase?: string;
  reminderOffsets?: string[];
  confirmationStatus: EventConfirmationStatus;
  createdBy: string;
  aiExtracted: boolean;
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface ExtractionSuggestion {
  id: string;
  conversationId: string;
  kind: 'task' | 'event' | 'completion';
  sourceMessageId?: string;
  sourceMessageText?: string;
  title: string;
  description?: string;
  responsibleName?: string;
  datePhrase?: string;
  resolvedIso?: string;
  startTime?: string;
  location?: string;
  priority?: TaskPriority;
  category?: string;
  matchedTaskId?: string;
  confidence: number;
  reason?: string;
  status: 'pending' | 'accepted' | 'rejected' | 'ignored';
  createdBy: string;
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface Reminder {
  id: string;
  conversationId: string;
  ownerId: string;
  targetType: 'task' | 'event';
  targetId: string;
  targetTitle: string;
  offsetLabel: string;
  scheduledForIso: string;
  status: 'scheduled' | 'delivered' | 'dismissed';
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
}

export interface AppNotification {
  id: string;
  ownerId: string;
  senderId: string;
  type: NotificationType;
  title: string;
  body: string;
  conversationId?: string;
  messageId?: string;
  taskId?: string;
  eventId?: string;
  read: boolean;
  createdAt?: FirestoreTimestampLike | null;
}

export interface AssistantCitation {
  type: 'message' | 'task' | 'event';
  id: string;
  conversationId: string;
  label: string;
  snippet: string;
}

export interface ConversationSummaryResult {
  overview: string;
  decisions: string[];
  tasks: string[];
  deadlines: string[];
  meetings: string[];
  unresolvedQuestions: string[];
}
