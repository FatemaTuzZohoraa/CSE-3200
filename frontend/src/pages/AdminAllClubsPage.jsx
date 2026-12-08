import React, { useCallback, useEffect, useState } from "react";
import { apiFetch, resolveAssetUrl } from "../lib/api";
import { Building2, RefreshCw, AlertCircle, Users, Crown, CheckCircle2 } from "lucide-react";

const STATUS_TABS = [
  { key: "", label: "All" },
  { key: "approved", label: "Approved" },
  { key: "pending", label: "Pending" },
  { key: "rejected", label: "Rejected" },
  { key: "suspended", label: "Suspended" }
];

const STATUS_STYLES = {
  approved: "bg-green-100 text-green-900 border-green-300",
  pending: "bg-orange-100 text-orange-950 border-orange-300",
  rejected: "bg-red-100 text-red-900 border-red-300",
  suspended: "bg-stone-200 text-stone-700 border-stone-300"
};

export const AdminAllClubsPage = () => {
  const [clubs, setClubs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMsg, setActionMsg] = useState("");
  const [assigningClubId, setAssigningClubId] = useState(null);
  const [assignEmail, setAssignEmail] = useState("");
  const [assignBusy, setAssignBusy] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (statusFilter) params.set("status", statusFilter);
      const data = await apiFetch(`/api/admin/clubs/all?${params}`);
      setClubs(data.clubs);
      setTotal(data.total);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => { load(); }, [load]);

  const handleTabChange = (key) => {
    setStatusFilter(key);
    setPage(1);
  };

  const totalPages = Math.ceil(total / 20);

  return (
    <main data-testid="admin-all-clubs-page" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="border-b border-amber-200/60 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900 flex items-center gap-2 font-serif">
            <Building2 className="w-5 h-5 text-amber-700" /> All Clubs
          </h1>
          <p className="text-xs text-stone-500 mt-1">View every club submission regardless of status.</p>
        </div>
        <button data-testid="admin-clubs-refresh" onClick={load} className="flex items-center gap-1.5 px-3 py-1.5 bg-white text-stone-700 border border-amber-200 rounded-xl text-xs font-semibold hover:bg-amber-50 transition-colors">
          <RefreshCw className="w-3.5 h-3.5 text-amber-700" /> Refresh
        </button>
      </div>

      {/* Status filter tabs */}
      <div className="flex gap-2 flex-wrap">
        {STATUS_TABS.map(({ key, label }) => (
          <button
            key={key}
            data-testid={`admin-clubs-tab-${key || "all"}`}
            onClick={() => handleTabChange(key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
              statusFilter === key
                ? "bg-amber-700 text-white border-amber-700 shadow-md"
                : "bg-white text-stone-700 border-amber-200 hover:bg-amber-50"
            }`}
          >
            {label}
          </button>
        ))}
        <span className="ml-auto text-xs text-stone-500 self-center">{total} clubs</span>
      </div>

      {error && (
        <div data-testid="admin-clubs-error" className="flex items-start gap-2 p-3 bg-orange-100/70 border border-orange-300 rounded-xl text-orange-950 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 text-orange-700" /> {error}
        </div>
      )}

      {actionMsg && (
        <div data-testid="admin-clubs-message" className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-300 rounded-xl text-amber-950 text-xs">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-amber-700" /> {actionMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {isLoading ? (
          <p className="col-span-2 text-center text-sm text-stone-500 py-8">Loading...</p>
        ) : clubs.length === 0 ? (
          <p className="col-span-2 text-center text-sm text-stone-500 py-8">No clubs found.</p>
        ) : clubs.map((club) => (
          <div key={club.id} data-testid={`admin-clubs-item-${club.id}`} className="glass-panel rounded-2xl bg-white p-4 flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center overflow-hidden shrink-0">
              {club.logo_url ? (
                <img src={resolveAssetUrl(club.logo_url)} alt={club.name} className="w-full h-full object-contain p-1" />
              ) : (
                <Building2 className="w-5 h-5 text-stone-300" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-stone-900 text-sm font-serif truncate">{club.name}</h3>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${STATUS_STYLES[club.status] || ""}`}>
                  {club.status}
                </span>
                {club.has_pending_deletion && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-orange-800 text-white">
                    Deletion Requested
                  </span>
                )}
              </div>
              <p className="text-[11px] text-stone-500 mt-0.5">{club.category} • by {club.submitted_by_name}</p>
              <p className="text-[11px] text-amber-900 mt-0.5 flex items-center gap-1">
                <Crown className="w-3 h-3 text-amber-700" />
                President:{" "}
                <strong>{club.president_name || "Unassigned"}</strong>
                {club.president_email ? ` (${club.president_email})` : ""}
              </p>
              <p className="text-[11px] text-stone-400 mt-0.5 flex items-center gap-1">
                <Users className="w-3 h-3 text-amber-700" /> {club.members_count} members • {new Date(club.created_at).toLocaleDateString()}
              </p>

              <div className="mt-2.5">
                {assigningClubId === club.id ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setAssignBusy(true);
                      setError("");
                      setActionMsg("");
                      try {
                        const res = await apiFetch(`/api/admin/clubs/${club.id}/assign-president`, {
                          method: "POST",
                          body: JSON.stringify({ email: assignEmail.trim() })
                        });
                        setActionMsg(res.message);
                        setAssigningClubId(null);
                        setAssignEmail("");
                        await load();
                      } catch (err) {
                        setError(err.message);
                      } finally {
                        setAssignBusy(false);
                      }
                    }}
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    <input
                      data-testid={`admin-assign-email-${club.id}`}
                      type="email"
                      required
                      value={assignEmail}
                      onChange={(e) => setAssignEmail(e.target.value)}
                      placeholder="Student EduMail (e.g. 2203032@student.ruet.ac.bd)"
                      className="flex-1 min-w-[180px] bg-amber-50/50 border border-amber-200 rounded-lg px-2.5 py-1 text-xs text-stone-800 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      data-testid={`admin-assign-submit-${club.id}`}
                      type="submit"
                      disabled={assignBusy}
                      className="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold disabled:opacity-50"
                    >
                      {assignBusy ? "Saving..." : "Assign"}
                    </button>
                    <button
                      data-testid={`admin-assign-cancel-${club.id}`}
                      type="button"
                      onClick={() => { setAssigningClubId(null); setAssignEmail(""); }}
                      className="px-2 py-1 text-[11px] text-stone-500 hover:text-stone-700"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <button
                    data-testid={`admin-assign-open-${club.id}`}
                    type="button"
                    onClick={() => {
                      setAssigningClubId(club.id);
                      setAssignEmail("");
                      setError("");
                      setActionMsg("");
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold transition-colors"
                  >
                    <Crown className="w-3 h-3" />
                    Assign President
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="px-3 py-1.5 text-xs font-bold border border-amber-200 rounded-xl bg-white hover:bg-amber-50 disabled:opacity-40">← Prev</button>
          <span className="text-xs text-stone-600">Page {page} of {totalPages}</span>
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="px-3 py-1.5 text-xs font-bold border border-amber-200 rounded-xl bg-white hover:bg-amber-50 disabled:opacity-40">Next →</button>
        </div>
      )}
    </main>
  );
};
