import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch, resolveAssetUrl } from "../lib/api";
import { useApp } from "../context/AppContext";
import { useConfirm } from "./ConfirmDialog";
import {
  Building2,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ShieldCheck,
  Mail,
  Users,
  Clock,
  AlertCircle,
  Trash2,
  Ban,
  RotateCcw,
  Crown
} from "lucide-react";

const STATUS_BUCKETS = [
  { key: "pending", label: "Pending Review" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "suspended", label: "Suspended" }
];

/**
 * AdminClubReview
 * DSW / admin screen for reviewing club submissions, club deletion requests,
 * and suspending/reactivating clubs.
 */
export const AdminClubReview = () => {
  const { reloadClubs } = useApp();
  const confirm = useConfirm();

  const [mode, setMode] = useState("submissions"); // "submissions" | "deletions"
  const [statusBucket, setStatusBucket] = useState("pending");

  const [clubs, setClubs] = useState([]);
  const [selectedClubId, setSelectedClubId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [comment, setComment] = useState("");

  const [deletionRequests, setDeletionRequests] = useState([]);
  const [selectedDeletion, setSelectedDeletion] = useState(null);
  const [deletionComment, setDeletionComment] = useState("");

  const [handoverRequests, setHandoverRequests] = useState([]);
  const [selectedHandover, setSelectedHandover] = useState(null);
  const [handoverComment, setHandoverComment] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [isActing, setIsActing] = useState(false);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setError("");

    try {
      const [clubsData, delData, handData] = await Promise.all([
        apiFetch(`/api/admin/clubs?status=${statusBucket}`),
        apiFetch("/api/admin/deletion-requests?status=pending"),
        apiFetch("/api/admin/president-change-requests?status=pending")
      ]);
      setClubs(clubsData.clubs || []);
      setDeletionRequests(delData.requests || []);
      setHandoverRequests(handData.requests || []);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  }, [statusBucket]);

  const loadDetail = useCallback(async (clubId) => {
    try {
      const data = await apiFetch(`/api/admin/clubs/${clubId}`);
      setDetail(data);
    } catch (detailError) {
      setError(detailError.message);
    }
  }, []);

  useEffect(() => {
    setSelectedClubId(null);
    setDetail(null);
    loadAll();
  }, [loadAll]);

  const handleSelect = (clubId) => {
    setSelectedClubId(clubId);
    setComment("");
    setActionMessage("");
    setDetail(null);
    loadDetail(clubId);
  };

  const handleReviewAction = async (action) => {
    if (!selectedClubId) return;

    if ((action === "reject" || action === "suspend") && !comment.trim()) {
      setError(
        action === "reject"
          ? "Please write a rejection reason first. The student will see this text."
          : "Please write a reason for suspending this club."
      );
      return;
    }

    setIsActing(true);
    setError("");
    setActionMessage("");

    try {
      const data = await apiFetch(`/api/admin/clubs/${selectedClubId}/${action}`, {
        method: "POST",
        body: JSON.stringify({ comment: comment.trim() || null })
      });

      setActionMessage(data.message);
      await loadAll();
      await loadDetail(selectedClubId);
      reloadClubs();
      setComment("");
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setIsActing(false);
    }
  };

  const handleDeletionDecision = async (decision) => {
    if (!selectedDeletion) return;

    if (decision === "reject" && !deletionComment.trim()) {
      setError("Please provide a reason for declining the deletion request.");
      return;
    }

    if (decision === "approve") {
      const ok = await confirm({
        title: "Permanently delete club",
        message: `Permanently delete "${selectedDeletion.club_name}" and all its events, announcements, achievements, and memberships? This cannot be undone.`,
        confirmLabel: "Delete club permanently",
        cancelLabel: "Cancel",
        danger: true,
      });
      if (!ok) return;
    }

    setIsActing(true);
    setError("");
    setActionMessage("");

    try {
      const data = await apiFetch(`/api/admin/deletion-requests/${selectedDeletion.id}/${decision}`, {
        method: "POST",
        body: JSON.stringify({ comment: deletionComment.trim() || null })
      });

      setActionMessage(data.message);
      setSelectedDeletion(null);
      setDeletionComment("");
      await loadAll();
      reloadClubs();
    } catch (err) {
      setError(err.message);
    } finally {
      setIsActing(false);
    }
  };

  return (
    <section data-testid="admin-review-page" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-amber-200/60 pb-4">
        <div>
          <h2 className="text-2xl font-extrabold text-stone-900 flex items-center space-x-2 font-serif">
            <ShieldCheck className="w-5 h-5 text-amber-700" />
            <span>DSW Admin Review Center</span>
          </h2>
          <p className="text-xs text-stone-600 mt-1">
            Review club submissions, approve or decline president club deletion requests, and manage society status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Link
            to="/admin/clubs"
            className="px-3 py-1.5 bg-white text-stone-700 border border-amber-200 rounded-xl text-xs font-semibold hover:bg-amber-50 transition-colors"
          >
            All Clubs
          </Link>
          <Link
            to="/admin/users"
            className="px-3 py-1.5 bg-white text-stone-700 border border-amber-200 rounded-xl text-xs font-semibold hover:bg-amber-50 transition-colors"
          >
            User Roles
          </Link>
          <button
            data-testid="admin-review-refresh"
            onClick={loadAll}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-white text-stone-700 border border-amber-200 rounded-xl text-xs font-semibold hover:bg-amber-50 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 text-amber-700" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Mode Switcher: Submissions vs Deletion Requests */}
      <div className="flex flex-wrap gap-2">
        <button
          data-testid="admin-mode-submissions"
          onClick={() => setMode("submissions")}
          className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 ${
            mode === "submissions"
              ? "bg-amber-800 text-white border-amber-800 shadow-sm"
              : "bg-white text-stone-700 border-amber-200 hover:bg-amber-50"
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Club Submissions &amp; Status</span>
        </button>

        <button
          data-testid="admin-mode-deletions"
          onClick={() => setMode("deletions")}
          className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 ${
            mode === "deletions"
              ? "bg-orange-800 text-white border-orange-800 shadow-sm"
              : "bg-white text-stone-700 border-amber-200 hover:bg-amber-50"
          }`}
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Club Deletion Requests</span>
          {deletionRequests.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-orange-600 text-white">
              {deletionRequests.length}
            </span>
          )}
        </button>

        <button
          data-testid="admin-mode-handovers"
          onClick={() => setMode("handovers")}
          className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 ${
            mode === "handovers"
              ? "bg-amber-700 text-white border-amber-700 shadow-sm"
              : "bg-white text-stone-700 border-amber-200 hover:bg-amber-50"
          }`}
        >
          <Crown className="w-3.5 h-3.5" />
          <span>President Handover</span>
          {handoverRequests.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-600 text-white">
              {handoverRequests.length}
            </span>
          )}
        </button>
      </div>

      {error && (
        <div data-testid="admin-review-error" className="flex items-start space-x-2 p-3 bg-orange-100/70 border border-orange-300 rounded-xl text-orange-950 text-xs">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-orange-700" />
          <span>{error}</span>
        </div>
      )}

      {actionMessage && (
        <div data-testid="admin-review-message" className="flex items-start space-x-2 p-3 bg-amber-100/70 border border-amber-300 rounded-xl text-amber-950 text-xs">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-amber-800" />
          <span>{actionMessage}</span>
        </div>
      )}

      {mode === "submissions" ? (
        <>
          {/* Bucket Tabs */}
          <div className="flex flex-wrap gap-2">
            {STATUS_BUCKETS.map((b) => (
              <button
                key={b.key}
                data-testid={`admin-bucket-${b.key}`}
                onClick={() => setStatusBucket(b.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                  statusBucket === b.key
                    ? "bg-fall-600 text-white border-fall-600"
                    : "bg-white text-stone-700 border-amber-200 hover:bg-amber-50"
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* CLUB LIST */}
            <div className="lg:col-span-2 space-y-3">
              <h3 className="text-sm font-bold text-stone-900 flex items-center space-x-2 font-serif capitalize">
                <Clock className="w-4 h-4 text-amber-700" />
                <span>
                  {statusBucket} ({clubs.length})
                </span>
              </h3>

              {isLoading && <p className="text-xs text-stone-500">Loading queue...</p>}

              {!isLoading && clubs.length === 0 && (
                <div className="glass-panel p-6 rounded-2xl border-stone-200 bg-white text-center text-stone-500 text-xs">
                  No {statusBucket} clubs right now.
                </div>
              )}

              <div className="space-y-2 max-h-[65vh] overflow-y-auto pr-1">
                {clubs.map((club) => (
                  <button
                    key={club.id}
                    data-testid={`admin-club-${club.id}`}
                    onClick={() => handleSelect(club.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-all ${
                      selectedClubId === club.id
                        ? "bg-amber-100/70 border-amber-400 shadow-sm"
                        : "bg-white border-amber-200/80 hover:bg-amber-50/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-stone-900 text-sm font-serif">{club.name}</h4>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          {club.category} • by {club.submitted_by_name || "Unknown"}
                        </p>
                        <p className="text-[10px] text-stone-400 mt-0.5">
                          Submitted {new Date(club.created_at).toLocaleDateString()}
                        </p>
                      </div>

                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-orange-100 text-orange-950 border border-orange-300 shrink-0">
                        {club.status}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* DETAIL + ACTIONS */}
            <div className="lg:col-span-3">
              {!selectedClubId ? (
                <div className="glass-panel p-8 rounded-2xl border-stone-200 bg-white text-center text-stone-500 text-xs">
                  Select a club on the left to review its full submission and history.
                </div>
              ) : !detail ? (
                <div className="glass-panel p-8 rounded-2xl border-stone-200 bg-white text-center text-stone-500 text-xs">
                  Loading club details...
                </div>
              ) : (
                <div className="glass-panel p-6 rounded-2xl border-stone-200 bg-white space-y-5">
                  <div className="flex items-start gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-amber-50/50 border-2 border-amber-200 flex items-center justify-center overflow-hidden shrink-0">
                      {detail.club.logo_url ? (
                        <img
                          src={resolveAssetUrl(detail.club.logo_url)}
                          alt={detail.club.name}
                          className="w-full h-full object-contain p-1.5"
                        />
                      ) : (
                        <Building2 className="w-7 h-7 text-stone-300" />
                      )}
                    </div>

                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg font-extrabold text-stone-900 font-serif">{detail.club.name}</h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-orange-100 text-orange-950 border border-orange-300">
                          {detail.club.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 mt-1">
                        {detail.club.category} • {detail.club.members_count} member(s) • Created{" "}
                        {new Date(detail.club.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-stone-900 mb-1 font-serif">Description</h4>
                    <p className="text-xs text-stone-600 leading-relaxed whitespace-pre-line">{detail.club.description}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 bg-amber-50/50 border border-amber-200/80 rounded-xl">
                      <span className="text-[10px] font-bold uppercase text-amber-800">Advisor</span>
                      <p className="font-semibold text-stone-900 mt-0.5">{detail.club.advisor_name}</p>
                      {detail.club.advisor_department && (
                        <p className="text-[10px] text-stone-500">{detail.club.advisor_department}</p>
                      )}
                    </div>

                    <div className="p-3 bg-amber-50/50 border border-amber-200/80 rounded-xl">
                      <span className="text-[10px] font-bold uppercase text-orange-800">Advisor Email</span>
                      {detail.club.advisor_email ? (
                        <a
                          href={`mailto:${detail.club.advisor_email}`}
                          className="flex items-center gap-1 mt-0.5 text-amber-800 hover:underline"
                        >
                          <Mail className="w-3 h-3" />
                          <span className="truncate">{detail.club.advisor_email}</span>
                        </a>
                      ) : (
                        <p className="text-[10px] text-stone-400 mt-0.5">Not provided</p>
                      )}
                    </div>

                    <div className="p-3 bg-amber-50/50 border border-amber-200/80 rounded-xl">
                      <span className="text-[10px] font-bold uppercase text-amber-900">Members</span>
                      <p className="flex items-center gap-1 font-semibold text-stone-900 mt-0.5">
                        <Users className="w-3.5 h-3.5 text-amber-700" />
                        {detail.club.members_count}
                      </p>
                    </div>
                  </div>

                  {/* Audit trail */}
                  <div>
                    <h4 className="text-xs font-bold text-stone-900 mb-2 font-serif">Status History</h4>
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {detail.history.map((entry) => (
                        <div key={entry.id} className="p-3 bg-amber-50/40 border border-amber-200/60 rounded-xl text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-stone-900 uppercase">{entry.action}</span>
                            <span className="text-[10px] text-stone-500">
                              {new Date(entry.created_at).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-600 mt-1">
                            by {entry.acted_by_name} ({entry.acted_by_role})
                          </p>
                          {entry.comment && <p className="text-[11px] text-stone-700 mt-1 italic">"{entry.comment}"</p>}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Decision */}
                  <div className="border-t border-amber-200/60 pt-5 space-y-3">
                    <h4 className="text-xs font-bold text-stone-900 font-serif">DSW Action</h4>

                    <textarea
                      data-testid="admin-review-comment"
                      rows={3}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Comment or reason (required when rejecting or suspending a club)..."
                      className="w-full bg-amber-50/50 border border-amber-200 rounded-xl p-3 text-xs text-stone-800 focus:outline-none focus:bg-white focus:border-amber-500"
                    />

                    {detail.club.status === "pending" && (
                      <div className="flex flex-col sm:flex-row gap-3">
                        <button
                          data-testid="admin-club-approve"
                          onClick={() => handleReviewAction("approve")}
                          disabled={isActing}
                          className="flex-1 py-2.5 bg-gradient-to-r from-amber-700 to-orange-700 hover:from-amber-600 hover:to-orange-600 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Approve Club</span>
                        </button>

                        <button
                          data-testid="admin-club-reject"
                          onClick={() => handleReviewAction("reject")}
                          disabled={isActing}
                          className="flex-1 py-2.5 bg-stone-800 hover:bg-stone-900 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Reject Club</span>
                        </button>
                      </div>
                    )}

                    {detail.club.status === "approved" && (
                      <button
                        data-testid="admin-club-suspend"
                        onClick={() => handleReviewAction("suspend")}
                        disabled={isActing}
                        className="w-full py-2.5 bg-orange-800 hover:bg-orange-900 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <Ban className="w-4 h-4" />
                        <span>Suspend Club</span>
                      </button>
                    )}

                    {detail.club.status === "suspended" && (
                      <button
                        data-testid="admin-club-reactivate"
                        onClick={() => handleReviewAction("reactivate")}
                        disabled={isActing}
                        className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Reactivate Club</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      ) : mode === "deletions" ? (
        /* DELETION REQUESTS TAB */
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-sm font-bold text-stone-900 flex items-center space-x-2 font-serif">
              <Trash2 className="w-4 h-4 text-orange-700" />
              <span>Pending Deletion Requests ({deletionRequests.length})</span>
            </h3>

            {isLoading && <p className="text-xs text-stone-500">Loading deletion requests...</p>}

            {!isLoading && deletionRequests.length === 0 && (
              <div className="glass-panel p-6 rounded-2xl border-stone-200 bg-white text-center text-stone-500 text-xs">
                No pending club deletion requests.
              </div>
            )}

            <div className="space-y-2">
              {deletionRequests.map((req) => (
                <button
                  key={req.id}
                  data-testid={`admin-deletion-${req.id}`}
                  onClick={() => {
                    setSelectedDeletion(req);
                    setDeletionComment("");
                    setError("");
                    setActionMessage("");
                  }}
                  className={`w-full text-left p-4 rounded-xl border transition-all ${
                    selectedDeletion?.id === req.id
                      ? "bg-orange-100/70 border-orange-400 shadow-sm"
                      : "bg-white border-amber-200/80 hover:bg-amber-50/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-stone-900 text-sm font-serif">{req.club_name}</h4>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        {req.category} • Requested by {req.requested_by_name}
                      </p>
                      <p className="text-[11px] text-orange-900 mt-1 line-clamp-2 italic">"{req.reason}"</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-orange-800 text-white shrink-0">
                      Delete Req
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3">
            {!selectedDeletion ? (
              <div className="glass-panel p-8 rounded-2xl border-stone-200 bg-white text-center text-stone-500 text-xs">
                Select a club deletion request on the left to review the president's reason and grant or deny DSW permission.
              </div>
            ) : (
              <div className="glass-panel p-6 rounded-2xl border-orange-300 bg-white space-y-5">
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-amber-50/50 border border-amber-200 flex items-center justify-center overflow-hidden shrink-0">
                    {selectedDeletion.logo_url ? (
                      <img
                        src={resolveAssetUrl(selectedDeletion.logo_url)}
                        alt={selectedDeletion.club_name}
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <Building2 className="w-6 h-6 text-stone-300" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold text-stone-900 font-serif">{selectedDeletion.club_name}</h3>
                    <p className="text-xs text-stone-500">
                      {selectedDeletion.category} • {selectedDeletion.members_count || 1} member(s) • Advisor:{" "}
                      {selectedDeletion.advisor_name}
                    </p>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Requested by President <strong>{selectedDeletion.requested_by_name}</strong> (
                      {selectedDeletion.requested_by_email}) on{" "}
                      {new Date(selectedDeletion.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-orange-50/70 border border-orange-200 space-y-1 text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-orange-900">
                    President's Reason for Dissolving the Club
                  </span>
                  <p className="text-stone-800 font-medium leading-relaxed whitespace-pre-line">
                    "{selectedDeletion.reason}"
                  </p>
                </div>

                <div className="space-y-3 pt-2 border-t border-amber-200/60">
                  <h4 className="text-xs font-bold text-stone-900 font-serif">DSW Decision Note</h4>
                  <textarea
                    data-testid="admin-deletion-comment"
                    rows={3}
                    value={deletionComment}
                    onChange={(e) => setDeletionComment(e.target.value)}
                    placeholder="Optional note when approving deletion. Required when declining the deletion request..."
                    className="w-full bg-amber-50/50 border border-amber-200 rounded-xl p-3 text-xs text-stone-800 focus:outline-none focus:bg-white focus:border-amber-500"
                  />

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      data-testid="admin-deletion-approve"
                      onClick={() => handleDeletionDecision("approve")}
                      disabled={isActing}
                      className="flex-1 py-2.5 bg-red-700 hover:bg-red-800 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>{isActing ? "Working..." : "Grant Permission & Delete Club"}</span>
                    </button>

                    <button
                      data-testid="admin-deletion-reject"
                      onClick={() => handleDeletionDecision("reject")}
                      disabled={isActing}
                      className="flex-1 py-2.5 bg-stone-800 hover:bg-stone-900 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>{isActing ? "Working..." : "Decline Deletion Request"}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* PRESIDENT HANDOVER REQUESTS QUEUE */
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-sm font-bold text-stone-900 flex items-center space-x-2 font-serif">
              <Crown className="w-4 h-4 text-amber-700" />
              <span>Pending Handover Applications ({handoverRequests.length})</span>
            </h3>

            {isLoading && <p className="text-xs text-stone-500">Loading handover requests...</p>}

            {!isLoading && handoverRequests.length === 0 && (
              <div className="glass-panel p-6 rounded-2xl border-stone-200 bg-white text-center text-stone-500 text-xs">
                No pending president handover applications.
              </div>
            )}

            <div className="space-y-2 max-h-[65vh] overflow-y-auto pr-1">
              {handoverRequests.map((req) => (
                <button
                  key={req.id}
                  data-testid={`admin-handover-${req.id}`}
                  onClick={() => {
                    setSelectedHandover(req);
                    setHandoverComment("");
                    setError("");
                    setActionMessage("");
                  }}
                  className={`w-full text-left p-4 rounded-xl border transition-all ${
                    selectedHandover?.id === req.id
                      ? "bg-amber-100/70 border-amber-400 shadow-sm"
                      : "bg-white border-amber-200/80 hover:bg-amber-50/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-stone-900 text-sm font-serif">{req.club_name}</h4>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        {req.current_president_name} → <strong>{req.proposed_name}</strong>
                      </p>
                      <p className="text-[11px] text-amber-900 mt-1 line-clamp-2 italic">"{req.reason}"</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-700 text-white shrink-0">
                      Handover
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3">
            {!selectedHandover ? (
              <div className="glass-panel p-8 rounded-2xl border-stone-200 bg-white text-center text-stone-500 text-xs">
                Select a president handover application on the left to review and approve or decline it.
              </div>
            ) : (
              <div className="glass-panel p-6 rounded-2xl border-amber-300 bg-white space-y-5">
                <div>
                  <h3 className="text-lg font-extrabold text-stone-900 font-serif">{selectedHandover.club_name}</h3>
                  <p className="text-xs text-stone-600 mt-1">
                    <strong>Current President:</strong> {selectedHandover.current_president_name} ({selectedHandover.current_president_email})
                  </p>
                  <p className="text-xs text-stone-600 mt-0.5">
                    <strong>Proposed Successor:</strong> {selectedHandover.proposed_name} ({selectedHandover.proposed_email})
                  </p>
                  <p className="text-[11px] text-stone-400 mt-1">
                    Submitted on {new Date(selectedHandover.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1 text-xs">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900">
                    Handover Application / Reason
                  </span>
                  <p className="text-stone-800 font-medium leading-relaxed whitespace-pre-line">
                    "{selectedHandover.reason}"
                  </p>
                </div>

                <div className="space-y-3 pt-2 border-t border-amber-200/60">
                  <h4 className="text-xs font-bold text-stone-900 font-serif">DSW Decision Note</h4>
                  <textarea
                    data-testid="admin-handover-comment"
                    rows={3}
                    value={handoverComment}
                    onChange={(e) => setHandoverComment(e.target.value)}
                    placeholder="Optional note when approving. Required when declining..."
                    className="w-full bg-amber-50/50 border border-amber-200 rounded-xl p-3 text-xs text-stone-800 focus:outline-none focus:bg-white focus:border-amber-500"
                  />

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      data-testid="admin-handover-approve"
                      onClick={async () => {
                        setIsActing(true);
                        setError("");
                        setActionMessage("");
                        try {
                          const res = await apiFetch(`/api/admin/president-change-requests/${selectedHandover.id}/approve`, {
                            method: "POST",
                            body: JSON.stringify({ comment: handoverComment.trim() || null })
                          });
                          setActionMessage(res.message);
                          setSelectedHandover(null);
                          setHandoverComment("");
                          await loadAll();
                          reloadClubs();
                        } catch (err) {
                          setError(err.message);
                        } finally {
                          setIsActing(false);
                        }
                      }}
                      disabled={isActing}
                      className="flex-1 py-2.5 bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isActing ? "Working..." : "Approve & Transfer Presidency"}</span>
                    </button>

                    <button
                      data-testid="admin-handover-reject"
                      onClick={async () => {
                        if (!handoverComment.trim() || handoverComment.trim().length < 3) {
                          setError("Please write a reason for declining this handover application.");
                          return;
                        }
                        setIsActing(true);
                        setError("");
                        setActionMessage("");
                        try {
                          const res = await apiFetch(`/api/admin/president-change-requests/${selectedHandover.id}/reject`, {
                            method: "POST",
                            body: JSON.stringify({ comment: handoverComment.trim() })
                          });
                          setActionMessage(res.message);
                          setSelectedHandover(null);
                          setHandoverComment("");
                          await loadAll();
                        } catch (err) {
                          setError(err.message);
                        } finally {
                          setIsActing(false);
                        }
                      }}
                      disabled={isActing}
                      className="flex-1 py-2.5 bg-stone-800 hover:bg-stone-900 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>{isActing ? "Working..." : "Decline Application"}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
