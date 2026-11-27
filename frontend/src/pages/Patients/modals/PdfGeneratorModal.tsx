import { useState } from 'react';
import { Button } from '../../../components/ui';
import Icon from '../../../components/ui/Icon';
import { generateDocument } from '../../../services/patients';
import type { PatientDocument } from '../../../types';
import { Field, Input } from '../shared';

interface MedLine  { name: string; dosage: string; duration: string; instructions: string }
interface TestLine { name: string; code: string }

export default function PdfGeneratorModal({ patientId, type, onClose, onSuccess }: {
  patientId: string;
  type: 'ordonnance' | 'analyse';
  onClose: () => void;
  onSuccess: (doc: PatientDocument) => void;
}) {
  const isOrdonnance = type === 'ordonnance';
  const [title,    setTitle]    = useState(isOrdonnance ? 'Ordonnance' : "Demande d'analyses");
  const [meds,     setMeds]     = useState<MedLine[]>([{ name: '', dosage: '', duration: '', instructions: '' }]);
  const [tests,    setTests]    = useState<TestLine[]>([{ name: '', code: '' }]);
  const [reason,   setReason]   = useState('');
  const [urgency,  setUrgency]  = useState<'normal' | 'urgent' | 'stat'>('normal');
  const [notes,    setNotes]    = useState('');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');

  const updateMed  = (i: number, k: keyof MedLine,  v: string) => setMeds(ms  => ms.map((m, j)  => j === i ? { ...m,  [k]: v } : m));
  const updateTest = (i: number, k: keyof TestLine, v: string) => setTests(ts => ts.map((t, j) => j === i ? { ...t, [k]: v } : t));

  const handleGenerate = async () => {
    if (isOrdonnance && !meds.some(m => m.name.trim()))  { setError('Ajoutez au moins un médicament.'); return; }
    if (!isOrdonnance && !tests.some(t => t.name.trim())) { setError('Ajoutez au moins une analyse.');  return; }
    setLoading(true); setError('');
    try {
      const r = isOrdonnance
        ? await generateDocument({ patientId, type: 'ordonnance', title, data: {
            medications: meds.filter(m => m.name.trim()),
            notes: notes || undefined,
          }})
        : await generateDocument({ patientId, type: 'analyse', title, data: {
            tests: tests.filter(t => t.name.trim()).map(t => ({ name: t.name, code: t.code || undefined })),
            clinicalReason: reason || undefined,
            urgency,
            notes: notes || undefined,
          }});
      onSuccess(r.document);
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors de la génération du PDF.');
    } finally { setLoading(false); }
  };

  const rowStyle: React.CSSProperties = { display: 'grid', gap: 8, marginBottom: 8 };
  const smallInput = (val: string, ph: string, onChange: (v: string) => void, flex?: number) => (
    <input value={val} onChange={e => onChange(e.target.value)} placeholder={ph}
      style={{ flex: flex ?? 1, border: '1.5px solid var(--neutral-200)', borderRadius: 8, padding: '8px 10px', fontSize: 13, outline: 'none', fontFamily: 'inherit', minWidth: 0 }}
    />
  );

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, overflowY: 'auto' }}>
      <div style={{ background: 'white', borderRadius: 16, width: '100%', maxWidth: 620, padding: 28, margin: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
            {isOrdonnance ? '📋 Générer une ordonnance' : '🔬 Demande d\'analyses'}
          </h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 22, color: 'var(--neutral-400)', lineHeight: 1 }}>×</button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Field label="Titre du document">
            <Input value={title} onChange={setTitle} placeholder="Titre"/>
          </Field>

          {/* Ordonnance : médicaments */}
          {isOrdonnance && (
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--neutral-600)', marginBottom: 10 }}>MÉDICAMENTS</div>
              {meds.map((m, i) => (
                <div key={i} style={{ ...rowStyle, gridTemplateColumns: '1fr 1fr' }}>
                  <div style={{ gridColumn: '1/-1', display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--neutral-400)', minWidth: 18 }}>{i + 1}.</span>
                    {smallInput(m.name, 'Nom du médicament *', v => updateMed(i, 'name', v), 2)}
                    {smallInput(m.dosage, 'Dosage (ex: 500mg)', v => updateMed(i, 'dosage', v), 1)}
                    {meds.length > 1 && (
                      <button onClick={() => setMeds(ms => ms.filter((_, j) => j !== i))}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: 'var(--danger-400)', lineHeight: 1, padding: '0 4px' }}>×</button>
                    )}
                  </div>
                  <div style={{ gridColumn: '1/-1', display: 'flex', gap: 8, paddingLeft: 26 }}>
                    {smallInput(m.duration, 'Durée (ex: 7 jours)', v => updateMed(i, 'duration', v))}
                    {smallInput(m.instructions, 'Instructions (optionnel)', v => updateMed(i, 'instructions', v))}
                  </div>
                </div>
              ))}
              <button onClick={() => setMeds(ms => [...ms, { name: '', dosage: '', duration: '', instructions: '' }])}
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--primary-600)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600, padding: '6px 0' }}>
                <Icon name="plus" size={13}/> Ajouter un médicament
              </button>
            </div>
          )}

          {/* Analyses */}
          {!isOrdonnance && (
            <>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--neutral-600)', marginBottom: 10 }}>ANALYSES DEMANDÉES</div>
                {tests.map((t, i) => (
                  <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--neutral-400)', minWidth: 18 }}>{i + 1}.</span>
                    {smallInput(t.name, 'Nom de l\'analyse *', v => updateTest(i, 'name', v), 3)}
                    {smallInput(t.code, 'Code (optionnel)', v => updateTest(i, 'code', v), 1)}
                    {tests.length > 1 && (
                      <button onClick={() => setTests(ts => ts.filter((_, j) => j !== i))}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: 'var(--danger-400)', lineHeight: 1, padding: '0 4px' }}>×</button>
                    )}
                  </div>
                ))}
                <button onClick={() => setTests(ts => [...ts, { name: '', code: '' }])}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--primary-600)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600, padding: '6px 0' }}>
                  <Icon name="plus" size={13}/> Ajouter une analyse
                </button>
              </div>
              <Field label="Motif clinique">
                <textarea value={reason} onChange={e => setReason(e.target.value)}
                  placeholder="Contexte clinique justifiant la demande..." rows={2}
                  style={{ width: '100%', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '10px 14px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit', resize: 'vertical', boxSizing: 'border-box' }}
                />
              </Field>
              <Field label="Urgence">
                <div style={{ display: 'flex', gap: 10 }}>
                  {([['normal', 'Normale'], ['urgent', 'Urgent'], ['stat', 'STAT']] as const).map(([v, l]) => (
                    <label key={v} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', padding: '8px 14px', borderRadius: 8, border: `2px solid ${urgency === v ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: urgency === v ? 'var(--primary-50)' : 'white', fontSize: 13, fontWeight: urgency === v ? 700 : 500 }}>
                      <input type="radio" name="urgency" value={v} checked={urgency === v} onChange={() => setUrgency(v)} style={{ display: 'none' }}/>
                      {l}
                    </label>
                  ))}
                </div>
              </Field>
            </>
          )}

          <Field label="Observations / Notes">
            <textarea value={notes} onChange={e => setNotes(e.target.value)}
              placeholder="Observations complémentaires..." rows={2}
              style={{ width: '100%', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '10px 14px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit', resize: 'vertical', boxSizing: 'border-box' }}
            />
          </Field>

          {error && <div style={{ color: 'var(--danger-600)', fontSize: 13, padding: '8px 12px', background: 'var(--danger-50)', borderRadius: 8 }}>{error}</div>}

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', paddingTop: 4 }}>
            <Button variant="secondary" onClick={onClose}>Annuler</Button>
            <Button variant="primary" onClick={handleGenerate} loading={loading} icon="document">
              {loading ? 'Génération…' : 'Générer le PDF'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════
// DOSSIER PATIENT (vue détail)
// ════════════════════════════════════════════════════════════════════════
