import React, { useState } from 'react';
import { createEmergency, type Emergency, type EmergencyVitals, type TriageLevel } from '../../../services/emergency';
import { TRIAGE, inp } from '../shared';
import { Modal, Field } from '../ui';
import VitalsForm from '../VitalsForm';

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

export default NewPatientModal;
