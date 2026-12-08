import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api";
import { useConfirm } from "../components/ConfirmDialog";
import {
  AlertCircle, AlertTriangle, Ban, CheckCircle2, Loader2,
  Shield, Trash2, Trophy, XCircle
} from "lucide-react";

/* ── Style constants ─────────────────────────────────────────────────── */
const btnVerify =
  "inline-flex items-center gap-1 bg-green-600 hover:bg-green-700 text-white text-xs font-bold rounded-xl px-3 py-1.5 transition-colors disabled:opacity-60";
const btnReject =
  "inline-flex items-center gap-1 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl px-3 py-1.5 transition-colors disabled:opacity-60";
const btnDanger =
  "inline-flex items-center gap-1 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl px-3 py-1.5 transition-colors disabled:opacity-60";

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

const ACH_STATUS_TABS = ["pending", "verified", "rejected", "all"];
const DEL_STATUS_TABS = ["pending", "rejected", "all"];

const STATUS_STYLES = {
  pending:  "bg-amber-100 text-amber-800 border-amber-300",
  verified: "bg-green-100 text-green-800 border-green-300",
  rejected: "bg-orange-100 text-orange-800 border-orange-300",
  approved: "bg-green-100 text-green-800 border-green-300",
};

const LEVEL_BADGE = {
  university:    "bg-blue-50 text-blue-700",
  national:      "bg-purple-50 text-purple-700",
  international: "bg-rose-50 text-rose-700",
};

/* ══════════════════════════════════════════════════════════════════════ */
/*  SECTION 1 — Achievement Verification                                  */
/* ══════════════════════════════════════════════════════════════════════ */

