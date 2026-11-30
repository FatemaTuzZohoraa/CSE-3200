import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { X, Users, Trophy, Crown, LayoutDashboard, User, Loader2, ExternalLink } from "lucide-react";
import { apiFetch } from "../lib/api";

const ROLE_LABELS = {
  president: "President",
  vice_president: "Vice-President",
  general_secretary: "Gen. Secretary",
  treasurer: "Treasurer",
  executive: "Executive",
  admin: "Club Admin",
  member: "Member",
};

const ACH_STATUS = {
  verified: "bg-green-100 text-green-800 border-green-300",
  pending: "bg-amber-100 text-amber-800 border-amber-300",
  rejected: "bg-orange-100 text-orange-800 border-orange-300",
};

/**
 * Brief user dashboard modal opened by clicking the username in the Navbar.
 * Shows the clubs the user belongs to and any achievements they are part of.
 */
export const UserBriefDashboard = ({ user, roleLabel, isOpen, onClose }) => {
  const [memberships, setMemberships] = useState([]);
  const [achievements, setAchievements] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen || !user) return;
    let cancelled = false;
    setLoading(true);
    setError("");

    Promise.all([
      apiFetch("/api/clubs/my-memberships"),
      apiFetch("/api/clubs/my-achievements"),
    ])
      .then(([mData, aData]) => {
        if (cancelled) return;
        setMemberships(mData.memberships || []);
        setAchievements(aData.achievements || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || "Could not load your summary.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, user?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !user) return null;

  const initials = (user.name || "U")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-end bg-stone-900/40 backdrop-blur-xs p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#FAF6F0] border border-amber-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] mt-12"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-700 to-fall-600 text-white p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center font-extrabold text-sm shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-sm truncate">{user.name}</h2>
              <p className="text-[11px] text-amber-100 truncate">{user.email}</p>
              <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold">
                {roleLabel}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/20 transition-colors"
            aria-label="Close dashboard"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-5 flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-orange-100 border border-orange-300 text-xs text-orange-950">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-10 flex flex-col items-center justify-center text-stone-500 gap-2 text-xs">
              <Loader2 className="w-5 h-5 animate-spin text-amber-700" />
              <span>Loading your clubs & achievements...</span>
            </div>
          ) : (
            <>
              {/* Clubs section */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-amber-700" />
                    <span>My Clubs ({memberships.length})</span>
                  </h3>
                  <Link
                    to="/my-clubs"
                    onClick={onClose}
                    className="text-[11px] font-bold text-amber-700 hover:underline flex items-center gap-0.5"
                  >
                    <span>View all</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>

                {memberships.length === 0 ? (
                  <div className="p-3.5 rounded-xl bg-white border border-amber-200/80 text-xs text-stone-600">
                    You are not a member of any club yet.{" "}
                    <Link to="/clubs" onClick={onClose} className="text-amber-700 font-bold hover:underline">
                      Browse clubs
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {memberships.map((m) => (
                      <div
                        key={m.id}
                        className="p-3 rounded-xl bg-white border border-amber-200/80 flex items-center justify-between gap-2 shadow-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-bold text-stone-900 truncate">{m.name}</p>
                            {m.is_president && (
                              <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" title="President" />
                            )}
                          </div>
                          <p className="text-[11px] text-stone-500">
                            {ROLE_LABELS[m.member_role] || m.member_role}
                            {m.position ? ` • ${m.position}` : ""}
                          </p>
                        </div>
                        {(m.is_president || ["vice_president", "general_secretary", "treasurer", "executive", "admin"].includes(m.member_role)) && (
                          <Link
                            to={`/clubs/${m.id}/dashboard`}
                            onClick={onClose}
                            className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold shrink-0"
                          >
                            Manage
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Achievements section */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-amber-700" />
                    <span>My Achievements ({achievements.length})</span>
                  </h3>
                  <Link
                    to="/achievements"
                    onClick={onClose}
                    className="text-[11px] font-bold text-amber-700 hover:underline flex items-center gap-0.5"
                  >
                    <span>Showcase</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>

                {achievements.length === 0 ? (
                  <div className="p-3.5 rounded-xl bg-white border border-amber-200/80 text-xs text-stone-600">
                    You are not linked to any club achievements yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {achievements.map((a) => (
                      <div
                        key={a.id}
                        className="p-3 rounded-xl bg-white border border-amber-200/80 space-y-1 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-stone-900">{a.title}</p>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize shrink-0 ${
                              ACH_STATUS[a.status] || "bg-stone-100 text-stone-700 border-stone-300"
                            }`}
                          >
                            {a.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-600">
                          {a.club_name}
                          {a.rank_label ? ` • ${a.rank_label}` : ""}
                          {a.competition ? ` (${a.competition})` : ""}
                        </p>
                        {a.achieved_on && (
                          <p className="text-[10px] text-stone-400">Achieved on {a.achieved_on}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-white border-t border-amber-200/80 flex items-center justify-between gap-2">
          <Link
            to="/dashboard"
            onClick={onClose}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold transition-colors"
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Full Dashboard</span>
          </Link>
          <Link
            to="/profile"
            onClick={onClose}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold transition-colors"
          >
            <User className="w-3.5 h-3.5" />
            <span>Profile</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
