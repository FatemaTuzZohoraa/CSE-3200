import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Trophy, Award, ExternalLink, Plus, Trash2, AlertCircle, Edit2, X, Search, CheckCircle2 } from 'lucide-react';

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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');

    try {
      await apiFetch('/api/achievements', { method: 'POST', body: JSON.stringify(form) });
      setForm({ ...EMPTY_FORM, club_id: form.club_id });
      onAdded();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="glass-panel rounded-2xl border-amber-200/80 bg-white p-5 space-y-3">
      <h3 className="font-bold text-stone-900 text-sm font-serif flex items-center gap-2">
        <Plus className="w-4 h-4 text-amber-700" />
        Add an achievement
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <select value={form.club_id} onChange={set('club_id')} className={inputClass} required>
          {ledClubs.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select value={form.level} onChange={set('level')} className={inputClass}>
          {LEVELS.filter((l) => l.key !== 'all').map((l) => (
            <option key={l.key} value={l.key}>
              {l.label}
            </option>
          ))}
        </select>
        <input value={form.title} onChange={set('title')} placeholder="Title (e.g. Champion)" className={inputClass} required />
        <input value={form.competition} onChange={set('competition')} placeholder="Competition" className={inputClass} required />
        <input value={form.rank_label} onChange={set('rank_label')} placeholder="Result (e.g. 1st place)" className={inputClass} required />
        <input type="date" value={form.achieved_on} onChange={set('achieved_on')} className={inputClass} required />
      </div>
      <textarea value={form.description} onChange={set('description')} rows={3} placeholder="What happened?" className={inputClass} required />
      <input value={form.certificate_url} onChange={set('certificate_url')} placeholder="Certificate link (optional, https://...)" className={inputClass} />

      {error && (
        <div className="flex items-start space-x-2 p-2.5 bg-orange-100/70 border border-orange-300 rounded-xl text-orange-950 text-xs">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-orange-700" />
          <span>{error}</span>
        </div>
      )}

      <button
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
        body: JSON.stringify(form)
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
      <div className="relative w-full max-w-lg bg-[#FAF5EF] border border-amber-300 rounded-3xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-amber-200/80 pb-3">
          <h3 className="font-bold text-stone-900 text-sm font-serif">Edit Achievement</h3>
          <button onClick={onClose} className="p-1 rounded-full text-stone-400 hover:text-stone-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select value={form.level} onChange={set("level")} className={inputClass}>
              {LEVELS.filter((l) => l.key !== "all").map((l) => (
                <option key={l.key} value={l.key}>
                  {l.label}
                </option>
              ))}
            </select>
            <input type="date" value={form.achieved_on} onChange={set("achieved_on")} className={inputClass} required />
            <input value={form.title} onChange={set("title")} placeholder="Title" className={inputClass} required />
            <input value={form.competition} onChange={set("competition")} placeholder="Competition" className={inputClass} required />
            <input value={form.rank_label} onChange={set("rank_label")} placeholder="Result" className={inputClass} required />
            <input value={form.certificate_url} onChange={set("certificate_url")} placeholder="Certificate link" className={inputClass} />
          </div>
          <textarea value={form.description} onChange={set("description")} rows={3} placeholder="Description" className={inputClass} required />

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
              {busy ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const AchievementShowcase = () => {
  const { user } = useAuth();

  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [level, setLevel] = useState('all');
  const [ledClubs, setLedClubs] = useState([]);
  const [editingAchievement, setEditingAchievement] = useState(null);

  const [certCode, setCertCode] = useState('');
  const [verifyingCert, setVerifyingCert] = useState(false);
  const [certResult, setCertResult] = useState(null);
  const [certError, setCertError] = useState('');

  const verifyCertificate = async (e) => {
    e.preventDefault();
    if (!certCode.trim()) return;
    setVerifyingCert(true);
    setCertResult(null);
    setCertError('');
    try {
      const data = await apiFetch(`/api/certificates/verify/${encodeURIComponent(certCode.trim())}`);
      setCertResult(data.certificate);
    } catch (err) {
      setCertError(err.message);
    } finally {
      setVerifyingCert(false);
    }
  };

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

  const remove = async (a) => {
    if (!window.confirm(`Delete "${a.title}"?`)) return;
    try {
      await apiFetch(`/api/achievements/${a.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const shown = (items || []).filter((a) => level === 'all' || a.level === level);

  return (
    <div className="space-y-8 py-4">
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
            onClick={() => setLevel(l.key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
              level === l.key ? 'bg-amber-700 text-white border-amber-700' : 'bg-white text-stone-700 border-amber-200 hover:bg-amber-50'
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>

      {error && <p className="text-center text-xs text-orange-800">{error}</p>}
      {!items && !error && <p className="text-center text-sm text-stone-500">Loading...</p>}
      {items && shown.length === 0 && (
        <p className="text-center text-sm text-stone-500">No achievements to show here yet.</p>
      )}

      {/* Grid of Achievements */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {shown.map((ach) => (
          <div key={ach.id} className="glass-panel glass-panel-hover p-6 rounded-2xl border-stone-200 space-y-4 flex flex-col justify-between bg-white/90">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-3xl p-3 bg-amber-50 border border-amber-200 rounded-2xl shadow-xs">🏆</span>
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
                      onClick={() => setEditingAchievement(ach)}
                      className="text-stone-600 hover:text-amber-800 hover:bg-amber-100/60 p-1 rounded transition-colors"
                      title="Edit"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => remove(ach)}
                      className="text-orange-800 hover:bg-orange-50 p-1 rounded transition-colors"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="glass-panel p-6 rounded-2xl border-amber-200/80 bg-gradient-to-r from-amber-100/40 via-white to-orange-50/40 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2 text-amber-900 font-bold text-sm">
              <Award className="w-5 h-5 text-amber-700" />
              <span>Digital Certificate Verification System</span>
            </div>
            <p className="text-xs text-stone-600 max-w-xl">
              Every RUET event participation certificate carries a unique verification code (e.g. <span className="font-mono">RUET-CERT-1-12</span>). Enter a code below to verify its authenticity.
            </p>
          </div>

          <form onSubmit={verifyCertificate} className="flex gap-2 w-full sm:w-auto">
            <input
              type="text"
              value={certCode}
              onChange={(e) => setCertCode(e.target.value)}
              placeholder="e.g. RUET-CERT-1-1"
              className="bg-white border border-amber-300 rounded-xl px-3 py-2 text-xs text-stone-800 font-mono focus:outline-none focus:border-amber-600"
            />
            <button
              type="submit"
              disabled={verifyingCert || !certCode.trim()}
              className="px-4 py-2 bg-amber-800 hover:bg-amber-900 text-white font-bold text-xs rounded-xl shadow-sm flex items-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{verifyingCert ? 'Checking...' : 'Verify'}</span>
            </button>
          </form>
        </div>

        {certError && (
          <div className="flex items-center gap-2 p-3 bg-orange-100/80 border border-orange-300 rounded-xl text-xs text-orange-950">
            <AlertCircle className="w-4 h-4 text-orange-700 shrink-0" />
            <span>{certError}</span>
          </div>
        )}

        {certResult && (
          <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-950 space-y-1">
            <div className="flex items-center gap-2 font-bold text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>Verified Official RUET Certificate ({certResult.code})</span>
            </div>
            <p>
              <strong>Participant:</strong> {certResult.student_name} (Roll: {certResult.student_roll})
            </p>
            <p>
              <strong>Event:</strong> {certResult.event_title} • Organized by {certResult.club_name}
            </p>
            <p className="text-[11px] text-emerald-800">
              Venue: {certResult.venue} • Date: {new Date(certResult.event_date).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka' })}
            </p>
          </div>
        )}
      </div>

      {editingAchievement && (
        <EditAchievementModal
          achievement={editingAchievement}
          onClose={() => setEditingAchievement(null)}
          onSaved={load}
        />
      )}
    </div>
  );
};
