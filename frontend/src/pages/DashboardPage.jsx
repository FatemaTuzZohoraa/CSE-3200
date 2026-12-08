import React from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { AdminAnalytics } from "../components/AdminAnalytics";
import { LeaderAnalytics, RecommendedEvents } from "../components/LeaderAnalytics";
import { ParticipationAnalytics } from "../components/ParticipationAnalytics";

/**
 * DashboardPage  ->  route: /dashboard   (needs login)
 * "My Portal", driven by the real session:
 *   everyone  -> recommended events
 *   leaders   -> analytics for the clubs they preside over
 *   admins    -> platform-wide analytics
 * The backend re-checks every one of these requests, so hiding a block here is
 * only for tidiness.
 */
export const DashboardPage = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  return (
    <main data-testid="dashboard-page" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="border-b border-amber-200/60 pb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900 font-serif">Welcome, {user?.name}</h1>
          <p className="text-xs text-stone-600 mt-1">
            {user?.email} • <span className="font-bold uppercase text-amber-800">{user?.role}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          <Link to="/my-event-registrations" className="px-3 py-1.5 rounded-xl bg-white border border-amber-300 hover:bg-amber-50">
            My events
          </Link>
          <Link to="/my-clubs" className="px-3 py-1.5 rounded-xl bg-white border border-amber-300 hover:bg-amber-50">
            My clubs
          </Link>
          {isAdmin && (
            <Link to="/admin/review" className="px-3 py-1.5 rounded-xl bg-amber-700 text-white hover:bg-amber-800">
              Review clubs
            </Link>
          )}
        </div>
      </div>

      {isAdmin && (
        <section data-testid="dashboard-admin-analytics" className="space-y-3">
          <h2 className="font-bold text-stone-900 font-serif">Platform analytics</h2>
          <AdminAnalytics />
        </section>
      )}

      <LeaderAnalytics />
      {/* The participation analytics are a student/leader view. DSW admins keep
          the platform analytics above without this personal block. */}
      {!isAdmin && <ParticipationAnalytics />}
      <RecommendedEvents />
    </main>
  );
};
