import React, { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";

/** Read-only list of one club's announcements (public). */
export const ClubAnnouncements = ({ clubId, clubName }) => {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiFetch(`/api/clubs/${clubId}/announcements`)
      .then((data) => !cancelled && setItems(data.announcements))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [clubId]);

  if (error) return <p className="text-center text-orange-700 py-8">{error}</p>;
  if (!items) return <p className="text-center text-stone-500 py-8">Loading announcements...</p>;
  if (items.length === 0) {
    return <p className="text-center text-stone-500 py-8">{clubName} has not posted any announcements yet.</p>;
  }

  return (
    <div className="space-y-3">
      {items.map((a) => (
        <div key={a.id} className="glass-panel rounded-xl border-amber-200/60 bg-white/80 p-4 space-y-1">
          <h4 className="font-bold text-sm text-stone-900 font-serif">{a.title}</h4>
          <p className="text-xs text-stone-700 whitespace-pre-line leading-relaxed">{a.body}</p>
          <p className="text-[10px] text-stone-400 pt-1">
            {a.author} •{" "}
            {new Date(a.created_at).toLocaleString("en-GB", {
              timeZone: "Asia/Dhaka",
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit"
            })}
          </p>
        </div>
      ))}
    </div>
  );
};
