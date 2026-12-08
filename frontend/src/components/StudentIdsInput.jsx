import React, { useState } from "react";
import { apiFetch } from "../lib/api";
import { Loader2, Plus, UserPlus, X } from "lucide-react";

const inputClass =
  "w-full bg-amber-50/50 border border-amber-200 rounded-xl px-3 py-2 text-sm text-stone-800 placeholder-amber-800/30 focus:outline-none focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all";

const extractRoll = (email = "") => {
  const at = email.indexOf("@");
  return at > 0 ? email.slice(0, at) : email;
};

/**
 * Multi-student selector by Roll or EduMail (with optional club-member quick-pick).
 * Controlled via `students` ([{ user_id, name, email, roll }]) and `onChange`.
 */
export const StudentIdsInput = ({
  students = [],
  onChange,
  members = [],
  testIdPrefix = "ach-students",
}) => {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const addTokens = async (rawInput) => {
    const tokens = rawInput
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (tokens.length === 0) return;

    setBusy(true);
    setError("");
    const next = [...students];
    const existingIds = new Set(next.map((s) => Number(s.user_id)));
    const failed = [];

    for (const token of tokens) {
      try {
        const res = await apiFetch(
          `/api/achievements/lookup-student?q=${encodeURIComponent(token)}`
        );
        const st = res.student;
        if (st && !existingIds.has(Number(st.user_id))) {
          existingIds.add(Number(st.user_id));
          next.push(st);
        }
      } catch {
        failed.push(token);
      }
    }

    onChange(next);
    if (failed.length > 0) {
      setError(`No registered student found for: ${failed.join(", ")}`);
    } else {
      setQuery("");
    }
    setBusy(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (!busy && query.trim()) {
        addTokens(query);
      }
    }
  };

  const handlePickMember = (e) => {
    const uid = Number(e.target.value);
    if (!uid) return;
    const m = members.find((mem) => Number(mem.user_id) === uid);
    if (m && !students.some((s) => Number(s.user_id) === uid)) {
      onChange([
        ...students,
        {
          user_id: Number(m.user_id),
          name: m.name,
          email: m.email || "",
          roll: extractRoll(m.email || ""),
        },
      ]);
    }
  };

  const removeStudent = (userId) => {
    onChange(students.filter((s) => Number(s.user_id) !== Number(userId)));
  };

  const availableMembers = members.filter(
    (m) => !students.some((s) => Number(s.user_id) === Number(m.user_id))
  );

  return (
    <div className="space-y-2 rounded-xl border border-amber-200/80 bg-amber-50/30 p-3">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
          <UserPlus className="w-3.5 h-3.5 text-amber-700" />
          <span>Link Students by Roll or EduMail (optional)</span>
        </label>
        {students.length > 0 && (
          <span className="text-[11px] font-semibold text-amber-800">
            {students.length} linked
          </span>
        )}
      </div>

      <div className="flex gap-2">
        <input
          data-testid={`${testIdPrefix}-input`}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (error) setError("");
          }}
          onKeyDown={handleKeyDown}
          placeholder="Enter roll (e.g. 2203095) or EduMail — comma-separated for multiple"
          className={inputClass}
          disabled={busy}
        />
        <button
          data-testid={`${testIdPrefix}-add`}
          type="button"
          disabled={busy || !query.trim()}
          onClick={() => addTokens(query)}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold shrink-0 transition-colors disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Plus className="w-3.5 h-3.5" />
          )}
          <span>Add</span>
        </button>
      </div>

      {availableMembers.length > 0 && (
        <select
          data-testid={`${testIdPrefix}-member-select`}
          value=""
          onChange={handlePickMember}
          className={inputClass}
        >
          <option value="">— Or quick-pick a club member —</option>
          {availableMembers.map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {m.name} ({extractRoll(m.email)} • {m.email})
            </option>
          ))}
        </select>
      )}

      {error && (
        <p data-testid={`${testIdPrefix}-error`} className="text-xs text-orange-800 font-medium">
          {error}
        </p>
      )}

      {students.length > 0 && (
        <div data-testid={`${testIdPrefix}-chips`} className="flex flex-wrap gap-1.5 pt-1">
          {students.map((s) => (
            <span
              key={s.user_id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-amber-300 text-xs text-stone-800 shadow-2xs"
            >
              <span className="font-semibold">{s.name}</span>
              <span className="text-[11px] text-amber-800">
                {s.roll ? `${s.roll}` : ""}
                {s.email ? ` · ${s.email}` : ""}
              </span>
              <button
                type="button"
                onClick={() => removeStudent(s.user_id)}
                className="text-stone-400 hover:text-orange-700 ml-0.5"
                title="Remove student"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
