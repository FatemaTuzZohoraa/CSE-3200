import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiFetch, toFormData } from "../lib/api";
import { useApp } from "../context/AppContext";
import { LogoPicker } from "../components/LogoPicker";
import { useConfirm } from "../components/ConfirmDialog";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Crown,
  Megaphone,
  Save,
  Trash2,
  UserCheck,
  Users,
  XCircle
} from "lucide-react";

const CATEGORY_OPTIONS = [
  "Technology",
  "Science",
  "Robotics",
  "Career",
  "Cultural",
  "Sports",
  "Academic",
  "Social"
];

const inputClass =
  "w-full bg-amber-50/50 border border-amber-200 rounded-xl px-3 py-2 text-sm text-stone-800 placeholder-amber-800/30 focus:outline-none focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all";

const Notice = ({ type = "error", testId, children }) => (
  <div
    data-testid={testId}
    className={`flex items-start space-x-2 p-3 rounded-xl text-xs border ${
      type === "ok"
        ? "bg-amber-50 border-amber-300 text-amber-950"
        : "bg-orange-100/70 border-orange-300 text-orange-950"
    }`}
  >
    {type === "ok" ? (
      <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
    ) : (
      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-orange-700" />
    )}
    <span>{children}</span>
  </div>
);

/**
 * ClubToolsPage  ->  route: /clubs/:id/manage
 * President management console for one club:
 *   1. Edit Club Profile & Logo
 *   2. Post & Delete Announcements
 *   3. Manage Members & Transfer Presidency
 *   4. Request Club Deletion (with DSW permission)
 */
