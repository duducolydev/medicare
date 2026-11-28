import React, { useState, useEffect } from 'react';
import {
  updateEmergency, promoteToPatient,
  type Emergency, type EmergencyVitals, type DepartmentItem,
} from '../../../services/emergency';
import { adminGetAllPatients } from '../../../services/patients';
import { useDateFormatter } from '../../../context/SettingsContext';
import { Doctor } from '../../../types';
import { timeAgo, toDatetimeLocal, inp } from '../shared';
import { Modal, Field } from '../ui';
import { TriageBadge } from '../badges';
import VitalsForm from '../VitalsForm';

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

export default TakeChargeModal;
