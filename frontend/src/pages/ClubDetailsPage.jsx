import React, { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft, Building2, Users, Calendar, Shield, Crown,
  Trophy, Megaphone, UserPlus, LayoutDashboard, Mail, Loader2
} from "lucide-react";
import { apiFetch, resolveAssetUrl } from "../lib/api";
import { useAuth } from "../context/AuthContext";

export const ClubDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [club, setClub] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const [achievements, setAchievements] = useState([]);
  const [events, setEvents] = useState([]);
  const [isLeaderOrAdmin, setIsLeaderOrAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");

    Promise.all([
      apiFetch(`/api/clubs/${id}`),
      apiFetch(`/api/clubs/${id}/announcements`).catch(() => ({ announcements: [] })),
      apiFetch(`/api/clubs/${id}/achievements`).catch(() => ({ achievements: [] })),
      apiFetch(`/api/events?clubId=${id}`).catch(() => ({ events: [] })),
    ])
      .then(([clubRes, annRes, achRes, evRes]) => {
        if (cancelled) return;
        setClub(clubRes.club);
        setAnnouncements(annRes.announcements || []);
        setAchievements(achRes.achievements || []);
        setEvents((evRes.events || []).filter((e) =>
          String(e.club_id) === String(id) ||
          (e.clubs || []).some((c) => String(c.id) === String(id))
        ));
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || "Could not load club details.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [id]);

  useEffect(() => {
    if (!user) {
      setIsLeaderOrAdmin(false);
      return;
    }
    let cancelled = false;
    apiFetch("/api/clubs/mine")
      .then((res) => {
        if (cancelled) return;
        const match = (res.clubs || []).find((c) => String(c.id) === String(id));
        setIsLeaderOrAdmin(Boolean(match && (match.is_president || ["vice_president", "general_secretary", "treasurer", "executive", "admin"].includes(match.member_role))));
      })
      .catch(() => {
        if (!cancelled) setIsLeaderOrAdmin(false);
      });
    return () => { cancelled = true; };
  }, [id, user?.id]);

  if (loading) {
    return (
      <main className="max-w-5xl mx-auto px-4 py-16 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-amber-700" />
      </main>
    );
  }

  if (error || !club) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-sm text-orange-900 font-semibold">{error || "Club not found."}</p>
        <Link
          to="/clubs"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-700 text-white text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Clubs
        </Link>
      </main>
    );
  }

  const logoSrc = resolveAssetUrl(club.logo_url);

  return (
    <main data-testid="club-details-page" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div>
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 hover:text-amber-950"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>
      </div>

      {/* Hero / Club Header */}
      <section className="rounded-3xl overflow-hidden bg-white border border-amber-200 shadow-sm">
        <div className="relative h-56 sm:h-64 bg-gradient-to-br from-amber-200 via-orange-200 to-amber-300">
          {logoSrc ? (
            <img src={logoSrc} alt={club.name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Building2 className="w-16 h-16 text-amber-700/40" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6 flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-block px-2.5 py-0.5 rounded-lg bg-fall-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                {club.category}
              </span>
              <h1 data-testid="club-details-name" className="text-2xl sm:text-3xl font-extrabold text-white font-serif drop-shadow">
                {club.name}
              </h1>
            </div>

            <div className="flex flex-wrap gap-2">
              {isLeaderOrAdmin && (
                <Link
                  to={`/clubs/${club.id}/dashboard`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-amber-950 hover:bg-amber-50 text-xs font-bold shadow"
                >
                  <LayoutDashboard className="w-4 h-4 text-amber-700" />
                  Club Admin Dashboard
                </Link>
              )}
              <Link
                to={`/clubs/${club.id}/apply`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow"
              >
                <UserPlus className="w-4 h-4" />
                Apply to Join
              </Link>
            </div>
          </div>
        </div>

        {/* Overview & Key People */}
        <div className="p-6 space-y-6">
          <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-line">
            {club.description}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-amber-100">
            <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200/70 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1">
                <Shield className="w-3.5 h-3.5" /> Faculty Advisor
              </p>
              <p className="text-xs font-bold text-stone-900">{club.advisor_name || "TBA"}</p>
              {club.advisor_department && (
                <p className="text-[11px] text-stone-500">{club.advisor_department}</p>
              )}
              {club.advisor_email && (
                <p className="text-[11px] text-stone-500 flex items-center gap-1">
                  <Mail className="w-3 h-3" /> {club.advisor_email}
                </p>
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200/70 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1">
                <Crown className="w-3.5 h-3.5" /> Club President
              </p>
              <p className="text-xs font-bold text-stone-900">{club.president_name || "Unassigned"}</p>
              <p className="text-[11px] text-stone-500 flex items-center gap-1">
                <Users className="w-3 h-3" /> {club.members_count} active members
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200/70 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> Activity
              </p>
              <p className="text-xs font-bold text-stone-900">
                {club.upcoming_events_count} upcoming event(s)
              </p>
              <p className="text-[11px] text-stone-500">
                {achievements.length} achievement(s) • {announcements.length} announcement(s)
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Announcements & Achievements */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-white border border-amber-200 p-5 space-y-3">
          <h2 className="text-base font-bold font-serif text-stone-900 flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-amber-700" />
            Announcements
          </h2>
          {announcements.length === 0 ? (
            <p className="text-xs text-stone-500">No announcements posted yet.</p>
          ) : (
            <div className="space-y-2.5">
              {announcements.slice(0, 5).map((a) => (
                <div key={a.id} className="p-3 rounded-xl bg-amber-50/50 border border-amber-100 space-y-1">
                  <p className="text-xs font-bold text-stone-900">{a.title}</p>
                  <p className="text-[11px] text-stone-600">{a.body || a.content}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white border border-amber-200 p-5 space-y-3">
          <h2 className="text-base font-bold font-serif text-stone-900 flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-700" />
            Verified Achievements
          </h2>
          {achievements.length === 0 ? (
            <p className="text-xs text-stone-500">No achievements recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {achievements.slice(0, 5).map((ach) => (
                <div key={ach.id} className="p-3 rounded-xl bg-amber-50/50 border border-amber-100 space-y-1">
                  <p className="text-xs font-bold text-stone-900">{ach.title}</p>
                  <p className="text-[11px] text-stone-600">
                    {ach.rank_label ? `${ach.rank_label} • ` : ""}{ach.competition || ach.level}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Upcoming / Club Events */}
      {events.length > 0 && (
        <section className="rounded-2xl bg-white border border-amber-200 p-5 space-y-3">
          <h2 className="text-base font-bold font-serif text-stone-900 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-amber-700" />
            Club Events
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {events.map((ev) => (
              <div key={ev.id} className="p-3.5 rounded-xl bg-amber-50/40 border border-amber-100 space-y-1">
                <p className="text-xs font-bold text-stone-900">{ev.title}</p>
                <p className="text-[11px] text-stone-600">{ev.venue} • {new Date(ev.start_at).toLocaleDateString()}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
};