const AchievementsSection = () => {
  const [tab, setTab] = useState("pending");
  const [achievements, setAchievements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionState, setActionState] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch(`/api/dsw/achievements?status=${tab}`);
      setAchievements(res.achievements || []);
    } catch (e) {
      setError(e?.message || "Could not load achievements.");
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => { load(); }, [load]);

  const patchState = (id, patch) =>
    setActionState((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const handleVerify = async (a) => {
    patchState(a.id, { loading: true, msg: null });
    try {
      const res = await apiFetch(`/api/dsw/achievements/${a.id}/verify`, { method: "POST" });
      patchState(a.id, { loading: false, msg: { type: "ok", text: res.message } });
      if (tab === "pending") setTimeout(() => setAchievements((p) => p.filter((x) => x.id !== a.id)), 1200);
    } catch (e) {
      patchState(a.id, { loading: false, msg: { type: "error", text: e?.message || "Failed." } });
    }
  };

  const handleReject = async (a) => {
    const reason = actionState[a.id]?.reason || "";
    if (!reason.trim()) {
      patchState(a.id, { msg: { type: "error", text: "Please enter a rejection reason." } });
      return;
    }
    patchState(a.id, { loading: true, msg: null });
    try {
      const res = await apiFetch(`/api/dsw/achievements/${a.id}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      patchState(a.id, { loading: false, showReject: false, reason: "",
        msg: { type: "ok", text: res.message } });
      if (tab === "pending") setTimeout(() => setAchievements((p) => p.filter((x) => x.id !== a.id)), 1200);
    } catch (e) {
      patchState(a.id, { loading: false, msg: { type: "error", text: e?.message || "Failed." } });
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-tabs */}
      <div className="flex gap-1 p-1 bg-amber-50 border border-amber-200 rounded-xl w-fit">
        {ACH_STATUS_TABS.map((t) => (
          <button
            key={t}
            data-testid={`dsw-ach-tab-${t}`}
            onClick={() => setTab(t)}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all capitalize ${
              tab === t ? "bg-amber-700 text-white shadow" : "text-amber-800 hover:bg-amber-100"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {error && <Notice testId="dsw-ach-error">{error}</Notice>}

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-amber-600" />
        </div>
      ) : achievements.length === 0 ? (
        <div data-testid="dsw-ach-empty" className="text-center py-16 text-stone-400">
          <Trophy className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No {tab !== "all" ? tab : ""} achievements found.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {achievements.map((a) => {
            const st = actionState[a.id] || {};
            return (
              <div key={a.id} data-testid={`dsw-ach-${a.id}`} className="glass-panel rounded-2xl border-stone-200 bg-white p-5 space-y-3">
                {/* Title row */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif font-bold text-stone-900 text-base">{a.title}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize ${STATUS_STYLES[a.status] ?? ""}`}>
                        {a.status}
                      </span>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize ${LEVEL_BADGE[a.level] ?? "bg-stone-100 text-stone-600"}`}>
                        {a.level}
                      </span>
                    </div>
                    <p className="text-xs text-amber-700 font-semibold">
                      <Link to={`/clubs/${a.club_id}`} className="hover:underline">{a.club_name}</Link>
                    </p>
                  </div>
                  <div className="text-right text-xs text-stone-400 space-y-0.5">
                    <p>Achieved: {a.achieved_on}</p>
                    {a.submitted_at && <p>Submitted: {new Date(a.submitted_at).toLocaleDateString()}</p>}
                  </div>
                </div>

                {a.competition && (
                  <p className="text-xs text-stone-600">
                    <span className="font-semibold">Competition:</span> {a.competition}
                    {a.rank_label ? ` — ${a.rank_label}` : ""}
                  </p>
                )}
                <p className="text-xs text-stone-700">{a.description}</p>

                {Array.isArray(a.linked_students) && a.linked_students.length > 0 ? (
                  <p className="text-xs text-stone-500">
                    <span className="font-semibold">Students:</span>{" "}
                    {a.linked_students.map((s) => `${s.name} (${s.roll} · ${s.email})`).join(", ")}
                  </p>
                ) : a.member_name ? (
                  <p className="text-xs text-stone-500">
                    <span className="font-semibold">Member:</span> {a.member_name}
                    {a.member_email ? ` (${a.member_email})` : ""}
                  </p>
                ) : null}
                {a.submitted_by_name && (
                  <p className="text-xs text-stone-500">
                    <span className="font-semibold">Submitted by:</span> {a.submitted_by_name}
                  </p>
                )}

                {(a.proof_url || a.certificate_url) && (
                  <a
                    href={a.proof_url || a.certificate_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-amber-700 font-semibold hover:underline"
                  >
                    📎 View proof document ↗
                  </a>
                )}

                {a.status === "rejected" && a.rejection_reason && (
                  <div className="p-2 rounded-lg bg-orange-50 border border-orange-200 text-xs text-orange-900">
                    <span className="font-bold">Rejection reason:</span> {a.rejection_reason}
                  </div>
                )}
                {a.status === "verified" && a.verified_by_name && (
                  <p className="text-[11px] text-green-700">
                    ✓ Verified by {a.verified_by_name} on {new Date(a.verified_at).toLocaleDateString()}
                  </p>
                )}

                {st.msg && <Notice testId={`dsw-ach-msg-${a.id}`} type={st.msg.type}>{st.msg.text}</Notice>}

                {st.showReject && (
                  <div className="space-y-2">
                    <textarea
                      data-testid={`dsw-ach-reject-reason-${a.id}`}
                      value={st.reason || ""}
                      onChange={(e) => patchState(a.id, { reason: e.target.value })}
                      placeholder="Enter rejection reason…"
                      rows={2}
                      className="w-full bg-amber-50/50 border border-amber-200 rounded-xl px-3 py-2 text-sm text-stone-800 placeholder-amber-800/30 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all"
                    />
                    <div className="flex gap-2">
                      <button data-testid={`dsw-ach-reject-confirm-${a.id}`} onClick={() => handleReject(a)} disabled={st.loading} className={btnReject}>
                        {st.loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <XCircle className="w-3 h-3" />}
                        Confirm Reject
                      </button>
                      <button
                        data-testid={`dsw-ach-reject-cancel-${a.id}`}
                        onClick={() => patchState(a.id, { showReject: false, reason: "", msg: null })}
                        className="text-xs text-stone-500 hover:text-stone-700"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {a.status === "pending" && !st.msg?.type !== "ok" && (
                  <div className="flex flex-wrap gap-2 pt-1 border-t border-amber-50">
                    <button data-testid={`dsw-ach-verify-${a.id}`} onClick={() => handleVerify(a)} disabled={st.loading} className={btnVerify}>
                      {st.loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                      Verify
                    </button>
                    {!st.showReject && (
                      <button data-testid={`dsw-ach-reject-${a.id}`} onClick={() => patchState(a.id, { showReject: true, msg: null })} disabled={st.loading} className={btnReject}>
                        <XCircle className="w-3 h-3" /> Reject
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ══════════════════════════════════════════════════════════════════════ */
/*  SECTION 2 — Club Dissolution Requests                                 */
/* ══════════════════════════════════════════════════════════════════════ */

const DeletionRequestsSection = () => {
  const [tab, setTab] = useState("pending");
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  /* Per-card action state */
  const [actionState, setActionState] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch(`/api/admin/deletion-requests?status=${tab}`);
      setRequests(res.requests || []);
    } catch (e) {
      setError(e?.message || "Could not load dissolution requests.");
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => { load(); }, [load]);

  const patchState = (id, patch) =>
    setActionState((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  /* ── Approve (delete club) ─── */
  const handleApprove = async (dr) => {
    const ok = await confirm({
      title: "Permanently delete club",
      message: `PERMANENTLY DELETE "${dr.club_name}"?\n\nThis cannot be undone. All club data, events, and achievements will be removed.`,
      confirmLabel: "Delete club permanently",
      cancelLabel: "Cancel",
      danger: true,
    });
    if (!ok) return;
    patchState(dr.id, { loading: true, msg: null });
    try {
      const res = await apiFetch(`/api/admin/deletion-requests/${dr.id}/approve`, { method: "POST" });
      patchState(dr.id, { loading: false, msg: { type: "ok", text: res.message } });
      setTimeout(() => setRequests((p) => p.filter((x) => x.id !== dr.id)), 1500);
    } catch (e) {
      patchState(dr.id, { loading: false, msg: { type: "error", text: e?.message || "Failed to approve." } });
    }
  };

  /* ── Reject (club stays) ─── */
  const handleReject = async (dr) => {
    const comment = actionState[dr.id]?.comment || "";
    if (!comment.trim()) {
      patchState(dr.id, { msg: { type: "error", text: "Please enter a reason for rejecting the dissolution request." } });
      return;
    }
    patchState(dr.id, { loading: true, msg: null });
    try {
      const res = await apiFetch(`/api/admin/deletion-requests/${dr.id}/reject`, {
        method: "POST",
        body: JSON.stringify({ comment }),
      });
      patchState(dr.id, { loading: false, showReject: false, comment: "",
        msg: { type: "ok", text: res.message } });
      if (tab === "pending") setTimeout(() => setRequests((p) => p.filter((x) => x.id !== dr.id)), 1500);
    } catch (e) {
      patchState(dr.id, { loading: false, msg: { type: "error", text: e?.message || "Failed." } });
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-tabs */}
      <div className="flex gap-1 p-1 bg-red-50 border border-red-200 rounded-xl w-fit">
        {DEL_STATUS_TABS.map((t) => (
          <button
            key={t}
            data-testid={`dsw-del-tab-${t}`}
            onClick={() => setTab(t)}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all capitalize ${
              tab === t ? "bg-red-700 text-white shadow" : "text-red-800 hover:bg-red-100"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {error && <Notice testId="dsw-del-error">{error}</Notice>}

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-red-600" />
        </div>
      ) : requests.length === 0 ? (
        <div data-testid="dsw-del-empty" className="text-center py-16 text-stone-400">
          <Trash2 className="w-10 h-10 mx-auto mb-3 opacity-20" />
          <p className="text-sm">No {tab !== "all" ? tab : ""} dissolution requests.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((dr) => {
            const st = actionState[dr.id] || {};
            return (
              <div
                key={dr.id}
                data-testid={`dsw-del-${dr.id}`}
                className="rounded-2xl border-2 border-red-200 bg-red-50/40 p-5 space-y-3"
              >
                {/* Header row */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif font-bold text-red-900 text-base">{dr.club_name}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize ${STATUS_STYLES[dr.status] ?? "bg-stone-100 text-stone-700 border-stone-300"}`}>
                        {dr.status}
                      </span>
                      {dr.category && (
                        <span className="text-[10px] text-stone-500 capitalize">{dr.category}</span>
                      )}
                    </div>
                    <p className="text-xs text-stone-600">
                      <span className="font-semibold">Requested by:</span> {dr.requested_by_name}
                      {dr.requested_by_email ? ` (${dr.requested_by_email})` : ""}
                    </p>
                  </div>
                  <div className="text-right text-xs text-stone-400 space-y-0.5">
                    <p>Submitted: {new Date(dr.created_at).toLocaleDateString()}</p>
                    {dr.members_count != null && (
                      <p>{dr.members_count} active member{dr.members_count !== 1 ? "s" : ""}</p>
                    )}
                  </div>
                </div>

                {/* Reason */}
                <div className="p-3 rounded-xl bg-white border border-red-100 text-xs text-stone-700 italic leading-relaxed">
                  "{dr.reason}"
                </div>

                {/* DSW remarks on rejected */}
                {dr.status === "rejected" && dr.admin_comment && (
                  <div className="p-2 rounded-lg bg-orange-50 border border-orange-200 text-xs text-orange-900">
                    <span className="font-bold">DSW remarks:</span> {dr.admin_comment}
                    {dr.reviewed_by_name && (
                      <span className="text-stone-400"> — by {dr.reviewed_by_name}</span>
                    )}
                  </div>
                )}

                {/* Feedback */}
                {st.msg && <Notice testId={`dsw-del-msg-${dr.id}`} type={st.msg.type}>{st.msg.text}</Notice>}

                {/* Reject textarea */}
                {st.showReject && (
                  <div className="space-y-2">
                    <textarea
                      data-testid={`dsw-del-reject-comment-${dr.id}`}
                      value={st.comment || ""}
                      onChange={(e) => patchState(dr.id, { comment: e.target.value })}
                      placeholder="Enter reason for rejecting this dissolution request…"
                      rows={2}
                      className="w-full bg-white border border-orange-200 rounded-xl px-3 py-2 text-sm text-stone-800 placeholder-orange-300/60 focus:outline-none focus:border-orange-400 focus:ring-1 focus:ring-orange-300 transition-all"
                    />
                    <div className="flex gap-2">
                      <button data-testid={`dsw-del-reject-confirm-${dr.id}`} onClick={() => handleReject(dr)} disabled={st.loading} className={btnReject}>
                        {st.loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <XCircle className="w-3 h-3" />}
                        Confirm Reject
                      </button>
                      <button
                        data-testid={`dsw-del-reject-cancel-${dr.id}`}
                        onClick={() => patchState(dr.id, { showReject: false, comment: "", msg: null })}
                        className="text-xs text-stone-500 hover:text-stone-700"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Primary actions — only for pending */}
                {dr.status === "pending" && !st.msg && (
                  <div className="flex flex-wrap gap-2 pt-1 border-t border-red-100">
                    <button
                      data-testid={`dsw-del-approve-${dr.id}`}
                      onClick={() => handleApprove(dr)}
                      disabled={st.loading}
                      className={btnDanger}
                    >
                      {st.loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                      Approve & Delete Club
                    </button>
                    {!st.showReject && (
                      <button
                        data-testid={`dsw-del-reject-${dr.id}`}
                        onClick={() => patchState(dr.id, { showReject: true, msg: null })}
                        disabled={st.loading}
                        className={btnReject}
                      >
                        <XCircle className="w-3 h-3" /> Reject Request
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ══════════════════════════════════════════════════════════════════════ */
/*  SECTION 3 — Achievement Deletion Requests                             */
/* ══════════════════════════════════════════════════════════════════════ */

const AchievementDeletionsSection = () => {
  const confirm = useConfirm();
  const [tab, setTab] = useState("pending");
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionState, setActionState] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch(`/api/dsw/achievement-deletion-requests?status=${tab}`);
      setRequests(res.requests || []);
    } catch (e) {
      setError(e?.message || "Could not load achievement deletion requests.");
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => { load(); }, [load]);

  const patchState = (id, patch) =>
    setActionState((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const handleApprove = async (reqItem) => {
    const ok = await confirm({
      title: "Approve achievement deletion",
      message: `Approve deletion of "${reqItem.achievement_title}" (${reqItem.club_name})? This permanently removes the achievement.`,
      confirmLabel: "Approve & Delete",
      cancelLabel: "Cancel",
      danger: true,
    });
    if (!ok) return;
    patchState(reqItem.id, { loading: true, msg: null });
    try {
      const res = await apiFetch(`/api/dsw/achievement-deletion-requests/${reqItem.id}/approve`, { method: "POST" });
      patchState(reqItem.id, { loading: false, msg: { type: "ok", text: res.message } });
      if (tab === "pending") setTimeout(() => setRequests((p) => p.filter((x) => x.id !== reqItem.id)), 1500);
    } catch (e) {
      patchState(reqItem.id, { loading: false, msg: { type: "error", text: e?.message || "Failed to approve." } });
    }
  };

  const handleReject = async (reqItem) => {
    const reason = actionState[reqItem.id]?.reason || "";
    if (!reason.trim()) {
      patchState(reqItem.id, { msg: { type: "error", text: "Please enter a rejection reason." } });
      return;
    }
    patchState(reqItem.id, { loading: true, msg: null });
    try {
      const res = await apiFetch(`/api/dsw/achievement-deletion-requests/${reqItem.id}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      patchState(reqItem.id, { loading: false, showReject: false, reason: "", msg: { type: "ok", text: res.message } });
      if (tab === "pending") setTimeout(() => setRequests((p) => p.filter((x) => x.id !== reqItem.id)), 1500);
    } catch (e) {
      patchState(reqItem.id, { loading: false, msg: { type: "error", text: e?.message || "Failed to reject." } });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex gap-1 p-1 bg-amber-50 border border-amber-200 rounded-xl w-fit">
        {DEL_STATUS_TABS.map((t) => (
          <button
            key={t}
            data-testid={`dsw-ach-del-tab-${t}`}
            onClick={() => setTab(t)}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all capitalize ${
              tab === t ? "bg-amber-700 text-white shadow" : "text-amber-800 hover:bg-amber-100"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-orange-100/70 border border-orange-300 text-orange-950 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-amber-600" /></div>
      ) : requests.length === 0 ? (
        <div className="glass-panel rounded-2xl border-stone-200 bg-white p-10 text-center text-stone-400">
          <Trash2 className="w-10 h-10 mx-auto mb-2 text-amber-200" />
          <p className="text-sm">No {tab} achievement deletion requests.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((r) => {
            const st = actionState[r.id] || {};
            return (
              <div key={r.id} data-testid={`dsw-ach-del-${r.id}`} className="glass-panel rounded-2xl border-stone-200 bg-white p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif font-bold text-stone-900 text-base">{r.achievement_title}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border capitalize ${STATUS_STYLES[r.status] ?? ""}`}>
                        {r.status}
                      </span>
                    </div>
                    <p className="text-xs text-amber-700 font-semibold">
                      <Link to={`/clubs/${r.club_id}`} className="hover:underline">{r.club_name}</Link>
                    </p>
                  </div>
                  <div className="text-right text-xs text-stone-400">
                    <p>Requested: {new Date(r.created_at).toLocaleDateString()}</p>
                    <p>By: {r.requested_by_name}</p>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-stone-700">
                  <span className="font-bold text-stone-900">Reason:</span> {r.reason}
                </div>

                {r.status === "rejected" && r.admin_comment && (
                  <div className="p-2 rounded-lg bg-orange-50 border border-orange-200 text-xs text-orange-900">
                    <span className="font-bold">DSW comment:</span> {r.admin_comment}
                  </div>
                )}

                {st.msg && (
                  <div className={`p-2.5 rounded-xl text-xs border ${
                    st.msg.type === "ok"
                      ? "bg-amber-50 border-amber-300 text-amber-950"
                      : "bg-orange-100/70 border-orange-300 text-orange-950"
                  }`}>
                    {st.msg.text}
                  </div>
                )}

                {r.status === "pending" && (
                  <div className="space-y-2 pt-1">
                    {st.showReject && (
                      <div className="space-y-2 p-3 rounded-xl bg-orange-50/60 border border-orange-200">
                        <textarea
                          rows={2}
                          value={st.reason || ""}
                          onChange={(e) => patchState(r.id, { reason: e.target.value })}
                          placeholder="Reason for rejecting deletion..."
                          className="w-full bg-white border border-orange-300 rounded-xl px-3 py-2 text-xs text-stone-800 focus:outline-none"
                        />
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleReject(r)}
                            disabled={st.loading}
                            className={btnReject}
                          >
                            Confirm Reject
                          </button>
                          <button
                            onClick={() => patchState(r.id, { showReject: false, reason: "" })}
                            className="text-xs text-stone-500 hover:text-stone-800 px-2"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        data-testid={`dsw-ach-del-approve-${r.id}`}
                        onClick={() => handleApprove(r)}
                        disabled={st.loading}
                        className="inline-flex items-center gap-1 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl px-3 py-1.5 transition-colors disabled:opacity-60"
                      >
                        <Trash2 className="w-3 h-3" /> Approve &amp; Delete
                      </button>
                      {!st.showReject && (
                        <button
                          data-testid={`dsw-ach-del-reject-${r.id}`}
                          onClick={() => patchState(r.id, { showReject: true, msg: null })}
                          disabled={st.loading}
                          className={btnReject}
                        >
                          <XCircle className="w-3 h-3" /> Reject
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ══════════════════════════════════════════════════════════════════════ */
/*  MAIN PAGE — top-level sections via portal tabs                        */
/* ══════════════════════════════════════════════════════════════════════ */

const PORTAL_TABS = [
  { id: "achievements",  label: "Achievement Verification", icon: Trophy },
  { id: "ach_deletions", label: "Achievement Deletions",    icon: Trash2 },
  { id: "deletions",     label: "Club Dissolution Requests", icon: Ban },
];

export const DswVerificationsPage = () => {
  const confirm = useConfirm();
  const [portalTab, setPortalTab] = useState("achievements");

  return (
    <main data-testid="dsw-page" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="border-b border-amber-200/60 pb-4">
        <div className="flex items-center gap-2 mb-1">
          <Shield className="w-5 h-5 text-amber-700" />
          <h1 className="text-2xl font-extrabold font-serif text-stone-900">DSW Admin Portal</h1>
        </div>
        <p className="text-xs text-stone-500">
          Review achievement submissions and club dissolution requests.
        </p>
      </div>

      {/* Top-level portal tabs */}
      <div className="flex gap-1 p-1 bg-stone-100 border border-stone-200 rounded-2xl w-fit">
        {PORTAL_TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            data-testid={`dsw-tab-${id}`}
            onClick={() => setPortalTab(id)}
            className={`flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold transition-all ${
              portalTab === id
                ? "bg-white shadow text-stone-900 border border-stone-200"
                : "text-stone-500 hover:text-stone-800 hover:bg-stone-50"
            }`}
          >
            <Icon className={`w-3.5 h-3.5 ${id === "deletions" ? "text-red-500" : "text-amber-600"}`} />
            {label}
          </button>
        ))}
      </div>

      {/* Section content */}
      {portalTab === "achievements"  && <AchievementsSection />}
      {portalTab === "ach_deletions" && <AchievementDeletionsSection />}
      {portalTab === "deletions"     && <DeletionRequestsSection />}
    </main>
  );
};

export default DswVerificationsPage;
