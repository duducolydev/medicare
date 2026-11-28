import React, { useState } from 'react';
import {
  dischargeAdmission, type Admission, type DischargePayload,
} from '../../../services/hospitalisation';
import { inp, stayDuration, toDatetimeLocal } from '../shared';
import { Modal, Field } from '../ui';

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

export default DischargeModal;
