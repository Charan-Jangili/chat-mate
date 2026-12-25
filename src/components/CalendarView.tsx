import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { createEvent, deleteEvent, updateEventStatus } from '../services/firestoreService';
import { exportEventsToIcs, formatDeadlineLabel } from '../utils/helpers';
import type { CalendarEvent, ConversationRef, EventCategory, UserPrivate } from '../types/chatmate';

export function CalendarView({
  me,
  events,
  convRefs,
  onRefresh,
  onOpenConversation,
  onNotify,
}: {
  me: UserPrivate;
  events: CalendarEvent[];
  convRefs: ConversationRef[];
  onRefresh: () => void;
  onOpenConversation: (convId: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error' | 'success') => void;
}) {
  const [mode, setMode] = useState<'month' | 'week' | 'day'>('month');
  const [cursor, setCursor] = useState(new Date());
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState('');
  const [convId, setConvId] = useState(convRefs[0]?.conversationId || '');
  const [dateIso, setDateIso] = useState('');
  const [startTime, setStartTime] = useState('10:00 AM');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState<EventCategory>('meeting');

  const convTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    convRefs.forEach((r) => map.set(r.conversationId, r.title));
    return map;
  }, [convRefs]);

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor));
    const end = endOfWeek(endOfMonth(cursor));
    const days: Date[] = [];
    let d = start;
    while (d <= end) {
      days.push(d);
      d = addDays(d, 1);
    }
    return days;
  }, [cursor]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(cursor);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [cursor]);

  function eventsForDay(day: Date): CalendarEvent[] {
    return events.filter((ev) => {
      if (ev.confirmationStatus === 'cancelled') return false;
      try {
        return isSameDay(parseISO(ev.eventDateIso), day);
      } catch {
        return false;
      }
    });
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !dateIso || !(convId || convRefs[0]?.conversationId)) return;
    const targetConv = convId || convRefs[0].conversationId;
    try {
      await createEvent(targetConv, {
        title: title.trim(),
        eventDateIso: new Date(dateIso).toISOString(),
        startTime: startTime.trim(),
        timezone: me.timezone || 'Asia/Kolkata',
        location: location.trim(),
        category,
        organizerName: me.displayName,
        createdBy: me.uid,
      });
      setTitle('');
      setLocation('');
      setDateIso('');
      setShowCreate(false);
      onNotify('Event added to calendar', 'success');
      onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create event.', 'error');
    }
  }

  const upcomingEvents = useMemo(
    () =>
      [...events]
        .filter((e) => e.confirmationStatus !== 'cancelled')
        .sort((a, b) => a.eventDateIso.localeCompare(b.eventDateIso)),
    [events]
  );

  return (
    <div className="flex-1 h-full overflow-y-auto bg-slate-50 dark:bg-[#0B141A] p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold font-display text-slate-900 dark:text-white">
            Smart Calendar & Events
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Meetings, reviews, exams, and deadlines extracted across your conversations ({me.timezone}).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => exportEventsToIcs(events)}
            disabled={events.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 disabled:opacity-50 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            Export ICS
          </button>
          <button
            onClick={() => setShowCreate(true)}
            disabled={convRefs.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            New event
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() =>
              setCursor(mode === 'month' ? subMonths(cursor, 1) : addDays(cursor, mode === 'week' ? -7 : -1))
            }
            className="p-2 bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-semibold font-display min-w-[160px] text-center">
            {mode === 'day' ? format(cursor, 'EEEE, MMM d, yyyy') : format(cursor, 'MMMM yyyy')}
          </span>
          <button
            onClick={() =>
              setCursor(mode === 'month' ? addMonths(cursor, 1) : addDays(cursor, mode === 'week' ? 7 : 1))
            }
            className="p-2 bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => setCursor(new Date())}
            className="px-3 py-1.5 text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline"
          >
            Today
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-lg">
          {(['month', 'week', 'day'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`px-3 py-1.5 text-xs font-medium capitalize rounded-md ${
                mode === m ? 'bg-teal-700 text-white' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Calendar Grid */}
        <div className="xl:col-span-8 bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {mode === 'month' && (
            <>
              <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 text-center py-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
                {monthDays.map((day) => {
                  const dayEvents = eventsForDay(day);
                  const today = isSameDay(day, new Date());
                  const inMonth = isSameMonth(day, cursor);
                  return (
                    <div
                      key={day.toISOString()}
                      className={`min-h-[92px] p-2 ${
                        inMonth ? '' : 'bg-slate-50/60 dark:bg-[#0B141A]/50 opacity-50'
                      }`}
                    >
                      <span
                        className={`inline-flex w-6 h-6 items-center justify-center text-xs font-mono tabular-nums rounded-full ${
                          today ? 'bg-teal-700 text-white font-semibold' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {format(day, 'd')}
                      </span>
                      <div className="mt-1 space-y-1">
                        {dayEvents.slice(0, 2).map((ev) => (
                          <button
                            key={ev.id}
                            onClick={() => onOpenConversation(ev.conversationId)}
                            className="w-full text-left px-1.5 py-0.5 text-[10px] font-medium bg-teal-50 dark:bg-teal-900/40 text-teal-900 dark:text-teal-200 rounded truncate"
                          >
                            {ev.title}
                          </button>
                        ))}
                        {dayEvents.length > 2 && (
                          <p className="text-[10px] text-slate-400 px-1">+{dayEvents.length - 2} more</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {mode === 'week' && (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {weekDays.map((day) => {
                const dayEvents = eventsForDay(day);
                return (
                  <div key={day.toISOString()} className="p-4 flex items-start gap-4">
                    <div className="w-20 shrink-0">
                      <p className="text-xs font-semibold text-slate-500">{format(day, 'EEE')}</p>
                      <p className="text-lg font-bold font-mono tabular-nums">{format(day, 'd MMM')}</p>
                    </div>
                    <div className="flex-1 space-y-2">
                      {dayEvents.length === 0 ? (
                        <p className="text-xs text-slate-400">No events</p>
                      ) : (
                        dayEvents.map((ev) => (
                          <div key={ev.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#202C33] text-xs">
                            <p className="font-semibold">{ev.title}</p>
                            <p className="text-slate-500 mt-0.5">
                              {[ev.startTime, ev.location, ev.category].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {mode === 'day' && (
            <div className="p-6 space-y-3">
              {eventsForDay(cursor).length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-10">No events scheduled for this day.</p>
              ) : (
                eventsForDay(cursor).map((ev) => (
                  <div key={ev.id} className="p-4 rounded-xl bg-slate-50 dark:bg-[#202C33] space-y-1">
                    <p className="text-sm font-semibold">{ev.title}</p>
                    <p className="text-xs text-slate-500">
                      {[ev.startTime, ev.location, ev.category, convTitleMap.get(ev.conversationId)]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {ev.description && <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">{ev.description}</p>}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Upcoming list */}
        <div className="xl:col-span-4 bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 h-fit">
          <h3 className="text-sm font-semibold font-display">Upcoming events ({upcomingEvents.length})</h3>
          {upcomingEvents.length === 0 ? (
            <p className="text-xs text-slate-500">No upcoming events yet. Extract dates directly from any chat message.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingEvents.map((ev) => (
                <div key={ev.id} className="py-3 space-y-1 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      onClick={() => onOpenConversation(ev.conversationId)}
                      className="font-semibold text-left hover:text-teal-700 dark:hover:text-teal-300"
                    >
                      {ev.title}
                    </button>
                    <button
                      onClick={async () => {
                        await deleteEvent(ev.conversationId, ev.id);
                        onRefresh();
                      }}
                      className="text-slate-400 hover:text-rose-600 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="font-mono tabular-nums text-[11px] text-slate-500">
                    {formatDeadlineLabel(ev.eventDateIso, ev.datePhrase)}
                    {ev.startTime ? ` · ${ev.startTime}` : ''}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {[ev.location, ev.category, ev.confirmationStatus].filter(Boolean).join(' · ')}
                  </p>
                  {ev.confirmationStatus === 'suggested' && (
                    <div className="flex gap-3 pt-1">
                      <button
                        onClick={async () => {
                          await updateEventStatus(ev.conversationId, ev.id, 'confirmed');
                          onRefresh();
                        }}
                        className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline"
                      >
                        Confirm
                      </button>
                      <button
                        onClick={async () => {
                          await updateEventStatus(ev.conversationId, ev.id, 'cancelled');
                          onRefresh();
                        }}
                        className="text-[11px] text-slate-500 hover:text-rose-600"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold font-display">Create event</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Event title (e.g. Project Review)"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <select
              value={convId}
              onChange={(e) => setConvId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {convRefs.map((r) => (
                <option key={r.conversationId} value={r.conversationId}>{r.title}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="datetime-local"
                required
                value={dateIso}
                onChange={(e) => setDateIso(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg font-mono"
              />
              <input
                type="text"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                placeholder="10:00 AM"
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Location"
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as EventCategory)}
                className="px-3 py-2 text-sm bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="meeting">Meeting</option>
                <option value="review">Project Review</option>
                <option value="interview">Interview</option>
                <option value="exam">Exam</option>
                <option value="submission">Submission</option>
                <option value="appointment">Appointment</option>
                <option value="conference">Conference</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-2 text-xs text-slate-500">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg">
                Save event
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
