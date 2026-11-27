import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getAdmissions, getAdmissionStats, createAdmission, updateAdmission,
  dischargeAdmission, deleteAdmission,
  Admission, AdmissionVitals, AdmissionStatus, AdmissionSource,
  CreateAdmissionPayload, DischargePayload,
} from '../services/hospitalisation';
import {
  getRooms, getAvailableRooms, createRoom, updateRoom, deleteRoom,
  Room, RoomStats, RoomType, RoomStatus,
} from '../services/rooms';
import { adminGetAllDoctors } from '../services/staff';
import { adminGetAllPatients } from '../services/patients';
import { usePermissions } from '../hooks/usePermissions';
import { confirmDelete } from '../lib/confirm';
import { useDateFormatter } from '../context/SettingsContext';

// ── Constantes ────────────────────────────────────────────────────────────────

const STATUS_CFG: Record<AdmissionStatus, { label: string; color: string; bg: string; border: string; dot: string }> = {
  'admitted':   { label: 'Admis',    color: '#1E40AF', bg: '#EFF6FF', border: '#BFDBFE', dot: '#3B82F6' },
  'in-care':    { label: 'En soins', color: '#059669', bg: '#F0FDF4', border: '#BBF7D0', dot: '#10B981' },
  'discharged': { label: 'Sorti',    color: '#6B7280', bg: '#F9FAFB', border: '#E5E7EB', dot: '#9CA3AF' },
};

const SOURCE_CFG: Record<AdmissionSource, { label: string; color: string }> = {
  urgences:     { label: 'Urgences',     color: '#DC2626' },
  consultation: { label: 'Consultation', color: '#0D9488' },
  direct:       { label: 'Direct',       color: '#7C3AED' },
};

const ROOM_TYPE_CFG: Record<RoomType, { label: string; color: string; bg: string }> = {
  standard:    { label: 'Standard',    color: '#1E40AF', bg: '#EFF6FF' },
  private:     { label: 'Privée',      color: '#7C3AED', bg: '#F5F3FF' },
  icu:         { label: 'USI',         color: '#DC2626', bg: '#FEF2F2' },
  maternity:   { label: 'Maternité',   color: '#DB2777', bg: '#FDF2F8' },
  observation: { label: 'Observation', color: '#D97706', bg: '#FFFBEB' },
};

const ROOM_STATUS_CFG: Record<RoomStatus, { label: string; color: string; bg: string; border: string }> = {
  available:   { label: 'Disponible',  color: '#059669', bg: '#F0FDF4', border: '#BBF7D0' },
  partial:     { label: 'Partielle',   color: '#D97706', bg: '#FFFBEB', border: '#FDE68A' },
  full:        { label: 'Complète',    color: '#DC2626', bg: '#FEF2F2', border: '#FECACA' },
  maintenance: { label: 'Maintenance', color: '#6B7280', bg: '#F9FAFB', border: '#E5E7EB' },
  reserved:    { label: 'Réservée',    color: '#7C3AED', bg: '#F5F3FF', border: '#DDD6FE' },
};

const BED_STATUS_COLOR: Record<string, string> = {
  available: '#10B981',
  occupied:  '#EF4444',
  reserved:  '#8B5CF6',
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function stayDuration(from: string, to?: string): string {
  const ms = (to ? new Date(to) : new Date()).getTime() - new Date(from).getTime();
  const d  = Math.floor(ms / 86_400_000);
  const h  = Math.floor((ms % 86_400_000) / 3_600_000);
  if (d === 0) return `${h}h`;
  if (h === 0) return `${d}j`;
  return `${d}j ${h}h`;
}
function toDatetimeLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const inp: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 8, border: '1px solid var(--neutral-200)',
  fontSize: 14, color: 'var(--neutral-900)', outline: 'none',
  width: '100%', boxSizing: 'border-box', background: 'white',
};

// ── Sous-composants partagés ──────────────────────────────────────────────────

const StatusBadge: React.FC<{ status: AdmissionStatus }> = ({ status }) => {
  const s = STATUS_CFG[status];
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 10px', borderRadius: 20, background: s.bg, border: `1px solid ${s.border}`, fontSize: 11.5, fontWeight: 700, color: s.color }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: s.dot, flexShrink: 0 }} />
      {s.label}
    </span>
  );
};

const SourceBadge: React.FC<{ source: AdmissionSource }> = ({ source }) => {
  const s = SOURCE_CFG[source];
  return <span style={{ fontSize: 11, fontWeight: 600, color: s.color, background: s.color + '18', padding: '2px 8px', borderRadius: 20 }}>{s.label}</span>;
};

const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; width?: number }> =
  ({ title, onClose, children, width = 560 }) => (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
      onClick={e => e.target === e.currentTarget && onClose()}>
      <div style={{ background: 'white', borderRadius: 16, width: '100%', maxWidth: width, maxHeight: '92vh', overflow: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--neutral-900)' }}>{title}</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 20, color: 'var(--neutral-400)' }}>✕</button>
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

const VitalsForm: React.FC<{ value: AdmissionVitals; onChange: (v: AdmissionVitals) => void }> = ({ value, onChange }) => {
  const set = (k: keyof AdmissionVitals, v: string) =>
    onChange({ ...value, [k]: v === '' ? undefined : (k === 'bloodPressure' ? v : Number(v)) });
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
      {[
        { k: 'bloodPressure',    l: 'Tension',     u: 'mmHg', type: 'text'   },
        { k: 'heartRate',        l: 'Pouls',       u: 'bpm',  type: 'number' },
        { k: 'temperature',      l: 'Température', u: '°C',   type: 'number' },
        { k: 'oxygenSaturation', l: 'SpO₂',        u: '%',    type: 'number' },
        { k: 'weight',           l: 'Poids',       u: 'kg',   type: 'number' },
      ].map(({ k, l, u, type }) => (
        <div key={k} style={{ position: 'relative' }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)', display: 'block', marginBottom: 4 }}>{l}</label>
          <div style={{ position: 'relative' }}>
            <input style={{ ...inp, paddingRight: 44 }} type={type} value={(value as any)[k] ?? ''} placeholder="—"
              onChange={e => set(k as keyof AdmissionVitals, e.target.value)} />
            <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, color: 'var(--neutral-400)', fontWeight: 600 }}>{u}</span>
          </div>
        </div>
      ))}
    </div>
  );
};

// ── Modal : Nouvelle admission ────────────────────────────────────────────────

interface PatientResult { _id: string; patientId: string; user: { firstName: string; lastName: string } }
interface DoctorOption  { _id: string; specialty: string; user: { firstName: string; lastName: string } }
interface DeptOption    { _id: string; name: string; floor?: string }

function deptPrefix(name: string): string {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().substring(0, 3);
}
function floorDigit(floor: string): string {
  const m = floor.match(/\d/); return m ? m[0] : '1';
}

