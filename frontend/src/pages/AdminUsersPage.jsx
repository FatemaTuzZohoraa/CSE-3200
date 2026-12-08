import React, { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { Users, Search, Shield, GraduationCap, AlertCircle, RefreshCw } from "lucide-react";

export const AdminUsersPage = () => {
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMsg, setActionMsg] = useState("");
  const [acting, setActing] = useState(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (search) params.set("search", search);
      const data = await apiFetch(`/api/admin/users?${params}`);
      setUsers(data.users);
      setTotal(data.total);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [page, search]);

  useEffect(() => { load(); }, [load]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const changeRole = async (userId, newRole) => {
    setActing(userId);
    setActionMsg("");
    setError("");
    try {
      const data = await apiFetch(`/api/admin/users/${userId}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role: newRole }),
      });
      setActionMsg(data.message);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setActing(null);
    }
  };

  const totalPages = Math.ceil(total / 50);

  return (
    <main data-testid="admin-users-page" className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="border-b border-amber-200/60 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900 flex items-center gap-2 font-serif">
            <Users className="w-5 h-5 text-amber-700" /> User Management
          </h1>
          <p className="text-xs text-stone-500 mt-1">Manage user roles — promote students to Admin (DSW) or demote back.</p>
        </div>
        <button data-testid="admin-users-refresh" onClick={load} className="flex items-center gap-1.5 px-3 py-1.5 bg-white text-stone-700 border border-amber-200 rounded-xl text-xs font-semibold hover:bg-amber-50 transition-colors">
          <RefreshCw className="w-3.5 h-3.5 text-amber-700" /> Refresh
        </button>
      </div>

      {/* Search */}
      <form data-testid="admin-users-search-form" onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
          <input
            data-testid="admin-users-search"
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by name or email..."
            className="w-full pl-9 pr-3 py-2.5 bg-white border border-amber-200 rounded-xl text-sm text-stone-800 focus:outline-none focus:border-amber-500"
          />
        </div>
        <button data-testid="admin-users-search-submit" type="submit" className="px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs rounded-xl transition-colors">Search</button>
      </form>

      {error && (
        <div data-testid="admin-users-error" className="flex items-start gap-2 p-3 bg-orange-100/70 border border-orange-300 rounded-xl text-orange-950 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 text-orange-700" /> {error}
        </div>
      )}
      {actionMsg && (
        <div data-testid="admin-users-message" className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-amber-900 text-xs font-semibold">{actionMsg}</div>
      )}

      <div className="glass-panel rounded-2xl bg-white overflow-hidden">
        {isLoading ? (
          <p className="p-8 text-center text-sm text-stone-500">Loading...</p>
        ) : users.length === 0 ? (
          <p className="p-8 text-center text-sm text-stone-500">No users found.</p>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-amber-50/60 border-b border-amber-200/60">
                <th className="text-left px-4 py-3 font-bold text-stone-700">Name</th>
                <th className="text-left px-4 py-3 font-bold text-stone-700 hidden sm:table-cell">Email</th>
                <th className="text-left px-4 py-3 font-bold text-stone-700">Role</th>
                <th className="text-right px-4 py-3 font-bold text-stone-700">Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} data-testid={`admin-user-${u.id}`} className="border-b border-amber-100 last:border-0 hover:bg-amber-50/30 transition-colors">
                  <td className="px-4 py-3 font-semibold text-stone-900">{u.name}</td>
                  <td className="px-4 py-3 text-stone-500 hidden sm:table-cell">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                      u.role === "admin"
                        ? "bg-amber-100 text-amber-900 border-amber-300"
                        : "bg-stone-100 text-stone-700 border-stone-200"
                    }`}>
                      {u.role === "admin" ? "Admin (DSW)" : "Student"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {u.role === "student" ? (
                      <button
                        data-testid={`admin-user-make-admin-${u.id}`}
                        onClick={() => changeRole(u.id, "admin")}
                        disabled={acting === u.id}
                        className="flex items-center gap-1 ml-auto px-2.5 py-1.5 bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-lg text-[10px] disabled:opacity-50 transition-colors"
                      >
                        <Shield className="w-3 h-3" /> Make Admin
                      </button>
                    ) : (
                      <button
                        data-testid={`admin-user-make-student-${u.id}`}
                        onClick={() => changeRole(u.id, "student")}
                        disabled={acting === u.id}
                        className="flex items-center gap-1 ml-auto px-2.5 py-1.5 bg-stone-700 hover:bg-stone-800 text-white font-bold rounded-lg text-[10px] disabled:opacity-50 transition-colors"
                      >
                        <GraduationCap className="w-3 h-3" /> Make Student
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="px-3 py-1.5 text-xs font-bold border border-amber-200 rounded-xl bg-white hover:bg-amber-50 disabled:opacity-40">← Prev</button>
          <span className="text-xs text-stone-600">Page {page} of {totalPages} ({total} users)</span>
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="px-3 py-1.5 text-xs font-bold border border-amber-200 rounded-xl bg-white hover:bg-amber-50 disabled:opacity-40">Next →</button>
        </div>
      )}
    </main>
  );
};
