import React, { useState } from 'react';
import { getInitials, safeUrl } from '../utils/helpers';

export function BrandLogo({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <rect width="36" height="36" rx="10" fill="#0F766E" />
      <path
        d="M10 12.5C10 11.12 11.12 10 12.5 10H23.5C24.88 10 26 11.12 26 12.5V20.5C26 21.88 24.88 23 23.5 23H15.5L10.5 27V22.5C10.18 22 10 21.28 10 20.5V12.5Z"
        stroke="white"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M14.5 16.5H21.5M14.5 19.5H18.5" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function Avatar({
  name,
  src,
  size = 'md',
  isGroup = false,
  online,
}: {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isGroup?: boolean;
  online?: boolean;
}) {
  const [imgError, setImgError] = useState(false);
  const validSrc = safeUrl(src);

  const sizeCls =
    size === 'xs'
      ? 'w-7 h-7 text-[11px]'
      : size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
      ? 'w-12 h-12 text-sm'
      : size === 'xl'
      ? 'w-16 h-16 text-lg'
      : 'w-10 h-10 text-xs';

  const bgPalette = isGroup
    ? 'bg-teal-700 text-white'
    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200';

  return (
    <div className={`relative shrink-0 ${sizeCls}`}>
      {validSrc && !imgError ? (
        <img
          src={validSrc}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full rounded-full object-cover border border-slate-200/70 dark:border-slate-700/70"
        />
      ) : (
        <div
          className={`w-full h-full rounded-full flex items-center justify-center font-semibold select-none ${bgPalette}`}
          aria-label={name}
        >
          {getInitials(name)}
        </div>
      )}
      {online === true && (
        <span
          className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#111B21]"
          title="Online"
        />
      )}
    </div>
  );
}

export function Toast({ message, tone = 'info', onClose }: { message: string; tone?: 'info' | 'error' | 'success'; onClose: () => void }) {
  const cls =
    tone === 'error'
      ? 'bg-rose-700 text-white'
      : tone === 'success'
      ? 'bg-teal-700 text-white'
      : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900';

  return (
    <div className="fixed bottom-5 right-5 z-50 max-w-sm">
      <div className={`flex items-center justify-between gap-4 px-4 py-3 rounded-lg shadow-lg text-sm ${cls}`}>
        <span>{message}</span>
        <button
          onClick={onClose}
          className="text-xs font-medium opacity-80 hover:opacity-100 whitespace-nowrap shrink-0"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
