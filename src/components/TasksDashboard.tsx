import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  LayoutGrid,
  List,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  addTaskComment,
  createTask,
  deleteTask,
  subscribeTaskComments,
  updateTaskStatus,
} from '../services/firestoreService';
import { formatDeadlineLabel, isOverdueIso } from '../utils/helpers';
import type {
  ConversationRef,
  TaskComment,
  TaskItem,
  TaskPriority,
  TaskStatus,
  UserPrivate,
} from '../types/chatmate';

export function TasksDashboard({
  me,
  tasks,
  convRefs,
  onRefresh,
  onOpenConversation,
  onNotify,
}: {
  me: UserPrivate;
  tasks: TaskItem[];
  convRefs: ConversationRef[];
  onRefresh: () => void;
  onOpenConversation: (convId: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error' | 'success') => void;
}) {
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('kanban');
  const [filter, setFilter] = useState<'all' | 'mine' | 'pending' | 'in_progress' | 'completed' | 'overdue' | 'ai'>('all');
  const [search, setSearch] = useState('');
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newConvId, setNewConvId] = useState(convRefs[0]?.conversationId || '');
  const [newPriority, setNewPriority] = useState<TaskPriority>('medium');
  const [newDue, setNewDue] = useState('');
  const [newAssignee, setNewAssignee] = useState(me.displayName);

  useEffect(() => {
    if (!newConvId && convRefs[0]) setNewConvId(convRefs[0].conversationId);
  }, [convRefs, newConvId]);

  useEffect(() => {
    if (!selectedTask) {
      setComments([]);
      return;
    }
    return subscribeTaskComments(selectedTask.conversationId, selectedTask.id, setComments);
  }, [selectedTask]);

  const convTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    convRefs.forEach((r) => map.set(r.conversationId, r.title));
    return map;
  }, [convRefs]);

  const enrichedTasks = useMemo(
    () =>
      tasks.map((t) => ({
        ...t,
        effectiveStatus:
          t.status !== 'completed' && t.status !== 'cancelled' && isOverdueIso(t.deadlineIso, t.status)
            ? 'overdue'
            : t.status,
      })),
    [tasks]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedTasks
      .filter((t) => {
        if (filter === 'mine') return t.assignedToUid === me.uid || t.assignedToName === me.displayName;
        if (filter === 'pending') return t.effectiveStatus === 'pending' || t.effectiveStatus === 'assigned';
        if (filter === 'in_progress') return t.effectiveStatus === 'in_progress';
        if (filter === 'completed') return t.effectiveStatus === 'completed';
        if (filter === 'overdue') return t.effectiveStatus === 'overdue';
        if (filter === 'ai') return t.aiExtracted;
        return true;
      })
      .filter((t) => {
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          (t.assignedToName || '').toLowerCase().includes(q) ||
          (convTitleMap.get(t.conversationId) || '').toLowerCase().includes(q)
        );
      });
  }, [enrichedTasks, filter, search, me.uid, me.displayName, convTitleMap]);

  const stats = useMemo(() => {
    const total = enrichedTasks.length;
    const completed = enrichedTasks.filter((t) => t.effectiveStatus === 'completed').length;
    const overdue = enrichedTasks.filter((t) => t.effectiveStatus === 'overdue').length;
    const pending = enrichedTasks.filter(
      (t) => t.effectiveStatus === 'pending' || t.effectiveStatus === 'assigned' || t.effectiveStatus === 'in_progress'
    ).length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, overdue, pending, pct };
  }, [enrichedTasks]);

  const memberChartData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of enrichedTasks) {
      const name = (t.assignedToName || 'Unassigned').split(' ')[0];
      counts[name] = (counts[name] || 0) + 1;
    }
    return Object.entries(counts)
      .slice(0, 6)
      .map(([name, count]) => ({ name, count }));
  }, [enrichedTasks]);

  async function handleToggleComplete(t: TaskItem) {
    const next: TaskStatus = t.status === 'completed' ? 'pending' : 'completed';
    await updateTaskStatus(t.conversationId, t.id, next, { uid: me.uid, displayName: me.displayName });
    onNotify(next === 'completed' ? 'Task marked completed' : 'Task reopened', 'success');
    onRefresh();
  }

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newConvId) return;
    try {
      await createTask(newConvId, {
        title: newTitle.trim(),
        description: newDesc.trim(),
        createdBy: me.uid,
        createdByName: me.displayName,
        assignedToUid: newAssignee === me.displayName ? me.uid : '',
        assignedToName: newAssignee.trim(),
        deadlineIso: newDue ? new Date(newDue).toISOString() : '',
        deadlinePhrase: newDue ? newDue.replace('T', ' ') : '',
        priority: newPriority,
      });
      setShowCreate(false);
      setNewTitle('');
      setNewDesc('');
      setNewDue('');
      onNotify('Task created', 'success');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create task.', 'error');
    }
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTask || !commentText.trim()) return;
    await addTaskComment(selectedTask.conversationId, selectedTask.id, { uid: me.uid, displayName: me.displayName }, commentText);
    setCommentText('');
  }

  const columns: { id: string; label: string; statuses: string[] }[] = [
    { id: 'todo', label: 'Pending / Assigned', statuses: ['pending', 'assigned', 'blocked'] },
    { id: 'progress', label: 'In Progress', statuses: ['in_progress'] },
    { id: 'overdue', label: 'Overdue', statuses: ['overdue'] },
    { id: 'done', label: 'Completed', statuses: ['completed'] },
  ];

  return (
    <div className="flex-1 h-full overflow-y-auto bg-slate-50 dark:bg-[#0B141A] p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold font-display text-slate-900 dark:text-white">
            Shared Task Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            All tasks extracted and assigned across your private chats and groups.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center p-1 bg-slate-200/70 dark:bg-[#202C33] rounded-lg">
            <button
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-[#111B21] text-teal-700 dark:text-teal-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Kanban
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-[#111B21] text-teal-700 dark:text-teal-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              List
            </button>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            disabled={convRefs.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            New task
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Total tasks', value: stats.total, tone: 'text-slate-900 dark:text-white' },
          { label: 'Open / active', value: stats.pending, tone: 'text-teal-700 dark:text-teal-300' },
          { label: 'Completed', value: stats.completed, tone: 'text-emerald-700 dark:text-emerald-400' },
          { label: 'Overdue', value: stats.overdue, tone: 'text-rose-700 dark:text-rose-400' },
          { label: 'Completion', value: `${stats.pct}%`, tone: 'text-slate-900 dark:text-white' },
        ].map((k) => (
          <div
            key={k.label}
            className="bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{k.label}</p>
            <p className={`mt-1 text-2xl font-bold font-mono tabular-nums ${k.tone}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          {([
            ['all', 'All'],
            ['mine', 'My tasks'],
            ['pending', 'Pending'],
            ['in_progress', 'In progress'],
            ['overdue', 'Overdue'],
            ['completed', 'Completed'],
            ['ai', 'AI-extracted'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                filter === key
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#202C33]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks or assignees"
            className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/30"
          />
        </div>
      </div>

      {/* Main Content */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {columns.map((col) => {
            const colTasks = filtered.filter((t) => col.statuses.includes(t.effectiveStatus));
            return (
              <div
                key={col.id}
                className="bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 px-1">
                  <span>{col.label}</span>
                  <span className="font-mono tabular-nums text-slate-400">{colTasks.length}</span>
                </div>
                <div className="space-y-2.5">
                  {colTasks.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-6">No tasks</p>
                  ) : (
                    colTasks.map((t) => (
                      <div
                        key={t.id}
                        onClick={() => setSelectedTask(t)}
                        className="p-3 rounded-lg bg-slate-50 dark:bg-[#202C33] hover:bg-slate-100 dark:hover:bg-[#26343d] cursor-pointer space-y-2 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className={`text-xs font-semibold leading-snug ${t.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
                            {t.title}
                          </p>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleComplete(t);
                            }}
                            className={`w-4 h-4 mt-0.5 rounded border flex items-center justify-center shrink-0 ${
                              t.status === 'completed'
                                ? 'bg-teal-700 border-teal-700 text-white'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {t.status === 'completed' && <Check className="w-3 h-3" />}
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {[t.assignedToName || 'Unassigned', t.priority, t.aiExtracted ? 'AI' : ''].filter(Boolean).join(' · ')}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {formatDeadlineLabel(t.deadlineIso, t.deadlinePhrase)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Task</th>
                <th className="py-3 px-4">Chat / Group</th>
                <th className="py-3 px-4">Assignee</th>
                <th className="py-3 px-4">Deadline</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No matching tasks found.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-[#202C33]/50">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                      <button onClick={() => setSelectedTask(t)} className="hover:underline text-left">
                        {t.title}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      <button
                        onClick={() => onOpenConversation(t.conversationId)}
                        className="hover:text-teal-700 dark:hover:text-teal-300"
                      >
                        {convTitleMap.get(t.conversationId) || 'Conversation'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{t.assignedToName || 'Unassigned'}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-500">
                      {formatDeadlineLabel(t.deadlineIso, t.deadlinePhrase)}
                    </td>
                    <td className="py-3 px-4 capitalize text-slate-600 dark:text-slate-300">{t.priority}</td>
                    <td className="py-3 px-4 capitalize text-slate-700 dark:text-slate-200">
                      {t.effectiveStatus.replace('_', ' ')}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => handleToggleComplete(t)}
                        className="text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline"
                      >
                        {t.status === 'completed' ? 'Reopen' : 'Complete'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Tasks per member chart */}
      {memberChartData.length > 0 && (
        <div className="bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold font-display mb-4">Tasks by member</h3>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={memberChartData}>
                <XAxis dataKey="name" tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <Tooltip />
                <Bar dataKey="count" fill="#0F766E" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Task detail modal with comments */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold font-display">{selectedTask.title}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  {[
                    convTitleMap.get(selectedTask.conversationId),
                    selectedTask.assignedToName || 'Unassigned',
                    selectedTask.priority,
                    selectedTask.status.replace('_', ' '),
                  ].filter(Boolean).join(' · ')}
                </p>
              </div>
              <button onClick={() => setSelectedTask(null)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedTask.description && (
              <p className="text-sm text-slate-600 dark:text-slate-300">{selectedTask.description}</p>
            )}
            {selectedTask.sourceMessageText && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#202C33] text-xs text-slate-600 dark:text-slate-300">
                <p className="font-semibold mb-1">Source message</p>
                <p>“{selectedTask.sourceMessageText}”</p>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                onClick={() => handleToggleComplete(selectedTask)}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                {selectedTask.status === 'completed' ? 'Reopen task' : 'Mark completed'}
              </button>
              <button
                onClick={() => {
                  onOpenConversation(selectedTask.conversationId);
                  setSelectedTask(null);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Open chat
              </button>
              <button
                onClick={async () => {
                  await deleteTask(selectedTask.conversationId, selectedTask.id);
                  setSelectedTask(null);
                  onRefresh();
                }}
                className="ml-auto p-1.5 text-slate-400 hover:text-rose-600"
                title="Delete task"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <h4 className="text-xs font-semibold">Comments ({comments.length})</h4>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {comments.map((c) => (
                  <div key={c.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#202C33] text-xs">
                    <span className="font-semibold">{c.authorName}: </span>
                    <span className="text-slate-600 dark:text-slate-300">{c.text}</span>
                  </div>
                ))}
              </div>
              <form onSubmit={handleAddComment} className="flex gap-2">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment..."
                  className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg"
                >
                  Post
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Create Task Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form
            onSubmit={handleCreateTask}
            className="w-full max-w-md bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3"
          >
            <h3 className="text-base font-bold font-display">Create task</h3>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Task title"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <textarea
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              rows={2}
              placeholder="Description (optional)"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <select
              value={newConvId}
              onChange={(e) => setNewConvId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {convRefs.map((r) => (
                <option key={r.conversationId} value={r.conversationId}>{r.title}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={newAssignee}
                onChange={(e) => setNewAssignee(e.target.value)}
                placeholder="Assignee name"
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <input
              type="datetime-local"
              value={newDue}
              onChange={(e) => setNewDue(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-2 text-xs text-slate-500">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg">
                Create task
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
