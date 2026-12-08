import React, { useCallback, useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useConfirm } from "../components/ConfirmDialog";
import { StudentIdsInput } from "../components/StudentIdsInput";
import {
  AlertCircle, ArrowLeft, CheckCircle2, Crown, Loader2,
  Plus, Shield, Trash2, Trophy, UserCheck, Users, XCircle,
  AlertTriangle, Ban, RotateCcw, Save, Building2
} from "lucide-react";

/* ── Style constants (match project theme) ────────────────────────────── */
const inputClass =
  "w-full bg-amber-50/50 border border-amber-200 rounded-xl px-3 py-2 text-sm text-stone-800 placeholder-amber-800/30 focus:outline-none focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all";

const btnPrimary =
  "inline-flex items-center gap-1.5 bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold rounded-xl px-4 py-2 transition-colors disabled:opacity-60";

const btnDanger =
  "inline-flex items-center gap-1 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl px-3 py-1.5 transition-colors disabled:opacity-60";

const Notice = ({ type = "error", testId, children }) => (
  <div
    data-testid={testId}
    className={`flex items-start gap-2 p-3 rounded-xl text-xs border ${
      type === "ok"
        ? "bg-amber-50 border-amber-300 text-amber-950"
        : "bg-orange-100/70 border-orange-300 text-orange-950"
    }`}
  >
    {type === "ok" ? (
      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
    ) : (
      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-orange-700" />
    )}
    <span>{children}</span>
  </div>
);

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
  pending: "bg-amber-100 text-amber-800 border-amber-300",
  verified: "bg-green-100 text-green-800 border-green-300",
  rejected: "bg-orange-100 text-orange-800 border-orange-300",
};

