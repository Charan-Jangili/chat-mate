import React, { useMemo } from 'react';
import { Bot, ArrowRight } from 'lucide-react';
import type { AgentConfig, AgentLog, ConversationRef } from '../types/chatmate';

export function AgentsDashboard({
  agents,
  agentLogs,
  convRefs,
  onConfigureAgent,
}: {
  agents: AgentConfig[];
  agentLogs: AgentLog[];
  convRefs: ConversationRef[];
  onConfigureAgent: (convId: string) => void;
}) {
  const convMap = useMemo(() => {
    const map = new Map<string, string>();
    convRefs.forEach((r) => map.set(r.conversationId, r.title));
    return map;
  }, [convRefs]);

  const activeCount = agents.filter((a) => a.enabled && !a.manualTakeover && a.status === 'active').length;
  const expiredCount = agents.filter((a) => a.status === 'expired').length;
  const totalReplies = agents.reduce((acc, a) => acc + (a.replyCount || 0), 0);
  const humanPending = agentLogs.filter((l) => l.needsHumanAttention).length;

  return (
    <div className="flex-1 h-full overflow-y-auto bg-slate-50 dark:bg-[#0B141A] p-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold font-display text-slate-900 dark:text-white">
          AI Auto-Reply Agents
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage personal assistants scoped strictly to individual chats and groups.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Active agents', value: activeCount },
          { label: 'Expired agents', value: expiredCount },
          { label: 'Replies sent', value: totalReplies },
          { label: 'Pending human review', value: humanPending },
        ].map((k) => (
          <div key={k.label} className="bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">{k.label}</p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums">{k.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold font-display">Configured agents ({agents.length})</h2>
        </div>
        {agents.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <Bot className="w-8 h-8 mx-auto text-slate-400" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">No AI agents configured yet</p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Open any conversation and select the Agent tab on the right to configure approved context, facts, restricted topics, and schedules.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {agents.map((a) => (
              <div key={a.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {a.name}{' '}
                    <span className="font-normal text-xs text-slate-500">
                      · {convMap.get(a.conversationId) || 'Conversation'}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">{a.context || 'No context set'}</p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-400 capitalize">
                    Status: {a.status} · Tone: {a.responseTone} · Replies: {a.replyCount}/{a.maxReplies} · Min confidence: {Math.round(a.confidenceThreshold * 100)}%
                  </p>
                </div>
                <button
                  onClick={() => onConfigureAgent(a.conversationId)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-700 dark:text-teal-300 border border-teal-700/30 dark:border-teal-500/40 hover:bg-teal-50 dark:hover:bg-teal-900/20 rounded-lg shrink-0"
                >
                  Configure
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {agentLogs.length > 0 && (
        <div className="bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold font-display">Activity logs ({agentLogs.length})</h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {agentLogs.slice(0, 20).map((l) => (
              <div key={l.id} className="px-5 py-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold capitalize">{l.outcome.replace('_', ' ')}</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {Math.round(l.confidence * 100)}% confidence
                    {l.needsHumanAttention ? ' · Needs review' : ''}
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">Incoming: “{l.incomingText}”</p>
                {l.replyText && <p className="text-teal-700 dark:text-teal-300">Reply: “{l.replyText}”</p>}
                <p className="text-slate-400">{l.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
