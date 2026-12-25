import { format, isToday, isTomorrow, isYesterday, isPast, parseISO } from 'date-fns';
import type { CalendarEvent, FirestoreTimestampLike } from '../types/chatmate';

export function normalizePhoneKey(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 15);
}

export function formatPhoneDisplay(raw: string): string {
  const digits = normalizePhoneKey(raw);
  if (!digits) return '';
  if (raw.trim().startsWith('+')) return raw.trim();
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return `+${digits}`;
}

export function isValidPhoneNumber(raw: string): boolean {
  const digits = normalizePhoneKey(raw);
  return digits.length >= 7 && digits.length <= 15;
}

export function generateId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function directConversationId(uidA: string, uidB: string): string {
  const pair = [uidA, uidB].sort();
  return `dm_${pair[0]}_${pair[1]}`.slice(0, 128);
}

export function tsToDate(ts?: FirestoreTimestampLike | null): Date | null {
  if (!ts) return null;
  if (typeof ts.toDate === 'function') return ts.toDate();
  return null;
}

export function formatChatTime(ts?: FirestoreTimestampLike | null): string {
  const d = tsToDate(ts);
  if (!d) return '';
  if (isToday(d)) return format(d, 'h:mm a');
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'MMM d');
}

export function formatMessageTime(ts?: FirestoreTimestampLike | null): string {
  const d = tsToDate(ts);
  if (!d) return 'Sending';
  return format(d, 'h:mm a');
}

export function formatDeadlineLabel(iso?: string, fallbackPhrase?: string): string {
  if (!iso) return fallbackPhrase || 'No deadline';
  try {
    const d = parseISO(iso);
    if (Number.isNaN(d.getTime())) return fallbackPhrase || iso;
    if (isToday(d)) return `Today, ${format(d, 'h:mm a')}`;
    if (isTomorrow(d)) return `Tomorrow, ${format(d, 'h:mm a')}`;
    if (isYesterday(d)) return `Yesterday, ${format(d, 'h:mm a')}`;
    return format(d, 'MMM d, h:mm a');
  } catch {
    return fallbackPhrase || iso;
  }
}

export function isOverdueIso(iso?: string, status?: string): boolean {
  if (!iso || status === 'completed' || status === 'cancelled') return false;
  try {
    const d = parseISO(iso);
    return !Number.isNaN(d.getTime()) && isPast(d);
  } catch {
    return false;
  }
}

export function clampStr(val: string | undefined | null, max: number): string {
  if (!val) return '';
  return String(val).slice(0, max);
}

export function safeUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function getInitials(name: string): string {
  const parts = (name || 'U').trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

export function exportEventsToIcs(events: CalendarEvent[]): void {
  const pad = (n: number) => String(n).padStart(2, '0');
  const toIcsDate = (d: Date) =>
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
      d.getUTCHours()
    )}${pad(d.getUTCMinutes())}00Z`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ChatMate AI//Smart Calendar//EN',
    'CALSCALE:GREGORIAN',
  ];

  for (const ev of events) {
    if (ev.confirmationStatus === 'cancelled') continue;
    let start = new Date();
    try {
      const parsed = parseISO(ev.eventDateIso);
      if (!Number.isNaN(parsed.getTime())) start = parsed;
    } catch {
      continue;
    }
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const esc = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}@chatmate-ai`);
    lines.push(`DTSTAMP:${toIcsDate(new Date())}`);
    lines.push(`DTSTART:${toIcsDate(start)}`);
    lines.push(`DTEND:${toIcsDate(end)}`);
    lines.push(`SUMMARY:${esc(ev.title)}`);
    if (ev.description) lines.push(`DESCRIPTION:${esc(ev.description)}`);
    if (ev.location) lines.push(`LOCATION:${esc(ev.location)}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'chatmate-events.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
