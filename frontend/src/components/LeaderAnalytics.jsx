import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "../lib/api";
import { ChartCard } from "./AdminAnalytics";
import { Sparkles, Crown, MapPin, Calendar } from "lucide-react";

const fmt = (iso) =>
  new Date(iso).toLocaleString("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });

/** Leader dashboard: one block per club the user presides over. Renders nothing for non-leaders. */
export const LeaderAnalytics = () => {
  const [clubs, setClubs] = useState([]);

  useEffect(() => {
    apiFetch("/api/analytics/leader")
      .then((data) => setClubs(data.clubs))
      .catch(() => setClubs([]));
  }, []);

  if (clubs.length === 0) return null;

  return (
    <section data-testid="leader-analytics" className="space-y-6">
      {clubs.map(({ club, stats, events, memberGrowth }) => (
        <div key={club.id} data-testid={`leader-club-${club.id}`} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-stone-900 font-serif flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-700" />
              {club.name}
            </h2>
            <Link to={`/clubs/${club.id}/manage`} className="text-xs font-bold text-amber-800 hover:underline">
              Manage club
            </Link>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            {[
              ["Members", stats.members],
              ["Pending applications", stats.pending_applications],
              ["Events hosted", stats.events]
            ].map(([label, value]) => (
              <div key={label} data-testid={`leader-stat-${label.toLowerCase().replace(/\s+/g, "-")}`} className="glass-panel rounded-xl border-stone-200 bg-white p-3">
                <p className="text-xl font-extrabold text-stone-900 font-serif">{value}</p>
                <p className="text-[11px] text-stone-500">{label}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartCard testId="leader-chart-member-growth" title="New members per month">
              <BarChart data={memberGrowth}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7d9c4" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="joined" name="Joined" fill="#ea580c" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartCard>

            <ChartCard testId="leader-chart-events" title="Event registrations vs attendance" empty={events.length === 0}>
              <BarChart data={events}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7d9c4" />
                <XAxis dataKey="title" tick={{ fontSize: 9 }} tickFormatter={(t) => (t.length > 12 ? `${t.slice(0, 11)}…` : t)} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="confirmed" name="Confirmed" fill="#d97706" radius={[4, 4, 0, 0]} />
                <Bar dataKey="attended" name="Attended" fill="#78350f" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartCard>
          </div>
        </div>
      ))}
    </section>
  );
};

/** "Recommended for you": events scored by GET /api/recommendations/events, each with its reason. */
export const RecommendedEvents = () => {
  const [events, setEvents] = useState(null);

  useEffect(() => {
    apiFetch("/api/recommendations/events")
      .then((data) => setEvents(data.events))
      .catch(() => setEvents([]));
  }, []);

  if (events === null) return null;

  return (
    <section data-testid="recommended-events" className="space-y-3">
      <h2 className="font-bold text-stone-900 font-serif flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-amber-700" />
        Recommended for you
      </h2>

      {events.length === 0 ? (
        <div data-testid="recommended-events-empty" className="glass-panel p-6 rounded-2xl text-center text-stone-500 text-xs">
          No upcoming events to suggest right now. Join a club to get better suggestions.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {events.map((e) => (
            <Link
              key={e.id}
              data-testid={`recommended-event-${e.id}`}
              to="/events"
              className="glass-panel rounded-2xl border-stone-200 bg-white p-4 space-y-1.5 hover:border-amber-400 transition-all"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-bold text-sm text-stone-900 font-serif">{e.title}</h3>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-800 text-white shrink-0">
                  {e.fee > 0 ? `${e.fee} BDT` : "FREE"}
                </span>
              </div>
              <p className="text-[11px] text-stone-600 flex flex-wrap gap-x-3">
                <span className="flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-amber-700" /> {fmt(e.start_at)}
                </span>
                <span className="flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-orange-700" /> {e.venue}
                </span>
              </p>
              <p className="text-[11px] text-amber-900 font-semibold">
                {e.club_name} • {e.reason}
              </p>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
};
