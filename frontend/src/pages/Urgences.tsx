import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getEmergencies, createEmergency, updateEmergency, deleteEmergency,
  getDepartments, promoteToPatient,
  Emergency, TriageLevel, Orientation, EmergencyVitals, DepartmentItem,
} from '../services/emergency';
import { adminGetAllDoctors } from '../services/staff';
import { adminGetAllPatients } from '../services/patients';
import { createAdmission } from '../services/hospitalisation';
import { getAvailableRooms } from '../services/rooms';
import { admitBody, type DeathCircumstance } from '../services/morgue';
import type { RoomType } from '../services/rooms';
import { Doctor } from '../types';
import { usePermissions } from '../hooks/usePermissions';
import { confirmDelete } from '../lib/confirm';
import { useDateFormatter } from '../context/SettingsContext';

// ── Constantes triage ────────────────────────────────────────────────────────

const TRIAGE: Record<number, { label: string; color: string; bg: string; border: string; delay: string }> = {
  1: { label: 'Critique',    color: '#DC2626', bg: '#FEF2F2', border: '#FECACA', delay: 'Immédiat'  },
  2: { label: 'Très urgent', color: '#EA580C', bg: '#FFF7ED', border: '#FED7AA', delay: '< 20 min' },
  3: { label: 'Urgent',      color: '#CA8A04', bg: '#FEFCE8', border: '#FDE68A', delay: '< 60 min' },
  4: { label: 'Peu urgent',  color: '#16A34A', bg: '#F0FDF4', border: '#BBF7D0', delay: '< 2 h'    },
  5: { label: 'Non urgent',  color: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE', delay: '< 4 h'    },
};

const ORIENTATIONS: { value: Orientation; label: string; icon: string }[] = [
  { value: 'hospitalisation', label: 'Hospitalisation', icon: '🏥' },
  { value: 'consultation',    label: 'Consultation',    icon: '🩺' },
  { value: 'sortie',          label: 'Sortie',          icon: '🚶' },
  { value: 'transfert',       label: 'Transfert',       icon: '🚑' },
  { value: 'deces',           label: 'Décès',           icon: '✝️'  },
];

const CIRCUMSTANCES: { value: DeathCircumstance; label: string }[] = [
  { value: 'natural',      label: 'Cause naturelle'     },
  { value: 'accidental',   label: 'Accident'            },
  { value: 'undetermined', label: 'Indéterminée'        },
  { value: 'judicial',     label: 'Judiciaire / légale' },
];

const ROOM_TYPE_CFG: Record<RoomType, { label: string; color: string; bg: string }> = {
  standard:    { label: 'Standard',    color: '#1E40AF', bg: '#EFF6FF' },
  private:     { label: 'Privée',      color: '#7C3AED', bg: '#F5F3FF' },
  icu:         { label: 'USI',         color: '#DC2626', bg: '#FEF2F2' },
  maternity:   { label: 'Maternité',   color: '#DB2777', bg: '#FDF2F8' },
  observation: { label: 'Observation', color: '#D97706', bg: '#FFFBEB' },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function timeAgo(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (diff < 1)  return 'À l\'instant';
  if (diff < 60) return `${diff} min`;
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  return m > 0 ? `${h}h${m.toString().padStart(2, '0')}` : `${h}h`;
}

function toDatetimeLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDuration(fromIso: string, toLocal: string): string {
  const diff = Math.max(0, Math.floor((new Date(toLocal).getTime() - new Date(fromIso).getTime()) / 60000));
  if (diff < 60) return `${diff} min`;
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  return m > 0 ? `${h}h${m.toString().padStart(2, '0')}` : `${h}h`;
}

const inp: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 8, border: '1px solid var(--neutral-200)',
  fontSize: 14, color: 'var(--neutral-900)', outline: 'none',
  width: '100%', boxSizing: 'border-box', background: 'white',
};

// ── TriageBadge ───────────────────────────────────────────────────────────────

const TriageBadge: React.FC<{ level: TriageLevel; size?: 'sm' | 'md' }> = ({ level, size = 'md' }) => {
  const t = TRIAGE[level];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: size === 'sm' ? 4 : 6,
      padding: size === 'sm' ? '2px 8px' : '4px 10px',
      borderRadius: 20, background: t.bg, border: `1px solid ${t.border}`,
      fontSize: size === 'sm' ? 11 : 12, fontWeight: 700, color: t.color,
      whiteSpace: 'nowrap',
    }}>
      <span style={{ width: size === 'sm' ? 6 : 8, height: size === 'sm' ? 6 : 8, borderRadius: '50%', background: t.color, flexShrink: 0 }} />
      N{level} · {t.label}
    </span>
  );
};

// ── OrientationBadge ──────────────────────────────────────────────────────────

const OrientBadge: React.FC<{ o: Orientation }> = ({ o }) => {
  const item = ORIENTATIONS.find(x => x.value === o);
  if (!item) return null;
  const colors: Record<Orientation, [string, string]> = {
    hospitalisation: ['#1E40AF', '#EFF6FF'],
    consultation:    ['#0D9488', '#F0FDFA'],
    sortie:          ['#16A34A', '#F0FDF4'],
    transfert:       ['#7C3AED', '#F5F3FF'],
    deces:           ['#6B7280', '#F3F4F6'],
  };
  const [color, bg] = colors[o];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 10px',
      borderRadius: 20, background: bg, fontSize: 11, fontWeight: 600, color,
    }}>
      {item.icon} {item.label}
    </span>
  );
};

// ── Modal shell ───────────────────────────────────────────────────────────────

const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; width?: number }> =
  ({ title, onClose, children, width = 520 }) => (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
    }} onClick={e => e.target === e.currentTarget && onClose()}>
      <div style={{
        background: 'white', borderRadius: 16, width: '100%', maxWidth: width,
        maxHeight: '92vh', overflow: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
      }}>
        <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--neutral-900)' }}>{title}</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 20, color: 'var(--neutral-400)', lineHeight: 1 }}>✕</button>
        </div>
        <div style={{ padding: '20px 24px' }}>{children}</div>
      </div>
    </div>
  );

const Field: React.FC<{ label: string; required?: boolean; children: React.ReactNode }> = ({ label, required, children }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
    <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)' }}>
      {label}{required && <span style={{ color: '#DC2626', marginLeft: 2 }}>*</span>}
    </label>
    {children}
  </div>
);

// ── Formulaire vitales (réutilisable) ─────────────────────────────────────────

