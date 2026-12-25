import type {
  AgentConfig,
  AssistantCitation,
  ConversationSummaryResult,
  EventCategory,
  TaskPriority,
} from '../types/chatmate';

export interface AgentEvalResponse {
  shouldReply: boolean;
  replyText: string;
  confidence: number;
  matchedFact?: string;
  blockedTopic: boolean;
  needsHumanIntervention: boolean;
  reason: string;
}

export interface ExtractedTaskPayload {
  title: string;
  description?: string;
  responsibleName: string;
  assignAll?: boolean;
  deadlinePhrase: string;
  deadlineIso: string;
  priority: TaskPriority;
  isAmbiguous: boolean;
  confidence: number;
  reason: string;
}

export interface ExtractedEventPayload {
  title: string;
  description?: string;
  datePhrase: string;
  eventDateIso: string;
  startTime: string;
  endTime?: string;
  location: string;
  category: EventCategory;
  isAmbiguous: boolean;
  confidence: number;
  reason: string;
}

export interface ExtractedCompletionPayload {
  taskId: string;
  taskTitle: string;
  confidence: number;
  reason: string;
}

export interface ExtractionResponse {
  tasks: ExtractedTaskPayload[];
  events: ExtractedEventPayload[];
  completions: ExtractedCompletionPayload[];
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string })?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function evaluateAgentReply(params: {
  agent: AgentConfig;
  incomingMessage: string;
  senderName: string;
  conversationTitle: string;
}): Promise<AgentEvalResponse> {
  return postJson<AgentEvalResponse>('/api/ai/agent-reply', params);
}

export async function extractFromMessage(params: {
  messageText: string;
  senderName: string;
  messageTimestampIso: string;
  timezone: string;
  members: { displayName: string }[];
  existingTasks: { id: string; title: string; assignedToName?: string; status: string }[];
}): Promise<ExtractionResponse> {
  return postJson<ExtractionResponse>('/api/ai/extract', params);
}

export async function askAssistant(params: {
  question: string;
  currentUserName: string;
  timezone: string;
  messages: { id: string; conversationId: string; senderName: string; text: string; createdAt: string }[];
  tasks: {
    id: string;
    conversationId: string;
    title: string;
    assignedToName?: string;
    deadlineIso?: string;
    deadlinePhrase?: string;
    status: string;
    priority: string;
  }[];
  events: {
    id: string;
    conversationId: string;
    title: string;
    eventDateIso: string;
    startTime?: string;
    location?: string;
    category: string;
  }[];
}): Promise<{ answer: string; citations: AssistantCitation[] }> {
  return postJson('/api/ai/assistant', params);
}

export async function summarizeConversation(params: {
  conversationTitle: string;
  messages: { senderName: string; text: string; createdAt: string }[];
}): Promise<ConversationSummaryResult> {
  return postJson('/api/ai/summarize', params);
}