const NewAdmissionModal: React.FC<{
  doctors: DoctorOption[]; departments: DeptOption[];
  onClose: () => void; onSaved: (a: Admission) => void;
}> = ({ doctors, departments, onClose, onSaved }) => {
  const [search,        setSearch]        = useState('');
  const [results,       setResults]       = useState<PatientResult[]>([]);
  const [selected,      setSelected]      = useState<PatientResult | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [doctorId,      setDoctorId]      = useState('');
  const [deptId,        setDeptId]        = useState('');
  const [roomRef,       setRoomRef]       = useState('');
  const [selectedBed,   setSelectedBed]   = useState('');
  const [availRooms,    setAvailRooms]    = useState<Room[]>([]);
  const [motif,         setMotif]         = useState('');
  const [source,        setSource]        = useState<AdmissionSource>('direct');
  const [vitals,        setVitals]        = useState<AdmissionVitals>({});
  const [notes,         setNotes]         = useState('');
  const [admDate,       setAdmDate]       = useState(toDatetimeLocal(new Date()));
  const [saving,        setSaving]        = useState(false);
  const [error,         setError]         = useState('');

  useEffect(() => {
    if (search.trim().length < 2) { setResults([]); return; }
    const t = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const r = await adminGetAllPatients({ search, limit: 6 });
        setResults((r.patients ?? []).map((p: any) => ({ _id: p._id, patientId: p.patientId, user: { firstName: p.user.firstName, lastName: p.user.lastName } })));
      } catch { } finally { setSearchLoading(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setRoomRef(''); setSelectedBed('');
    if (!deptId) { setAvailRooms([]); return; }
    getAvailableRooms(deptId).then(r => setAvailRooms(r.rooms)).catch(() => {});
  }, [deptId]);

  useEffect(() => { setSelectedBed(''); }, [roomRef]);

  const handleSave = async () => {
    if (!selected)     { setError('Sélectionnez un patient.'); return; }
    if (!doctorId)     { setError('Le médecin référent est requis.'); return; }
    if (!deptId)       { setError('Le service est requis.'); return; }
    if (!motif.trim()) { setError('Le motif d\'hospitalisation est requis.'); return; }
    setSaving(true); setError('');
    try {
      const payload: CreateAdmissionPayload = {
        patient: selected._id, doctor: doctorId, department: deptId,
        roomRef:         roomRef || undefined,
        bedNumber:       selectedBed || undefined,
        motif:           motif.trim(),
        admissionSource: source,
        vitals:          Object.values(vitals).some(v => v !== undefined && v !== '') ? vitals : undefined,
        notes:           notes.trim() || undefined,
        admissionDate:   admDate || undefined,
      };
      const { admission } = await createAdmission(payload);
      onSaved(admission);
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Erreur lors de l\'admission.');
    } finally { setSaving(false); }
  };

  return (
    <Modal title="Nouvelle hospitalisation" onClose={onClose} width={620}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* Patient */}
        <Field label="Patient" required>
          {selected ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderRadius: 8, background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
              <div>
                <span style={{ fontWeight: 700, fontSize: 13, color: '#1E40AF' }}>{selected.user.firstName} {selected.user.lastName}</span>
                <span style={{ fontSize: 11, color: '#3B82F6', marginLeft: 8, fontFamily: 'monospace' }}>{selected.patientId}</span>
              </div>
              <button onClick={() => { setSelected(null); setSearch(''); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#3B82F6', fontSize: 12 }}>Changer</button>
            </div>
          ) : (
            <div style={{ position: 'relative' }}>
              <input style={inp} value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher par nom…" autoFocus />
              {(results.length > 0 || searchLoading) && (
                <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'white', border: '1px solid var(--neutral-200)', borderRadius: 8, zIndex: 10, boxShadow: '0 4px 12px rgba(0,0,0,0.1)', marginTop: 2, maxHeight: 180, overflowY: 'auto' }}>
                  {searchLoading
                    ? <div style={{ padding: '10px 14px', fontSize: 13, color: 'var(--neutral-400)' }}>Recherche…</div>
                    : results.map(p => (
                      <button key={p._id} onClick={() => { setSelected(p); setSearch(''); setResults([]); }}
                        style={{ width: '100%', padding: '9px 14px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--neutral-50)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                        <span style={{ fontWeight: 600 }}>{p.user.firstName} {p.user.lastName}</span>
                        <span style={{ fontSize: 11, color: 'var(--neutral-400)', fontFamily: 'monospace' }}>{p.patientId}</span>
                      </button>
                    ))
                  }
                </div>
              )}
            </div>
          )}
        </Field>

        {/* Médecin + Service */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Médecin référent" required>
            <select style={inp} value={doctorId} onChange={e => setDoctorId(e.target.value)}>
              <option value="">— Sélectionner —</option>
              {doctors.map(d => <option key={d._id} value={d._id}>Dr. {d.user.firstName} {d.user.lastName} · {d.specialty}</option>)}
            </select>
          </Field>
          <Field label="Service" required>
            <select style={inp} value={deptId} onChange={e => setDeptId(e.target.value)}>
              <option value="">— Sélectionner —</option>
              {departments.map(d => <option key={d._id} value={d._id}>{d.name}{d.floor ? ` (${d.floor})` : ''}</option>)}
            </select>
          </Field>
        </div>

        {/* Chambre — picker si des chambres existent */}
        {deptId && (
          <Field label="Chambre">
            {availRooms.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--neutral-400)', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'var(--neutral-50)' }}>
                Aucune chambre disponible dans ce service.
              </div>
            ) : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 8 }}>
                  <button onClick={() => setRoomRef('')} style={{
                    padding: '10px 8px', borderRadius: 8, cursor: 'pointer', textAlign: 'center',
                    border: `2px solid ${roomRef === '' ? '#6B7280' : 'var(--neutral-200)'}`,
                    background: roomRef === '' ? '#F9FAFB' : 'white',
                    color: roomRef === '' ? '#374151' : 'var(--neutral-500)',
                    fontSize: 12, fontWeight: 600,
                  }}>Sans chambre</button>
                  {availRooms.map(r => {
                    const tc  = ROOM_TYPE_CFG[r.type];
                    const active = roomRef === r._id;
                    const availBeds = r.beds.filter(b => b.status === 'available').length;
                    return (
                      <button key={r._id} onClick={() => setRoomRef(r._id)} style={{
                        padding: '10px 8px', borderRadius: 8, cursor: 'pointer', textAlign: 'center',
                        border: `2px solid ${active ? tc.color : 'var(--neutral-200)'}`,
                        background: active ? tc.bg : 'white', transition: 'all .12s',
                      }}>
                        <div style={{ fontSize: 16, fontWeight: 800, color: active ? tc.color : 'var(--neutral-800)' }}>{r.number}</div>
                        <div style={{ fontSize: 10, fontWeight: 600, color: active ? tc.color : 'var(--neutral-400)', marginTop: 2 }}>{tc.label}</div>
                        <div style={{ fontSize: 10, color: active ? tc.color : '#6B7280', marginTop: 3 }}>{availBeds} lit{availBeds !== 1 ? 's' : ''} dispo</div>
                        <div style={{ display: 'flex', gap: 3, justifyContent: 'center', marginTop: 4 }}>
                          {r.beds.map(b => <span key={b.number} style={{ width: 7, height: 7, borderRadius: '50%', background: BED_STATUS_COLOR[b.status] ?? '#9CA3AF', display: 'inline-block' }} />)}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Sélection du lit */}
                {roomRef && (() => {
                  const selectedRoom = availRooms.find(r => r._id === roomRef);
                  const freeBeds = selectedRoom?.beds.filter(b => b.status === 'available') ?? [];
                  if (freeBeds.length <= 1) return null;
                  return (
                    <div style={{ marginTop: 10 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)', marginBottom: 6 }}>Choisir un lit :</div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button onClick={() => setSelectedBed('')} style={{
                          padding: '7px 14px', borderRadius: 8, cursor: 'pointer', fontSize: 12.5, fontWeight: 700,
                          border: `2px solid ${selectedBed === '' ? '#1E40AF' : 'var(--neutral-200)'}`,
                          background: selectedBed === '' ? '#EFF6FF' : 'white',
                          color: selectedBed === '' ? '#1E40AF' : 'var(--neutral-500)',
                        }}>Auto</button>
                        {freeBeds.map(b => (
                          <button key={b.number} onClick={() => setSelectedBed(b.number)} style={{
                            padding: '7px 14px', borderRadius: 8, cursor: 'pointer', fontSize: 12.5, fontWeight: 700,
                            border: `2px solid ${selectedBed === b.number ? '#10B981' : 'var(--neutral-200)'}`,
                            background: selectedBed === b.number ? '#F0FDF4' : 'white',
                            color: selectedBed === b.number ? '#059669' : 'var(--neutral-700)',
                          }}>Lit {b.number}</button>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </>
            )}
          </Field>
        )}

        {/* Date + Source */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Date d'admission">
            <input type="datetime-local" style={inp} value={admDate} onChange={e => setAdmDate(e.target.value)} />
          </Field>
          <Field label="Origine">
            <select style={inp} value={source} onChange={e => setSource(e.target.value as AdmissionSource)}>
              <option value="direct">Direct</option>
              <option value="urgences">Urgences</option>
              <option value="consultation">Consultation</option>
            </select>
          </Field>
        </div>

        {/* Motif */}
        <Field label="Motif d'hospitalisation" required>
          <input style={inp} value={motif} onChange={e => setMotif(e.target.value)} placeholder="Insuffisance cardiaque, appendicite, fracture du col…" />
        </Field>

        {/* Constantes */}
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', marginBottom: 8 }}>
            Constantes à l'admission <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(optionnel)</span>
          </div>
          <VitalsForm value={vitals} onChange={setVitals} />
        </div>

        <Field label="Notes initiales">
          <textarea style={{ ...inp, height: 64, resize: 'vertical' }} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Antécédents, allergies, observations particulières…" />
        </Field>

        {error && <div style={{ padding: '10px 14px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: 13 }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 4 }}>
          <button onClick={onClose} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>Annuler</button>
          <button onClick={handleSave} disabled={saving} style={{ padding: '10px 24px', borderRadius: 8, background: '#1E40AF', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 14, opacity: saving ? 0.7 : 1 }}>
            {saving ? 'Admission en cours…' : 'Admettre le patient'}
          </button>
        </div>
      </div>
    </Modal>
  );
};

// ── Modal : Mise à jour ───────────────────────────────────────────────────────

const UpdateModal: React.FC<{
  admission: Admission; doctors: DoctorOption[]; departments: DeptOption[];
  onClose: () => void; onSaved: (a: Admission) => void;
}> = ({ admission, doctors, onClose, onSaved }) => {
  const { fmtDateTime } = useDateFormatter();
  const [vitals,  setVitals]  = useState<AdmissionVitals>(admission.vitals ?? {});
  const [notes,   setNotes]   = useState(admission.notes ?? '');
  const [doctorId,setDoctorId]= useState((admission.doctor as any)?._id ?? '');
  const [status,  setStatus]  = useState<AdmissionStatus>(admission.status);
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState('');

  const p = admission.patient;

  const handleSave = async () => {
    setSaving(true); setError('');
    try {
      const { admission: updated } = await updateAdmission(admission._id, {
        vitals:  Object.values(vitals).some(v => v !== undefined && v !== '') ? vitals : undefined,
        notes:   notes.trim() || undefined,
        doctor:  doctorId || undefined,
        status,
      });
      onSaved(updated);
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Erreur.');
    } finally { setSaving(false); }
  };

  return (
    <Modal title="Mise à jour du patient" onClose={onClose} width={540}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ padding: '12px 16px', borderRadius: 10, background: 'var(--neutral-50)', border: '1px solid var(--neutral-100)' }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--neutral-900)' }}>
            {p.user.firstName} {p.user.lastName}
            <span style={{ fontWeight: 400, color: 'var(--neutral-500)', fontSize: 12, marginLeft: 8, fontFamily: 'monospace' }}>{p.patientId}</span>
          </div>
          <div style={{ fontSize: 13, color: 'var(--neutral-600)', marginTop: 3 }}>{admission.motif}</div>
          <div style={{ marginTop: 6, display: 'flex', gap: 8, alignItems: 'center' }}>
            <StatusBadge status={admission.status} />
            {admission.room && <span style={{ fontSize: 12, fontFamily: 'monospace', background: 'var(--neutral-100)', padding: '2px 8px', borderRadius: 6, fontWeight: 700 }}>Chambre {admission.room}</span>}
            <span style={{ fontSize: 11, color: 'var(--neutral-400)' }}>Admis le {fmtDateTime(admission.admissionDate)} · {stayDuration(admission.admissionDate)} de séjour</span>
          </div>
        </div>

        {admission.status === 'admitted' && (
          <Field label="Passer en soins actifs">
            <button onClick={() => setStatus(s => s === 'in-care' ? 'admitted' : 'in-care')} style={{
              padding: '9px 16px', borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 13, textAlign: 'left',
              border: `2px solid ${status === 'in-care' ? '#059669' : 'var(--neutral-200)'}`,
              background: status === 'in-care' ? '#F0FDF4' : 'white',
              color: status === 'in-care' ? '#059669' : 'var(--neutral-600)', transition: 'all .15s',
            }}>
              {status === 'in-care' ? '✓ En soins actifs' : 'Marquer "En soins actifs"'}
            </button>
          </Field>
        )}

        <Field label="Médecin référent">
          <select style={inp} value={doctorId} onChange={e => setDoctorId(e.target.value)}>
            <option value="">— Sélectionner —</option>
            {doctors.map(d => <option key={d._id} value={d._id}>Dr. {d.user.firstName} {d.user.lastName}</option>)}
          </select>
        </Field>

        <div>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', marginBottom: 8 }}>Constantes vitales</div>
          <VitalsForm value={vitals} onChange={setVitals} />
        </div>

        <Field label="Notes de suivi">
          <textarea style={{ ...inp, height: 80, resize: 'vertical' }} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Évolution clinique, examens, décisions thérapeutiques…" />
        </Field>

        {error && <div style={{ padding: '10px 14px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: 13 }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button onClick={onClose} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>Annuler</button>
          <button onClick={handleSave} disabled={saving} style={{ padding: '10px 24px', borderRadius: 8, background: '#1E40AF', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 14, opacity: saving ? 0.7 : 1 }}>
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </div>
    </Modal>
  );
};

// ── Modal : Sortie ────────────────────────────────────────────────────────────

const DischargeModal: React.FC<{
  admission: Admission; onClose: () => void; onSaved: (a: Admission) => void;
}> = ({ admission, onClose, onSaved }) => {
  const [diagnosis,      setDiagnosis]      = useState(admission.diagnosis ?? '');
  const [dischargeNotes, setDischargeNotes] = useState('');
  const [dischargeDate,  setDischargeDate]  = useState(toDatetimeLocal(new Date()));
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  const p = admission.patient;

  const handleSave = async () => {
    if (!diagnosis.trim()) { setError('Le diagnostic de sortie est requis.'); return; }
    setSaving(true); setError('');
    try {
      const { admission: updated } = await dischargeAdmission(admission._id, {
        diagnosis:      diagnosis.trim(),
        dischargeNotes: dischargeNotes.trim() || undefined,
        dischargeDate,
      } as DischargePayload);
      onSaved(updated);
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Erreur.');
    } finally { setSaving(false); }
  };

  return (
    <Modal title="Sortie du patient" onClose={onClose} width={520}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ padding: '12px 16px', borderRadius: 10, background: 'var(--neutral-50)', border: '1px solid var(--neutral-100)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--neutral-900)' }}>{p.user.firstName} {p.user.lastName}</div>
              <div style={{ fontSize: 13, color: 'var(--neutral-600)', marginTop: 3 }}>{admission.motif}</div>
              {admission.room && <div style={{ marginTop: 4, fontSize: 12, fontFamily: 'monospace', color: 'var(--neutral-500)' }}>Chambre {admission.room} · {(admission.department as any)?.name}</div>}
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 16 }}>
              <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>Durée de séjour</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--neutral-900)' }}>{stayDuration(admission.admissionDate, dischargeDate)}</div>
            </div>
          </div>
        </div>

        <Field label="Diagnostic principal de sortie" required>
          <input style={inp} value={diagnosis} onChange={e => setDiagnosis(e.target.value)} placeholder="Ex : Insuffisance cardiaque décompensée…" autoFocus />
        </Field>
        <Field label="Date et heure de sortie" required>
          <input type="datetime-local" style={inp} value={dischargeDate} onChange={e => setDischargeDate(e.target.value)} />
        </Field>
        <Field label="Compte-rendu de sortie / Recommandations">
          <textarea style={{ ...inp, height: 100, resize: 'vertical' }} value={dischargeNotes} onChange={e => setDischargeNotes(e.target.value)} placeholder="Évolution, traitement de sortie, suivi à prévoir…" />
        </Field>

        {error && <div style={{ padding: '10px 14px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: 13 }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button onClick={onClose} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>Annuler</button>
          <button onClick={handleSave} disabled={saving} style={{ padding: '10px 24px', borderRadius: 8, background: '#059669', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 14, opacity: saving ? 0.7 : 1 }}>
            {saving ? 'Clôture en cours…' : 'Valider la sortie'}
          </button>
        </div>
      </div>
    </Modal>
  );
};

// ── Modal : Chambre ───────────────────────────────────────────────────────────

const RoomModal: React.FC<{
  room?: Room; departments: DeptOption[]; existingRooms: Room[];
  onClose: () => void; onSaved: (r: Room) => void;
}> = ({ room, departments, existingRooms, onClose, onSaved }) => {
  const isEdit    = !!room;
  const minBeds   = isEdit ? Math.max(1, (room?.beds ?? []).filter(b => b.status !== 'available').length) : 1;
  const [deptId,    setDeptId]    = useState(room?.department?._id ?? '');
  const [floor,     setFloor]     = useState(room?.floor ?? '');
  const [type,      setType]      = useState<RoomType>(room?.type ?? 'standard');
  const [status,    setStatus]    = useState<RoomStatus>(room?.status ?? 'available');
  const [totalBeds, setTotalBeds] = useState(room?.beds?.length ?? 1);
  const [dailyRate, setDailyRate] = useState(String(room?.dailyRate ?? ''));
  const [notes,     setNotes]     = useState(room?.notes ?? '');
  const [saving,    setSaving]    = useState(false);
  const [error,     setError]     = useState('');
  const [numOverride, setNumOverride] = useState(room?.number ?? '');

  const autoNumber = React.useMemo(() => {
    if (!deptId) return '';
    const dept = departments.find(d => d._id === deptId);
    if (!dept) return '';
    const prefix   = deptPrefix(dept.name);
    const fDigit   = floor.trim() ? floorDigit(floor) : '1';
    const seq      = existingRooms.filter(r => (r.department as any)?._id === deptId || r.department?._id === deptId).length + 1;
    return `${prefix}-${fDigit}${String(seq).padStart(2, '0')}`;
  }, [deptId, floor, existingRooms, departments]);

  const displayNumber = isEdit ? numOverride : (numOverride || autoNumber);

  const handleSave = async () => {
    const num = displayNumber.trim();
    if (!num) { setError('Le numéro est requis.'); return; }
    if (!deptId && !isEdit) { setError('Le service est requis.'); return; }
    setSaving(true); setError('');
    try {
      if (isEdit) {
        const { room: updated } = await updateRoom(room!._id, {
          number: num, floor: floor.trim() || undefined, type, status, totalBeds,
          dailyRate: Number(dailyRate) || 0,
          notes: notes.trim() || undefined,
        });
        onSaved(updated);
      } else {
        const { room: created } = await createRoom({
          number: num, department: deptId, floor: floor.trim() || undefined,
          type, totalBeds, dailyRate: Number(dailyRate) || 0,
          notes: notes.trim() || undefined,
        });
        onSaved(created);
      }
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Erreur.');
    } finally { setSaving(false); }
  };

  return (
    <Modal title={isEdit ? `Modifier chambre ${room!.number}` : 'Nouvelle chambre'} onClose={onClose} width={500}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

        {!isEdit && (
          <Field label="Service" required>
            <select style={inp} value={deptId} onChange={e => { setDeptId(e.target.value); setNumOverride(''); }} autoFocus>
              <option value="">— Sélectionner —</option>
              {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
            </select>
          </Field>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Numéro de chambre" required>
            <div style={{ position: 'relative' }}>
              <input style={inp} value={isEdit ? numOverride : (numOverride || '')}
                placeholder={autoNumber || 'Ex : CAR-101'}
                onChange={e => setNumOverride(e.target.value)} />
              {!isEdit && autoNumber && !numOverride && (
                <div style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', fontSize: 10.5, fontWeight: 600, color: '#1E40AF', background: '#EFF6FF', padding: '2px 6px', borderRadius: 4 }}>auto</div>
              )}
            </div>
            {!isEdit && autoNumber && !numOverride && (
              <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 3 }}>Suggéré : <b>{autoNumber}</b> · Modifiez pour personnaliser</div>
            )}
          </Field>
          <Field label="Étage">
            <input style={inp} value={floor} onChange={e => { setFloor(e.target.value); if (!isEdit) setNumOverride(''); }} placeholder="Ex : 1er étage" />
          </Field>
        </div>

        {/* Nombre de lits */}
        <Field label="Nombre de lits">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button onClick={() => setTotalBeds(n => Math.max(minBeds, n - 1))} disabled={totalBeds <= minBeds} style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: totalBeds <= minBeds ? 'not-allowed' : 'pointer', fontSize: 18, fontWeight: 700, color: totalBeds <= minBeds ? 'var(--neutral-300)' : 'var(--neutral-600)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>−</button>
            <div style={{ minWidth: 40, textAlign: 'center', fontSize: 20, fontWeight: 800, color: 'var(--neutral-900)' }}>{totalBeds}</div>
            <button onClick={() => setTotalBeds(n => Math.min(6, n + 1))} disabled={totalBeds >= 6} style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: totalBeds >= 6 ? 'not-allowed' : 'pointer', fontSize: 18, fontWeight: 700, color: totalBeds >= 6 ? 'var(--neutral-300)' : 'var(--neutral-600)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
            <div style={{ display: 'flex', gap: 5, marginLeft: 6 }}>
              {Array.from({ length: totalBeds }, (_, i) => (
                <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#10B981', display: 'block' }} />
                  <span style={{ fontSize: 9, color: 'var(--neutral-400)', fontWeight: 600 }}>{'ABCDEF'[i]}</span>
                </div>
              ))}
            </div>
            {isEdit && totalBeds !== (room?.beds?.length ?? 1) && (
              <span style={{ fontSize: 11, color: '#D97706', marginLeft: 4 }}>
                {totalBeds > (room?.beds?.length ?? 1) ? `+${totalBeds - (room?.beds?.length ?? 1)} lit(s) ajouté(s)` : `−${(room?.beds?.length ?? 1) - totalBeds} lit(s) supprimé(s)`}
              </span>
            )}
            {isEdit && totalBeds <= minBeds && minBeds > 1 && (
              <span style={{ fontSize: 11, color: '#DC2626', marginLeft: 4 }}>Min. atteint ({minBeds} lit{minBeds > 1 ? 's' : ''} occupé/réservé)</span>
            )}
          </div>
        </Field>

        {/* Tarif du séjour — utilisé pour facturer l'hospitalisation */}
        <Field label="Tarif journalier">
          <input style={inp} type="number" min={0} value={dailyRate}
            onChange={e => setDailyRate(e.target.value)} placeholder="Ex : 15000" />
          <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 4 }}>
            Prix d'une nuit dans cette chambre. Laisser vide ou à 0 si le séjour n'est pas facturé :
            la chambre n'apparaîtra alors pas dans la facturation.
          </div>
        </Field>

        <Field label="Type">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {(Object.entries(ROOM_TYPE_CFG) as [RoomType, typeof ROOM_TYPE_CFG[RoomType]][]).map(([key, cfg]) => (
              <button key={key} onClick={() => setType(key)} style={{
                padding: '9px 10px', borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                border: `2px solid ${type === key ? cfg.color : 'var(--neutral-200)'}`,
                background: type === key ? cfg.bg : 'white', transition: 'all .12s',
                fontSize: 13, fontWeight: 700, color: type === key ? cfg.color : 'var(--neutral-600)',
              }}>{cfg.label}</button>
            ))}
          </div>
        </Field>

        {isEdit && room!.status !== 'full' && room!.status !== 'partial' && (
          <Field label="Statut global">
            <select style={inp} value={status} onChange={e => setStatus(e.target.value as RoomStatus)}>
              <option value="available">Disponible</option>
              <option value="reserved">Réservée</option>
              <option value="maintenance">En maintenance</option>
            </select>
          </Field>
        )}

        <Field label="Notes">
          <textarea style={{ ...inp, height: 56, resize: 'vertical' }} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Informations complémentaires, équipements…" />
        </Field>

        {error && <div style={{ padding: '10px 14px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: 13 }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 4 }}>
          <button onClick={onClose} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>Annuler</button>
          <button onClick={handleSave} disabled={saving} style={{ padding: '10px 24px', borderRadius: 8, background: '#1E40AF', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 14, opacity: saving ? 0.7 : 1 }}>
            {saving ? 'Enregistrement…' : isEdit ? 'Enregistrer' : 'Créer la chambre'}
          </button>
        </div>
      </div>
    </Modal>
  );
};

// ── Vue Chambres ──────────────────────────────────────────────────────────────

const RoomsView: React.FC<{ departments: DeptOption[]; isAdmin: boolean }> = ({ departments, isAdmin }) => {
  const [rooms,      setRooms]      = useState<Room[]>([]);
  const [stats,      setStats]      = useState<RoomStats>({ total: 0, available: 0, partial: 0, full: 0, maintenance: 0, reserved: 0, totalBeds: 0, availableBeds: 0, occupiedBeds: 0, reservedBeds: 0 });
  const [loading,    setLoading]    = useState(true);
  const [filterDept, setFilterDept] = useState('');
  const [filterSt,   setFilterSt]   = useState('');
  const [editRoom,   setEditRoom]   = useState<Room | null | undefined>(undefined); // undefined=closed, null=new
  const [toast,      setToast]      = useState('');

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = {};
      if (filterDept) params.department = filterDept;
      if (filterSt)   params.status     = filterSt;
      const { rooms: r, stats: s } = await getRooms(params);
      setRooms(r); setStats(s);
    } catch { } finally { setLoading(false); }
  }, [filterDept, filterSt]);

  useEffect(() => { load(); }, [load]);

  const handleDelete = async (id: string) => {
    if (!await confirmDelete('Supprimer cette chambre ?', 'Cette action est irréversible.')) return;
    try { await deleteRoom(id); setRooms(prev => prev.filter(r => r._id !== id)); showToast('Chambre supprimée.'); }
    catch (e: any) { showToast(e.response?.data?.message ?? 'Impossible de supprimer.'); }
  };

  const ST_FILTERS = [
    { value: '',            label: 'Tous statuts' },
    { value: 'available',   label: 'Disponibles'  },
    { value: 'partial',     label: 'Partielles'   },
    { value: 'full',        label: 'Complètes'    },
    { value: 'maintenance', label: 'Maintenance'  },
    { value: 'reserved',    label: 'Réservées'    },
  ];

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: '16px 28px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Stats chambres */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {[
          { label: 'Chambres',    value: stats.total,       color: 'var(--neutral-700)', bg: 'var(--neutral-100)' },
          { label: 'Disponibles', value: stats.available,   color: '#059669',            bg: '#F0FDF4' },
          { label: 'Partielles',  value: stats.partial,     color: '#D97706',            bg: '#FFFBEB' },
          { label: 'Complètes',   value: stats.full,        color: '#DC2626',            bg: '#FEF2F2' },
          { label: 'Maintenance', value: stats.maintenance, color: '#6B7280',            bg: '#F9FAFB' },
          { label: 'Réservées',   value: stats.reserved,    color: '#7C3AED',            bg: '#F5F3FF' },
        ].map(s => (
          <div key={s.label} style={{ padding: '10px 16px', borderRadius: 10, background: s.bg, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 22, fontWeight: 800, color: s.color }}>{s.value}</span>
            <span style={{ fontSize: 11.5, color: s.color, fontWeight: 600 }}>{s.label}</span>
          </div>
        ))}
      </div>
      {/* Stats lits */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '8px 12px', borderRadius: 10, background: 'var(--neutral-50)', border: '1px solid var(--neutral-100)' }}>
        {[
          { label: 'Lits total', value: stats.totalBeds,     color: 'var(--neutral-700)' },
          { label: 'Disponibles', value: stats.availableBeds, color: '#059669' },
          { label: 'Occupés',     value: stats.occupiedBeds,  color: '#DC2626' },
          { label: 'Réservés',    value: stats.reservedBeds,  color: '#7C3AED' },
        ].map(s => (
          <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 6, paddingRight: 12, borderRight: '1px solid var(--neutral-200)' }}>
            <span style={{ fontSize: 16, fontWeight: 800, color: s.color }}>{s.value}</span>
            <span style={{ fontSize: 11, color: s.color, fontWeight: 600 }}>{s.label}</span>
          </div>
        ))}
      </div>

      {/* Filtres + bouton add */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <select value={filterDept} onChange={e => setFilterDept(e.target.value)} style={{ ...inp, width: 200 }}>
          <option value="">Tous les services</option>
          {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
        </select>
        <div style={{ display: 'flex', gap: 6 }}>
          {ST_FILTERS.map(f => (
            <button key={f.value} onClick={() => setFilterSt(f.value)} style={{
              padding: '7px 12px', borderRadius: 8, cursor: 'pointer', fontSize: 12.5, fontWeight: 600,
              border: `1.5px solid ${filterSt === f.value ? '#1E40AF' : 'var(--neutral-200)'}`,
              background: filterSt === f.value ? '#EFF6FF' : 'white',
              color: filterSt === f.value ? '#1E40AF' : 'var(--neutral-500)',
            }}>{f.label}</button>
          ))}
        </div>
        <button onClick={() => load()} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 12.5, color: 'var(--neutral-600)' }}>↻</button>
        {isAdmin && (
          <button onClick={() => setEditRoom(null)} style={{ marginLeft: 'auto', padding: '9px 18px', borderRadius: 10, background: '#1E40AF', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 13 }}>
            + Nouvelle chambre
          </button>
        )}
      </div>

      {/* Grille */}
      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 200, color: 'var(--neutral-400)' }}>Chargement…</div>
      ) : rooms.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 200, gap: 10 }}>
          <div style={{ fontSize: 36 }}>🛏</div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--neutral-700)' }}>Aucune chambre</div>
          <div style={{ fontSize: 13, color: 'var(--neutral-400)' }}>Cliquez sur "+ Nouvelle chambre" pour commencer.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
          {rooms.map(r => {
            const sc  = ROOM_STATUS_CFG[r.status];
            const tc  = ROOM_TYPE_CFG[r.type];
            const hasOccupied = r.beds.some(b => b.status === 'occupied');
            return (
              <div key={r._id} style={{
                background: 'white', borderRadius: 12,
                border: `1.5px solid ${sc.border}`,
                borderTop: `4px solid ${sc.color}`,
                padding: '16px 16px 14px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
                display: 'flex', flexDirection: 'column', gap: 10,
              }}>
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--neutral-900)', letterSpacing: '-0.03em' }}>{r.number}</div>
                    {r.floor && <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 1 }}>{r.floor}</div>}
                  </div>
                  <span style={{ padding: '3px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700, color: tc.color, background: tc.bg }}>{tc.label}</span>
                </div>

                {/* Service + statut */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: 12, color: 'var(--neutral-600)', fontWeight: 500 }}>{r.department?.name}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: sc.color, flexShrink: 0 }} />
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: sc.color }}>{sc.label}</span>
                  </div>
                </div>

                {/* Grille des lits */}
                {r.beds.length > 0 && (
                  <div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                      {r.beds.map(bed => {
                        const bColor  = BED_STATUS_COLOR[bed.status] ?? '#9CA3AF';
                        const patient = bed.currentAdmission?.patient?.user;
                        const tooltip = `Lit ${bed.number} — ${patient ? `${patient.firstName} ${patient.lastName}` : bed.status === 'available' ? 'Disponible' : bed.status === 'reserved' ? 'Réservé' : ''}`;
                        return (
                          <div key={bed.number} title={tooltip} style={{
                            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                            padding: '5px 7px', borderRadius: 6, background: bColor + '18', border: `1px solid ${bColor}40`,
                          }}>
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: bColor }} />
                            <span style={{ fontSize: 9, fontWeight: 700, color: bColor }}>Lit {bed.number}</span>
                          </div>
                        );
                      })}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>
                      {r.beds.filter(b => b.status === 'available').length}/{r.beds.length} lit{r.beds.length !== 1 ? 's' : ''} disponible{r.beds.filter(b => b.status === 'available').length !== 1 ? 's' : ''}
                    </div>
                  </div>
                )}

                {/* Patients occupants */}
                {r.beds.filter(b => b.status === 'occupied' && b.currentAdmission?.patient?.user).map(b => (
                  <div key={b.number} style={{ padding: '6px 10px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', fontSize: 12, fontWeight: 600, color: '#DC2626', display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span style={{ fontSize: 10, background: '#DC2626', color: 'white', borderRadius: 4, padding: '1px 5px', fontWeight: 700 }}>Lit {b.number}</span>
                    {b.currentAdmission!.patient.user.firstName} {b.currentAdmission!.patient.user.lastName}
                  </div>
                ))}

                {/* Notes */}
                {r.notes && <div style={{ fontSize: 11.5, color: 'var(--neutral-400)', fontStyle: 'italic', lineHeight: 1.4 }}>{r.notes}</div>}

                {/* Actions */}
                {isAdmin && (
                  <div style={{ display: 'flex', gap: 6, paddingTop: 4, borderTop: '1px solid var(--neutral-100)', marginTop: 2 }}>
                    <button onClick={() => setEditRoom(r)} style={{
                      flex: 1, padding: '6px', borderRadius: 6, border: '1px solid var(--neutral-200)',
                      background: 'white', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)',
                    }}>Modifier</button>
                    {!hasOccupied && (
                      <button onClick={() => handleDelete(r._id)} style={{
                        padding: '6px 10px', borderRadius: 6, border: '1px solid #FECACA',
                        background: '#FEF2F2', cursor: 'pointer', fontSize: 12, color: '#DC2626',
                      }}>✕</button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {editRoom !== undefined && (
        <RoomModal
          room={editRoom ?? undefined}
          departments={departments}
          existingRooms={rooms}
          onClose={() => setEditRoom(undefined)}
          onSaved={r => {
            setRooms(prev => {
              const idx = prev.findIndex(x => x._id === r._id);
              return idx >= 0 ? prev.map(x => x._id === r._id ? r : x) : [r, ...prev];
            });
            setEditRoom(undefined);
            showToast(editRoom ? 'Chambre mise à jour.' : 'Chambre créée.');
            load();
          }}
        />
      )}

      {toast && (
        <div style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 2000, padding: '12px 20px', borderRadius: 10, background: '#0F172A', color: 'white', fontSize: 14, fontWeight: 600, boxShadow: '0 8px 24px rgba(0,0,0,0.2)' }}>{toast}</div>
      )}
    </div>
  );
};

// ── Page principale ───────────────────────────────────────────────────────────

type TabStatus = 'all' | AdmissionStatus;
type PageView  = 'admissions' | 'rooms';

const Hospitalisation: React.FC = () => {
  const { isAdmin } = usePermissions();
  const navigate    = useNavigate();
  const { fmtDate } = useDateFormatter();

  const [view,        setView]        = useState<PageView>('admissions');
  const [admissions,  setAdmissions]  = useState<Admission[]>([]);
  const [doctors,     setDoctors]     = useState<{ _id: string; specialty: string; user: { firstName: string; lastName: string } }[]>([]);
  const [departments, setDepartments] = useState<DeptOption[]>([]);
  const [stats,       setStats]       = useState({ admitted: 0, inCare: 0, dischargedToday: 0, totalActive: 0, avgStayDays: 0 });
  const [loading,     setLoading]     = useState(true);
  const [toast,       setToast]       = useState('');

  const [activeTab,    setActiveTab]    = useState<TabStatus>('all');
  const [filterDept,   setFilterDept]   = useState('');
  const [filterDoctor, setFilterDoctor] = useState('');
  const [search,       setSearch]       = useState('');

  const [showNew,    setShowNew]    = useState(false);
  const [editModal,  setEditModal]  = useState<Admission | null>(null);
  const [dischargeM, setDischargeM] = useState<Admission | null>(null);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = {};
      if (activeTab !== 'all') params.status = activeTab;
      if (filterDept)   params.department = filterDept;
      if (filterDoctor) params.doctor     = filterDoctor;
      if (search)       params.search     = search;

      const [admsRes, docRes, statsRes] = await Promise.all([
        getAdmissions(params),
        adminGetAllDoctors({ limit: 100 }),
        getAdmissionStats().catch(() => ({ admitted: 0, inCare: 0, dischargedToday: 0, totalActive: 0, avgStayDays: 0 })),
      ]);
      setAdmissions(admsRes.admissions);
      setDoctors(docRes.doctors ?? []);
      setStats(statsRes);

      const deptSet = new Map<string, DeptOption>();
      admsRes.admissions.forEach(a => {
        const d = a.department as any;
        if (d?._id) deptSet.set(d._id, { _id: d._id, name: d.name, floor: d.floor });
      });
      if (deptSet.size > 0) setDepartments(Array.from(deptSet.values()));
      else {
        // Fallback: load from rooms if no admissions yet
        getRooms().then(({ rooms }) => {
          const ds = new Map<string, DeptOption>();
          rooms.forEach(r => { if (r.department?._id) ds.set(r.department._id, { _id: r.department._id, name: r.department.name }); });
          if (ds.size > 0) setDepartments(Array.from(ds.values()));
        }).catch(() => {});
      }
    } catch { } finally { setLoading(false); }
  }, [activeTab, filterDept, filterDoctor, search]);

  useEffect(() => { load(); }, [load]);

  const upsert = (updated: Admission) =>
    setAdmissions(prev => prev.map(a => a._id === updated._id ? updated : a));

  const handleDelete = async (id: string) => {
    if (!await confirmDelete('Supprimer cette admission ?')) return;
    await deleteAdmission(id);
    setAdmissions(prev => prev.filter(a => a._id !== id));
    showToast('Admission supprimée.');
  };

  const TABS: { key: TabStatus; label: string; count?: number }[] = [
    { key: 'all',        label: 'Toutes',   count: stats.totalActive + stats.dischargedToday },
    { key: 'admitted',   label: 'Admis',    count: stats.admitted     },
    { key: 'in-care',    label: 'En soins', count: stats.inCare       },
    { key: 'discharged', label: 'Sortis'                              },
  ];

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--neutral-50)' }}>

      {/* Header */}
      <div style={{ padding: '20px 28px 0', background: 'white', borderBottom: '1px solid var(--neutral-100)', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--neutral-900)' }}>Hospitalisation</h1>
            <p style={{ margin: '3px 0 0', fontSize: 13.5, color: 'var(--neutral-500)' }}>Gestion des patients hospitalisés et des chambres</p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {view === 'admissions' && (
              <button onClick={() => setShowNew(true)} style={{ padding: '10px 20px', borderRadius: 10, background: '#1E40AF', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>
                + Admettre un patient
              </button>
            )}
          </div>
        </div>

        {/* KPIs */}
        <div style={{ display: 'flex', gap: 24, marginBottom: 14, flexWrap: 'wrap' }}>
          {[
            { label: 'Patients actifs',     value: stats.totalActive,     color: '#1E40AF' },
            { label: 'Admis',               value: stats.admitted,        color: '#7C3AED' },
            { label: 'En soins actifs',     value: stats.inCare,          color: '#059669' },
            { label: 'Sorties aujourd\'hui',value: stats.dischargedToday, color: '#6B7280' },
            { label: 'Durée moy.',          value: `${stats.avgStayDays}j`,color: '#0D9488' },
          ].map(s => (
            <div key={s.label} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 22, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</span>
              <span style={{ fontSize: 11.5, color: 'var(--neutral-500)' }}>{s.label}</span>
            </div>
          ))}
        </div>

        {/* Navigation principale */}
        <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid var(--neutral-100)', marginBottom: -1 }}>
          {([
            { key: 'admissions', label: 'Admissions' },
            { key: 'rooms',      label: 'Chambres'   },
          ] as { key: PageView; label: string }[]).map(v => (
            <button key={v.key} onClick={() => setView(v.key)} style={{
              padding: '10px 20px', border: 'none', background: 'none', cursor: 'pointer',
              fontSize: 14, fontWeight: view === v.key ? 700 : 500,
              color: view === v.key ? '#1E40AF' : 'var(--neutral-500)',
              borderBottom: view === v.key ? '2px solid #1E40AF' : '2px solid transparent',
              transition: 'all .15s',
            }}>{v.label}</button>
          ))}

          {/* Onglets de statut (seulement si vue Admissions) */}
          {view === 'admissions' && (
            <div style={{ display: 'flex', marginLeft: 20, borderLeft: '1px solid var(--neutral-200)', paddingLeft: 20 }}>
              {TABS.map(t => (
                <button key={t.key} onClick={() => setActiveTab(t.key)} style={{
                  padding: '10px 14px', border: 'none', background: 'none', cursor: 'pointer',
                  fontSize: 13, fontWeight: activeTab === t.key ? 700 : 500,
                  color: activeTab === t.key ? '#1E40AF' : 'var(--neutral-500)',
                  borderBottom: activeTab === t.key ? '2px solid #1E40AF' : '2px solid transparent',
                  display: 'flex', alignItems: 'center', gap: 5,
                }}>
                  {t.label}
                  {t.count !== undefined && (
                    <span style={{ minWidth: 18, height: 18, borderRadius: 9, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0 5px', background: activeTab === t.key ? '#EFF6FF' : 'var(--neutral-100)', color: activeTab === t.key ? '#1E40AF' : 'var(--neutral-500)' }}>
                      {t.count}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Contenu : Admissions */}
      {view === 'admissions' && (
        <>
          {/* Filtres */}
          <div style={{ padding: '12px 28px', background: 'white', borderBottom: '1px solid var(--neutral-100)', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', flexShrink: 0 }}>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher par nom, motif, chambre…" style={{ ...inp, width: 260 }} />
            <select value={filterDept} onChange={e => setFilterDept(e.target.value)} style={{ ...inp, width: 180 }}>
              <option value="">Tous les services</option>
              {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
            </select>
            <select value={filterDoctor} onChange={e => setFilterDoctor(e.target.value)} style={{ ...inp, width: 220 }}>
              <option value="">Tous les médecins</option>
              {doctors.map(d => <option key={d._id} value={d._id}>Dr. {d.user.firstName} {d.user.lastName}</option>)}
            </select>
            {(search || filterDept || filterDoctor) && (
              <button onClick={() => { setSearch(''); setFilterDept(''); setFilterDoctor(''); }}
                style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 12.5, color: 'var(--neutral-500)', whiteSpace: 'nowrap' }}>
                Réinitialiser
              </button>
            )}
            <button onClick={() => load()} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 12.5, color: 'var(--neutral-600)', marginLeft: 'auto' }}>↻ Actualiser</button>
          </div>

          {/* Table */}
          <div style={{ flex: 1, overflow: 'auto', padding: '16px 28px' }}>
            {loading ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 200, color: 'var(--neutral-400)' }}>Chargement…</div>
            ) : admissions.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 240, gap: 12 }}>
                <div style={{ fontSize: 40 }}>🏥</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--neutral-700)' }}>Aucune hospitalisation</div>
                <div style={{ fontSize: 13.5, color: 'var(--neutral-400)' }}>
                  {search || filterDept || filterDoctor || activeTab !== 'all' ? 'Aucun résultat pour ces filtres.' : 'Cliquez sur "+ Admettre un patient" pour commencer.'}
                </div>
              </div>
            ) : (
              <div style={{ background: 'white', borderRadius: 12, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1.4fr 1.2fr 90px 70px 90px 130px', padding: '11px 18px', background: 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-100)', fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '.04em' }}>
                  <span>Patient</span><span>Médecin · Service</span><span>Motif</span><span>Chambre</span><span>Séjour</span><span>Statut</span><span style={{ textAlign: 'right' }}>Actions</span>
                </div>
                {admissions.map(a => {
                  const p    = a.patient  as any;
                  const doc  = a.doctor   as any;
                  const dept = a.department as any;
                  const isDischarged = a.status === 'discharged';
                  return (
                    <div key={a._id} style={{ display: 'grid', gridTemplateColumns: '2fr 1.4fr 1.2fr 90px 70px 90px 130px', padding: '14px 18px', borderBottom: '1px solid var(--neutral-50)', alignItems: 'center', opacity: isDischarged ? 0.7 : 1 }}
                      onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--neutral-50)'}
                      onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 34, height: 34, borderRadius: '50%', flexShrink: 0, background: '#EFF6FF', color: '#1E40AF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800 }}>
                          {p?.user?.firstName?.[0]}{p?.user?.lastName?.[0]}
                        </div>
                        <div>
                          <button onClick={() => navigate('/patients', { state: { openPatientId: a.patient._id } })} style={{ display: 'block', fontWeight: 700, fontSize: 13.5, color: '#1E40AF', background: 'none', border: 'none', cursor: 'pointer', padding: 0, textAlign: 'left' }}>
                            {p?.user?.firstName} {p?.user?.lastName}
                          </button>
                          <div style={{ display: 'flex', gap: 6, marginTop: 2, alignItems: 'center' }}>
                            <span style={{ fontSize: 11, color: 'var(--neutral-400)', fontFamily: 'monospace' }}>{p?.patientId}</span>
                            <SourceBadge source={a.admissionSource} />
                          </div>
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-800)' }}>Dr. {doc?.user?.firstName} {doc?.user?.lastName}</div>
                        <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>{dept?.name}</div>
                      </div>

                      <div style={{ fontSize: 13, color: 'var(--neutral-700)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={a.motif}>{a.motif}</div>

                      <div>
                        {a.room
                          ? <span style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 700, color: 'var(--neutral-800)', background: 'var(--neutral-100)', padding: '3px 8px', borderRadius: 6 }}>{a.room}</span>
                          : <span style={{ fontSize: 12, color: 'var(--neutral-300)' }}>—</span>
                        }
                      </div>

                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--neutral-700)' }}>
                        {stayDuration(a.admissionDate, a.dischargeDate ?? undefined)}
                      </div>

                      <div><StatusBadge status={a.status} /></div>

                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
                        {!isDischarged && (
                          <>
                            <button onClick={() => setEditModal(a)} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)', whiteSpace: 'nowrap' }}>Suivi</button>
                            <button onClick={() => setDischargeM(a)} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid #BBF7D0', background: '#F0FDF4', cursor: 'pointer', fontSize: 12, fontWeight: 700, color: '#059669', whiteSpace: 'nowrap' }}>Sortie →</button>
                          </>
                        )}
                        {isDischarged && <span style={{ fontSize: 12, color: 'var(--neutral-400)', fontStyle: 'italic' }}>Sorti {a.dischargeDate ? fmtDate(a.dischargeDate) : ''}</span>}
                        {isAdmin && (
                          <button onClick={() => handleDelete(a._id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-300)', fontSize: 14, padding: '3px 5px' }}
                            onMouseEnter={e => e.currentTarget.style.color = '#DC2626'}
                            onMouseLeave={e => e.currentTarget.style.color = 'var(--neutral-300)'}
                            title="Supprimer">✕</button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* Contenu : Chambres */}
      {view === 'rooms' && <RoomsView departments={departments} isAdmin={isAdmin} />}

      {/* Modals */}
      {showNew && (
        <NewAdmissionModal doctors={doctors} departments={departments} onClose={() => setShowNew(false)}
          onSaved={a => { setAdmissions(prev => [a, ...prev]); setShowNew(false); showToast('Patient hospitalisé avec succès.'); }} />
      )}
      {editModal && (
        <UpdateModal admission={editModal} doctors={doctors} departments={departments} onClose={() => setEditModal(null)}
          onSaved={a => { upsert(a); setEditModal(null); showToast('Dossier mis à jour.'); }} />
      )}
      {dischargeM && (
        <DischargeModal admission={dischargeM} onClose={() => setDischargeM(null)}
          onSaved={a => { upsert(a); setDischargeM(null); showToast('Sortie enregistrée.'); load(); }} />
      )}

      {toast && (
        <div style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 2000, padding: '12px 20px', borderRadius: 10, background: '#0F172A', color: 'white', fontSize: 14, fontWeight: 600, boxShadow: '0 8px 24px rgba(0,0,0,0.2)' }}>{toast}</div>
      )}
    </div>
  );
};

export default Hospitalisation;