const VitalsForm: React.FC<{ value: EmergencyVitals; onChange: (v: EmergencyVitals) => void }> = ({ value, onChange }) => {
  const set = (k: keyof EmergencyVitals, v: string) =>
    onChange({ ...value, [k]: v === '' ? undefined : (k === 'bloodPressure' ? v : Number(v)) });
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
      {[
        { k: 'bloodPressure',    l: 'Tension',       u: 'mmHg', type: 'text'   },
        { k: 'heartRate',        l: 'Pouls',         u: 'bpm',  type: 'number' },
        { k: 'temperature',      l: 'Température',   u: '°C',   type: 'number' },
        { k: 'oxygenSaturation', l: 'SpO₂',          u: '%',    type: 'number' },
      ].map(({ k, l, u, type }) => (
        <div key={k} style={{ position: 'relative' }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)', display: 'block', marginBottom: 4 }}>{l}</label>
          <div style={{ position: 'relative' }}>
            <input style={{ ...inp, paddingRight: 44 }} type={type}
              value={(value as any)[k] ?? ''} placeholder="—"
              onChange={e => set(k as keyof EmergencyVitals, e.target.value)} />
            <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, color: 'var(--neutral-400)', fontWeight: 600 }}>{u}</span>
          </div>
        </div>
      ))}
    </div>
  );
};

// ── Modal : Nouveau patient ───────────────────────────────────────────────────

