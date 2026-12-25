import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.use(express.json({ limit: '2mb' }));

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function safeJsonParse(raw: string | undefined, fallback: unknown) {
  if (!raw) return fallback;
  const trimmed = raw.trim().replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    return fallback;
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
});

// 1. Personal AI Auto-Reply Agent
app.post('/api/ai/agent-reply', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({ error: 'AI service key is not configured on the server.' });
    }

    const { agent, incomingMessage, senderName, conversationTitle } = req.body || {};
    if (!agent || typeof incomingMessage !== 'string' || !incomingMessage.trim()) {
      return res.status(400).json({ error: 'Agent configuration and incomingMessage are required.' });
    }

    const prompt = [
      `Evaluate the following incoming message strictly using ONLY the owner's approved context, known facts, and FAQs.`,
      `Conversation: ${String(conversationTitle || 'Direct Chat').slice(0, 120)}`,
      `Sender: ${String(senderName || 'Contact').slice(0, 80)}`,
      `Incoming Message: "${incomingMessage.slice(0, 1500)}"`,
      ``,
      `Agent Name: ${String(agent.name || 'Personal Assistant').slice(0, 80)}`,
      `Owner Context: ${String(agent.context || '').slice(0, 2000)}`,
      `Known Facts: ${String(agent.knownFacts || '').slice(0, 2000)}`,
      `FAQs: ${String(agent.faqs || '').slice(0, 2000)}`,
      `Allowed Topics: ${String(agent.allowedTopics || 'Any listed in context').slice(0, 600)}`,
      `Restricted Topics: ${String(agent.restrictedTopics || 'None specified').slice(0, 600)}`,
      `Response Language: ${String(agent.responseLanguage || 'English').slice(0, 40)}`,
      `Tone: ${String(agent.responseTone || 'professional').slice(0, 40)}`,
      `Unknown Fallback Message: ${String(agent.unknownFallback || 'I will get back to you shortly.').slice(0, 400)}`,
      `Disclose AI Assistant: ${agent.discloseAi ? 'Yes (include a brief natural note that you are replying as the owner’s automated assistant)' : 'No'}`,
      ``,
      `SAFETY RULES:`,
      `1. Never invent personal information, dates, commitments, grades, passwords, or promises not explicitly stated in Context/Facts/FAQs.`,
      `2. If the incoming message touches any Restricted Topic, set blockedTopic=true, shouldReply=false, needsHumanIntervention=true.`,
      `3. If the question cannot be answered strictly from the provided information, set needsHumanIntervention=true, confidence <= 0.4, and use the Unknown Fallback Message.`,
      `4. Keep replyText concise, natural, and grounded in the facts provided.`,
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: 'You are a strict, grounded personal auto-reply safety engine for ChatMate AI. Return only structured JSON.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            shouldReply: { type: 'boolean' },
            replyText: { type: 'string' },
            confidence: { type: 'number' },
            matchedFact: { type: 'string' },
            blockedTopic: { type: 'boolean' },
            needsHumanIntervention: { type: 'boolean' },
            reason: { type: 'string' },
          },
          required: ['shouldReply', 'replyText', 'confidence', 'blockedTopic', 'needsHumanIntervention', 'reason'],
        },
      },
    });

    const parsed = safeJsonParse(interaction.output_text, null) as Record<string, unknown> | null;
    if (!parsed) {
      return res.status(502).json({ error: 'Model returned an unparseable response.' });
    }
    return res.json(parsed);
  } catch (err) {
    console.error('Agent reply error:', err);
    const message = err instanceof Error ? err.message : 'Failed to evaluate AI agent reply.';
    return res.status(500).json({ error: message });
  }
});