const StatusBadge = ({ status }) => (
  <span
    className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize ${
      STATUS_STYLES[status] ?? "bg-stone-100 text-stone-700 border-stone-300"
    }`}
  >
    {status}
  </span>
);

/* ═══════════════════════════════════════════════════════════════════════ */

export const ClubDashboardPage = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const confirm = useConfirm();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState("");

  /* Club info editing state (president only) */
  const [infoForm, setInfoForm] = useState({
    name: "", description: "", advisor_name: "", advisor_email: "", advisor_department: ""
  });
  const [infoMsg, setInfoMsg] = useState(null);
  const [infoSaving, setInfoSaving] = useState(false);

  /* Deletion request state */
  const [delRequest, setDelRequest] = useState(null);   // existing request or null
  const [delReason, setDelReason] = useState("");
  const [delMsg, setDelMsg] = useState(null);           // { type, text }
  const [delLoading, setDelLoading] = useState(false);
  const [showDelForm, setShowDelForm] = useState(false);
  const [showDelConfirm, setShowDelConfirm] = useState(false);

  /* President handover application state */
  const [handoverReq, setHandoverReq] = useState(null);
  const [handoverEmail, setHandoverEmail] = useState("");
  const [handoverReason, setHandoverReason] = useState("");
  const [handoverMsg, setHandoverMsg] = useState(null);
  const [handoverLoading, setHandoverLoading] = useState(false);
  const [showHandoverForm, setShowHandoverForm] = useState(false);

  /* Member management state */
  const [addEmail, setAddEmail] = useState("");
  const [addRole, setAddRole] = useState("member");
  const [addPosition, setAddPosition] = useState("");
  const [addMsg, setAddMsg] = useState(null); // { type, text }
  const [addLoading, setAddLoading] = useState(false);

  /* Achievement submission state */
  const [ach, setAch] = useState({
    title: "", description: "", achieved_on: "", proof_url: "",
    competition: "", rank_label: "", level: "national",
  });
  const [achStudents, setAchStudents] = useState([]);
  const [achMsg, setAchMsg] = useState(null);
  const [achLoading, setAchLoading] = useState(false);

  /* Achievement deletion request state (president only) */
  const [achDelTargetId, setAchDelTargetId] = useState(null);
  const [achDelReason, setAchDelReason] = useState("");
  const [achDelLoading, setAchDelLoading] = useState(false);
  const [achDelMsg, setAchDelMsg] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch(`/api/clubs/${id}/dashboard`);
      setData(res);
      if (res.club) {
        setInfoForm({
          name: res.club.name || "",
          description: res.club.description || "",
          advisor_name: res.club.advisor_name || "",
          advisor_email: res.club.advisor_email || "",
          advisor_department: res.club.advisor_department || "",
        });
      }
      // Also fetch deletion request & handover request status
      try {
        const dr = await apiFetch(`/api/clubs/${id}/deletion-request`);
        setDelRequest(dr.request || null);
      } catch (_) { /* not a president — silently ignore */ }
      try {
        const hr = await apiFetch(`/api/clubs/${id}/president-change-request`);
        setHandoverReq(hr.request || null);
      } catch (_) { /* not a president — silently ignore */ }
    } catch (e) {
      if (e?.status === 403) setAccessDenied(true);
      else setError(e?.message || "Could not load dashboard.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  /* ── Add member ─────────────────────────────────────────────────────── */
  const handleAddMember = async (e) => {
    e.preventDefault();
    setAddLoading(true);
    setAddMsg(null);
    try {
      const res = await apiFetch(`/api/clubs/${id}/dashboard/members`, {
        method: "POST",
        body: JSON.stringify({ email: addEmail, member_role: addRole, position: addPosition }),
      });
      setAddMsg({ type: "ok", text: res.message });
      setAddEmail(""); setAddRole("member"); setAddPosition("");
      await load();
    } catch (e) {
      setAddMsg({ type: "error", text: e?.message || "Failed to add member." });
    } finally {
      setAddLoading(false);
    }
  };

  /* ── Remove member ──────────────────────────────────────────────────── */
  const handleRemove = async (userId, name) => {
    const ok = await confirm({
      title: "Remove member",
      message: `Remove ${name} from this club?`,
      confirmLabel: "Remove member",
      cancelLabel: "Cancel",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiFetch(`/api/clubs/${id}/dashboard/members/${userId}`, { method: "DELETE" });
      await load();
    } catch (e) {
      await confirm({
        title: "Could not remove member",
        message: e?.message || "Could not remove member.",
        info: true,
        confirmLabel: "OK",
      });
    }
  };

  /* ── Change role ────────────────────────────────────────────────────── */
  const handleRoleChange = async (userId, newRole) => {
    try {
      await apiFetch(`/api/clubs/${id}/dashboard/members/${userId}`, {
        method: "PATCH",
        body: JSON.stringify({ member_role: newRole }),
      });
      await load();
    } catch (e) {
      await confirm({
        title: "Could not update role",
        message: e?.message || "Could not update role.",
        info: true,
        confirmLabel: "OK",
      });
    }
  };

  /* ── Request club deletion ──────────────────────────────────────────── */
  const handleDelSubmit = async (e) => {
    e.preventDefault();
    if (!showDelConfirm) { setShowDelConfirm(true); return; }
    setDelLoading(true);
    setDelMsg(null);
    try {
      const res = await apiFetch(`/api/clubs/${id}/request-deletion`, {
        method: "POST",
        body: JSON.stringify({ reason: delReason }),
      });
      setDelMsg({ type: "ok", text: res.message });
      setShowDelForm(false);
      setShowDelConfirm(false);
      setDelReason("");
      // Refresh deletion request state
      const dr = await apiFetch(`/api/clubs/${id}/deletion-request`);
      setDelRequest(dr.request || null);
    } catch (e) {
      setDelMsg({ type: "error", text: e?.message || "Failed to submit request." });
      setShowDelConfirm(false);
    } finally {
      setDelLoading(false);
    }
  };

  const handleDelCancel = async () => {
    const ok = await confirm({
      title: "Withdraw deletion request",
      message: "Withdraw the deletion request? The club will remain active.",
      confirmLabel: "Withdraw request",
      cancelLabel: "Keep request",
      danger: true,
    });
    if (!ok) return;
    setDelLoading(true);
    setDelMsg(null);
    try {
      const res = await apiFetch(`/api/clubs/${id}/deletion-request`, { method: "DELETE" });
      setDelMsg({ type: "ok", text: res.message });
      setDelRequest(null);
    } catch (e) {
      setDelMsg({ type: "error", text: e?.message || "Could not cancel." });
    } finally {
      setDelLoading(false);
    }
  };

  /* ── Submit achievement ─────────────────────────────────────────────── */
  const handleAchSubmit = async (e) => {
    e.preventDefault();
    setAchLoading(true);
    setAchMsg(null);
    try {
      const payload = {
        ...ach,
        user_ids: achStudents.map((s) => s.user_id),
      };
      const res = await apiFetch(`/api/clubs/${id}/dashboard/achievements`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setAchMsg({ type: "ok", text: res.message });
      setAch({ title: "", description: "", achieved_on: "", proof_url: "",
                competition: "", rank_label: "", level: "national" });
      setAchStudents([]);
      await load();
    } catch (e) {
      setAchMsg({ type: "error", text: e?.message || "Failed to submit." });
    } finally {
      setAchLoading(false);
    }
  };

  /* ── Render helpers ─────────────────────────────────────────────────── */
  if (loading) return (
    <div data-testid="club-dashboard-loading" className="min-h-[60vh] flex items-center justify-center">
      <Loader2 className="w-6 h-6 animate-spin text-amber-600" />
    </div>
  );

  if (accessDenied) return (
    <main data-testid="club-dashboard-access-denied" className="max-w-lg mx-auto px-4 py-16 text-center">
      <Shield className="w-12 h-12 mx-auto text-orange-400 mb-4" />
      <h1 className="text-xl font-serif font-bold text-stone-900 mb-2">Access Denied</h1>
      <p className="text-sm text-stone-600 mb-6">
        You must be an admin or officer of this club to access the dashboard.
      </p>
      <Link to={`/clubs/${id}`} className={btnPrimary}>
        <ArrowLeft className="w-4 h-4" /> Back to Club
      </Link>
    </main>
  );

  if (error) return (
    <main data-testid="club-dashboard-error-page" className="max-w-lg mx-auto px-4 py-16">
      <Notice testId="club-dashboard-error">{error}</Notice>
    </main>
  );

  const { club, members, achievements, is_president } = data;

  /* Assign-able roles: president-only roles shown only if isPresident */
  const assignableRoles = is_president
    ? ["member", "executive", "treasurer", "general_secretary", "vice_president", "admin"]
    : ["member", "executive", "treasurer", "general_secretary"];

  return (
    <main data-testid="club-dashboard-page" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-amber-200/60 pb-4">
        <div>
          <Link
            to={`/clubs/${id}`}
            className="text-xs text-amber-700 hover:text-amber-900 flex items-center gap-1 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to club
          </Link>
          <h1 className="text-2xl font-extrabold font-serif text-stone-900">
            {club.name} — Dashboard
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            {is_president ? "President" : "Club Admin"} view
          </p>
        </div>
        <div className="flex gap-2">
          {is_president && (
            <Link
              data-testid="club-dashboard-tools-link"
              to={`/clubs/${id}/manage`}
              className="inline-flex items-center gap-1.5 border border-amber-300 text-amber-800 text-xs font-bold rounded-xl px-4 py-2 hover:bg-amber-50 transition-colors"
            >
              <Crown className="w-4 h-4" /> Club Tools
            </Link>
          )}
        </div>
      </div>

      {/* ── Edit Club Info (President only) ─────────────────────────── */}
      {is_president && (
        <section className="glass-panel rounded-2xl border-stone-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-amber-700" />
              <h2 className="text-base font-serif font-bold text-stone-900">
                Edit Club Info &amp; Advisor
              </h2>
            </div>
            <Link to={`/clubs/${id}/manage`} className="text-xs font-bold text-amber-700 hover:underline">
              Logo &amp; Announcements →
            </Link>
          </div>

          {infoMsg && <Notice testId="club-info-msg" type={infoMsg.type}>{infoMsg.text}</Notice>}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setInfoSaving(true);
              setInfoMsg(null);
              try {
                const res = await apiFetch(`/api/clubs/${id}`, {
                  method: "PATCH",
                  body: JSON.stringify(infoForm),
                });
                setInfoMsg({ type: "ok", text: res.message || "Club info updated." });
                await load();
              } catch (err) {
                setInfoMsg({ type: "error", text: err.message || "Could not update club info." });
              } finally {
                setInfoSaving(false);
              }
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-stone-700 block mb-1">Club Name</label>
                <input
                  data-testid="club-info-name"
                  type="text"
                  required
                  value={infoForm.name}
                  onChange={(e) => setInfoForm({ ...infoForm, name: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-stone-700 block mb-1">
                  Club Advisor / Supervisor Name
                </label>
                <input
                  data-testid="club-info-advisor-name"
                  type="text"
                  value={infoForm.advisor_name}
                  onChange={(e) => setInfoForm({ ...infoForm, advisor_name: e.target.value })}
                  placeholder="e.g. Dr. Md. Shahid Uz Zaman"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-stone-700 block mb-1">Advisor Email</label>
                <input
                  data-testid="club-info-advisor-email"
                  type="email"
                  value={infoForm.advisor_email}
                  onChange={(e) => setInfoForm({ ...infoForm, advisor_email: e.target.value })}
                  placeholder="advisor@ruet.ac.bd"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-stone-700 block mb-1">Advisor Department</label>
                <input
                  data-testid="club-info-advisor-department"
                  type="text"
                  value={infoForm.advisor_department}
                  onChange={(e) => setInfoForm({ ...infoForm, advisor_department: e.target.value })}
                  placeholder="e.g. CSE"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-stone-700 block mb-1">Club Description</label>
              <textarea
                data-testid="club-info-description"
                rows={3}
                required
                value={infoForm.description}
                onChange={(e) => setInfoForm({ ...infoForm, description: e.target.value })}
                className={inputClass}
              />
            </div>

            <button data-testid="club-info-save" type="submit" disabled={infoSaving} className={btnPrimary}>
              {infoSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Club Info
            </button>
          </form>
        </section>
      )}

      {/* ── Members Section ─────────────────────────────────────────── */}
      <section className="glass-panel rounded-2xl border-stone-200 bg-white p-5 space-y-5">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-amber-700" />
          <h2 className="text-base font-serif font-bold text-stone-900">Members</h2>
          <span className="ml-auto text-xs text-stone-400">{members.length} active</span>
        </div>

        {/* Members table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-amber-100 text-left text-stone-500">
                <th className="pb-2 font-semibold">Name</th>
                <th className="pb-2 font-semibold">Email</th>
                <th className="pb-2 font-semibold">Role</th>
                <th className="pb-2 font-semibold">Position</th>
                <th className="pb-2 font-semibold">Joined</th>
                <th className="pb-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-amber-50">
              {members.map((m) => (
                <tr key={m.user_id} data-testid={`member-row-${m.user_id}`} className="hover:bg-amber-50/40">
                  <td className="py-2 font-medium text-stone-800">
                    {m.name}
                    {m.is_president && (
                      <Crown className="inline w-3 h-3 ml-1 text-amber-500" title="President" />
                    )}
                  </td>
                  <td className="py-2 text-stone-500">{m.email}</td>
                  <td className="py-2">
                    {m.is_president ? (
                      <span className="text-amber-700 font-bold">President</span>
                    ) : (
                      <select
                        data-testid={`member-role-${m.user_id}`}
                        value={m.member_role}
                        disabled={!is_president && !["member","executive","treasurer"].includes(m.member_role)}
                        onChange={(e) => handleRoleChange(m.user_id, e.target.value)}
                        className="bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-amber-400"
                      >
                        {assignableRoles.map((r) => (
                          <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="py-2 text-stone-500">{m.position || "—"}</td>
                  <td className="py-2 text-stone-400">
                    {m.joined_at ? new Date(m.joined_at).toLocaleDateString() : "—"}
                  </td>
                  <td className="py-2">
                    {!m.is_president && (
                      <button
                        data-testid={`member-remove-${m.user_id}`}
                        onClick={() => handleRemove(m.user_id, m.name)}
                        className="text-orange-600 hover:text-orange-800 p-1 rounded"
                        title="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {members.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-stone-400">No members yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Add member form */}
        <form onSubmit={handleAddMember} className="border-t border-amber-100 pt-4 space-y-3">
          <h3 className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Add Member
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              data-testid="member-add-email"
              required
              type="email"
              placeholder="Student email"
              value={addEmail}
              onChange={(e) => setAddEmail(e.target.value)}
              className={inputClass}
            />
            <select
              data-testid="member-add-role"
              value={addRole}
              onChange={(e) => setAddRole(e.target.value)}
              className={inputClass}
            >
              {assignableRoles.map((r) => (
                <option key={r} value={r}>{ROLE_LABELS[r]}</option>
              ))}
            </select>
            <input
              data-testid="member-add-position"
              type="text"
              placeholder="Position title (optional)"
              value={addPosition}
              onChange={(e) => setAddPosition(e.target.value)}
              className={inputClass}
            />
          </div>
          {addMsg && <Notice testId="member-add-msg" type={addMsg.type}>{addMsg.text}</Notice>}
          <button data-testid="member-add-submit" type="submit" disabled={addLoading} className={btnPrimary}>
            {addLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
            Add Member
          </button>
        </form>
      </section>

      {/* ── Submit Achievement ───────────────────────────────────────── */}
      <section className="glass-panel rounded-2xl border-stone-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-amber-700" />
          <h2 className="text-base font-serif font-bold text-stone-900">Submit Achievement</h2>
        </div>
        <form onSubmit={handleAchSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              data-testid="ach-club-title"
              required
              type="text"
              placeholder="Achievement title *"
              value={ach.title}
              onChange={(e) => setAch({ ...ach, title: e.target.value })}
              className={inputClass}
            />
            <input
              data-testid="ach-club-proof"
              type="url"
              required
              placeholder="Proof URL (http/https) *"
              value={ach.proof_url}
              onChange={(e) => setAch({ ...ach, proof_url: e.target.value })}
              className={inputClass}
            />
            <input
              data-testid="ach-club-competition"
              type="text"
              placeholder="Competition name"
              value={ach.competition}
              onChange={(e) => setAch({ ...ach, competition: e.target.value })}
              className={inputClass}
            />
            <input
              data-testid="ach-club-rank"
              type="text"
              placeholder="Rank / result (e.g. 1st place)"
              value={ach.rank_label}
              onChange={(e) => setAch({ ...ach, rank_label: e.target.value })}
              className={inputClass}
            />
            <input
              data-testid="ach-club-date"
              required
              type="date"
              value={ach.achieved_on}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setAch({ ...ach, achieved_on: e.target.value })}
              className={inputClass}
            />
            <select
              data-testid="ach-club-level"
              value={ach.level}
              onChange={(e) => setAch({ ...ach, level: e.target.value })}
              className={inputClass}
            >
              <option value="university">University</option>
              <option value="national">National</option>
              <option value="international">International</option>
            </select>
          </div>
          <textarea
            data-testid="ach-club-description"
            required
            placeholder="Description *"
            value={ach.description}
            onChange={(e) => setAch({ ...ach, description: e.target.value })}
            rows={3}
            className={inputClass}
          />
          {/* Link students by roll / EduMail or quick-pick from members */}
          <StudentIdsInput
            students={achStudents}
            onChange={setAchStudents}
            members={members}
            testIdPrefix="ach-club-students"
          />
          {achMsg && <Notice testId="ach-club-msg" type={achMsg.type}>{achMsg.text}</Notice>}
          <button data-testid="ach-club-submit" type="submit" disabled={achLoading} className={btnPrimary}>
            {achLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trophy className="w-3.5 h-3.5" />}
            Submit for DSW Review
          </button>
        </form>
      </section>

      {/* ── Achievement Submissions List ─────────────────────────────── */}
      <section className="glass-panel rounded-2xl border-stone-200 bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-amber-700" />
          <h2 className="text-base font-serif font-bold text-stone-900">Submissions</h2>
        </div>

        {achDelMsg && <Notice type={achDelMsg.type}>{achDelMsg.text}</Notice>}

        {achievements.length === 0 ? (
          <p data-testid="club-ach-empty" className="text-sm text-stone-400 py-4 text-center">No achievements submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {achievements.map((a) => (
              <div
                key={a.id}
                data-testid={`club-submission-${a.id}`}
                className="flex flex-col sm:flex-row sm:items-start gap-3 p-3 rounded-xl bg-amber-50/50 border border-amber-100"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-0.5">
                    <span className="text-sm font-bold text-stone-900">{a.title}</span>
                    <StatusBadge status={a.status} />
                    <span className="text-[10px] text-stone-400 uppercase">{a.level}</span>
                  </div>
                  {a.competition && (
                    <p className="text-xs text-stone-600">{a.competition}{a.rank_label ? ` — ${a.rank_label}` : ""}</p>
                  )}
                  <p className="text-xs text-stone-500 mt-0.5 line-clamp-2">{a.description}</p>
                  {Array.isArray(a.linked_students) && a.linked_students.length > 0 ? (
                    <p className="text-[11px] text-amber-800 mt-1">
                      👤 {a.linked_students.map((s) => `${s.name} (${s.roll})`).join(", ")}
                    </p>
                  ) : a.member_name ? (
                    <p className="text-[11px] text-amber-700 mt-0.5">👤 {a.member_name}</p>
                  ) : null}
                  {a.status === "rejected" && a.rejection_reason && (
                    <div className="mt-1.5 p-2 rounded-lg bg-orange-50 border border-orange-200 text-xs text-orange-900">
                      <span className="font-bold">Rejection reason:</span> {a.rejection_reason}
                    </div>
                  )}
                  {a.deletion_request?.status === "pending" && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 p-2 rounded-lg bg-amber-100/70 border border-amber-300 text-xs text-amber-950">
                      <span className="font-bold">Deletion requested (pending DSW approval):</span>
                      <span>{a.deletion_request.reason}</span>
                      {is_president && (
                        <button
                          type="button"
                          disabled={achDelLoading}
                          onClick={async () => {
                            setAchDelLoading(true);
                            setAchDelMsg(null);
                            try {
                              const res = await apiFetch(`/api/achievements/${a.id}/request-deletion`, { method: "DELETE" });
                              setAchDelMsg({ type: "ok", text: res.message });
                              await load();
                            } catch (err) {
                              setAchDelMsg({ type: "error", text: err?.message || "Could not withdraw." });
                            } finally {
                              setAchDelLoading(false);
                            }
                          }}
                          className="ml-auto text-[11px] font-bold text-orange-700 hover:underline"
                        >
                          Withdraw
                        </button>
                      )}
                    </div>
                  )}
                  {a.deletion_request?.status === "rejected" && a.deletion_request.admin_comment && (
                    <div className="mt-1.5 p-2 rounded-lg bg-orange-50 border border-orange-200 text-xs text-orange-900">
                      <span className="font-bold">Deletion request rejected by DSW:</span> {a.deletion_request.admin_comment}
                    </div>
                  )}
                  {achDelTargetId === a.id && (
                    <div className="mt-2 p-2.5 rounded-xl bg-white border border-amber-300 space-y-2">
                      <textarea
                        rows={2}
                        value={achDelReason}
                        onChange={(e) => setAchDelReason(e.target.value)}
                        placeholder="Reason for deleting this achievement (sent to DSW)..."
                        className={inputClass}
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={achDelLoading || !achDelReason.trim()}
                          onClick={async () => {
                            setAchDelLoading(true);
                            setAchDelMsg(null);
                            try {
                              const res = await apiFetch(`/api/achievements/${a.id}/request-deletion`, {
                                method: "POST",
                                body: JSON.stringify({ reason: achDelReason }),
                              });
                              setAchDelMsg({ type: "ok", text: res.message });
                              setAchDelTargetId(null);
                              setAchDelReason("");
                              await load();
                            } catch (err) {
                              setAchDelMsg({ type: "error", text: err?.message || "Could not submit request." });
                            } finally {
                              setAchDelLoading(false);
                            }
                          }}
                          className={btnDanger}
                        >
                          {achDelLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                          Submit Deletion Request
                        </button>
                        <button
                          type="button"
                          onClick={() => { setAchDelTargetId(null); setAchDelReason(""); }}
                          className="text-xs text-stone-500 hover:text-stone-800 px-2 py-1"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0 text-right">
                  <span className="text-[10px] text-stone-400">
                    {a.achieved_on}
                  </span>
                  {a.proof_url && (
                    <a
                      href={a.proof_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] text-amber-700 hover:underline"
                    >
                      View proof ↗
                    </a>
                  )}
                  {is_president && a.deletion_request?.status !== "pending" && achDelTargetId !== a.id && (
                    <button
                      type="button"
                      data-testid={`club-ach-req-del-${a.id}`}
                      onClick={() => { setAchDelTargetId(a.id); setAchDelReason(""); setAchDelMsg(null); }}
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-orange-700 hover:underline mt-0.5"
                    >
                      <Trash2 className="w-3 h-3" /> Request Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ── President Handover Application (when leaving) ─────────────── */}
      {is_president && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-amber-700" />
            <h2 className="text-base font-serif font-bold text-stone-900">
              President Handover Application (Apply to DSW)
            </h2>
          </div>
          <p className="text-xs text-stone-600 leading-relaxed">
            Leaving your post or graduating? Submit an application to the DSW office to transfer club presidency
            to another RUET student. Presidency only transfers after DSW approves.
          </p>

          {handoverReq && handoverReq.status !== "cancelled" && (
            <div className={`rounded-xl border p-4 space-y-2 ${
              handoverReq.status === "pending"
                ? "bg-amber-50 border-amber-300"
                : handoverReq.status === "rejected"
                ? "bg-orange-50 border-orange-300"
                : "bg-green-50 border-green-300"
            }`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-stone-800">
                  Proposed Successor: {handoverReq.proposed_name} ({handoverReq.proposed_email})
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize bg-white">
                  {handoverReq.status}
                </span>
              </div>
              <p className="text-xs text-stone-600 italic">"{handoverReq.reason}"</p>
              <p className="text-[11px] text-stone-400">
                Submitted {new Date(handoverReq.created_at).toLocaleDateString()}
              </p>
              {handoverReq.status === "rejected" && handoverReq.admin_comment && (
                <div className="p-2 rounded-lg bg-orange-100 border border-orange-200 text-xs text-orange-900">
                  <span className="font-bold">DSW remarks:</span> {handoverReq.admin_comment}
                </div>
              )}
              {handoverReq.status === "pending" && (
                <button
                  type="button"
                  data-testid="handover-withdraw"
                  disabled={handoverLoading}
                  onClick={async () => {
                    setHandoverLoading(true);
                    setHandoverMsg(null);
                    try {
                      const res = await apiFetch(`/api/clubs/${id}/president-change-request`, { method: "DELETE" });
                      setHandoverMsg({ type: "ok", text: res.message });
                      await load();
                    } catch (err) {
                      setHandoverMsg({ type: "error", text: err.message || "Could not withdraw application." });
                    } finally {
                      setHandoverLoading(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 mt-1 border border-orange-400 text-orange-700 hover:bg-orange-100 text-xs font-bold rounded-xl px-3 py-1.5 transition-colors disabled:opacity-60"
                >
                  {handoverLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
                  Withdraw Application
                </button>
              )}
            </div>
          )}

          {handoverMsg && <Notice testId="handover-msg" type={handoverMsg.type}>{handoverMsg.text}</Notice>}

          {(!handoverReq || handoverReq.status === "rejected" || handoverReq.status === "cancelled" || handoverReq.status === "approved") && (
            <>
              {!showHandoverForm ? (
                <button
                  type="button"
                  data-testid="handover-apply-open"
                  onClick={() => { setShowHandoverForm(true); setHandoverMsg(null); }}
                  className={btnPrimary}
                >
                  <Crown className="w-3.5 h-3.5" />
                  Apply for President Handover
                </button>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setHandoverLoading(true);
                    setHandoverMsg(null);
                    try {
                      const res = await apiFetch(`/api/clubs/${id}/request-president-change`, {
                        method: "POST",
                        body: JSON.stringify({
                          proposedEmail: handoverEmail.trim(),
                          reason: handoverReason.trim(),
                        }),
                      });
                      setHandoverMsg({ type: "ok", text: res.message });
                      setShowHandoverForm(false);
                      setHandoverEmail("");
                      setHandoverReason("");
                      await load();
                    } catch (err) {
                      setHandoverMsg({ type: "error", text: err.message || "Could not submit application." });
                    } finally {
                      setHandoverLoading(false);
                    }
                  }}
                  className="space-y-3 bg-white p-4 rounded-xl border border-amber-200"
                >
                  {members.filter((m) => !m.is_president).length > 0 && (
                    <div>
                      <label className="text-xs font-semibold text-stone-700 block mb-1">
                        Quick-pick from current members (optional)
                      </label>
                      <select
                        data-testid="handover-quickpick"
                        value=""
                        onChange={(e) => {
                          if (e.target.value) setHandoverEmail(e.target.value);
                        }}
                        className={inputClass}
                      >
                        <option value="">-- Select a club member --</option>
                        {members
                          .filter((m) => !m.is_president)
                          .map((m) => (
                            <option key={m.user_id} value={m.email}>
                              {m.name} ({m.email}) — {ROLE_LABELS[m.member_role] || m.member_role}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="text-xs font-semibold text-stone-700 block mb-1">
                      Successor Student EduMail *
                    </label>
                    <input
                      data-testid="handover-email"
                      type="email"
                      required
                      value={handoverEmail}
                      onChange={(e) => setHandoverEmail(e.target.value)}
                      placeholder="e.g. 2203025@student.ruet.ac.bd"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-stone-700 block mb-1">
                      Application / Reason for Handover *
                    </label>
                    <textarea
                      data-testid="handover-reason"
                      required
                      minLength={5}
                      maxLength={1000}
                      rows={3}
                      value={handoverReason}
                      onChange={(e) => setHandoverReason(e.target.value)}
                      placeholder="Explain why you are stepping down and why this student should take over..."
                      className={inputClass}
                    />
                  </div>

                  <div className="flex gap-2">
                    <button data-testid="handover-submit" type="submit" disabled={handoverLoading} className={btnPrimary}>
                      {handoverLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Submit Application to DSW
                    </button>
                    <button
                      type="button"
                      data-testid="handover-cancel"
                      onClick={() => { setShowHandoverForm(false); setHandoverMsg(null); }}
                      className="text-xs text-stone-500 hover:text-stone-700 px-3 py-2"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      )}

      {/* ── Danger Zone: Request Club Dissolution ─────────────────────── */}
      {is_president && (
        <section className="rounded-2xl border-2 border-red-200 bg-red-50/40 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-red-600" />
            <h2 className="text-base font-serif font-bold text-red-900">Danger Zone</h2>
          </div>
          <p className="text-xs text-red-700 leading-relaxed">
            Requesting dissolution will notify the DSW office. The club will <strong>only be deleted</strong> if DSW approves.
            Until then it remains fully active. You can withdraw a pending request at any time.
          </p>

          {/* ── Show existing request status ─── */}
          {delRequest && delRequest.status !== "cancelled" && (
            <div className={`rounded-xl border p-4 space-y-2 ${
              delRequest.status === "pending"
                ? "bg-amber-50 border-amber-300"
                : delRequest.status === "rejected"
                ? "bg-orange-50 border-orange-300"
                : "bg-green-50 border-green-300"
            }`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-stone-800">Dissolution Request</span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize ${
                  delRequest.status === "pending"
                    ? "bg-amber-100 text-amber-800 border-amber-400"
                    : delRequest.status === "rejected"
                    ? "bg-orange-100 text-orange-800 border-orange-400"
                    : "bg-green-100 text-green-800 border-green-400"
                }`}>
                  {delRequest.status}
                </span>
              </div>
              <p className="text-xs text-stone-600 italic">"{delRequest.reason}"</p>
              <p className="text-[11px] text-stone-400">
                Submitted {new Date(delRequest.created_at).toLocaleDateString()}
              </p>
              {delRequest.status === "rejected" && delRequest.admin_comment && (
                <div className="p-2 rounded-lg bg-orange-100 border border-orange-200 text-xs text-orange-900">
                  <span className="font-bold">DSW remarks:</span> {delRequest.admin_comment}
                </div>
              )}
              {delRequest.status === "pending" && (
                <button
                  data-testid="del-withdraw"
                  onClick={handleDelCancel}
                  disabled={delLoading}
                  className="inline-flex items-center gap-1.5 mt-1 border border-orange-400 text-orange-700 hover:bg-orange-100 text-xs font-bold rounded-xl px-3 py-1.5 transition-colors disabled:opacity-60"
                >
                  {delLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
                  Withdraw Request
                </button>
              )}
            </div>
          )}

          {/* ── Feedback message ─── */}
          {delMsg && <Notice testId="del-msg" type={delMsg.type}>{delMsg.text}</Notice>}

          {/* ── Show form only if no active pending request ─── */}
          {(!delRequest || delRequest.status === "rejected" || delRequest.status === "cancelled") && (
            <>
              {!showDelForm ? (
                <button
                  data-testid="del-open"
                  onClick={() => { setShowDelForm(true); setShowDelConfirm(false); setDelMsg(null); }}
                  className="inline-flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl px-4 py-2 transition-colors"
                >
                  <Ban className="w-3.5 h-3.5" />
                  Request Club Dissolution
                </button>
              ) : (
                <form onSubmit={handleDelSubmit} className="space-y-3">
                  <textarea
                    data-testid="del-reason"
                    required
                    minLength={5}
                    maxLength={1000}
                    rows={4}
                    placeholder="Explain clearly why this club should be dissolved (min 5 characters)…"
                    value={delReason}
                    onChange={(e) => { setDelReason(e.target.value); setShowDelConfirm(false); }}
                    className="w-full bg-white border border-red-200 rounded-xl px-3 py-2 text-sm text-stone-800 placeholder-red-300/60 focus:outline-none focus:border-red-400 focus:ring-1 focus:ring-red-300 transition-all"
                  />
                  <p className="text-[11px] text-stone-400 text-right">{delReason.length}/1000</p>

                  {showDelConfirm && (
                    <div className="flex items-start gap-2 p-3 rounded-xl bg-red-100 border border-red-300 text-xs text-red-900">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        <strong>Confirm?</strong> This will send a dissolution request to the DSW office for approval.
                        The club stays active until DSW acts. Click <em>Submit Request</em> again to confirm.
                      </span>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button
                      data-testid="del-submit"
                      type="submit"
                      disabled={delLoading}
                      className="inline-flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl px-4 py-2 transition-colors disabled:opacity-60"
                    >
                      {delLoading
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <AlertTriangle className="w-3.5 h-3.5" />}
                      {showDelConfirm ? "Confirm & Submit Request" : "Submit Request"}
                    </button>
                    <button
                      type="button"
                      data-testid="del-cancel"
                      onClick={() => { setShowDelForm(false); setShowDelConfirm(false); setDelMsg(null); setDelReason(""); }}
                      className="text-xs text-stone-500 hover:text-stone-700 px-3 py-2"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
};

export default ClubDashboardPage;
