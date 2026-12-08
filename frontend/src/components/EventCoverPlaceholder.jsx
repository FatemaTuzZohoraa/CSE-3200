import React from 'react';
import { Calendar } from 'lucide-react';

/**
 * Decorative cover shown when an event has no uploaded image.
 *
 * It reuses the same warm gradient and floating white letter-tile language as
 * ClubCard's no-image fallback, with an event calendar badge in place of the
 * club initial. Uploaded event posters are never touched by this component.
 */
export const EventCoverPlaceholder = ({ className = '' }) => (
  <div
    aria-hidden="true"
    data-testid="event-cover-placeholder"
    className={`absolute inset-0 overflow-hidden bg-gradient-to-br from-amber-200 via-orange-200 to-amber-300 ${className}`}
  >
    {/* Soft floating glows keep the empty banner feeling warm and intentional. */}
    <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/30 blur-2xl" />
    <div className="absolute -bottom-10 -left-8 h-36 w-36 rounded-full bg-fall-500/20 blur-2xl" />

    {/* The floating box mirrors the club placeholder's white tile + gradient face. */}
    <div className="absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 -rotate-3 items-center justify-center rounded-2xl border border-amber-900/10 bg-white p-1.5 shadow-md transition-transform duration-500 group-hover:rotate-0 group-hover:scale-105">
      <div className="flex h-full w-full flex-col items-center justify-center rounded-xl bg-gradient-to-br from-fall-600 to-amber-800 text-white">
        <Calendar className="h-7 w-7" />
        <span className="mt-0.5 text-[9px] font-extrabold uppercase tracking-widest">Event</span>
      </div>
    </div>
  </div>
);
