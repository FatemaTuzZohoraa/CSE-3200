import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { apiFetch } from "../lib/api";
import { AlertCircle, CalendarCheck, Coins, Landmark, Ticket, UserCheck, Users } from "lucide-react";

const COLORS = ["#b45309", "#ea580c", "#92400e", "#d97706", "#78350f", "#f59e0b"];
const STATUS_LABELS = {
  registered: "Registered",
  attended: "Attended",
  pending_payment: "Awaiting payment",
  cancelled: "Cancelled"
};

const Kpi = ({ icon: Icon, label, value, hint, testId }) => (
  <div data-testid={testId} className="glass-panel rounded-2xl border-stone-200 bg-white p-4 flex items-start gap-3">
    <div className="p-2 rounded-xl bg-amber-50 border border-amber-200">
      <Icon className="w-4 h-4 text-amber-700" />
    </div>
    <div>
      <p className="text-[11px] text-stone-500 font-semibold">{label}</p>
      <p className="text-xl font-extrabold text-stone-900 font-serif">{value}</p>
      {hint && <p className="text-[10px] text-stone-400">{hint}</p>}
    </div>
  </div>
);

export const ChartCard = ({ title, children, empty, testId }) => (
  <div data-testid={testId} className="glass-panel rounded-2xl border-stone-200 bg-white p-4 space-y-3">
    <h3 className="font-bold text-stone-900 text-sm font-serif">{title}</h3>
    {empty ? (
      <p data-testid={testId ? `${testId}-empty` : undefined} className="text-xs text-stone-400 py-10 text-center">Nothing to show yet.</p>
    ) : (
      <div className="h-60">
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    )}
  </div>
);

/** Admin dashboard: platform-wide KPIs and charts from GET /api/analytics/admin. */
export const AdminAnalytics = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch("/api/analytics/admin").then(setData).catch((err) => setError(err.message));
  }, []);

  if (error) {
    return (
      <div data-testid="admin-analytics-error" className="flex items-start space-x-2 p-3 bg-orange-100/70 border border-orange-300 rounded-xl text-orange-950 text-xs">
        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-orange-700" />
        <span>{error}</span>
      </div>
    );
  }
  if (!data) return <div data-testid="admin-analytics-loading" className="glass-panel p-8 rounded-2xl text-center text-stone-500 text-sm">Loading analytics...</div>;

  const { kpi } = data;
  const rate = kpi.registrations === 0 ? 0 : Math.round((kpi.attended / kpi.registrations) * 100);
  const statusData = data.registrationStatuses.map((s) => ({ name: STATUS_LABELS[s.status] || s.status, value: s.count }));

  return (
    <div data-testid="admin-analytics" className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi testId="admin-kpi-users" icon={Users} label="Students" value={kpi.users} />
        <Kpi testId="admin-kpi-clubs" icon={Landmark} label="Active clubs" value={kpi.clubs} hint={`${kpi.pending_clubs} awaiting review`} />
        <Kpi testId="admin-kpi-events" icon={CalendarCheck} label="Events" value={kpi.events} />
        <Kpi testId="admin-kpi-registrations" icon={Ticket} label="Registrations" value={kpi.registrations} />
        <Kpi testId="admin-kpi-attendance-rate" icon={UserCheck} label="Attendance rate" value={`${rate}%`} hint={`${kpi.attended} attended`} />
        <Kpi testId="admin-kpi-revenue" icon={Coins} label="Verified revenue" value={`৳${kpi.revenue}`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard testId="admin-chart-registrations-per-day" title="Registrations, last 30 days">
          <LineChart data={data.registrationsPerDay}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e7d9c4" />
            <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={4} />
            <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
            <Tooltip />
            <Line type="monotone" dataKey="registrations" stroke="#b45309" strokeWidth={2} dot={false} />
          </LineChart>
        </ChartCard>

        <ChartCard testId="admin-chart-top-clubs" title="Largest clubs (members)" empty={data.topClubs.length === 0}>
          <BarChart data={data.topClubs} layout="vertical" margin={{ left: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e7d9c4" />
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
            <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 10 }} />
            <Tooltip />
            <Bar dataKey="members" fill="#ea580c" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ChartCard>

        <ChartCard testId="admin-chart-events-per-month" title="Events per month">
          <BarChart data={data.eventsPerMonth}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e7d9c4" />
            <XAxis dataKey="label" tick={{ fontSize: 10 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
            <Tooltip />
            <Bar dataKey="events" fill="#b45309" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ChartCard>

        <ChartCard testId="admin-chart-registration-status" title="Registration status" empty={statusData.length === 0}>
          <PieChart>
            <Pie data={statusData} dataKey="value" nameKey="name" outerRadius={80} label>
              {statusData.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 11 }} />
          </PieChart>
        </ChartCard>

        <ChartCard testId="admin-chart-attendance" title="Attendance in recent events" empty={data.attendance.length === 0}>
          <BarChart data={data.attendance}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e7d9c4" />
            <XAxis dataKey="title" tick={{ fontSize: 9 }} tickFormatter={(t) => (t.length > 12 ? `${t.slice(0, 11)}…` : t)} />
            <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="confirmed" name="Confirmed" fill="#d97706" radius={[4, 4, 0, 0]} />
            <Bar dataKey="attended" name="Attended" fill="#78350f" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ChartCard>

        <div data-testid="admin-active-students" className="glass-panel rounded-2xl border-stone-200 bg-white p-4 space-y-3">
          <h3 className="font-bold text-stone-900 text-sm font-serif">Most active students</h3>
          {data.activeStudents.length === 0 ? (
            <p data-testid="admin-active-students-empty" className="text-xs text-stone-400 py-10 text-center">Nothing to show yet.</p>
          ) : (
            <ol className="space-y-2">
              {data.activeStudents.map((s, i) => (
                <li key={s.name + i} className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-stone-800">
                    {i + 1}. {s.name}
                  </span>
                  <span className="text-amber-800 font-bold">{s.attended} events attended</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
};
