import React, { useState, useEffect } from 'react';
import {
  createAdmission,
  type Admission, type AdmissionVitals, type AdmissionSource, type CreateAdmissionPayload,
} from '../../../services/hospitalisation';
import { getAvailableRooms, type Room } from '../../../services/rooms';
import { adminGetAllPatients } from '../../../services/patients';
import { ROOM_TYPE_CFG, BED_STATUS_COLOR, toDatetimeLocal, inp } from '../shared';
import type { PatientResult, DoctorOption, DeptOption } from '../types';
import { Modal, Field } from '../ui';
import VitalsForm from '../VitalsForm';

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

export default NewAdmissionModal;