export const ClubToolsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { reloadClubs } = useApp();
  const confirm = useConfirm();

  const [club, setClub] = useState(null);
  const [profileForm, setProfileForm] = useState({
    name: "",
    description: "",
    category: "Technology",
    advisor_name: "",
    advisor_email: "",
    advisor_department: ""
  });
  const [logoFile, setLogoFile] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState({ type: "", text: "" });

  const [members, setMembers] = useState([]);
  const [membersError, setMembersError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyMemberId, setBusyMemberId] = useState(null);
  const [memberNotice, setMemberNotice] = useState("");

  const [announcements, setAnnouncements] = useState([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState("");
  const [deletingAid, setDeletingAid] = useState(null);

  const [deletionRequest, setDeletionRequest] = useState(null);
  const [deletionReason, setDeletionReason] = useState("");
  const [deletionBusy, setDeletionBusy] = useState(false);
  const [deletionMsg, setDeletionMsg] = useState({ type: "", text: "" });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [membersData, annData, delData, mineData] = await Promise.all([
        apiFetch(`/api/clubs/${id}/members`),
        apiFetch(`/api/clubs/${id}/announcements`),
        apiFetch(`/api/clubs/${id}/deletion-request`),
        apiFetch("/api/clubs/mine")
      ]);

      setMembers(membersData.members || []);
      setAnnouncements(annData.announcements || []);
      setDeletionRequest(delData.request || null);

      const foundClub = (mineData.clubs || []).find((c) => String(c.id) === String(id));
      if (foundClub) {
        setClub(foundClub);
        setProfileForm({
          name: foundClub.name || "",
          description: foundClub.description || "",
          category: foundClub.category || "Technology",
          advisor_name: foundClub.advisor_name || "",
          advisor_email: foundClub.advisor_email || "",
          advisor_department: foundClub.advisor_department || ""
        });
      }
      setMembersError("");
    } catch (err) {
      setMembersError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const saveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg({ type: "", text: "" });

    try {
      const data = await apiFetch(`/api/clubs/${id}`, {
        method: "PATCH",
        body: toFormData(profileForm, "logo", logoFile)
      });
      setClub(data.club);
      setLogoFile(null);
      setProfileMsg({ type: "ok", text: data.message });
      reloadClubs();
    } catch (err) {
      setProfileMsg({ type: "error", text: err.message });
    } finally {
      setSavingProfile(false);
    }
  };

  const postAnnouncement = async (e) => {
    e.preventDefault();
    setPosting(true);
    setPostError("");

    try {
      await apiFetch(`/api/clubs/${id}/announcements`, {
        method: "POST",
        body: JSON.stringify({ title, body })
      });
      setTitle("");
      setBody("");
      const annData = await apiFetch(`/api/clubs/${id}/announcements`);
      setAnnouncements(annData.announcements || []);
    } catch (err) {
      setPostError(err.message);
    } finally {
      setPosting(false);
    }
  };

  const deleteAnnouncement = async (aid) => {
    const ok = await confirm({
      title: "Delete announcement",
      message: "Delete this announcement?",
      confirmLabel: "Delete announcement",
      cancelLabel: "Cancel",
      danger: true,
    });
    if (!ok) return;
    setDeletingAid(aid);
    try {
      await apiFetch(`/api/clubs/${id}/announcements/${aid}`, { method: "DELETE" });
      setAnnouncements((prev) => prev.filter((a) => a.id !== aid));
    } catch (err) {
      setPostError(err.message);
    } finally {
      setDeletingAid(null);
    }
  };

  const removeMember = async (member) => {
    const ok = await confirm({
      title: "Remove member",
      message: `Remove ${member.name} from the club?`,
      confirmLabel: "Remove member",
      cancelLabel: "Cancel",
      danger: true,
    });
    if (!ok) return;
    setBusyMemberId(member.user_id);
    setMemberNotice("");

    try {
      await apiFetch(`/api/clubs/${id}/members/${member.user_id}`, { method: "DELETE" });
      await loadAll();
    } catch (err) {
      setMembersError(err.message);
    } finally {
      setBusyMemberId(null);
    }
  };

  const transferPresidency = async (member) => {
    const ok = await confirm({
      title: "Transfer presidency",
      message: `Transfer the presidency of "${club?.name || "this club"}" to ${member.name}? You will remain a regular member and ${member.name} will become the new club president.`,
      confirmLabel: "Transfer presidency",
      cancelLabel: "Cancel",
      danger: true,
    });
    if (!ok) return;

    setBusyMemberId(member.user_id);
    setMembersError("");
    try {
      const data = await apiFetch(`/api/clubs/${id}/transfer-presidency`, {
        method: "POST",
        body: JSON.stringify({ new_president_user_id: member.user_id })
      });
      setMemberNotice(data.message);
      setTimeout(() => navigate("/my-clubs"), 1200);
    } catch (err) {
      setMembersError(err.message);
      setBusyMemberId(null);
    }
  };

  const submitDeletionRequest = async (e) => {
    e.preventDefault();
    const ok = await confirm({
      title: "Request club deletion",
      message: `Send a formal request to DSW to permanently delete "${club?.name || "this club"}"? Once DSW approves, the club and its records will be permanently removed.`,
      confirmLabel: "Send deletion request",
      cancelLabel: "Cancel",
      danger: true,
    });
    if (!ok) return;

    setDeletionBusy(true);
    setDeletionMsg({ type: "", text: "" });
    try {
      const data = await apiFetch(`/api/clubs/${id}/request-deletion`, {
        method: "POST",
        body: JSON.stringify({ reason: deletionReason })
      });
      setDeletionRequest(data.request);
      setDeletionReason("");
      setDeletionMsg({ type: "ok", text: data.message });
    } catch (err) {
      setDeletionMsg({ type: "error", text: err.message });
    } finally {
      setDeletionBusy(false);
    }
  };

  const cancelDeletionRequest = async () => {
    setDeletionBusy(true);
    setDeletionMsg({ type: "", text: "" });
    try {
      const data = await apiFetch(`/api/clubs/${id}/deletion-request`, {
        method: "DELETE"
      });
      setDeletionRequest(null);
      setDeletionMsg({ type: "ok", text: data.message });
    } catch (err) {
      setDeletionMsg({ type: "error", text: err.message });
    } finally {
      setDeletionBusy(false);
    }
  };

  return (
    <main data-testid="club-tools-page" className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="space-y-2 border-b border-amber-200/60 pb-4">
        <Link to="/manage-clubs" className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" />
          Manage Clubs
        </Link>
        <h1 className="text-2xl font-extrabold text-stone-900 font-serif flex items-center gap-2">
          <Crown className="w-5 h-5 text-amber-700" />
          <span>{club ? club.name : "Club Management"}</span>
        </h1>
        <p className="text-xs text-stone-600">
          Update club profile &amp; logo, broadcast announcements, manage members, transfer presidency, or request DSW permission to dissolve the club.
        </p>
        {/* Quick link to the club admin dashboard */}
        <div className="mt-2">
          <Link
            to={`/clubs/${id}/dashboard`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 border border-amber-300 rounded-xl px-3 py-1.5 hover:bg-amber-50 transition-colors"
          >
            <UserCheck className="w-3.5 h-3.5" /> Club Dashboard (members &amp; achievements)
          </Link>
        </div>
      </div>

      {membersError && !members.length && !loading ? (
        <Notice testId="tools-members-error">{membersError}</Notice>
      ) : (
        <>
          {/* 1. Edit Club Profile & Logo */}
          {club && (
            <section className="glass-panel rounded-2xl border-stone-200 bg-white p-5 space-y-4">
              <h2 className="font-bold text-stone-900 text-sm font-serif flex items-center gap-2">
                <Building2 className="w-4 h-4 text-amber-700" />
                Edit Club Profile &amp; Logo
              </h2>

              <form onSubmit={saveProfile} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-stone-700 mb-1 block">Club Name *</label>
                    <input
                      data-testid="tools-profile-name"
                      value={profileForm.name}
                      onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                      className={inputClass}
                      required
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-stone-700 mb-1 block">Category *</label>
                    <select
                      data-testid="tools-profile-category"
                      value={profileForm.category}
                      onChange={(e) => setProfileForm({ ...profileForm, category: e.target.value })}
                      className={inputClass}
                    >
                      {CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-stone-700 mb-1 block">Description *</label>
                  <textarea
                    data-testid="tools-profile-description"
                    rows={3}
                    value={profileForm.description}
                    onChange={(e) => setProfileForm({ ...profileForm, description: e.target.value })}
                    className={inputClass}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="font-semibold text-stone-700 mb-1 block">Advisor Name *</label>
                    <input
                      data-testid="tools-profile-advisor-name"
                      value={profileForm.advisor_name}
                      onChange={(e) => setProfileForm({ ...profileForm, advisor_name: e.target.value })}
                      className={inputClass}
                      required
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-stone-700 mb-1 block">Advisor Email</label>
                    <input
                      data-testid="tools-profile-advisor-email"
                      type="email"
                      value={profileForm.advisor_email}
                      onChange={(e) => setProfileForm({ ...profileForm, advisor_email: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-stone-700 mb-1 block">Advisor Department</label>
                    <input
                      data-testid="tools-profile-advisor-department"
                      value={profileForm.advisor_department}
                      onChange={(e) => setProfileForm({ ...profileForm, advisor_department: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                </div>

                <LogoPicker file={logoFile} onChange={setLogoFile} testId="tools-profile-logo" />

                {profileMsg.text && <Notice testId="tools-profile-msg" type={profileMsg.type}>{profileMsg.text}</Notice>}

                <button
                  data-testid="tools-profile-save"
                  type="submit"
                  disabled={savingProfile}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold bg-amber-700 hover:bg-amber-800 text-white shadow-sm disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingProfile ? "Saving..." : "Save Profile Changes"}</span>
                </button>
              </form>
            </section>
          )}

          {/* 2. Announcements */}
          <section className="glass-panel rounded-2xl border-stone-200 bg-white p-5 space-y-4">
            <h2 className="font-bold text-stone-900 text-sm font-serif flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-amber-700" />
              Post an Announcement
            </h2>
            <form data-testid="tools-ann-form" onSubmit={postAnnouncement} className="space-y-3">
              <input
                data-testid="tools-ann-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder="Announcement title"
                className={inputClass}
                required
              />
              <textarea
                data-testid="tools-ann-body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={2000}
                rows={3}
                placeholder="Message for your members (sent via real-time notification)"
                className={inputClass}
                required
              />
              {postError && <Notice testId="tools-ann-error">{postError}</Notice>}
              <button
                data-testid="tools-ann-submit"
                type="submit"
                disabled={posting || !title.trim() || !body.trim()}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-amber-700 hover:bg-amber-800 text-white shadow-sm disabled:opacity-50"
              >
                {posting ? "Posting..." : "Post to all members"}
              </button>
            </form>

            <div className="pt-3 border-t border-amber-100 space-y-2.5">
              {announcements.length === 0 ? (
                <p data-testid="tools-ann-empty" className="text-center text-xs text-stone-500 py-4">No announcements posted yet.</p>
              ) : (
                announcements.map((a) => (
                  <div key={a.id} data-testid={`tools-ann-${a.id}`} className="p-3.5 rounded-xl border border-amber-200/70 bg-amber-50/30 flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <h4 className="font-bold text-xs text-stone-900 font-serif">{a.title}</h4>
                      <p className="text-xs text-stone-700 whitespace-pre-line">{a.body}</p>
                      <p className="text-[10px] text-stone-400">
                        {a.author} • {new Date(a.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}
                      </p>
                    </div>
                    <button
                      data-testid={`tools-ann-delete-${a.id}`}
                      onClick={() => deleteAnnouncement(a.id)}
                      disabled={deletingAid === a.id}
                      className="p-1.5 rounded-lg text-orange-800 hover:bg-orange-100 shrink-0 disabled:opacity-50"
                      title="Delete announcement"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* 3. Members & Presidency Handover */}
          <section className="glass-panel rounded-2xl border-stone-200 bg-white p-5 space-y-3">
            <h2 className="font-bold text-stone-900 text-sm font-serif flex items-center gap-2">
              <Users className="w-4 h-4 text-amber-700" />
              Members &amp; Presidency Handover ({members.length})
            </h2>

            {membersError && <Notice testId="tools-members-error">{membersError}</Notice>}
            {memberNotice && <Notice testId="tools-member-notice" type="ok">{memberNotice}</Notice>}
            {loading && <p className="text-xs text-stone-500">Loading...</p>}

            <ul className="divide-y divide-amber-100">
              {members.map((m) => (
                <li key={m.user_id} data-testid={`tools-member-${m.user_id}`} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-stone-900 truncate">
                      {m.name}
                      {m.is_president && (
                        <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          President
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-stone-500 truncate">{m.email}</p>
                  </div>
                  {!m.is_president && (
                    <div className="flex items-center gap-2">
                      <button
                        data-testid={`tools-member-transfer-${m.user_id}`}
                        onClick={() => transferPresidency(m)}
                        disabled={busyMemberId === m.user_id}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 disabled:opacity-50"
                        title="Transfer club presidency to this member"
                      >
                        <UserCheck className="w-3.5 h-3.5 text-amber-700" />
                        <span>Make President</span>
                      </button>
                      <button
                        data-testid={`tools-member-remove-${m.user_id}`}
                        onClick={() => removeMember(m)}
                        disabled={busyMemberId === m.user_id}
                        className="p-2 rounded-lg text-orange-800 hover:bg-orange-50 disabled:opacity-50"
                        title="Remove member"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {/* 4. Danger Zone: Request Club Deletion (Requires DSW Permission) */}
          <section className="glass-panel rounded-2xl border-orange-300 bg-orange-50/30 p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="font-bold text-orange-950 text-sm font-serif flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-orange-700" />
                Delete Club (Requires DSW Permission)
              </h2>
              <p className="text-xs text-stone-600">
                A club president cannot unilaterally erase an active university society. When you request deletion, the Director of Student Welfare (DSW) reviews your reason and either approves permanent deletion or declines it.
              </p>
            </div>

            {deletionMsg.text && <Notice testId="tools-del-msg" type={deletionMsg.type}>{deletionMsg.text}</Notice>}

            {deletionRequest && deletionRequest.status === "pending" ? (
              <div className="p-4 rounded-2xl bg-amber-100/70 border border-amber-300 space-y-3 text-xs text-amber-950">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-bold uppercase tracking-wider text-[11px] bg-orange-700 text-white px-2.5 py-0.5 rounded-full">
                    Pending DSW Approval
                  </span>
                  <span className="text-[11px] text-stone-600">
                    Requested {new Date(deletionRequest.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}
                  </span>
                </div>
                <p>
                  <strong>Submitted Reason:</strong> "{deletionRequest.reason}"
                </p>
                <button
                  data-testid="tools-del-withdraw"
                  type="button"
                  onClick={cancelDeletionRequest}
                  disabled={deletionBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-white text-stone-800 border border-amber-300 hover:bg-amber-50 disabled:opacity-50"
                >
                  <XCircle className="w-3.5 h-3.5 text-orange-700" />
                  <span>{deletionBusy ? "Cancelling..." : "Withdraw Deletion Request"}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {deletionRequest && deletionRequest.status === "rejected" && (
                  <div data-testid="tools-del-rejected" className="p-3 rounded-xl bg-white border border-orange-300 text-xs text-orange-950 space-y-1">
                    <p className="font-bold">Your previous deletion request was declined by DSW.</p>
                    {deletionRequest.admin_comment && (
                      <p className="text-stone-700">
                        <strong>DSW Reason:</strong> "{deletionRequest.admin_comment}"
                      </p>
                    )}
                  </div>
                )}

                <form onSubmit={submitDeletionRequest} className="space-y-3">
                  <textarea
                    data-testid="tools-del-reason"
                    rows={3}
                    value={deletionReason}
                    onChange={(e) => setDeletionReason(e.target.value)}
                    placeholder="Explain why this club should be dissolved (e.g. merged with another society, no longer active, created in error)..."
                    className={inputClass}
                    required
                  />
                  <button
                    data-testid="tools-del-submit"
                    type="submit"
                    disabled={deletionBusy || deletionReason.trim().length < 5}
                    className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold bg-orange-800 hover:bg-orange-900 text-white shadow-sm disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{deletionBusy ? "Submitting..." : "Request DSW Permission to Delete Club"}</span>
                  </button>
                </form>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
};