const NewPatientModal: React.FC<{ onClose: () => void; onSaved: (e: Emergency) => void }> = ({ onClose, onSaved }) => {
  const [form, setForm] = useState({ patientName: '', patientAge: '', patientGender: '' as '' | 'M' | 'F', triageLevel: 0, motif: '', notes: '' });
  const [vitals, setVitals] = useState<EmergencyVitals>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!form.patientName.trim()) { setError('Le nom du patient est requis.'); return; }
    if (!form.triageLevel)        { setError('Le niveau de triage est requis.'); return; }
    if (!form.motif.trim())       { setError('Le motif est requis.'); return; }
    setSaving(true); setError('');
    try {
      const { emergency } = await createEmergency({
        patientName:   form.patientName.trim(),
        patientAge:    form.patientAge ? Number(form.patientAge) : undefined,
        patientGender: form.patientGender || undefined,
        triageLevel:   form.triageLevel as TriageLevel,
        motif:         form.motif.trim(),
        vitals:        Object.values(vitals).some(v => v !== undefined && v !== '') ? vitals : undefined,
        notes:         form.notes.trim() || undefined,
      });
      onSaved(emergency);
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Erreur lors de la création.');
    } finally { setSaving(false); }
  };

  return (
    <Modal title="Nouveau patient aux urgences" onClose={onClose} width={560}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* Identité */}
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 80px', gap: 12 }}>
          <Field label="Nom complet" required>
            <input style={inp} value={form.patientName} onChange={e => setForm(f => ({ ...f, patientName: e.target.value }))} placeholder="Ibrahima Baldé" autoFocus />
          </Field>
          <Field label="Âge">
            <input style={inp} type="number" min={0} max={130} value={form.patientAge} onChange={e => setForm(f => ({ ...f, patientAge: e.target.value }))} placeholder="—" />
          </Field>
          <Field label="Sexe">
            <select style={inp} value={form.patientGender} onChange={e => setForm(f => ({ ...f, patientGender: e.target.value as any }))}>
              <option value="">—</option>
              <option value="M">M</option>
              <option value="F">F</option>
            </select>
          </Field>
        </div>

        {/* Motif */}
        <Field label="Motif d'urgence" required>
          <input style={inp} value={form.motif} onChange={e => setForm(f => ({ ...f, motif: e.target.value }))} placeholder="Douleur thoracique, traumatisme, fièvre élevée…" />
        </Field>

        {/* Niveau de triage */}
        <Field label="Niveau de triage" required>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {([1, 2, 3, 4, 5] as TriageLevel[]).map(n => {
              const t = TRIAGE[n];
              const active = form.triageLevel === n;
              return (
                <button key={n} onClick={() => setForm(f => ({ ...f, triageLevel: n }))} style={{
                  flex: 1, minWidth: 88, padding: '8px 6px', borderRadius: 8, cursor: 'pointer',
                  border: `2px solid ${active ? t.color : t.border}`,
                  background: active ? t.bg : 'white',
                  transition: 'all .15s',
                }}>
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: t.color, margin: '0 auto 4px' }} />
                  <div style={{ fontSize: 11, fontWeight: 700, color: t.color }}>N{n}</div>
                  <div style={{ fontSize: 10, color: 'var(--neutral-500)', marginTop: 2 }}>{t.label}</div>
                  <div style={{ fontSize: 10, color: t.color, fontWeight: 600, marginTop: 1 }}>{t.delay}</div>
                </button>
              );
            })}
          </div>
        </Field>

        {/* Vitales */}
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', marginBottom: 8 }}>Constantes vitales <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(optionnel)</span></div>
          <VitalsForm value={vitals} onChange={setVitals} />
        </div>

        {/* Notes */}
        <Field label="Notes">
          <textarea style={{ ...inp, height: 64, resize: 'vertical' }} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Informations complémentaires…" />
        </Field>

        {error && <div style={{ padding: '10px 14px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: 13 }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 4 }}>
          <button onClick={onClose} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>Annuler</button>
          <button onClick={handleSave} disabled={saving} style={{ padding: '10px 24px', borderRadius: 8, background: '#DC2626', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 14, opacity: saving ? 0.7 : 1 }}>
            {saving ? 'Enregistrement…' : 'Admettre'}
          </button>
        </div>
      </div>
    </Modal>
  );
};

// ── Modal : Prendre en charge ─────────────────────────────────────────────────

type PatientLink = 'existing' | 'create' | 'skip';

interface PatientSearchResult { _id: string; patientId: string; user: { firstName: string; lastName: string } }

const TakeChargeModal: React.FC<{
  emergency: Emergency; doctors: Doctor[]; departments: DepartmentItem[];
  onClose: () => void; onSaved: (e: Emergency) => void;
}> = ({ emergency, doctors, departments, onClose, onSaved }) => {
  const { fmtTime } = useDateFormatter();
  const [doctorId,     setDoctorId]     = useState((emergency.assignedDoctor as any)?._id ?? '');
  const [departmentId, setDepartmentId] = useState(emergency.department?._id ?? '');
  const [takenAt,      setTakenAt]      = useState(toDatetimeLocal(new Date()));
  const [vitals,       setVitals]       = useState<EmergencyVitals>(emergency.vitals ?? {});
  const [notes,        setNotes]        = useState(emergency.notes ?? '');
  const [saving,       setSaving]       = useState(false);
  const [error,        setError]        = useState('');

  // — Dossier patient
  const [patientLink,      setPatientLink]      = useState<PatientLink>(emergency.linkedPatient ? 'existing' : 'skip');
  const [patientSearch,    setPatientSearch]    = useState('');
  const [patientResults,   setPatientResults]   = useState<PatientSearchResult[]>([]);
  const [selectedPatient,  setSelectedPatient]  = useState<PatientSearchResult | null>(
    emergency.linkedPatient
      ? { _id: emergency.linkedPatient._id, patientId: emergency.linkedPatient.patientId, user: emergency.linkedPatient.user }
      : null
  );
  const [newPatientEmail,  setNewPatientEmail]  = useState('');
  const [searchLoading,    setSearchLoading]    = useState(false);

  useEffect(() => {
    if (patientLink !== 'existing' || patientSearch.trim().length < 2) {
      setPatientResults([]); return;
    }
    const t = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const r = await adminGetAllPatients({ search: patientSearch, limit: 6 });
        setPatientResults((r.patients ?? []).map((p: any) => ({
          _id: p._id, patientId: p.patientId,
          user: { firstName: p.user.firstName, lastName: p.user.lastName },
        })));
      } catch { } finally { setSearchLoading(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [patientSearch, patientLink]);

  const handleSave = async () => {
    if (!doctorId)     { setError('Le médecin assigné est requis.'); return; }
    if (!departmentId) { setError('Le service prenant en charge est requis.'); return; }
    if (!takenAt)      { setError("L'heure de prise en charge est requise."); return; }
    if (patientLink === 'existing' && !selectedPatient) { setError('Sélectionnez un patient dans la liste.'); return; }
    if (patientLink === 'create'   && !newPatientEmail.trim()) { setError("L'email du patient est requis pour créer le dossier."); return; }

    setSaving(true); setError('');
    try {
      const { emergency: updated } = await updateEmergency(emergency._id, {
        status:          'in-progress',
        assignedDoctor:  doctorId,
        department:      departmentId,
        takenInChargeAt: takenAt,
        linkedPatient:   patientLink === 'existing' ? (selectedPatient?._id ?? undefined) : undefined,
        vitals:          Object.values(vitals).some(v => v !== undefined && v !== '') ? vitals : undefined,
        notes:           notes.trim() || undefined,
      });

      // Créer un nouveau dossier si demandé
      if (patientLink === 'create') {
        await promoteToPatient(emergency._id, { email: newPatientEmail.trim(), skipEmail: false });
      }

      onSaved(updated);
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Erreur.');
    } finally { setSaving(false); }
  };

  return (
    <Modal title="Prise en charge" onClose={onClose} width={560}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* Résumé patient */}
        <div style={{ padding: '12px 16px', borderRadius: 10, background: 'var(--neutral-50)', border: '1px solid var(--neutral-100)' }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--neutral-900)' }}>
            {emergency.patientName}
            {emergency.patientAge && <span style={{ fontWeight: 400, color: 'var(--neutral-500)', marginLeft: 8, fontSize: 13 }}>{emergency.patientAge} ans{emergency.patientGender ? ` · ${emergency.patientGender}` : ''}</span>}
          </div>
          <div style={{ fontSize: 13, color: 'var(--neutral-600)', marginTop: 3 }}>{emergency.motif}</div>
          <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
            <TriageBadge level={emergency.triageLevel} size="sm" />
            <span style={{ fontSize: 11, color: 'var(--neutral-400)' }}>Arrivée à {fmtTime(emergency.arrivalTime)} · {timeAgo(emergency.arrivalTime)}</span>
          </div>
        </div>

        {/* Médecin + Service */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Médecin assigné" required>
            <select style={inp} value={doctorId} onChange={e => setDoctorId(e.target.value)}>
              <option value="">— Sélectionner —</option>
              {doctors.map(d => (
                <option key={d._id} value={d._id}>Dr. {d.user.firstName} {d.user.lastName}</option>
              ))}
            </select>
          </Field>
          <Field label="Service prenant en charge" required>
            <select style={inp} value={departmentId} onChange={e => setDepartmentId(e.target.value)}>
              <option value="">— Sélectionner —</option>
              {departments.map(d => (
                <option key={d._id} value={d._id}>{d.name}{d.floor ? ` (${d.floor})` : ''}</option>
              ))}
            </select>
          </Field>
        </div>

        {/* Heure */}
        <Field label="Heure de prise en charge" required>
          <input type="datetime-local" style={inp} value={takenAt} onChange={e => setTakenAt(e.target.value)} />
        </Field>

        {/* Constantes vitales */}
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', marginBottom: 8 }}>
            Constantes vitales <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(optionnel)</span>
          </div>
          <VitalsForm value={vitals} onChange={setVitals} />
        </div>

        {/* Observations */}
        <Field label="Observations initiales">
          <textarea style={{ ...inp, height: 56, resize: 'vertical' }} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Premiers éléments cliniques, contexte…" />
        </Field>

        {/* ── Dossier patient ── */}
        <div style={{ borderTop: '1px solid var(--neutral-100)', paddingTop: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--neutral-800)', marginBottom: 10 }}>Dossier patient</div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            {([
              { v: 'existing', label: '🔗 Lier un patient existant' },
              { v: 'create',   label: '➕ Créer un nouveau dossier' },
              { v: 'skip',     label: '⏭ Plus tard' },
            ] as { v: PatientLink; label: string }[]).map(opt => (
              <button key={opt.v} onClick={() => { setPatientLink(opt.v); setSelectedPatient(null); }} style={{
                padding: '6px 12px', borderRadius: 8, cursor: 'pointer', fontSize: 12.5, fontWeight: 600,
                border: `1.5px solid ${patientLink === opt.v ? '#1E40AF' : 'var(--neutral-200)'}`,
                background: patientLink === opt.v ? '#EFF6FF' : 'white',
                color: patientLink === opt.v ? '#1E40AF' : 'var(--neutral-600)',
                transition: 'all .12s',
              }}>{opt.label}</button>
            ))}
          </div>

          {patientLink === 'existing' && (
            <div>
              {selectedPatient ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderRadius: 8, background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
                  <div>
                    <span style={{ fontWeight: 700, fontSize: 13, color: '#1E40AF' }}>{selectedPatient.user.firstName} {selectedPatient.user.lastName}</span>
                    <span style={{ fontSize: 11, color: '#3B82F6', marginLeft: 8, fontFamily: 'monospace' }}>{selectedPatient.patientId}</span>
                  </div>
                  <button onClick={() => setSelectedPatient(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#3B82F6', fontSize: 12 }}>Changer</button>
                </div>
              ) : (
                <div style={{ position: 'relative' }}>
                  <input style={inp} value={patientSearch} onChange={e => setPatientSearch(e.target.value)} placeholder="Rechercher par nom…" autoFocus />
                  {(patientResults.length > 0 || searchLoading) && (
                    <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'white', border: '1px solid var(--neutral-200)', borderRadius: 8, zIndex: 10, boxShadow: '0 4px 12px rgba(0,0,0,0.1)', marginTop: 2, maxHeight: 160, overflowY: 'auto' }}>
                      {searchLoading ? (
                        <div style={{ padding: '10px 14px', fontSize: 13, color: 'var(--neutral-400)' }}>Recherche…</div>
                      ) : patientResults.map(p => (
                        <button key={p._id} onClick={() => { setSelectedPatient(p); setPatientSearch(''); setPatientResults([]); }}
                          style={{ width: '100%', padding: '9px 14px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}
                          onMouseEnter={e => e.currentTarget.style.background = 'var(--neutral-50)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'none'}
                        >
                          <span style={{ fontWeight: 600, color: 'var(--neutral-900)' }}>{p.user.firstName} {p.user.lastName}</span>
                          <span style={{ fontSize: 11, color: 'var(--neutral-400)', fontFamily: 'monospace' }}>{p.patientId}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {patientLink === 'create' && (
            <Field label="Email du patient" required>
              <input style={inp} type="email" value={newPatientEmail} onChange={e => setNewPatientEmail(e.target.value)} placeholder="patient@example.com" autoFocus />
              <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 4 }}>
                Un dossier patient sera créé avec les informations de l'urgence. L'email et le mot de passe temporaire lui seront envoyés.
              </div>
            </Field>
          )}

          {patientLink === 'skip' && (
            <div style={{ fontSize: 12, color: 'var(--neutral-400)', fontStyle: 'italic' }}>
              Le dossier pourra être créé ou lié ultérieurement depuis le module Urgences.
            </div>
          )}
        </div>

        {error && <div style={{ padding: '10px 14px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: 13 }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button onClick={onClose} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>Annuler</button>
          <button onClick={handleSave} disabled={saving} style={{ padding: '10px 24px', borderRadius: 8, background: '#1E40AF', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 14, opacity: saving ? 0.7 : 1 }}>
            {saving ? 'Enregistrement…' : 'Confirmer la prise en charge'}
          </button>
        </div>
      </div>
    </Modal>
  );
};

// ── Modal : Orienter ──────────────────────────────────────────────────────────

const NEEDS_DESTINATION: Orientation[] = ['hospitalisation', 'transfert'];

type AvailRoom = { _id: string; number: string; floor?: string; type: RoomType };

const OrientModal: React.FC<{
  emergency: Emergency; departments: DepartmentItem[];
  onClose: () => void; onSaved: (e: Emergency) => void;
}> = ({ emergency, departments, onClose, onSaved }) => {
  const [orientation,   setOrientation]   = useState<Orientation | ''>('');
  const [diagnosis,     setDiagnosis]     = useState('');
  const [destDeptId,    setDestDeptId]    = useState('');
  const [roomRef,       setRoomRef]       = useState('');
  const [availRooms,    setAvailRooms]    = useState<AvailRoom[]>([]);
  const [loadingRooms,  setLoadingRooms]  = useState(false);
  const [dischargedAt,  setDischargedAt]  = useState(toDatetimeLocal(new Date()));
  const [ordonnance,    setOrdonnance]    = useState('');
  const [notes,         setNotes]         = useState(emergency.notes ?? '');
  const [saving,        setSaving]        = useState(false);
  const [error,         setError]         = useState('');

  // Décès : enregistrement du corps à la morgue
  const [toMorgue,      setToMorgue]      = useState(true);
  const [slot,          setSlot]          = useState('');
  const [circumstance,  setCircumstance]  = useState<DeathCircumstance>('natural');
  const [certNumber,    setCertNumber]    = useState('');

  const needsDest = orientation !== '' && NEEDS_DESTINATION.includes(orientation as Orientation);
  const isHosp    = orientation === 'hospitalisation';
  const isDeath   = orientation === 'deces';
  const duration  = dischargedAt ? formatDuration(emergency.arrivalTime, dischargedAt) : '—';
  const inCareDuration = emergency.takenInChargeAt && dischargedAt
    ? formatDuration(emergency.takenInChargeAt, dischargedAt)
    : null;

  const doctor = emergency.assignedDoctor as any;

  // Charger les chambres disponibles quand service choisi pour une hosp
  useEffect(() => {
    setRoomRef('');
    if (!isHosp || !destDeptId) { setAvailRooms([]); return; }
    setLoadingRooms(true);
    getAvailableRooms(destDeptId)
      .then(r => setAvailRooms(r.rooms as AvailRoom[]))
      .catch(() => {})
      .finally(() => setLoadingRooms(false));
  }, [isHosp, destDeptId]);

  const handleSave = async () => {
    if (!orientation)             { setError('Veuillez choisir une orientation.'); return; }
    if (!diagnosis.trim())        { setError('Le diagnostic retenu est requis.'); return; }
    if (needsDest && !destDeptId) { setError('Le service de destination est requis.'); return; }
    if (!dischargedAt)            { setError("L'heure de sortie est requise."); return; }
    if (isDeath && toMorgue && !slot.trim()) {
      setError("L'emplacement (case) de la morgue est requis pour enregistrer le corps.");
      return;
    }

    // Une hospitalisation exige un dossier patient et un médecin référent.
    // Sans cela, l'admission était silencieusement ignorée : le patient sortait
    // des urgences sans jamais être hospitalisé.
    if (isHosp && !emergency.linkedPatient) {
      setError("Hospitalisation impossible : aucun dossier patient n'est lié à cette urgence. Créez ou liez le dossier, puis recommencez.");
      return;
    }
    if (isHosp && !doctor?._id) {
      setError("Hospitalisation impossible : aucun médecin n'est assigné à cette urgence. Assignez un médecin, puis recommencez.");
      return;
    }

    setSaving(true); setError('');
    try {
      // L'admission est créée AVANT la clôture de l'urgence : si elle échoue
      // (lit occupé, patient déjà hospitalisé…), l'urgence reste ouverte
      // plutôt que de laisser un patient sorti mais non hospitalisé.
      if (isHosp) {
        const selectedRoom = availRooms.find(r => r._id === roomRef);
        await createAdmission({
          patient:         emergency.linkedPatient!._id,
          doctor:          doctor._id,
          department:      destDeptId,
          room:            selectedRoom?.number,
          roomRef:         roomRef || undefined,
          motif:           emergency.motif,
          admissionSource: 'urgences' as const,
          vitals:          emergency.vitals as any,
          notes:           notes.trim() || undefined,
          admissionDate:   dischargedAt,
        } as any);
      }

      // Même principe que l'hospitalisation : le corps est enregistré AVANT la
      // clôture. Si la case est occupée, l'urgence reste ouverte plutôt que de
      // laisser un décès prononcé sans corps pris en charge.
      if (isDeath && toMorgue) {
        const parts = emergency.patientName.trim().split(/\s+/);
        await admitBody({
          firstName: emergency.linkedPatient?.user.firstName ?? parts[0],
          lastName:  emergency.linkedPatient?.user.lastName  ?? (parts.slice(1).join(' ') || parts[0]),
          gender:    emergency.patientGender ?? 'unknown',
          dateOfDeath: dischargedAt,
          circumstance,
          causeOfDeath: diagnosis.trim() || undefined,
          slot: slot.trim(),
          patientId:   emergency.linkedPatient?._id,
          emergencyId: emergency._id,
          deathCertificateNumber: certNumber.trim() || undefined,
          notes: notes.trim() || undefined,
        });
      }

      const { emergency: updated } = await updateEmergency(emergency._id, {
        status:                'discharged',
        orientation:           orientation as Orientation,
        diagnosisRetenu:       diagnosis.trim(),
        departmentDestination: destDeptId || undefined,
        dischargedAt,
        ordonnanceSortie:      ordonnance.trim() || undefined,
        notes:                 notes.trim() || undefined,
      });

      onSaved(updated);
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Erreur.');
    } finally { setSaving(false); }
  };

  return (
    <Modal title="Orienter le patient" onClose={onClose} width={580}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* Résumé patient */}
        <div style={{ padding: '12px 16px', borderRadius: 10, background: 'var(--neutral-50)', border: '1px solid var(--neutral-100)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--neutral-900)' }}>
                {emergency.patientName}
                {emergency.patientAge && <span style={{ fontWeight: 400, color: 'var(--neutral-500)', marginLeft: 8, fontSize: 13 }}>{emergency.patientAge} ans</span>}
              </div>
              <div style={{ fontSize: 13, color: 'var(--neutral-600)', marginTop: 2 }}>{emergency.motif}</div>
              <div style={{ marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <TriageBadge level={emergency.triageLevel} size="sm" />
                {doctor && <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>Dr. {doctor.user?.firstName} {doctor.user?.lastName}</span>}
                {emergency.department && <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{emergency.department.name}</span>}
              </div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 12 }}>
              <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>Durée totale</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--neutral-900)' }}>{duration}</div>
              {inCareDuration && <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>dont {inCareDuration} en soins</div>}
            </div>
          </div>
        </div>

        {/* Orientation */}
        <Field label="Orientation" required>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {ORIENTATIONS.map(o => (
              <button key={o.value} onClick={() => { setOrientation(o.value); if (!NEEDS_DESTINATION.includes(o.value)) setDestDeptId(''); }} style={{
                padding: '10px 12px', borderRadius: 10, cursor: 'pointer', textAlign: 'left',
                border: `2px solid ${orientation === o.value ? '#1E40AF' : 'var(--neutral-200)'}`,
                background: orientation === o.value ? '#EFF6FF' : 'white',
                transition: 'all .15s', display: 'flex', alignItems: 'center', gap: 10,
              }}>
                <span style={{ fontSize: 20 }}>{o.icon}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: orientation === o.value ? '#1E40AF' : 'var(--neutral-800)' }}>{o.label}</span>
              </button>
            ))}
          </div>
        </Field>

        {/* Diagnostic + Destination */}
        <div style={{ display: 'grid', gridTemplateColumns: needsDest ? '1fr 1fr' : '1fr', gap: 12 }}>
          <Field label="Diagnostic principal retenu" required>
            <input style={inp} value={diagnosis} onChange={e => setDiagnosis(e.target.value)} placeholder="Ex : Infarctus du myocarde, appendicite aiguë…" autoFocus />
          </Field>
          {needsDest && (
            <Field label="Service de destination" required>
              <select style={inp} value={destDeptId} onChange={e => setDestDeptId(e.target.value)}>
                <option value="">— Sélectionner —</option>
                {departments.map(d => (
                  <option key={d._id} value={d._id}>{d.name}{d.floor ? ` (${d.floor})` : ''}</option>
                ))}
              </select>
            </Field>
          )}
        </div>

        {/* Sélection de chambre (uniquement si orientation = hospitalisation + service choisi) */}
        {isHosp && destDeptId && (
          <Field label="Chambre d'hospitalisation">
            {loadingRooms ? (
              <div style={{ fontSize: 13, color: 'var(--neutral-400)', padding: '8px 0' }}>Chargement des chambres…</div>
            ) : availRooms.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--neutral-500)', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'var(--neutral-50)' }}>
                Aucune chambre disponible dans ce service — à attribuer depuis le module Hospitalisation.
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button onClick={() => setRoomRef('')} style={{
                  padding: '8px 12px', borderRadius: 8, cursor: 'pointer', fontSize: 12, fontWeight: 600,
                  border: `2px solid ${roomRef === '' ? '#6B7280' : 'var(--neutral-200)'}`,
                  background: roomRef === '' ? '#F9FAFB' : 'white',
                  color: roomRef === '' ? '#374151' : 'var(--neutral-400)',
                }}>Sans chambre</button>
                {availRooms.map(r => {
                  const tc = ROOM_TYPE_CFG[r.type];
                  const active = roomRef === r._id;
                  return (
                    <button key={r._id} onClick={() => setRoomRef(r._id)} style={{
                      padding: '8px 14px', borderRadius: 8, cursor: 'pointer', textAlign: 'center', minWidth: 72,
                      border: `2px solid ${active ? tc.color : 'var(--neutral-200)'}`,
                      background: active ? tc.bg : 'white', transition: 'all .12s',
                    }}>
                      <div style={{ fontSize: 15, fontWeight: 800, color: active ? tc.color : 'var(--neutral-800)' }}>{r.number}</div>
                      <div style={{ fontSize: 10, fontWeight: 600, color: active ? tc.color : 'var(--neutral-400)', marginTop: 1 }}>{tc.label}</div>
                      {r.floor && <div style={{ fontSize: 10, color: 'var(--neutral-400)' }}>{r.floor}</div>}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
        )}

        {/* Décès : prise en charge du corps par la morgue */}
        {isDeath && (
          <div style={{ padding: '14px 16px', borderRadius: 10, background: '#F9FAFB', border: '1px solid var(--neutral-200)', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input type="checkbox" checked={toMorgue} onChange={e => setToMorgue(e.target.checked)} style={{ width: 16, height: 16, cursor: 'pointer' }} />
              <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--neutral-800)' }}>Enregistrer le corps à la morgue</span>
            </label>

            {toMorgue ? (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <Field label="Emplacement / Case" required>
                    <input style={inp} value={slot} onChange={e => setSlot(e.target.value)} placeholder="Ex : A-01, B-03" />
                  </Field>
                  <Field label="Circonstances du décès">
                    <select style={inp} value={circumstance} onChange={e => setCircumstance(e.target.value as DeathCircumstance)}>
                      {CIRCUMSTANCES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </select>
                  </Field>
                </div>
                <Field label="N° certificat de décès">
                  <input style={inp} value={certNumber} onChange={e => setCertNumber(e.target.value)} placeholder="DC-2026-XXXX" />
                </Field>
                <div style={{ fontSize: 12.5, color: 'var(--neutral-600)', lineHeight: 1.5 }}>
                  Le diagnostic retenu servira de cause du décès. Le corps recevra un numéro
                  d'enregistrement visible dans le module Morgue.
                </div>
              </>
            ) : (
              <div style={{ fontSize: 13, color: '#92400E', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 8, padding: '10px 14px', lineHeight: 1.5 }}>
                Le décès sera déclaré sans enregistrement du corps. Il apparaîtra dans le module
                Morgue sous « Décès à enregistrer » jusqu'à sa prise en charge.
              </div>
            )}

            {emergency.linkedPatient ? (
              <div style={{ fontSize: 13, color: '#1E40AF', background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 8, padding: '10px 14px', lineHeight: 1.5 }}>
                Le dossier de <strong>{emergency.linkedPatient.user.firstName} {emergency.linkedPatient.user.lastName}</strong> sera
                marqué décédé : ses rendez-vous à venir seront annulés et les rappels automatiques coupés.
              </div>
            ) : (
              <div style={{ fontSize: 12.5, color: 'var(--neutral-500)', lineHeight: 1.5 }}>
                Aucun dossier patient lié : seul l'enregistrement à la morgue sera créé.
              </div>
            )}
          </div>
        )}

        {/* Alerte si hosp sans dossier patient lie /}
        {isHosp && !emergency.linkedPatient && (
          <div style={{ padding: '10px 14px', borderRadius: 8, background: '#FFFBEB', border: '1px solid #FDE68A', fontSize: 13, color: '#92400E', lineHeight: 1.5 }}>
            <strong>Aucun dossier patient lié.</strong> L'hospitalisation devra être créée manuellement depuis le module Hospitalisation après avoir lié ce patient à un dossier.
          </div>
        )}

        {/* Info confirmation admission automatique */}
        {isHosp && emergency.linkedPatient && doctor?._id && (
          <div style={{ padding: '10px 14px', borderRadius: 8, background: '#EFF6FF', border: '1px solid #BFDBFE', fontSize: 13, color: '#1E40AF', lineHeight: 1.5 }}>
            ✓ Une admission sera automatiquement créée pour <strong>{emergency.linkedPatient.user.firstName} {emergency.linkedPatient.user.lastName}</strong> dans le module Hospitalisation.
          </div>
        )}

        {/* Heure de sortie */}
        <Field label="Heure de sortie effective" required>
          <input type="datetime-local" style={inp} value={dischargedAt} onChange={e => setDischargedAt(e.target.value)} />
        </Field>

        {/* Ordonnance */}
        <Field label="Ordonnance / Traitement de sortie">
          <textarea style={{ ...inp, height: 60, resize: 'vertical' }} value={ordonnance} onChange={e => setOrdonnance(e.target.value)} placeholder="Médicaments, posologie, durée…" />
        </Field>

        {/* Compte-rendu */}
        <Field label="Compte-rendu de sortie">
          <textarea style={{ ...inp, height: 60, resize: 'vertical' }} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Évolution, observations finales…" />
        </Field>

        {error && <div style={{ padding: '10px 14px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: 13 }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button onClick={onClose} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>Annuler</button>
          <button onClick={handleSave} disabled={saving} style={{ padding: '10px 24px', borderRadius: 8, background: '#059669', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 14, opacity: saving ? 0.7 : 1 }}>
            {saving ? 'Enregistrement…' : "Valider l'orientation"}
          </button>
        </div>
      </div>
    </Modal>
  );
};

// ── Carte patient ─────────────────────────────────────────────────────────────

const EmergencyCard: React.FC<{
  item: Emergency;
  isAdmin: boolean;
  onTakeCharge: () => void;
  onOrient: () => void;
  onDelete: () => void;
  onViewDossier: (patientId: string) => void;
}> = ({ item, isAdmin, onTakeCharge, onOrient, onDelete, onViewDossier }) => {
  const { fmtTime } = useDateFormatter();
  const t = TRIAGE[item.triageLevel];
  const doctor = item.assignedDoctor as any;

  return (
    <div style={{
      background: 'white', borderRadius: 12, border: `1px solid ${t.border}`,
      borderLeft: `4px solid ${t.color}`, padding: 16,
      boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--neutral-900)', marginBottom: 2 }}>
            {item.patientName}
            {item.patientAge && <span style={{ fontWeight: 400, color: 'var(--neutral-500)', marginLeft: 6, fontSize: 13 }}>{item.patientAge} ans{item.patientGender ? ` · ${item.patientGender}` : ''}</span>}
          </div>
          <TriageBadge level={item.triageLevel} size="sm" />
        </div>
        {isAdmin && (
          <button onClick={onDelete} title="Supprimer" style={{
            background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-300)', fontSize: 13, padding: '2px 4px', lineHeight: 1,
          }}
            onMouseEnter={e => e.currentTarget.style.color = '#DC2626'}
            onMouseLeave={e => e.currentTarget.style.color = 'var(--neutral-300)'}
          >✕</button>
        )}
      </div>

      {/* Motif */}
      <div style={{ fontSize: 13, color: 'var(--neutral-700)', marginBottom: 8, lineHeight: 1.4 }}>{item.motif}</div>

      {/* Vitales si présentes */}
      {item.vitals && Object.values(item.vitals).some(Boolean) && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          {item.vitals.bloodPressure    && <span style={{ fontSize: 11, background: 'var(--neutral-50)', border: '1px solid var(--neutral-200)', borderRadius: 6, padding: '2px 7px', color: 'var(--neutral-600)' }}>TA {item.vitals.bloodPressure}</span>}
          {item.vitals.heartRate        && <span style={{ fontSize: 11, background: 'var(--neutral-50)', border: '1px solid var(--neutral-200)', borderRadius: 6, padding: '2px 7px', color: 'var(--neutral-600)' }}>♥ {item.vitals.heartRate} bpm</span>}
          {item.vitals.temperature      && <span style={{ fontSize: 11, background: 'var(--neutral-50)', border: '1px solid var(--neutral-200)', borderRadius: 6, padding: '2px 7px', color: 'var(--neutral-600)' }}>🌡 {item.vitals.temperature}°C</span>}
          {item.vitals.oxygenSaturation && <span style={{ fontSize: 11, background: 'var(--neutral-50)', border: '1px solid var(--neutral-200)', borderRadius: 6, padding: '2px 7px', color: 'var(--neutral-600)' }}>SpO₂ {item.vitals.oxygenSaturation}%</span>}
        </div>
      )}

      {/* Médecin assigné */}
      {doctor && (
        <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginBottom: 4 }}>
          👨‍⚕️ Dr. {doctor.user?.firstName} {doctor.user?.lastName}
        </div>
      )}

      {/* Dossier patient lié */}
      {item.linkedPatient && (
        <button onClick={e => { e.stopPropagation(); onViewDossier(item.linkedPatient!._id); }} style={{
          display: 'inline-flex', alignItems: 'center', gap: 5, marginBottom: 8,
          padding: '3px 10px', borderRadius: 20, cursor: 'pointer',
          background: '#F0FDF4', border: '1px solid #BBF7D0', color: '#15803D',
          fontSize: 11, fontWeight: 700,
        }}>
          📋 {item.linkedPatient.user.firstName} {item.linkedPatient.user.lastName}
          <span style={{ fontSize: 10, fontFamily: 'monospace', opacity: 0.8 }}>{item.linkedPatient.patientId}</span>
          → Voir dossier
        </button>
      )}

      {/* Orientation */}
      {item.orientation && <div style={{ marginBottom: 8 }}><OrientBadge o={item.orientation} /></div>}

      {/* Notes */}
      {item.notes && (
        <div style={{ fontSize: 12, color: 'var(--neutral-500)', fontStyle: 'italic', marginBottom: 8, lineHeight: 1.4 }}>
          {item.notes}
        </div>
      )}

      {/* Footer */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '1px solid var(--neutral-100)', marginTop: 4 }}>
        <span style={{ fontSize: 11, color: 'var(--neutral-400)' }}>
          {fmtTime(item.arrivalTime)} · {timeAgo(item.arrivalTime)}
        </span>
        {item.status === 'waiting'     && <button onClick={onTakeCharge} style={{ fontSize: 12, fontWeight: 700, color: '#1E40AF', background: '#EFF6FF', border: '1px solid #BFDBFE', padding: '5px 12px', borderRadius: 6, cursor: 'pointer' }}>Prendre en charge →</button>}
        {item.status === 'in-progress' && <button onClick={onOrient}     style={{ fontSize: 12, fontWeight: 700, color: '#059669', background: '#F0FDF4', border: '1px solid #BBF7D0', padding: '5px 12px', borderRadius: 6, cursor: 'pointer' }}>Orienter →</button>}
        {item.status === 'discharged'  && item.dischargedAt && (
          <span style={{ fontSize: 11, color: 'var(--neutral-400)' }}>Sorti à {fmtTime(item.dischargedAt)}</span>
        )}
      </div>
    </div>
  );
};

// ── Page principale ───────────────────────────────────────────────────────────

const COLUMNS = [
  { status: 'waiting',     label: 'En attente',    color: '#DC2626', bg: '#FEF2F2' },
  { status: 'in-progress', label: 'En cours',      color: '#1E40AF', bg: '#EFF6FF' },
  { status: 'discharged',  label: 'Orientés',      color: '#059669', bg: '#F0FDF4' },
] as const;

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

const ALL_LEVELS = new Set<TriageLevel>([1, 2, 3, 4, 5]);

const Urgences: React.FC = () => {
  const { isAdmin } = usePermissions();
  const navigate    = useNavigate();
  const { fmtDate } = useDateFormatter();
  const [items,       setItems]       = useState<Emergency[]>([]);
  const [doctors,     setDoctors]     = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [toast,       setToast]       = useState('');

  // ── Filtres ──────────────────────────────────────────────────────────────────
  const [search,        setSearch]        = useState('');
  const [filterDate,    setFilterDate]    = useState(todayStr());
  const [filterLevels,  setFilterLevels]  = useState<Set<TriageLevel>>(new Set(ALL_LEVELS));
  const [filterDoctor,  setFilterDoctor]  = useState('');
  const [hideOriente,   setHideOriente]   = useState(false);

  // ── Modals ───────────────────────────────────────────────────────────────────
  const [showNew, setShowNew]         = useState(false);
  const [takeCharge, setTakeCharge]   = useState<Emergency | null>(null);
  const [orientModal, setOrientModal] = useState<Emergency | null>(null);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  const load = useCallback(async (date: string) => {
    setLoading(true);
    try {
      const [{ emergencies }, docRes, deptRes] = await Promise.all([
        getEmergencies({ dateFrom: date, dateTo: date }),
        adminGetAllDoctors({ limit: 100 }),
        getDepartments(),
      ]);
      setItems(emergencies);
      setDoctors(docRes.doctors ?? []);
      setDepartments(deptRes.departments ?? []);
    } catch { } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(filterDate); }, [load, filterDate]);

  // Rafraîchissement auto toutes les 30 s (uniquement si on regarde aujourd'hui)
  useEffect(() => {
    if (filterDate !== todayStr()) return;
    const id = setInterval(() => load(filterDate), 30_000);
    return () => clearInterval(id);
  }, [load, filterDate]);

  const handleDelete = async (id: string) => {
    if (!await confirmDelete('Supprimer cette entrée ?')) return;
    await deleteEmergency(id);
    setItems(prev => prev.filter(e => e._id !== id));
    showToast('Entrée supprimée.');
  };

  const upsert = (updated: Emergency) =>
    setItems(prev => prev.map(e => e._id === updated._id ? updated : e));

  const toggleLevel = (n: TriageLevel) =>
    setFilterLevels(prev => {
      const next = new Set(prev);
      next.has(n) ? next.delete(n) : next.add(n);
      return next;
    });

  // Application des filtres client-side
  const filtered = items.filter(e => {
    if (!filterLevels.has(e.triageLevel)) return false;
    if (filterDoctor) {
      const docId = (e.assignedDoctor as any)?._id ?? e.assignedDoctor;
      if (docId !== filterDoctor) return false;
    }
    if (search) {
      const q = search.toLowerCase();
      if (!e.patientName.toLowerCase().includes(q) && !e.motif.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const visibleColumns = hideOriente
    ? COLUMNS.filter(c => c.status !== 'discharged')
    : COLUMNS;

  const byStatus = (status: string) => filtered.filter(e => e.status === status);

  // Stats (toujours sur items non filtrés)
  const total      = items.length;
  const waiting    = items.filter(e => e.status === 'waiting').length;
  const inProgress = items.filter(e => e.status === 'in-progress').length;
  const discharged = items.filter(e => e.status === 'discharged').length;

  const criticalWaiting = items.filter(e => e.status === 'waiting' && e.triageLevel <= 2).length;

  const isToday = filterDate === todayStr();
  const dateLabel = isToday
    ? fmtDate(new Date())
    : fmtDate(new Date(filterDate + 'T12:00:00'));

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--neutral-50)' }}>

      {/* Header */}
      <div style={{ padding: '20px 28px 0', background: 'white', borderBottom: '1px solid var(--neutral-100)', flexShrink: 0 }}>

        {/* Titre + bouton */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--neutral-900)' }}>
                Urgences
              </h1>
              {criticalWaiting > 0 && isToday && (
                <span style={{ padding: '3px 10px', borderRadius: 20, background: '#FEF2F2', border: '1px solid #FECACA', fontSize: 12, fontWeight: 700, color: '#DC2626' }}>
                  ⚠ {criticalWaiting} critique{criticalWaiting > 1 ? 's' : ''} en attente
                </span>
              )}
            </div>
            <p style={{ margin: '3px 0 0', fontSize: 13.5, color: 'var(--neutral-500)' }}>
              {isToday ? 'Aujourd\'hui · ' : ''}{dateLabel}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {/* Toggle masquer orientés */}
            <button
              onClick={() => setHideOriente(v => !v)}
              title={hideOriente ? 'Afficher les orientés' : 'Masquer les orientés'}
              style={{
                padding: '9px 14px', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                border: `1px solid ${hideOriente ? '#1E40AF' : 'var(--neutral-200)'}`,
                background: hideOriente ? '#EFF6FF' : 'white',
                color: hideOriente ? '#1E40AF' : 'var(--neutral-500)',
                transition: 'all .15s',
              }}
            >
              {hideOriente ? '⊕ Afficher orientés' : '⊖ Masquer orientés'}
            </button>
            <button onClick={() => setShowNew(true)} style={{
              display: 'flex', alignItems: 'center', gap: 7, padding: '10px 20px',
              borderRadius: 10, background: '#DC2626', color: 'white', border: 'none',
              cursor: 'pointer', fontWeight: 700, fontSize: 14,
            }}>
              + Nouveau patient
            </button>
          </div>
        </div>

        {/* Stats */}
        <div style={{ display: 'flex', gap: 28, marginBottom: 14, alignItems: 'center' }}>
          {[
            { label: 'Total',      value: total,      color: 'var(--neutral-700)' },
            { label: 'En attente', value: waiting,    color: '#DC2626'            },
            { label: 'En cours',   value: inProgress, color: '#1E40AF'            },
            { label: 'Orientés',   value: discharged, color: '#059669'            },
          ].map(s => (
            <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 22, fontWeight: 800, color: s.color }}>{s.value}</span>
              <span style={{ fontSize: 12.5, color: 'var(--neutral-500)', lineHeight: 1.2 }}>{s.label}</span>
            </div>
          ))}
        </div>

        {/* Barre de filtres */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', paddingBottom: 14 }}>

          {/* Date */}
          <input
            type="date"
            value={filterDate}
            onChange={e => setFilterDate(e.target.value)}
            style={{ ...inp, width: 160, cursor: 'pointer' }}
          />

          {/* Niveaux de triage — toggles */}
          <div style={{ display: 'flex', gap: 5 }}>
            {([1, 2, 3, 4, 5] as TriageLevel[]).map(n => {
              const t = TRIAGE[n];
              const active = filterLevels.has(n);
              return (
                <button key={n} onClick={() => toggleLevel(n)} style={{
                  padding: '5px 10px', borderRadius: 20, cursor: 'pointer', fontSize: 12, fontWeight: 700,
                  border: `1.5px solid ${active ? t.color : 'var(--neutral-200)'}`,
                  background: active ? t.bg : 'white',
                  color: active ? t.color : 'var(--neutral-400)',
                  transition: 'all .12s',
                  display: 'flex', alignItems: 'center', gap: 5,
                }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: active ? t.color : 'var(--neutral-300)', flexShrink: 0 }} />
                  N{n}
                </button>
              );
            })}
          </div>

          {/* Médecin */}
          <select
            value={filterDoctor}
            onChange={e => setFilterDoctor(e.target.value)}
            style={{ ...inp, width: 220 }}
          >
            <option value="">Tous les médecins</option>
            {doctors.map(d => (
              <option key={d._id} value={d._id}>Dr. {d.user.firstName} {d.user.lastName}</option>
            ))}
          </select>

          {/* Recherche */}
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Rechercher un patient…"
            style={{ ...inp, width: 210 }}
          />

          {/* Reset filtres */}
          {(filterDate !== todayStr() || filterLevels.size < 5 || filterDoctor || search) && (
            <button onClick={() => { setFilterDate(todayStr()); setFilterLevels(new Set(ALL_LEVELS)); setFilterDoctor(''); setSearch(''); }}
              style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 12.5, color: 'var(--neutral-500)', whiteSpace: 'nowrap' }}>
              Réinitialiser
            </button>
          )}
        </div>
      </div>

      {/* Kanban */}
      {loading ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--neutral-400)' }}>Chargement…</div>
      ) : (
        <div style={{
          flex: 1, display: 'grid',
          gridTemplateColumns: visibleColumns.length === 2 ? '1fr 1fr' : '1fr 1fr 1fr',
          gap: 1, overflow: 'hidden', background: 'var(--neutral-200)',
        }}>
          {visibleColumns.map(col => {
            const colItems = byStatus(col.status);
            return (
              <div key={col.status} style={{ background: 'var(--neutral-50)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                {/* Column header */}
                <div style={{ padding: '14px 16px 10px', background: 'white', borderBottom: '1px solid var(--neutral-100)', flexShrink: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: col.color, flexShrink: 0 }} />
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--neutral-800)' }}>{col.label}</span>
                    <span style={{
                      marginLeft: 'auto', minWidth: 22, height: 22, borderRadius: 11,
                      background: colItems.length > 0 ? col.bg : 'var(--neutral-100)',
                      border: `1px solid ${colItems.length > 0 ? col.color + '40' : 'var(--neutral-200)'}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 12, fontWeight: 700, color: colItems.length > 0 ? col.color : 'var(--neutral-400)',
                      padding: '0 6px',
                    }}>{colItems.length}</span>
                  </div>
                </div>

                {/* Cards */}
                <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {colItems.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--neutral-400)', fontSize: 13 }}>
                      {col.status === 'waiting' ? 'Aucun patient en attente' : col.status === 'in-progress' ? 'Aucune prise en charge en cours' : 'Aucune sortie ce jour'}
                    </div>
                  ) : (
                    colItems.map(item => (
                      <EmergencyCard
                        key={item._id}
                        item={item}
                        isAdmin={isAdmin}
                        onTakeCharge={() => setTakeCharge(item)}
                        onOrient={() => setOrientModal(item)}
                        onDelete={() => handleDelete(item._id)}
                        onViewDossier={id => navigate('/patients', { state: { openPatientId: id } })}
                      />
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modals */}
      {showNew && (
        <NewPatientModal
          onClose={() => setShowNew(false)}
          onSaved={e => { setItems(prev => [e, ...prev]); setShowNew(false); showToast('Patient admis aux urgences.'); }}
        />
      )}
      {takeCharge && (
        <TakeChargeModal
          emergency={takeCharge} doctors={doctors} departments={departments}
          onClose={() => setTakeCharge(null)}
          onSaved={e => { upsert(e); setTakeCharge(null); showToast('Prise en charge enregistrée.'); }}
        />
      )}
      {orientModal && (
        <OrientModal
          emergency={orientModal} departments={departments}
          onClose={() => setOrientModal(null)}
          onSaved={e => { upsert(e); setOrientModal(null); showToast('Patient orienté.'); }}
        />
      )}

      {/* Toast */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 2000,
          padding: '12px 20px', borderRadius: 10, background: '#0F172A', color: 'white',
          fontSize: 14, fontWeight: 600, boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
        }}>{toast}</div>
      )}
    </div>
  );
};

export default Urgences;