// 2. Smart Task, Date/Time, Event & Completion Extraction
app.post('/api/ai/extract', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({ error: 'AI service key is not configured on the server.' });
    }

    const { messageText, senderName, messageTimestampIso, timezone, members, existingTasks } = req.body || {};
    if (typeof messageText !== 'string' || !messageText.trim()) {
      return res.status(400).json({ error: 'messageText is required.' });
    }

    const tz = String(timezone || 'Asia/Kolkata').slice(0, 64);
    const refTime = String(messageTimestampIso || new Date().toISOString()).slice(0, 64);
    const memberNames = Array.isArray(members)
      ? members.slice(0, 30).map((m: { displayName?: string }) => String(m?.displayName || '').slice(0, 60)).filter(Boolean)
      : [];
    const openTasks = Array.isArray(existingTasks)
      ? existingTasks.slice(0, 25).map((t: { id?: string; title?: string; assignedToName?: string; status?: string }) => ({
          id: String(t?.id || '').slice(0, 128),
          title: String(t?.title || '').slice(0, 140),
          assignedToName: String(t?.assignedToName || '').slice(0, 60),
          status: String(t?.status || '').slice(0, 30),
        }))
      : [];

    const prompt = [
      `Analyze the chat message and extract ONLY concrete, genuinely mentioned:`,
      `1. Actionable tasks`,
      `2. Scheduled events / meetings / exams / reviews / deadlines / appointments`,
      `3. Task completion updates matching existing open tasks`,
      ``,
      `Reference message timestamp (UTC ISO): ${refTime}`,
      `Timezone for relative date resolution: ${tz}`,
      `Sender: ${String(senderName || 'Member').slice(0, 80)}`,
      `Conversation Members: ${memberNames.join(', ') || 'None provided'}`,
      `Existing Open Tasks: ${JSON.stringify(openTasks)}`,
      ``,
      `Message Text: "${messageText.slice(0, 2500)}"`,
      ``,
      `CRITICAL RULES:`,
      `- Never invent missing people or missing deadlines.`,
      `- Never turn vague words like "soon", "later", or "eventually" into exact timestamps; leave deadlineIso/eventDateIso empty and set isAmbiguous=true.`,
      `- Always preserve the original date phrase (e.g., "Friday", "tomorrow evening", "15 January at 10 AM").`,
      `- Resolve clear relative dates ("today", "tomorrow", "day after tomorrow", "this Friday", "next Monday", "at 5 PM", "in two days", "end of this month") into ISO-8601 strings relative to ${refTime} in ${tz}.`,
      `- If the message says "I will...", responsibleName is the Sender ("${String(senderName || '').slice(0, 80)}").`,
      `- If the message says "Everyone...", set assignAll=true and responsibleName="Everyone".`,
      `- Return empty arrays if the message is casual chat with no task, event, or completion update.`,
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: 'You are ChatMate AI Smart Extraction engine. Extract structured tasks, events, and completions accurately without hallucinating details.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            tasks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  description: { type: 'string' },
                  responsibleName: { type: 'string' },
                  assignAll: { type: 'boolean' },
                  deadlinePhrase: { type: 'string' },
                  deadlineIso: { type: 'string' },
                  priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
                  isAmbiguous: { type: 'boolean' },
                  confidence: { type: 'number' },
                  reason: { type: 'string' },
                },
                required: ['title', 'responsibleName', 'deadlinePhrase', 'deadlineIso', 'priority', 'isAmbiguous', 'confidence', 'reason'],
              },
            },
            events: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  description: { type: 'string' },
                  datePhrase: { type: 'string' },
                  eventDateIso: { type: 'string' },
                  startTime: { type: 'string' },
                  endTime: { type: 'string' },
                  location: { type: 'string' },
                  category: { type: 'string', enum: ['meeting', 'interview', 'review', 'exam', 'submission', 'birthday', 'appointment', 'discussion', 'travel', 'conference', 'payment', 'deadline', 'celebration', 'other'] },
                  isAmbiguous: { type: 'boolean' },
                  confidence: { type: 'number' },
                  reason: { type: 'string' },
                },
                required: ['title', 'datePhrase', 'eventDateIso', 'startTime', 'location', 'category', 'isAmbiguous', 'confidence', 'reason'],
              },
            },
            completions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  taskId: { type: 'string' },
                  taskTitle: { type: 'string' },
                  confidence: { type: 'number' },
                  reason: { type: 'string' },
                },
                required: ['taskId', 'taskTitle', 'confidence', 'reason'],
              },
            },
          },
          required: ['tasks', 'events', 'completions'],
        },
      },
    });

    const parsed = safeJsonParse(interaction.output_text, null);
    if (!parsed) {
      return res.status(502).json({ error: 'Model returned an unparseable extraction result.' });
    }
    return res.json(parsed);
  } catch (err) {
    console.error('Extraction error:', err);
    const message = err instanceof Error ? err.message : 'Failed to extract tasks and events.';
    return res.status(500).json({ error: message });
  }
});

