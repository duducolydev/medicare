import React, { useState, useEffect } from 'react';
import { Button, Badge } from '../components/ui';
import Icon from '../components/ui/Icon';
import { downloadDocumentFile } from '../services/patients';
import {
  createConsultation, getConsultationByAppointment,
  type PrescriptionRow, type ConsultationVitals,
} from '../services/consultations';
import { getDrugs, type Drug } from '../services/pharmacy';
import type { AgendaAppointment } from '../services/agenda';
import type { PatientDocument } from '../types';

// ── Helpers ───────────────────────────────────────────────────────────────────

const EMPTY_RX: PrescriptionRow = { medication: '', dosage: '', frequency: '', duration: '', instructions: '' };

const fmtBytes = (b: number) =>
  b >= 1_048_576 ? `${(b / 1_048_576).toFixed(1)} Mo`
  : b >= 1024    ? `${Math.round(b / 1024)} Ko`
  : `${b} o`;

const inputStyle: React.CSSProperties = {
  width: '100%', border: '1.5px solid #e5e7eb', borderRadius: 10,
  padding: '9px 12px', fontSize: 13.5, fontFamily: 'inherit',
  outline: 'none', boxSizing: 'border-box', resize: 'vertical',
};

const inputFocus = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
  (e.currentTarget.style.borderColor = '#1d4ed8');
