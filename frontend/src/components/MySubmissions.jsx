import React, { useCallback, useEffect, useState } from "react";
import { apiFetch, resolveAssetUrl, toFormData } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { LogoPicker } from "./LogoPicker";
import { Building2, Clock, CheckCircle2, XCircle, RefreshCw, Pencil, X, AlertCircle } from "lucide-react";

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

const statusStyles = {
  approved: "bg-amber-100 text-amber-900 border-amber-300",
  pending: "bg-orange-100 text-orange-900 border-orange-300",
  rejected: "bg-amber-900 text-white border-amber-950",
  suspended: "bg-stone-200 text-stone-700 border-stone-300"
};

const statusIcons = {
  approved: CheckCircle2,
  pending: Clock,
  rejected: XCircle,
  suspended: XCircle
};

const inputClass =
  "w-full bg-amber-50/50 border border-amber-200 rounded-xl px-3 py-2 text-xs text-stone-800 placeholder-amber-800/30 focus:outline-none focus:bg-white focus:border-amber-500 transition-all";

/** Modal to edit and resubmit a rejected club submission */
const ResubmitClubModal = ({ club, onClose, onSaved }) => {
  const [form, setForm] = useState({
    name: club.name || "",
    description: club.description || "",
    category: club.category || "Technology",
    advisor_name: club.advisor_name || "",
    advisor_email: club.advisor_email || "",
    advisor_department: club.advisor_department || ""
  });
  const [logoFile, setLogoFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/api/clubs/${club.id}/resubmit`, {
        method: "POST",
        body: toFormData(form, "logo", logoFile)
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-lg bg-[#FAF5EF] border border-amber-300 rounded-3xl shadow-2xl p-6 space-y-4 my-8">
        <div className="flex items-center justify-between border-b border-amber-200/80 pb-3">
          <h3 className="font-bold text-stone-900 text-sm font-serif">Edit &amp; Resubmit Club to DSW</h3>
          <button onClick={onClose} className="p-1 rounded-full text-stone-400 hover:text-stone-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        {club.rejection_reason && (
          <div className="p-3 bg-orange-100/70 border border-orange-300 rounded-xl text-orange-950 text-xs">
            <strong>DSW Feedback:</strong> {club.rejection_reason}
          </div>
        )}

        <form onSubmit={submit} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-stone-700 mb-1 block">Club Name *</label>
              <input value={form.name} onChange={set("name")} className={inputClass} required />
            </div>
            <div>
              <label className="font-semibold text-stone-700 mb-1 block">Category *</label>
              <select value={form.category} onChange={set("category")} className={inputClass}>
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="font-semibold text-stone-700 mb-1 block">Description *</label>
            <textarea rows={3} value={form.description} onChange={set("description")} className={inputClass} required />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-semibold text-stone-700 mb-1 block">Advisor Name *</label>
              <input value={form.advisor_name} onChange={set("advisor_name")} className={inputClass} required />
            </div>
            <div>
              <label className="font-semibold text-stone-700 mb-1 block">Advisor Email</label>
              <input type="email" value={form.advisor_email} onChange={set("advisor_email")} className={inputClass} />
            </div>
            <div>
              <label className="font-semibold text-stone-700 mb-1 block">Advisor Dept</label>
              <input value={form.advisor_department} onChange={set("advisor_department")} className={inputClass} />
            </div>
          </div>

          <LogoPicker file={logoFile} onChange={setLogoFile} />

          {error && (
            <div className="flex items-start space-x-2 p-2.5 bg-orange-100/70 border border-orange-300 rounded-xl text-orange-950 text-xs">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-orange-700" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-amber-200/60">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-white text-stone-700 border border-amber-200 hover:bg-amber-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-700 hover:bg-amber-800 text-white shadow-sm disabled:opacity-50"
            >
              {busy ? "Resubmitting..." : "Resubmit for DSW Review"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/**
 * MySubmissions
 * Lists the clubs the logged-in student submitted, with their current status.
 */
export const MySubmissions = () => {
  const { user } = useAuth();

  const [clubs, setClubs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingClub, setEditingClub] = useState(null);

  const loadSubmissions = useCallback(async () => {
    setIsLoading(true);
    setError("");

    try {
      const data = await apiFetch("/api/clubs/mine");
      setClubs(data.clubs);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-amber-200/60 pb-4">
        <div>
          <h2 className="text-2xl font-extrabold text-stone-900 flex items-center space-x-2 font-serif">
            <Building2 className="w-5 h-5 text-amber-700" />
            <span>My Club Submissions</span>
          </h2>
          <p className="text-xs text-stone-600 mt-1">
            Clubs you submitted or lead and their current review status.
            {user && <span className="ml-1 text-stone-400">Signed in as {user.email}</span>}
          </p>
        </div>

        <button
          onClick={loadSubmissions}
          className="flex items-center space-x-1.5 px-3 py-1.5 bg-white text-stone-700 border border-amber-200 rounded-xl text-xs font-semibold hover:bg-amber-50 self-start sm:self-auto transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5 text-amber-700" />
          <span>Refresh</span>
        </button>
      </div>

      {isLoading && (
        <div className="glass-panel p-8 rounded-2xl text-center text-stone-500 text-sm">Loading your submissions...</div>
      )}

      {error && (
        <div className="glass-panel p-8 rounded-2xl text-center">
          <p className="text-sm text-orange-700">{error}</p>
          <button onClick={loadSubmissions} className="mt-3 text-xs font-semibold text-amber-700 hover:underline">
            Try again
          </button>
        </div>
      )}

      {!isLoading && !error && clubs.length === 0 && (
        <div className="glass-panel p-8 rounded-2xl text-center text-stone-500 text-sm">
          You have not submitted any clubs yet. Use the Create Club button to submit one for review.
        </div>
      )}

      {!isLoading && !error && clubs.length > 0 && (
        <div className="space-y-3">
          {clubs.map((club) => {
            const StatusIcon = statusIcons[club.status] || Clock;

            return (
              <div key={club.id} className="glass-panel p-5 rounded-2xl border-stone-200 bg-white space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start space-x-3">
                    <div className="w-12 h-12 rounded-xl bg-amber-50/50 border border-amber-200 flex items-center justify-center overflow-hidden shrink-0">
                      {club.logo_url ? (
                        <img src={resolveAssetUrl(club.logo_url)} alt={club.name} className="w-full h-full object-contain p-1" />
                      ) : (
                        <Building2 className="w-5 h-5 text-stone-300" />
                      )}
                    </div>

                    <div>
                      <h4 className="font-bold text-stone-900 text-sm font-serif">{club.name}</h4>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        {club.category} • Submitted {new Date(club.created_at).toLocaleDateString()}
                        {club.is_president && <span className="text-amber-800 font-semibold"> • You are the president</span>}
                      </p>
                      <p className="text-xs text-stone-600 mt-1.5 line-clamp-2">{club.description}</p>
                    </div>
                  </div>

                  <span
                    className={`self-start px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border flex items-center space-x-1 ${
                      statusStyles[club.status] || statusStyles.pending
                    }`}
                  >
                    <StatusIcon className="w-3.5 h-3.5" />
                    <span>{club.status}</span>
                  </span>
                </div>

                {club.status === "rejected" && (
                  <div className="space-y-2">
                    {club.rejection_reason && (
                      <div className="p-3 bg-orange-100/70 border border-orange-300 rounded-xl text-orange-950 text-xs">
                        <strong>Rejection reason:</strong> {club.rejection_reason}
                      </div>
                    )}
                    {club.is_president && (
                      <button
                        onClick={() => setEditingClub(club)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-700 hover:bg-amber-800 text-white shadow-sm transition-all"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit &amp; Resubmit to DSW</span>
                      </button>
                    )}
                  </div>
                )}

                {club.status === "pending" && (
                  <p className="text-[11px] text-amber-900 bg-amber-100/60 border border-amber-300 rounded-xl px-3 py-2">
                    Waiting for DSW / admin review. Your club is not publicly visible yet.
                  </p>
                )}

                {club.status === "suspended" && (
                  <p className="text-[11px] text-orange-950 bg-orange-100/60 border border-orange-300 rounded-xl px-3 py-2">
                    This club has been suspended by the DSW office.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {editingClub && (
        <ResubmitClubModal
          club={editingClub}
          onClose={() => setEditingClub(null)}
          onSaved={loadSubmissions}
        />
      )}
    </section>
  );
};
