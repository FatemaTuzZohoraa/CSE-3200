import React, { useEffect, useState } from "react";
import { apiFetch } from "../lib/api";
import { Sparkles, Compass, CheckCircle2, TrendingUp, Lightbulb, Users, Award } from "lucide-react";

/**
 * StudentParticipationAnalytics
 * Displays AI-computed personal participation analytics, engagement consistency,
 * and intelligent suggestions for student extracurricular advancement.
 */
export const ParticipationAnalytics = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch("/api/recommendations/participation-analytics")
      .then((res) => setData(res.analytics))
      .catch((err) => setError(err.message));
  }, []);

  if (error || !data) return null;

  return (
    <section data-testid="participation-analytics" className="glass-panel rounded-3xl border-stone-200 bg-white p-6 space-y-6">
      {/* Header with AI Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-amber-100 pb-4">
        <div>
          <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-amber-100/80 border border-amber-300 text-amber-950 text-[11px] font-bold mb-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-700" />
            <span>Participation Analytics</span>
          </div>
          <h2 className="text-xl font-bold text-stone-900 font-serif">
            Extracurricular Profile: <span className="text-amber-800">{data.persona}</span>
          </h2>
          <p className="text-xs text-stone-600 mt-0.5">{data.personaDesc}</p>
        </div>

        {/* Consistency Metric Card */}
        <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-3 text-center sm:text-right shrink-0">
          <p className="text-[10px] uppercase font-bold text-stone-400">Attendance Reliability</p>
          <div className="flex items-center sm:justify-end gap-1.5 mt-0.5">
            <TrendingUp className="w-4 h-4 text-emerald-700" />
            <span data-testid="participation-consistency-rate" className="text-2xl font-extrabold text-stone-900 font-serif">{data.consistencyRate}%</span>
          </div>
          <p className="text-[10px] text-stone-500">
            {data.eventsAttended} of {data.eventsRegistered} events attended
          </p>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 bg-stone-50 rounded-2xl border border-stone-200 text-center">
          <Users className="w-4 h-4 text-amber-700 mx-auto mb-1" />
          <p className="text-lg font-bold text-stone-900 font-serif">{data.clubsCount}</p>
          <p className="text-[11px] text-stone-500">Clubs Joined</p>
        </div>

        <div className="p-3.5 bg-stone-50 rounded-2xl border border-stone-200 text-center">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 mx-auto mb-1" />
          <p className="text-lg font-bold text-stone-900 font-serif">{data.eventsAttended}</p>
          <p className="text-[11px] text-stone-500">Events Attended</p>
        </div>

        <div className="p-3.5 bg-stone-50 rounded-2xl border border-stone-200 text-center">
          <Compass className="w-4 h-4 text-orange-700 mx-auto mb-1" />
          <p className="text-lg font-bold text-stone-900 font-serif truncate">{data.topCategory}</p>
          <p className="text-[11px] text-stone-500">Top Focus Area</p>
        </div>

        <div className="p-3.5 bg-stone-50 rounded-2xl border border-stone-200 text-center">
          <Award className="w-4 h-4 text-amber-700 mx-auto mb-1" />
          <p className="text-lg font-bold text-stone-900 font-serif">
            {data.eventsAttended >= 3 ? "Eligible" : "In Progress"}
          </p>
          <p className="text-[11px] text-stone-500">DSW Activity Seal</p>
        </div>
      </div>

      {/* AI Personalized Recommendations Box */}
      <div className="p-4 bg-gradient-to-r from-amber-50 via-white to-orange-50/50 rounded-2xl border border-amber-200/80 space-y-2">
        <h4 className="font-bold text-xs text-amber-900 flex items-center gap-1.5 uppercase tracking-wider">
          <Lightbulb className="w-3.5 h-3.5 text-amber-700" />
          <span>Extracurricular Growth Recommendations</span>
        </h4>
        <ul className="space-y-1.5 text-xs text-stone-700">
          {data.suggestions.map((suggestion, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="text-amber-700 font-bold">•</span>
              <span>{suggestion}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};
