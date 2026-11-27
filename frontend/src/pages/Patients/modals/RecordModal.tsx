import { useState } from 'react';
import { Button } from '../../../components/ui';
import Icon from '../../../components/ui/Icon';
import {
  createPatientRecord, updatePatientRecord,
  type CreateRecordPayload,
} from '../../../services/patients';
import type { MedicalRecord } from '../../../types';
import { Field, Input, Select, RECORD_TYPE_LABELS } from '../shared';

export default function RecordModal({ patientId, editRecord, onClose, onSuccess }: {
  patientId: string; editRecord?: MedicalRecord | null;
  onClose: () => void; onSuccess: (r: MedicalRecord) => void;
}) {
  const [form, setForm] = useState<CreateRecordPayload & { pxMed: string; pxDose: string; pxFreq: string; pxDur: string; pxNote: string }>({
    type: editRecord?.type ?? 'consultation',
    date: editRecord?.date ? editRecord.date.slice(0, 10) : new Date().toISOString().slice(0, 10),
    chiefComplaint: editRecord?.chiefComplaint ?? '',
    diagnosis:      editRecord?.diagnosis ?? '',
    treatment:      editRecord?.treatment ?? '',
    notes:          editRecord?.notes ?? '',
    vitals: editRecord?.vitals ?? {},
    prescriptions:  editRecord?.prescriptions ?? [],
    followUpDate:   editRecord?.followUpDate?.slice(0, 10) ?? '',
    isConfidential: editRecord?.isConfidential ?? false,
    pxMed: '', pxDose: '', pxFreq: '', pxDur: '', pxNote: '',
  });
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');

  const set = (k: keyof typeof form) => (v: unknown) => setForm(f => ({ ...f, [k]: v }));
  const setVital = (k: string) => (v: string) => setForm(f => ({ ...f, vitals: { ...f.vitals, [k]: v || undefined } }));

  const addPrescription = () => {
    if (!form.pxMed.trim()) return;
    setForm(f => ({
      ...f,
      prescriptions: [...(f.prescriptions ?? []), { medication: f.pxMed, dosage: f.pxDose, frequency: f.pxFreq, duration: f.pxDur, instructions: f.pxNote }],
      pxMed: '', pxDose: '', pxFreq: '', pxDur: '', pxNote: '',
    }));
  };

  const handleSubmit = async () => {
    setError(''); setLoading(true);
    try {
      const { pxMed, pxDose, pxFreq, pxDur, pxNote, ...payload } = form;
      if (editRecord) {
        const r = await updatePatientRecord(patientId, editRecord._id, payload);
        onSuccess(r.record);
      } else {
        const r = await createPatientRecord(patientId, payload);
        onSuccess(r.record);
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Erreur lors de l\'enregistrement.');
    } finally {
      setLoading(false);
    }
  };

  const recordTypes = Object.entries(RECORD_TYPE_LABELS).map(([v, l]) => ({ value: v, label: l }));

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', backdropFilter: 'blur(4px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 680, maxHeight: '92vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>{editRecord ? 'Modifier la consultation' : 'Nouvelle consultation'}</h2>
          <button onClick={onClose} style={{ width: 30, height: 30, borderRadius: 7, background: 'var(--neutral-100)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}>
          {error && <div style={{ padding: '10px 14px', background: 'var(--danger-50)', border: '1px solid var(--danger-100)', borderRadius: 8, fontSize: 13, color: 'var(--danger-700)' }}>{error}</div>}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Field label="Type">
              <Select value={form.type} onChange={set('type')} options={recordTypes}/>
            </Field>
            <Field label="Date">
              <Input value={form.date ?? ''} onChange={set('date')} type="date"/>
            </Field>
          </div>

          <Field label="Motif principal">
            <Input value={form.chiefComplaint ?? ''} onChange={set('chiefComplaint')} placeholder="ex. Douleurs thoraciques, Fièvre..."/>
          </Field>

          {/* Constantes vitales */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.05em', marginBottom: 10 }}>CONSTANTES VITALES</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
              {[
                { k: 'bloodPressure', l: 'Tension (ex. 120/80)', ph: '120/80' },
                { k: 'heartRate',     l: 'Fréq. card. (bpm)',     ph: '75' },
                { k: 'temperature',   l: 'Température (°C)',       ph: '37.2' },
                { k: 'weight',        l: 'Poids (kg)',              ph: '70' },
                { k: 'height',        l: 'Taille (cm)',             ph: '170' },
                { k: 'oxygenSaturation', l: 'SpO2 (%)',            ph: '98' },
                { k: 'bloodGlucose',  l: 'Glycémie (g/L)',         ph: '1.0' },
              ].map(v => (
                <label key={v.k} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--neutral-600)' }}>{v.l}</span>
                  <input value={(form.vitals as Record<string, unknown>)?.[v.k] as string ?? ''} onChange={e => setVital(v.k)(e.target.value)}
                    placeholder={v.ph}
                    style={{ border: '1.5px solid var(--neutral-200)', borderRadius: 8, padding: '7px 10px', fontSize: 13, outline: 'none', fontFamily: 'inherit' }}
                  />
                </label>
              ))}
            </div>
          </div>

          <Field label="Diagnostic">
            <textarea value={form.diagnosis ?? ''} onChange={e => set('diagnosis')(e.target.value)} rows={2}
              placeholder="Diagnostic clinique..."
              style={{ width: '100%', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '10px 14px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit', resize: 'vertical', boxSizing: 'border-box' }}
            />
          </Field>

          <Field label="Traitement">
            <textarea value={form.treatment ?? ''} onChange={e => set('treatment')(e.target.value)} rows={2}
              placeholder="Traitement prescrit, actes réalisés..."
              style={{ width: '100%', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '10px 14px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit', resize: 'vertical', boxSizing: 'border-box' }}
            />
          </Field>

          {/* Prescriptions */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.05em', marginBottom: 10 }}>ORDONNANCE</div>
            {(form.prescriptions ?? []).length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                {(form.prescriptions ?? []).map((px, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--primary-50)', borderRadius: 8, fontSize: 13 }}>
                    <span><strong>{px.medication}</strong> — {px.dosage}, {px.frequency}, {px.duration}</span>
                    <button type="button" onClick={() => setForm(f => ({ ...f, prescriptions: (f.prescriptions ?? []).filter((_, j) => j !== i) }))}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--danger-500)', fontSize: 16, lineHeight: 1 }}>×</button>
                  </div>
                ))}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr', gap: 8 }}>
              <Input value={form.pxMed}  onChange={set('pxMed')}  placeholder="Médicament*"/>
              <Input value={form.pxDose} onChange={set('pxDose')} placeholder="Dosage"/>
              <Input value={form.pxFreq} onChange={set('pxFreq')} placeholder="Fréquence"/>
              <Input value={form.pxDur}  onChange={set('pxDur')}  placeholder="Durée"/>
            </div>
            <button type="button" onClick={addPrescription}
              style={{ marginTop: 8, padding: '7px 16px', borderRadius: 8, border: '1.5px dashed var(--primary-300)', background: 'transparent', color: 'var(--primary-600)', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
              + Ajouter à l'ordonnance
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Field label="Date de suivi (prochain RDV)">
              <Input value={form.followUpDate ?? ''} onChange={set('followUpDate')} type="date"/>
            </Field>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, paddingBottom: 2 }}>
              <input type="checkbox" id="confidential" checked={form.isConfidential} onChange={e => set('isConfidential')(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: 'var(--primary-600)', cursor: 'pointer' }}/>
              <label htmlFor="confidential" style={{ fontSize: 13, color: 'var(--neutral-700)', cursor: 'pointer' }}>Consultation confidentielle</label>
            </div>
          </div>

          <Field label="Notes complémentaires">
            <textarea value={form.notes ?? ''} onChange={e => set('notes')(e.target.value)} rows={2}
              placeholder="Observations, recommandations..."
              style={{ width: '100%', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '10px 14px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit', resize: 'vertical', boxSizing: 'border-box' }}
            />
          </Field>
        </div>

        <div style={{ padding: '14px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="secondary" onClick={onClose} size="md">Annuler</Button>
          <Button variant="primary" onClick={handleSubmit} loading={loading} size="md">
            {loading ? 'Enregistrement…' : editRecord ? 'Enregistrer' : 'Créer la consultation'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Boutons actions document (téléchargement authentifié + suppression) ──────
