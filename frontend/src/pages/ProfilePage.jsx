import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { apiFetch } from "../lib/api";
import {
  User, Lock, CheckCircle2, AlertCircle, Save,
  Trophy, Users, ShieldCheck, Loader2, Crown
} from "lucide-react";
import { PasswordInput } from "../components/AuthLayout";

/* ── Shared style helpers ──────────────────────────────────────────────── */
const inputClass =
  "w-full bg-amber-50/50 border border-amber-200 rounded-xl p-3 text-sm text-stone-800 focus:outline-none focus:border-amber-500 transition-all";

const ROLE_LABELS = {
  president: "President",
  vice_president: "Vice-President",
  general_secretary: "Gen. Secretary",
  treasurer: "Treasurer",
  executive: "Executive",
  admin: "Club Admin",
  member: "Member",
};

const STATUS_STYLES = {
  pending:  "bg-amber-100 text-amber-800 border-amber-300",
  verified: "bg-green-100 text-green-800 border-green-300",
  rejected: "bg-orange-100 text-orange-800 border-orange-300",
};

const StatusBadge = ({ status }) => (
  <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize ${STATUS_STYLES[status] ?? "bg-stone-100 text-stone-700 border-stone-300"}`}>
    {status}
  </span>
);

const msgBox = (msg, testId) =>
  msg?.text ? (
    <div data-testid={testId} className={`flex items-start gap-2 p-3 rounded-xl text-xs border ${
      msg.type === "ok"
        ? "bg-amber-50 border-amber-300 text-amber-900"
        : "bg-orange-100/70 border-orange-300 text-orange-950"
    }`}>
      {msg.type === "ok"
        ? <CheckCircle2 className="w-4 h-4 shrink-0 text-amber-700" />
        : <AlertCircle className="w-4 h-4 shrink-0 text-orange-700" />}
      <span>{msg.text}</span>
    </div>
  ) : null;

/* ══════════════════════════════════════════════════════════════════════ */
export const ProfilePage = () => {
  const { user, updateUser } = useAuth();

  /* ── Name & password ─────────────────────────────────────────────── */
  const [name, setName] = useState(user?.name || "");
  const [nameMsg, setNameMsg]   = useState(null);
  const [nameLoading, setNameLoading] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword]         = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwMsg, setPwMsg]       = useState(null);
  const [pwLoading, setPwLoading] = useState(false);

  /* ── Club memberships ────────────────────────────────────────────── */
  const [memberships, setMemberships] = useState(null);
  const [membershipsLoading, setMembershipsLoading] = useState(true);

  /* ── Personal achievements ───────────────────────────────────────── */
  const [achievements, setAchievements] = useState(null);
  const [achLoading, setAchLoading] = useState(true);

  const loadExtras = useCallback(async () => {
    setMembershipsLoading(true);
    setAchLoading(true);
    try {
      const [mRes, aRes] = await Promise.all([
        apiFetch("/api/clubs/my-memberships"),
        apiFetch("/api/clubs/my-achievements"),
      ]);
      setMemberships(mRes.memberships || []);
      setAchievements(aRes.achievements || []);
    } catch {
      setMemberships([]);
      setAchievements([]);
    } finally {
      setMembershipsLoading(false);
      setAchLoading(false);
    }
  }, []);

  useEffect(() => { if (user) loadExtras(); }, [user, loadExtras]);

  /* ── Handlers ────────────────────────────────────────────────────── */
  const handleNameSave = async (e) => {
    e.preventDefault();
    setNameMsg(null);
    setNameLoading(true);
    try {
      const data = await apiFetch("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({ name }),
      });
      if (data.user && updateUser) updateUser(data.user);
      setNameMsg({ type: "ok", text: "Display name updated successfully." });
    } catch (err) {
      setNameMsg({ type: "err", text: err.message });
    } finally {
      setNameLoading(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwMsg(null);
    if (newPassword !== confirmPassword) {
      setPwMsg({ type: "err", text: "New passwords do not match." });
      return;
    }
    setPwLoading(true);
    try {
      const data = await apiFetch("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPwMsg({ type: "ok", text: data.message });
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
    } catch (err) {
      setPwMsg({ type: "err", text: err.message });
    } finally {
      setPwLoading(false);
    }
  };

  /* ── Helpers ─────────────────────────────────────────────────────── */
  const verifiedAch  = (achievements || []).filter((a) => a.status === "verified");
  const privateAch   = (achievements || []).filter((a) => a.status !== "verified");

  return (
    <main data-testid="profile-page" className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="border-b border-amber-200/60 pb-4">
        <h1 className="text-2xl font-extrabold text-stone-900 flex items-center gap-2 font-serif">
          <User className="w-5 h-5 text-amber-700" /> My Profile
        </h1>
        <p className="text-xs text-stone-500 mt-1">{user?.email}</p>
      </div>

      {/* ── My Clubs ──────────────────────────────────────────────── */}
      <section className="glass-panel rounded-2xl p-5 space-y-4 bg-white">
        <h2 className="text-sm font-bold text-stone-900 font-serif flex items-center gap-2">
          <Users className="w-4 h-4 text-amber-700" /> My Club Memberships
        </h2>
        {membershipsLoading ? (
          <div className="flex items-center gap-2 text-xs text-stone-400 py-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading…
          </div>
        ) : memberships?.length === 0 ? (
          <p className="text-xs text-stone-400">You are not a member of any club yet.</p>
        ) : (
          <div className="divide-y divide-amber-50">
            {memberships.map((m) => (
              <div key={m.id} className="flex items-center justify-between py-2.5 gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link
                      to={`/clubs`}
                      className="font-semibold text-sm text-stone-900 hover:text-amber-800"
                    >
                      {m.name}
                    </Link>
                    {m.acronym && (
                      <span className="text-[10px] text-stone-400">({m.acronym})</span>
                    )}
                    {m.is_president && (
                      <Crown className="w-3.5 h-3.5 text-amber-500" title="You are president" />
                    )}
                  </div>
                  <p className="text-xs text-amber-700 font-semibold mt-0.5">
                    {ROLE_LABELS[m.member_role] || m.member_role}
                    {m.position ? ` · ${m.position}` : ""}
                  </p>
                </div>
                <span className="text-[10px] text-stone-400 shrink-0">
                  Since {new Date(m.joined_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── My Achievements ───────────────────────────────────────── */}
      <section className="glass-panel rounded-2xl p-5 space-y-4 bg-white">
        <h2 className="text-sm font-bold text-stone-900 font-serif flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-700" /> My Achievements
        </h2>
        {achLoading ? (
          <div className="flex items-center gap-2 text-xs text-stone-400 py-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading…
          </div>
        ) : achievements?.length === 0 ? (
          <p className="text-xs text-stone-400">No achievements linked to your profile yet.</p>
        ) : (
          <div className="space-y-3">
            {/* Verified ones shown publicly */}
            {verifiedAch.map((a) => (
              <div key={a.id} className="p-3 rounded-xl bg-green-50 border border-green-200 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-sm text-stone-900">{a.title}</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-100 border border-green-300 text-green-800 text-[10px] font-bold">
                    <ShieldCheck className="w-3 h-3" /> Verified by DSW
                  </span>
                  <span className="text-[10px] text-stone-400 capitalize">{a.level}</span>
                </div>
                {a.competition && (
                  <p className="text-xs text-amber-800 font-semibold">
                    {a.rank_label ? `${a.rank_label} · ` : ""}{a.competition}
                  </p>
                )}
                <p className="text-xs text-stone-600">{a.description}</p>
                <p className="text-[10px] text-stone-400">
                  {a.club_name} · {a.achieved_on}
                </p>
                {(a.proof_url || a.certificate_url) && (
                  <a
                    href={a.proof_url || a.certificate_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-amber-700 hover:underline"
                  >
                    View proof ↗
                  </a>
                )}
              </div>
            ))}

            {/* Private: pending / rejected — only visible to the user themselves */}
            {privateAch.length > 0 && (
              <div className="mt-2 space-y-2">
                <p className="text-[10px] font-bold text-stone-500 uppercase tracking-wide">
                  🔒 Private — only you can see these
                </p>
                {privateAch.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl bg-amber-50/60 border border-amber-200 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-stone-800">{a.title}</span>
                      <StatusBadge status={a.status} />
                    </div>
                    <p className="text-xs text-stone-500">{a.club_name} · {a.achieved_on}</p>
                    {a.status === "rejected" && a.rejection_reason && (
                      <p className="text-xs text-orange-800">
                        <span className="font-bold">Reason:</span> {a.rejection_reason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ── Display name ──────────────────────────────────────────── */}
      <section className="glass-panel rounded-2xl p-5 space-y-4 bg-white">
        <h2 className="text-sm font-bold text-stone-900 font-serif flex items-center gap-2">
          <User className="w-4 h-4 text-amber-700" /> Display Name
        </h2>
        <form onSubmit={handleNameSave} className="space-y-3">
          <input
            data-testid="profile-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
            placeholder="Your name"
            required
          />
          {msgBox(nameMsg, "profile-name-msg")}
          <button
            data-testid="profile-name-save"
            type="submit"
            disabled={nameLoading}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-amber-700 to-orange-700 hover:from-amber-600 hover:to-orange-600 text-white font-bold text-xs rounded-xl shadow-md transition-all disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {nameLoading ? "Saving…" : "Save Name"}
          </button>
        </form>
      </section>

      {/* ── Change password ───────────────────────────────────────── */}
      <section className="glass-panel rounded-2xl p-5 space-y-4 bg-white">
        <h2 className="text-sm font-bold text-stone-900 font-serif flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-700" /> Change Password
        </h2>
        <form onSubmit={handlePasswordChange} className="space-y-3">
          {[
            { id: "cur-pass",  label: "Current Password",     value: currentPassword, setter: setCurrentPassword, autoComplete: "current-password", testId: "profile-current-password" },
            { id: "new-pass",  label: "New Password",          value: newPassword,     setter: setNewPassword,     autoComplete: "new-password", testId: "profile-new-password" },
            { id: "conf-pass", label: "Confirm New Password",  value: confirmPassword, setter: setConfirmPassword, autoComplete: "new-password", testId: "profile-confirm-password" },
          ].map(({ id, label, value, setter, autoComplete, testId }) => (
            <div key={id}>
              <label htmlFor={id} className="block text-xs font-semibold text-stone-700 mb-1">{label}</label>
              <PasswordInput
                id={id}
                data-testid={testId}
                value={value}
                onChange={(e) => setter(e.target.value)}
                autoComplete={autoComplete}
                required
              />
            </div>
          ))}
          {msgBox(pwMsg, "profile-password-msg")}
          <button
            data-testid="profile-password-submit"
            type="submit"
            disabled={pwLoading}
            className="flex items-center gap-2 px-4 py-2 bg-stone-800 hover:bg-stone-900 text-white font-bold text-xs rounded-xl shadow-md transition-all disabled:opacity-50"
          >
            <Lock className="w-3.5 h-3.5" />
            {pwLoading ? "Updating…" : "Change Password"}
          </button>
        </form>
      </section>
    </main>
  );
};
