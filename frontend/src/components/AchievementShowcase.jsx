import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from './ConfirmDialog';
import { StudentIdsInput } from './StudentIdsInput';
import { Trophy, ExternalLink, Plus, Trash2, AlertCircle, Edit2, X } from 'lucide-react';

const LEVELS = [
  { key: 'all', label: 'All' },
  { key: 'international', label: 'International' },
  { key: 'national', label: 'National' },
  { key: 'university', label: 'University' }
];

const inputClass =
  'w-full bg-amber-50/50 border border-amber-200 rounded-xl px-3 py-2 text-sm text-stone-800 placeholder-amber-800/30 focus:outline-none focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-all';

const EMPTY_FORM = {
  club_id: '',
  title: '',
  competition: '',
  rank_label: '',
  description: '',
  achieved_on: '',
  level: 'national',
  certificate_url: ''
};

/** Form for presidents to add an achievement for a club they lead. */
const AddAchievementForm = ({ ledClubs, onAdded }) => {
  const [form, setForm] = useState({ ...EMPTY_FORM, club_id: ledClubs[0]?.id ?? '' });
  const [students, setStudents] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');

    try {
      await apiFetch('/api/achievements', {
        method: 'POST',
        body: JSON.stringify({ ...form, user_ids: students.map((s) => s.user_id) }),
      });
      setForm({ ...EMPTY_FORM, club_id: form.club_id });
      setStudents([]);
      onAdded();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form data-testid="ach-add-form" onSubmit={submit} className="glass-panel rounded-2xl border-amber-200/80 bg-white p-5 space-y-3">
      <h3 className="font-bold text-stone-900 text-sm font-serif flex items-center gap-2">
        <Plus className="w-4 h-4 text-amber-700" />
        Add an achievement
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <select data-testid="ach-club" value={form.club_id} onChange={set('club_id')} className={inputClass} required>
          {ledClubs.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select data-testid="ach-level" value={form.level} onChange={set('level')} className={inputClass}>
          {LEVELS.filter((l) => l.key !== 'all').map((l) => (
            <option key={l.key} value={l.key}>
              {l.label}
            </option>
          ))}
        </select>
        <input data-testid="ach-title" value={form.title} onChange={set('title')} placeholder="Title (e.g. Champion)" className={inputClass} required />
        <input data-testid="ach-competition" value={form.competition} onChange={set('competition')} placeholder="Competition" className={inputClass} required />
        <input data-testid="ach-rank" value={form.rank_label} onChange={set('rank_label')} placeholder="Result (e.g. 1st place)" className={inputClass} required />
        <input data-testid="ach-date" type="date" value={form.achieved_on} onChange={set('achieved_on')} className={inputClass} required />
      </div>
      <textarea data-testid="ach-description" value={form.description} onChange={set('description')} rows={3} placeholder="What happened?" className={inputClass} required />
      <input data-testid="ach-certificate-url" value={form.certificate_url} onChange={set('certificate_url')} placeholder="Certificate link (optional, https://...)" className={inputClass} />
      <StudentIdsInput students={students} onChange={setStudents} testIdPrefix="ach-students" />

      {error && (
        <div data-testid="ach-add-error" className="flex items-start space-x-2 p-2.5 bg-orange-100/70 border border-orange-300 rounded-xl text-orange-950 text-xs">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-orange-700" />
          <span>{error}</span>
        </div>
      )}

      <button
        data-testid="ach-add-submit"
        type="submit"
        disabled={busy}
        className="px-5 py-2 rounded-xl text-xs font-bold bg-amber-700 hover:bg-amber-800 text-white shadow-sm disabled:opacity-50"
      >
        {busy ? 'Saving...' : 'Add achievement'}
      </button>
    </form>
  );
};

/** Modal to edit an existing achievement */
const EditAchievementModal = ({ achievement, onClose, onSaved }) => {
  const [form, setForm] = useState({
    title: achievement.title || "",
    competition: achievement.competition || "",
    rank_label: achievement.rank_label || "",
    description: achievement.description || "",
    achieved_on: achievement.achieved_on ? achievement.achieved_on.slice(0, 10) : "",
    level: achievement.level || "national",
    certificate_url: achievement.certificate_url || ""
  });
  const [students, setStudents] = useState(achievement.linked_students || []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");

    try {
      await apiFetch(`/api/achievements/${achievement.id}`, {
        method: "PATCH",
        body: JSON.stringify({ ...form, user_ids: students.map((s) => s.user_id) })
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs">
      <div data-testid="ach-edit-modal" className="relative w-full max-w-lg bg-[#FAF5EF] border border-amber-300 rounded-3xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-amber-200/80 pb-3">
          <h3 className="font-bold text-stone-900 text-sm font-serif">Edit Achievement</h3>
          <button data-testid="ach-edit-close" onClick={onClose} className="p-1 rounded-full text-stone-400 hover:text-stone-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select data-testid="ach-edit-level" value={form.level} onChange={set("level")} className={inputClass}>
              {LEVELS.filter((l) => l.key !== "all").map((l) => (
                <option key={l.key} value={l.key}>
                  {l.label}
                </option>
              ))}
            </select>
            <input data-testid="ach-edit-date" type="date" value={form.achieved_on} onChange={set("achieved_on")} className={inputClass} required />
            <input data-testid="ach-edit-title" value={form.title} onChange={set("title")} placeholder="Title" className={inputClass} required />
            <input data-testid="ach-edit-competition" value={form.competition} onChange={set("competition")} placeholder="Competition" className={inputClass} required />
            <input data-testid="ach-edit-rank" value={form.rank_label} onChange={set("rank_label")} placeholder="Result" className={inputClass} required />
            <input data-testid="ach-edit-certificate-url" value={form.certificate_url} onChange={set("certificate_url")} placeholder="Certificate link" className={inputClass} />
          </div>
          <textarea data-testid="ach-edit-description" value={form.description} onChange={set("description")} rows={3} placeholder="Description" className={inputClass} required />
          <StudentIdsInput students={students} onChange={setStudents} testIdPrefix="ach-edit-students" />

          {error && (
            <div data-testid="ach-edit-error" className="flex items-start space-x-2 p-2.5 bg-orange-100/70 border border-orange-300 rounded-xl text-orange-950 text-xs">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-orange-700" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-amber-200/60">
            <button
              data-testid="ach-edit-cancel"
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-white text-stone-700 border border-amber-200 hover:bg-amber-50"
            >
              Cancel
            </button>
            <button
              data-testid="ach-edit-submit"
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-700 hover:bg-amber-800 text-white shadow-sm disabled:opacity-50"
            >
              {busy ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/** Modal for club president to request DSW approval to delete an achievement */
const RequestDeletionModal = ({ achievement, onClose, onRequested }) => {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError("Please provide a reason for deleting this achievement.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await apiFetch(`/api/achievements/${achievement.id}/request-deletion`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      onRequested();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs">
      <div data-testid="ach-delete-req-modal" className="relative w-full max-w-md bg-[#FAF5EF] border border-amber-300 rounded-3xl shadow-2xl p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-amber-200/80 pb-3">
          <h3 className="font-bold text-stone-900 text-sm font-serif">Request Achievement Deletion</h3>
          <button onClick={onClose} className="p-1 rounded-full text-stone-400 hover:text-stone-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-stone-600">
          Deleting <span className="font-bold text-stone-900">"{achievement.title}"</span> requires DSW approval.
          Explain why this achievement should be removed:
        </p>

        <form onSubmit={submit} className="space-y-3">
          <textarea
            data-testid="ach-delete-req-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder="Reason for deletion (e.g. duplicate entry, incorrect details)..."
            className={inputClass}
            required
          />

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
              data-testid="ach-delete-req-submit"
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white shadow-sm disabled:opacity-50"
            >
              {busy ? "Submitting..." : "Submit to DSW"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const AchievementShowcase = () => {
  const { user } = useAuth();
  const confirm = useConfirm();

  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [level, setLevel] = useState('all');
  const [ledClubs, setLedClubs] = useState([]);
  const [editingAchievement, setEditingAchievement] = useState(null);
  const [deletingAchievement, setDeletingAchievement] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch('/api/achievements');
      setItems(data.achievements);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Clubs this user presides over: they may add and delete achievements for these.
  useEffect(() => {
    if (!user) {
      setLedClubs([]);
      return;
    }
    apiFetch('/api/clubs/mine')
      .then((data) => setLedClubs(data.clubs.filter((c) => c.is_president && c.status === 'approved')))
      .catch(() => setLedClubs([]));
  }, [user?.id]);

  const ledIds = new Set(ledClubs.map((c) => Number(c.id)));

  const withdrawDeletion = async (a) => {
    const ok = await confirm({
      title: "Withdraw deletion request",
      message: `Withdraw your pending deletion request for "${a.title}"?`,
      confirmLabel: "Withdraw",
      cancelLabel: "Keep request",
    });
    if (!ok) return;
    try {
      await apiFetch(`/api/achievements/${a.id}/request-deletion`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const shown = (items || []).filter((a) => level === 'all' || a.level === level);

  return (
    <div data-testid="achievements-page" className="space-y-8 py-4">
      {/* Header Banner */}
      <div className="glass-panel p-8 rounded-2xl border-amber-200/60 text-center relative overflow-hidden bg-white/90">
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-amber-100/80 border border-amber-300 text-amber-950 text-xs font-bold mb-3">
          <Trophy className="w-4 h-4 text-amber-700" />
          <span>RUET Wall of Excellence</span>
        </div>

        <h2 className="text-3xl font-extrabold text-stone-900 tracking-tight">
          Club <span className="font-logo bg-gradient-to-r from-amber-700 via-orange-600 to-amber-900 bg-clip-text text-transparent italic">Achievements</span>
        </h2>

        <p className="text-stone-600 text-xs sm:text-sm max-w-2xl mx-auto mt-2">
          Hackathon victories, robotics championships, debate honors and cultural trophies won by RUET clubs.
        </p>
      </div>

      {ledClubs.length > 0 && <AddAchievementForm ledClubs={ledClubs} onAdded={load} />}

      <div className="flex flex-wrap gap-2 justify-center">
        {LEVELS.map((l) => (
          <button
            key={l.key}
            data-testid={`ach-filter-${l.key}`}
            onClick={() => setLevel(l.key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
              level === l.key ? 'bg-amber-700 text-white border-amber-700' : 'bg-white text-stone-700 border-amber-200 hover:bg-amber-50'
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>

      {error && <p data-testid="ach-error" className="text-center text-xs text-orange-800">{error}</p>}
      {!items && !error && <p className="text-center text-sm text-stone-500">Loading...</p>}
      {items && shown.length === 0 && (
        <p data-testid="ach-empty" className="text-center text-sm text-stone-500">No achievements to show here yet.</p>
      )}

      {/* Grid of Achievements */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {shown.map((ach) => (
          <div key={ach.id} data-testid={`achievement-${ach.id}`} className="glass-panel glass-panel-hover p-6 rounded-2xl border-stone-200 space-y-4 flex flex-col justify-between bg-white/90">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="p-3 bg-amber-50 border border-amber-200 rounded-2xl shadow-xs">
                  <Trophy className="w-7 h-7 text-amber-700" />
                </span>
                <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold border border-amber-300 capitalize">
                  {ach.level}
                </span>
              </div>

              <div>
                <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wide">{ach.club_name}</span>
                <h3 className="text-lg font-bold text-stone-900 mt-1 leading-snug font-serif">{ach.title}</h3>
                <p className="text-xs text-amber-800 font-semibold mt-1">
                  {ach.rank_label} • {ach.competition}
                </p>
              </div>

              <p className="text-xs text-stone-600 leading-relaxed">{ach.description}</p>
              {Array.isArray(ach.linked_students) && ach.linked_students.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {ach.linked_students.map((s) => (
                    <span
                      key={s.user_id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] text-amber-900"
                    >
                      <span className="font-semibold">{s.name}</span>
                      <span className="text-amber-700">({s.roll})</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-amber-100 flex justify-between items-center text-[11px] text-stone-500">
              <span>
                Achieved: <strong>{ach.achieved_on}</strong>
              </span>
              <span className="flex items-center gap-3">
                {ach.certificate_url && (
                  <a
                    href={ach.certificate_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-amber-800 font-semibold hover:underline flex items-center space-x-1"
                  >
                    <span>Certificate</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {ledIds.has(Number(ach.club_id)) && (
                  <div className="flex items-center gap-1">
                    <button
                      data-testid={`achievement-edit-${ach.id}`}
                      onClick={() => setEditingAchievement(ach)}
                      className="text-stone-600 hover:text-amber-800 hover:bg-amber-100/60 p-1 rounded transition-colors"
                      title="Edit"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    {ach.deletion_request?.status === 'pending' ? (
                      <button
                        data-testid={`achievement-withdraw-del-${ach.id}`}
                        onClick={() => withdrawDeletion(ach)}
                        className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-bold hover:bg-amber-200"
                        title="Pending DSW deletion approval — click to withdraw"
                      >
                        Deletion Pending (Withdraw)
                      </button>
                    ) : (
                      <button
                        data-testid={`achievement-delete-${ach.id}`}
                        onClick={() => setDeletingAchievement(ach)}
                        className="text-orange-800 hover:bg-orange-50 p-1 rounded transition-colors"
                        title="Request deletion (requires DSW approval)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </span>
            </div>
          </div>
        ))}
      </div>

      {editingAchievement && (
        <EditAchievementModal
          achievement={editingAchievement}
          onClose={() => setEditingAchievement(null)}
          onSaved={load}
        />
      )}

      {deletingAchievement && (
        <RequestDeletionModal
          achievement={deletingAchievement}
          onClose={() => setDeletingAchievement(null)}
          onRequested={load}
        />
      )}
    </div>
  );
};