// 3. AI Chat Assistant (Grounded over real user data)
app.post('/api/ai/assistant', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({ error: 'AI service key is not configured on the server.' });
    }

    const { question, currentUserName, timezone, messages, tasks, events } = req.body || {};
    if (typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'question is required.' });
    }

    const safeMessages = Array.isArray(messages) ? messages.slice(0, 60) : [];
    const safeTasks = Array.isArray(tasks) ? tasks.slice(0, 60) : [];
    const safeEvents = Array.isArray(events) ? events.slice(0, 40) : [];

    const prompt = [
      `Current User: ${String(currentUserName || 'User').slice(0, 80)}`,
      `Timezone: ${String(timezone || 'Asia/Kolkata').slice(0, 64)}`,
      `Today (ISO): ${new Date().toISOString()}`,
      ``,
      `User Question: "${question.slice(0, 800)}"`,
      ``,
      `Authorized Messages (JSON):`,
      JSON.stringify(safeMessages),
      ``,
      `Authorized Tasks (JSON):`,
      JSON.stringify(safeTasks),
      ``,
      `Authorized Events (JSON):`,
      JSON.stringify(safeEvents),
      ``,
      `Answer strictly from the authorized data above. Do not fabricate tasks, events, or quotes. If information is missing, clearly say so. Include relevant citations with exact ids and conversationId so the UI can link directly to them.`,
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: 'You are ChatMate Assistant. Give concise, helpful, strictly grounded answers over the user’s real messages, tasks, and events.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            answer: { type: 'string' },
            citations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  type: { type: 'string', enum: ['message', 'task', 'event'] },
                  id: { type: 'string' },
                  conversationId: { type: 'string' },
                  label: { type: 'string' },
                  snippet: { type: 'string' },
                },
                required: ['type', 'id', 'conversationId', 'label', 'snippet'],
              },
            },
          },
          required: ['answer', 'citations'],
        },
      },
    });

    const parsed = safeJsonParse(interaction.output_text, null);
    if (!parsed) {
      return res.status(502).json({ error: 'Model returned an unparseable assistant answer.' });
    }
    return res.json(parsed);
  } catch (err) {
    console.error('Assistant error:', err);
    const message = err instanceof Error ? err.message : 'Failed to answer question.';
    return res.status(500).json({ error: message });
  }
});

// 4. Conversation Summary
app.post('/api/ai/summarize', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({ error: 'AI service key is not configured on the server.' });
    }

    const { conversationTitle, messages } = req.body || {};
    const safeMessages = Array.isArray(messages) ? messages.slice(-80) : [];
    if (safeMessages.length === 0) {
      return res.status(400).json({ error: 'No messages available to summarize.' });
    }

    const prompt = [
      `Summarize this conversation: "${String(conversationTitle || 'Chat').slice(0, 120)}".`,
      `Messages:`,
      JSON.stringify(safeMessages),
      ``,
      `Identify strictly from the messages: key decisions, tasks, responsibilities, deadlines, meetings/events, unresolved questions, and important updates.`,
    ].join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction: 'You produce crisp, factual conversation summaries grounded only in the provided chat history.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            overview: { type: 'string' },
            decisions: { type: 'array', items: { type: 'string' } },
            tasks: { type: 'array', items: { type: 'string' } },
            deadlines: { type: 'array', items: { type: 'string' } },
            meetings: { type: 'array', items: { type: 'string' } },
            unresolvedQuestions: { type: 'array', items: { type: 'string' } },
          },
          required: ['overview', 'decisions', 'tasks', 'deadlines', 'meetings', 'unresolvedQuestions'],
        },
      },
    });

    const parsed = safeJsonParse(interaction.output_text, null);
    if (!parsed) {
      return res.status(502).json({ error: 'Model returned an unparseable summary.' });
    }
    return res.json(parsed);
  } catch (err) {
    console.error('Summary error:', err);
    const message = err instanceof Error ? err.message : 'Failed to summarize conversation.';
    return res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ChatMate AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
