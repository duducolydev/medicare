import React, { useState } from 'react';
import {
  updateAdmission, type Admission, type AdmissionVitals, type AdmissionStatus,
} from '../../../services/hospitalisation';
import { useDateFormatter } from '../../../context/SettingsContext';
import { inp, stayDuration } from '../shared';
import type { DoctorOption, DeptOption } from '../types';
import { Modal, Field } from '../ui';
import { StatusBadge } from '../badges';
import VitalsForm from '../VitalsForm';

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

export default UpdateModal;