const inputBlur  = (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
  (e.currentTarget.style.borderColor = '#e5e7eb');

// ── Section label ─────────────────────────────────────────────────────────────

const SL: React.FC<{ icon: string; label: string; color?: string; bg?: string }> = ({
  icon, label, color = '#1d4ed8', bg = '#eff6ff',
}) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, marginTop: 4 }}>
    <div style={{ width: 28, height: 28, borderRadius: 8, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <Icon name={icon} size={14} color={color}/>
    </div>
    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
  </div>
);

// ── Sous-composant — grille constantes ────────────────────────────────────────

const VitalsGrid: React.FC<{
  vitals: ConsultationVitals;
  onChange: (v: ConsultationVitals) => void;
}> = ({ vitals, onChange }) => {
  const set = <K extends keyof ConsultationVitals>(k: K, v: ConsultationVitals[K]) =>
    onChange({ ...vitals, [k]: v });

  const fields: { key: keyof ConsultationVitals; label: string; unit: string; type: 'text' | 'number' }[] = [
    { key: 'bloodPressure',    label: 'Tension',      unit: 'mmHg', type: 'text'   },
    { key: 'heartRate',        label: 'Pouls',         unit: 'bpm',  type: 'number' },
    { key: 'temperature',      label: 'Température',   unit: '°C',   type: 'number' },
    { key: 'oxygenSaturation', label: 'SpO2',          unit: '%',    type: 'number' },
    { key: 'weight',           label: 'Poids',          unit: 'kg',   type: 'number' },
    { key: 'height',           label: 'Taille',         unit: 'cm',   type: 'number' },
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
      {fields.map(f => (
        <div key={f.key}>
          <label style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', display: 'block', marginBottom: 4 }}>
            {f.label}
          </label>
          <div style={{ display: 'flex', alignItems: 'center', border: '1.5px solid #e5e7eb', borderRadius: 8, overflow: 'hidden' }}>
            <input
              type={f.type}
              value={(vitals[f.key] as string | number | undefined) ?? ''}
              onChange={e => set(f.key, f.type === 'number' ? (e.target.value ? Number(e.target.value) : undefined) : e.target.value || undefined)}
              onFocus={inputFocus} onBlur={inputBlur}
              style={{ flex: 1, border: 'none', outline: 'none', padding: '7px 10px', fontSize: 13, fontFamily: 'var(--font-mono)', background: 'transparent' }}
            />
            <span style={{ padding: '0 8px', fontSize: 10.5, color: '#9ca3af', background: '#f9fafb', height: '100%', display: 'flex', alignItems: 'center', borderLeft: '1px solid #e5e7eb' }}>{f.unit}</span>
          </div>
        </div>
      ))}
    </div>
  );
};

// ── Prescriptions ─────────────────────────────────────────────────────────────

/**
 * Champ « Médicament » relié au catalogue Pharmacie.
 * Choisir une entrée du catalogue permet de délivrer l'ordonnance sans ressaisie.
 * La saisie libre reste possible pour un produit hors catalogue.
 */
const DrugPicker: React.FC<{
  value: string;
  drugId?: string | null;
  catalog: Drug[];
  onPick: (drug: Drug) => void;
  onFreeText: (text: string) => void;
}> = ({ value, drugId, catalog, onPick, onFreeText }) => {
  const [open, setOpen] = useState(false);
  const q = value.trim().toLowerCase();
  const matches = q.length < 2 ? [] : catalog
    .filter(d => d.name.toLowerCase().includes(q) || (d.brandName ?? '').toLowerCase().includes(q))
    .slice(0, 6);

  return (
    <div style={{ position: 'relative' }}>
      <label style={{ fontSize: 10.5, fontWeight: 600, color: '#9ca3af', display: 'block', marginBottom: 4 }}>
        Médicament *
        {drugId
          ? <span style={{ color: '#16a34a', fontWeight: 700, marginLeft: 6 }}>· catalogue</span>
          : value.trim() ? <span style={{ color: '#d97706', fontWeight: 700, marginLeft: 6 }}>· hors catalogue</span> : null}
      </label>
      <input value={value}
        onChange={e => { onFreeText(e.target.value); setOpen(true); }}
        onFocus={e => { inputFocus(e); setOpen(true); }}
        onBlur={e => { inputBlur(e); setTimeout(() => setOpen(false), 150); }}
        placeholder="Amoxicilline 500 mg"
        style={{ ...inputStyle, padding: '7px 10px', fontSize: 12.5 }}
      />
      {open && matches.length > 0 && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 30, background: 'white', border: '1.5px solid #e5e7eb', borderRadius: 10, marginTop: 3, boxShadow: '0 8px 24px rgba(0,0,0,0.12)', overflow: 'hidden' }}>
          {matches.map(d => (
            <button key={d._id} type="button"
              onMouseDown={e => { e.preventDefault(); onPick(d); setOpen(false); }}
              style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px', border: 'none', background: 'white', cursor: 'pointer', fontSize: 12.5, fontFamily: 'inherit' }}>
              <span style={{ fontWeight: 600, color: '#111827' }}>{d.name}</span>
              {d.dosage && <span style={{ color: '#6b7280' }}> {d.dosage}</span>}
              <span style={{ color: '#9ca3af', fontSize: 11 }}> · {d.formLabel ?? d.form}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const PrescriptionsEditor: React.FC<{
  rows: PrescriptionRow[];
  onChange: (rows: PrescriptionRow[]) => void;
  catalog: Drug[];
}> = ({ rows, onChange, catalog }) => {
  const set = (i: number, k: keyof PrescriptionRow, v: string | number | null) => {
    const next = [...rows];
    next[i] = { ...next[i], [k]: v };
    onChange(next);
  };
  const patch = (i: number, values: Partial<PrescriptionRow>) => {
    const next = [...rows];
    next[i] = { ...next[i], ...values };
    onChange(next);
  };

  return (
    <div>
      {rows.map((row, i) => {
        const drugId = typeof row.drug === 'object' && row.drug ? row.drug._id : (row.drug as string | undefined);
        return (
        <div key={i} style={{ border: '1.5px solid #e5e7eb', borderRadius: 12, padding: '12px 14px', marginBottom: 10, background: '#fafafa', position: 'relative' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280' }}>MÉDICAMENT {i + 1}</span>
            {rows.length > 1 && (
              <button type="button" onClick={() => onChange(rows.filter((_, j) => j !== i))}
                style={{ width: 22, height: 22, borderRadius: 6, background: '#fee2e2', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="x" size={11} color="#dc2626"/>
              </button>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr 0.7fr', gap: 8, marginBottom: 8 }}>
            <DrugPicker
              value={row.medication ?? ''}
              drugId={drugId}
              catalog={catalog}
              onPick={d => patch(i, {
                medication: `${d.name}${d.dosage ? ` ${d.dosage}` : ''}`,
                drug: d._id,
                quantity: row.quantity ?? 1,
              })}
              // Saisie manuelle : on détache la ligne du catalogue
              onFreeText={text => patch(i, { medication: text, drug: null })}
            />
            {([
              { k: 'dosage',     l: 'Posologie *',   p: '1 cp × 3/j' },
              { k: 'frequency',  l: 'Fréquence',     p: '3 fois par jour' },
              { k: 'duration',   l: 'Durée',         p: '7 jours' },
            ] as { k: keyof PrescriptionRow; l: string; p: string }[]).map(f => (
              <div key={f.k}>
                <label style={{ fontSize: 10.5, fontWeight: 600, color: '#9ca3af', display: 'block', marginBottom: 4 }}>{f.l}</label>
                <input value={(row[f.k] as string) ?? ''} onChange={e => set(i, f.k, e.target.value)}
                  placeholder={f.p} onFocus={inputFocus} onBlur={inputBlur}
                  style={{ ...inputStyle, padding: '7px 10px', fontSize: 12.5 }}
                />
              </div>
            ))}
            {/* Quantité : nécessaire pour délivrer depuis l'ordonnance */}
            <div>
              <label style={{ fontSize: 10.5, fontWeight: 600, color: '#9ca3af', display: 'block', marginBottom: 4 }}>Qté</label>
              <input type="number" min={1} value={row.quantity ?? ''}
                onChange={e => set(i, 'quantity', e.target.value ? Number(e.target.value) : null)}
                disabled={!drugId} title={drugId ? 'Quantité à délivrer' : 'Choisissez un médicament du catalogue'}
                placeholder="—" onFocus={inputFocus} onBlur={inputBlur}
                style={{ ...inputStyle, padding: '7px 10px', fontSize: 12.5, background: drugId ? 'white' : '#f3f4f6' }}
              />
            </div>
          </div>
          <div>
            <label style={{ fontSize: 10.5, fontWeight: 600, color: '#9ca3af', display: 'block', marginBottom: 4 }}>Instructions (optionnel)</label>
            <input value={row.instructions ?? ''} onChange={e => set(i, 'instructions', e.target.value)}
              placeholder="Ex: à prendre pendant les repas" onFocus={inputFocus} onBlur={inputBlur}
              style={{ ...inputStyle, padding: '7px 10px', fontSize: 12.5 }}
            />
          </div>
        </div>
        );
      })}
      <button type="button" onClick={() => onChange([...rows, { ...EMPTY_RX }])}
        style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 14px', borderRadius: 10, border: '1.5px dashed #d1d5db', background: 'white', cursor: 'pointer', fontSize: 13, color: '#374151', fontWeight: 600, width: '100%', justifyContent: 'center' }}>
        <Icon name="plus" size={13} color="#6b7280"/>
        Ajouter un médicament
      </button>
    </div>
  );
};

// ── Documents générés ─────────────────────────────────────────────────────────

const DOC_TYPE_COLOR: Record<string, string> = {
  'compte-rendu': '#1d4ed8', 'ordonnance': '#059669',
};
const DOC_TYPE_ICON: Record<string, string> = {
  'compte-rendu': 'file', 'ordonnance': 'pill',
};

const GeneratedDocsList: React.FC<{ docs: PatientDocument[] }> = ({ docs }) => {
  const [dlId, setDlId] = useState<string | null>(null);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
      {docs.map(doc => {
        const color = DOC_TYPE_COLOR[doc.type] ?? '#6b7280';
        const icon  = DOC_TYPE_ICON[doc.type]  ?? 'file';
        return (
          <div key={doc._id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 12, border: '1.5px solid #e5e7eb', background: 'white' }}>
            <div style={{ width: 34, height: 34, borderRadius: 9, background: `${color}16`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icon name={icon} size={15} color={color}/>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{doc.title}</div>
              <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>PDF · {fmtBytes(doc.size)}</div>
            </div>
            <button
              onClick={async () => { setDlId(doc._id); try { await downloadDocumentFile(doc); } finally { setDlId(null); } }}
              disabled={dlId === doc._id}
              style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 8, background: `${color}12`, border: 'none', color, fontWeight: 600, fontSize: 12, cursor: dlId === doc._id ? 'wait' : 'pointer', flexShrink: 0 }}
            >
              <Icon name="download" size={12} color={color}/>
              {dlId === doc._id ? '…' : 'Télécharger'}
            </button>
          </div>
        );
      })}
    </div>
  );
};

// ── Modal principal ───────────────────────────────────────────────────────────

interface Props {
  appt:      AgendaAppointment;
  onClose:   () => void;
  onSaved:   (appt: AgendaAppointment) => void;
  /** 'inline' : pas d'overlay ni de position fixe — s'intègre dans un conteneur parent */
  variant?:  'modal' | 'inline';
}

export default function ConsultationModal({ appt, onClose, onSaved, variant = 'modal' }: Props) {
  const [step, setStep] = useState<'form' | 'success'>('form');

  const [vitals,         setVitals]         = useState<ConsultationVitals>({});
  const [chiefComplaint, setChiefComplaint] = useState(appt.motif);
  const [symptoms,       setSymptoms]       = useState('');
  const [examination,    setExamination]    = useState('');
  const [diagnosis,      setDiagnosis]      = useState('');
  const [treatment,      setTreatment]      = useState('');
  const [prescriptions,  setPrescriptions]  = useState<PrescriptionRow[]>([{ ...EMPTY_RX }]);
  // Catalogue Pharmacie, pour relier les ordonnances aux médicaments en stock.
  // Échec silencieux : la prescription en texte libre reste possible.
  const [drugCatalog,    setDrugCatalog]    = useState<Drug[]>([]);
  useEffect(() => {
    getDrugs().then(r => setDrugCatalog(r.drugs ?? [])).catch(() => setDrugCatalog([]));
  }, []);
  const [notes,          setNotes]          = useState('');
  const [followUpDate,   setFollowUpDate]   = useState('');
  const [docType,        setDocType]        = useState<'consultation' | 'teleconsultation'>('consultation');

  const [saving,         setSaving]         = useState(false);
  const [error,          setError]          = useState('');
  const [generatedDocs,  setGeneratedDocs]  = useState<PatientDocument[]>([]);

  // Pré-remplir avec consultation existante si elle existe
  useEffect(() => {
    getConsultationByAppointment(appt._id).then(c => {
      if (!c) return;
      if (c.vitals)        setVitals(c.vitals as ConsultationVitals);
      if (c.chiefComplaint) setChiefComplaint(c.chiefComplaint);
      if (c.diagnosis)     setDiagnosis(c.diagnosis);
      if (c.notes)         setNotes(c.notes);
      if (c.prescriptions?.length) setPrescriptions(c.prescriptions as PrescriptionRow[]);
      if (c.followUpDate)  setFollowUpDate(new Date(c.followUpDate).toISOString().split('T')[0]);
    }).catch(() => {});
    setDocType(appt.type === 'teleconsultation' ? 'teleconsultation' : 'consultation');
  }, [appt._id]);

  const handleSave = async () => {
    if (!diagnosis.trim()) { setError('Le diagnostic est requis.'); return; }

    // Détecter les prescriptions incomplètes (médicament renseigné mais champ requis vide)
    const incompleteRx = prescriptions.filter(p =>
      p.medication.trim() && (!p.dosage.trim() || !p.duration.trim())
    );
    if (incompleteRx.length > 0) {
      setError('Certaines prescriptions sont incomplètes : veuillez renseigner la posologie et la durée.');
      return;
    }

    setError(''); setSaving(true);
    try {
      const cleanRx = prescriptions
        .filter(p => p.medication.trim() && p.dosage.trim() && p.duration.trim())
        .map(p => ({
          ...p,
          // N'envoyer que l'identifiant du médicament, jamais l'objet peuplé
          drug: typeof p.drug === 'object' && p.drug ? p.drug._id : (p.drug || undefined),
        }));
      const { consultation, documents } = await createConsultation({
        appointmentId:  appt._id,
        type:           docType,
        vitals:         Object.values(vitals).some(Boolean) ? vitals : undefined,
        chiefComplaint: chiefComplaint.trim() || undefined,
        symptoms:       symptoms.trim()       || undefined,
        examination:    examination.trim()    || undefined,
        diagnosis:      diagnosis.trim(),
        treatment:      treatment.trim()      || undefined,
        prescriptions:  cleanRx,
        notes:          notes.trim()          || undefined,
        followUpDate:   followUpDate          || undefined,
      });

      setGeneratedDocs(documents);
      // Mettre à jour le RDV affiché dans l'agenda
      onSaved({ ...appt, status: 'completed' });
      void consultation;
      setStep('success');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Erreur lors de l\'enregistrement.');
    } finally { setSaving(false); }
  };

  const name = `${appt.patient.user.firstName} ${appt.patient.user.lastName}`;

  const panelStyle: React.CSSProperties = variant === 'inline'
    ? { display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: 'white' }
    : { position: 'fixed', right: 0, top: 0, bottom: 0, width: 580, background: 'white', zIndex: 61, display: 'flex', flexDirection: 'column', boxShadow: '-10px 0 60px rgba(0,0,0,0.15)' };

  const panel = (
    <div style={panelStyle}>

      {/* Header — masqué en inline (l'appelant affiche déjà les infos patient) */}
      {variant === 'modal' && (
        <div style={{ padding: '16px 24px', borderBottom: '1px solid #f3f4f6', display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0, background: 'linear-gradient(160deg,#eff6ff 0%,white 100%)' }}>
          <div style={{ width: 42, height: 42, borderRadius: 12, background: 'var(--primary-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon name="stethoscope" size={20} color="white"/>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700 }}>Consultation</div>
            <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 1 }}>{name} · Dr. {appt.doctor.user.lastName}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Badge tone={appt.type === 'teleconsultation' ? 'teal' : 'primary'} size="sm">
              {appt.type === 'teleconsultation' ? 'Téléconsultation' : 'Présentiel'}
            </Badge>
            <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 8, background: '#f3f4f6', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={16}/>
            </button>
          </div>
        </div>
      )}

      {/* ── Succès ── */}
      {step === 'success' && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '32px 24px' }}>
          <div style={{ width: 64, height: 64, borderRadius: 18, background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
            <Icon name="check-circle" size={32} color="#16a34a"/>
          </div>
          <div style={{ fontSize: 20, fontWeight: 700, color: '#111827', marginBottom: 6 }}>Consultation enregistrée</div>
          <div style={{ fontSize: 14, color: '#6b7280', textAlign: 'center', marginBottom: 28 }}>
            Le compte-rendu a été généré automatiquement.
            {generatedDocs.some(d => d.type === 'ordonnance') && ' L\'ordonnance est disponible ci-dessous.'}
          </div>
          {generatedDocs.length > 0 && (
            <div style={{ width: '100%', maxWidth: 460 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#374151', marginBottom: 8 }}>DOCUMENTS GÉNÉRÉS</div>
              <GeneratedDocsList docs={generatedDocs}/>
            </div>
          )}
          <div style={{ marginTop: 28 }}>
            <Button variant="secondary" size="md" onClick={onClose}>Fermer</Button>
          </div>
        </div>
      )}

      {/* ── Formulaire ── */}
      {step === 'form' && (
        <>
          <div style={{ flex: 1, overflow: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 18 }}>
            {error && (
              <div style={{ padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, fontSize: 13, color: '#b91c1c', display: 'flex', gap: 8 }}>
                <Icon name="alert" size={14} color="#dc2626"/>{error}
              </div>
            )}

            {/* Constantes vitales */}
            <section>
              <SL icon="activity" label="Constantes vitales" color="#0d9488" bg="#f0fdfa"/>
              <VitalsGrid vitals={vitals} onChange={setVitals}/>
            </section>

            {/* Anamnèse */}
            <section>
              <SL icon="message-circle" label="Anamnèse" color="#7c3aed" bg="#f5f3ff"/>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 }}>Motif de consultation</label>
                  <input value={chiefComplaint} onChange={e => setChiefComplaint(e.target.value)}
                    onFocus={inputFocus} onBlur={inputBlur} style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 }}>Symptômes</label>
                  <textarea value={symptoms} onChange={e => setSymptoms(e.target.value)}
                    rows={3} placeholder="Description des symptômes rapportés par le patient…"
                    onFocus={inputFocus} onBlur={inputBlur} style={inputStyle}
                  />
                </div>
              </div>
            </section>

            {/* Examen clinique */}
            <section>
              <SL icon="search" label="Examen clinique" color="#d97706" bg="#fffbeb"/>
              <textarea value={examination} onChange={e => setExamination(e.target.value)}
                rows={3} placeholder="Résultats de l'examen clinique…"
                onFocus={inputFocus} onBlur={inputBlur} style={inputStyle}
              />
            </section>

            {/* Diagnostic */}
            <section>
              <SL icon="zap" label="Diagnostic *" color="#dc2626" bg="#fef2f2"/>
              <textarea value={diagnosis} onChange={e => setDiagnosis(e.target.value)}
                rows={2} placeholder="Diagnostic retenu…"
                onFocus={inputFocus} onBlur={inputBlur}
                style={{ ...inputStyle, borderColor: !diagnosis.trim() ? '#fca5a5' : '#e5e7eb' }}
              />
            </section>

            {/* Traitement */}
            <section>
              <SL icon="bandage" label="Traitement" color="#0d9488" bg="#f0fdfa"/>
              <textarea value={treatment} onChange={e => setTreatment(e.target.value)}
                rows={2} placeholder="Plan de traitement non médicamenteux, conseils…"
                onFocus={inputFocus} onBlur={inputBlur} style={inputStyle}
              />
            </section>

            {/* Prescriptions */}
            <section>
              <SL icon="pill" label="Ordonnance" color="#059669" bg="#f0fdf4"/>
              <PrescriptionsEditor rows={prescriptions} onChange={setPrescriptions} catalog={drugCatalog}/>
            </section>

            {/* Notes + suivi */}
            <section>
              <SL icon="notes" label="Notes & suivi" color="#6b7280" bg="#f9fafb"/>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <textarea value={notes} onChange={e => setNotes(e.target.value)}
                  rows={2} placeholder="Observations, recommandations, consignes de suivi…"
                  onFocus={inputFocus} onBlur={inputBlur} style={inputStyle}
                />
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 5 }}>
                    Date de prochain RDV (optionnel)
                  </label>
                  <input type="date" value={followUpDate} onChange={e => setFollowUpDate(e.target.value)}
                    onFocus={inputFocus} onBlur={inputBlur} style={{ ...inputStyle, width: '50%' }}
                  />
                </div>
              </div>
            </section>

            {/* Type consultation */}
            <section>
              <SL icon="settings" label="Type de consultation" color="#6b7280" bg="#f9fafb"/>
              <div style={{ display: 'flex', gap: 8 }}>
                {(['consultation', 'teleconsultation'] as const).map(t => (
                  <button key={t} type="button" onClick={() => setDocType(t)}
                    style={{ flex: 1, padding: '9px 14px', borderRadius: 10, border: `2px solid ${docType === t ? 'var(--primary-700)' : '#e5e7eb'}`, background: docType === t ? 'var(--primary-50)' : 'white', color: docType === t ? 'var(--primary-700)' : '#6b7280', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
                    {t === 'consultation' ? 'Présentiel' : 'Téléconsultation'}
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Footer */}
          <div style={{ padding: '12px 20px', borderTop: '1px solid #f3f4f6', display: 'flex', flexDirection: 'column', gap: 8, flexShrink: 0, background: 'white' }}>
            <Button variant="primary" size="md" loading={saving} onClick={handleSave} fullWidth>
              {saving ? 'Enregistrement…' : 'Enregistrer et générer les PDF'}
            </Button>
            {variant === 'modal' && (
              <Button variant="secondary" size="md" onClick={onClose} fullWidth>Annuler</Button>
            )}
          </div>
        </>
      )}
    </div>
  );

  if (variant === 'inline') return panel;

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 60, backdropFilter: 'blur(3px)' }}/>
      {panel}
    </>
  );
}
