import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Badge, Avatar, Button, Card } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import {
  adminGetAllPatients, adminGetPatient, adminCreatePatient,
  adminUpdatePatient, adminDeletePatient, adminReactivatePatient,
  adminResendWelcomeEmail, adminUploadPatientAvatar,
  getPatientRecords, createPatientRecord, updatePatientRecord, deletePatientRecord,
  getPatientAppointments,
  getPatientDocuments, uploadPatientDocument, deletePatientDocument,
  downloadDocumentFile, generateDocument,
  type CreatePatientPayload, type CreateRecordPayload,
} from '../services/patients';
import { calcAge } from '../services/dashboard';
import {
  getActiveLinkedPatients, getPatientEmergencies,
  type Emergency as EmergencyRecord, type ActiveEmergencyInfo,
} from '../services/emergency';
import { getPatientLabHistory, type LabRequest as LabRequestRecord } from '../services/laboratory';
import { getPatientDispensings, type Dispensing as DispensingRecord } from '../services/pharmacy';
import { getPatientInvoices, downloadInvoicePdf, type Invoice as InvoiceRecord } from '../services/billing';
import { getPatientImagingHistory, type ImagingRequest as ImagingRequestRecord } from '../services/imaging';
import type { Patient, MedicalRecord, Appointment, Doctor, PatientDocument, DocType } from '../types';
import { api } from '../services/api';
import { exportCSV, csvFilename } from '../utils/csv';
import { confirmDelete, confirmAction } from '../lib/confirm';

// ── Constantes ────────────────────────────────────────────────────────────────

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const GENDERS = [{ v: 'M', l: 'Homme' }, { v: 'F', l: 'Femme' }, { v: 'other', l: 'Autre' }];
const REGIONS_SN = ['Dakar', 'Thiès', 'Diourbel', 'Saint-Louis', 'Louga', 'Fatick', 'Kaolack', 'Kolda', 'Ziguinchor', 'Tambacounda', 'Matam', 'Kaffrine', 'Kédougou', 'Sédhiou'];
const RECORD_TYPE_LABELS: Record<string, string> = {
  consultation: 'Consultation', 'follow-up': 'Suivi', exam: 'Examen',
  teleconsultation: 'Téléconsultation', emergency: 'Urgence',
};
const RECORD_TYPE_TONES: Record<string, string> = {
  consultation: 'primary', 'follow-up': 'success', exam: 'info',
  teleconsultation: 'teal', emergency: 'danger',
};
const DOC_TYPE_OPTIONS: { value: DocType; label: string }[] = [
  { value: 'ordonnance',   label: 'Ordonnance' },
  { value: 'analyse',      label: "Résultats d'analyses" },
  { value: 'prescription', label: 'Prescription' },
  { value: 'imagerie',     label: 'Imagerie médicale' },
  { value: 'rapport',      label: 'Rapport médical' },
  { value: 'certificat',   label: 'Certificat médical' },
  { value: 'compte-rendu', label: 'Compte-rendu' },
  { value: 'autre',        label: 'Autre document' },
];
const DOC_TYPE_TONE: Record<string, string> = {
  ordonnance: 'primary', analyse: 'info', prescription: 'teal',
  imagerie: 'warning', rapport: 'neutral', certificat: 'success',
  'compte-rendu': 'neutral', autre: 'neutral',
};
function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
}
const APT_STATUS_LABEL: Record<string, string> = {
  pending: 'En attente', confirmed: 'Confirmé', completed: 'Terminé',
  cancelled: 'Annulé', 'no-show': 'Absent',
};
const APT_STATUS_TONE: Record<string, string> = {
  pending: 'warning', confirmed: 'success', completed: 'neutral',
  cancelled: 'danger', 'no-show': 'danger',
};

// ── Utilitaires ───────────────────────────────────────────────────────────────

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const fmtDatetime = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

function TagInput({ tags, onChange, placeholder }: { tags: string[]; onChange: (t: string[]) => void; placeholder?: string }) {
  const [val, setVal] = useState('');
  const add = () => {
    const v = val.trim();
    if (v && !tags.includes(v)) onChange([...tags, v]);
    setVal('');
  };
  return (
    <div style={{ border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '8px 12px', minHeight: 42, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
      {tags.map(t => (
        <span key={t} style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'var(--primary-50)', color: 'var(--primary-700)', borderRadius: 6, padding: '2px 8px', fontSize: 12.5, fontWeight: 600 }}>
          {t}
          <button type="button" onClick={() => onChange(tags.filter(x => x !== t))}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--primary-400)', padding: '0 0 0 2px', lineHeight: 1 }}>×</button>
        </span>
      ))}
      <input value={val} onChange={e => setVal(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } if (e.key === ',') { e.preventDefault(); add(); } }}
        onBlur={add}
        placeholder={tags.length === 0 ? placeholder : ''}
        style={{ border: 'none', outline: 'none', fontSize: 13, flex: 1, minWidth: 80, background: 'transparent', fontFamily: 'inherit' }}
      />
    </div>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)' }}>
        {label}{required && <span style={{ color: 'var(--danger-500)', marginLeft: 2 }}>*</span>}
      </span>
      {children}
    </label>
  );
}

function Input({ value, onChange, type = 'text', placeholder, required }: {
  value: string; onChange: (v: string) => void; type?: string; placeholder?: string; required?: boolean;
}) {
  return (
    <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} required={required}
      style={{ width: '100%', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '10px 14px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box', background: 'white' }}
    />
  );
}

function Select({ value, onChange, options, placeholder }: {
  value: string; onChange: (v: string) => void;
  options: { value: string; label: string }[]; placeholder?: string;
}) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)}
      style={{ width: '100%', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '10px 14px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit', background: 'white', appearance: 'auto' }}>
      {placeholder && <option value="">{placeholder}</option>}
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

// ════════════════════════════════════════════════════════════════════════
// MODAL : CRÉER / MODIFIER UN PATIENT
// ════════════════════════════════════════════════════════════════════════

interface PatientFormData {
  firstName: string; lastName: string; email: string; phone: string;
  dateOfBirth: string; gender: string;
  bloodGroup: string;
  allergies: string[]; chronicConditions: string[];
  doctors: string[];
  notes: string;
  insProvider: string; insMemberId: string; insCoverage: string; insExpiry: string;
  addrStreet: string; addrCity: string; addrRegion: string; addrCountry: string;
  emergName: string; emergPhone: string; emergRelation: string;
  isVip: boolean;
}

const emptyForm = (): PatientFormData => ({
  firstName: '', lastName: '', email: '', phone: '',
  dateOfBirth: '', gender: 'M',
  bloodGroup: '',
  allergies: [], chronicConditions: [],
  doctors: [],
  notes: '',
  insProvider: '', insMemberId: '', insCoverage: '0', insExpiry: '',
  addrStreet: '', addrCity: 'Dakar', addrRegion: '', addrCountry: 'Sénégal',
  emergName: '', emergPhone: '', emergRelation: '',
  isVip: false,
});

function CreatePatientModal({
  editPatient, onClose, onSuccess,
}: { editPatient?: Patient | null; onClose: () => void; onSuccess: (p: Patient) => void }) {
  const { user: currentUser } = useAuth();
  const isDoctor       = currentUser?.role === 'doctor';
  const canEditDoctors = !isDoctor;
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<PatientFormData>(() => {
    if (!editPatient) return emptyForm();
    const u = editPatient.user;
    const p = editPatient;
    return {
      firstName: u.firstName, lastName: u.lastName, email: u.email, phone: u.phone ?? '',
      dateOfBirth: p.dateOfBirth ? p.dateOfBirth.slice(0, 10) : '',
      gender: p.gender,
      bloodGroup: p.bloodGroup ?? '',
      allergies: p.allergies ?? [], chronicConditions: p.chronicConditions ?? [],
      doctors: (p.doctors ?? []).map(d => (d as unknown as { _id: string })._id ?? d),
      notes: p.notes ?? '',
      insProvider: p.insurance?.provider ?? '', insMemberId: p.insurance?.memberId ?? '',
      insCoverage: String(p.insurance?.coverage ?? 0), insExpiry: p.insurance?.expiryDate?.slice(0, 10) ?? '',
      addrStreet: p.address?.street ?? '', addrCity: p.address?.city ?? 'Dakar',
      addrRegion: p.address?.region ?? '', addrCountry: p.address?.country ?? 'Sénégal',
      emergName: p.emergencyContact?.name ?? '', emergPhone: p.emergencyContact?.phone ?? '',
      emergRelation: p.emergencyContact?.relationship ?? '',
      isVip: p.isVip,
    };
  });
  const [allDoctors, setAllDoctors] = useState<Doctor[]>([]);
  const [loading,    setLoading]    = useState(false);
  const [error,      setError]      = useState('');

  const set = (k: keyof PatientFormData) => (v: unknown) => setForm(f => ({ ...f, [k]: v }));

  useEffect(() => {
    api.get('/doctors').then(r => setAllDoctors(r.data.doctors)).catch(() => {});
  }, []);

  const steps = ['Identité', 'Médical', 'Assurance', 'Contact urgence'];

  const handleSubmit = async () => {
    setError('');
    setLoading(true);
    try {
      if (isDoctor && editPatient) {
        // Médecin : uniquement les champs médicaux
        const medPayload = {
          bloodGroup:        form.bloodGroup || undefined,
          allergies:         form.allergies,
          chronicConditions: form.chronicConditions,
          notes:             form.notes,
        };
        const r = await adminUpdatePatient(editPatient._id, medPayload as CreatePatientPayload);
        onSuccess(r.patient);
      } else {
        const payload: CreatePatientPayload = {
          email: form.email, firstName: form.firstName, lastName: form.lastName, phone: form.phone,
          dateOfBirth: form.dateOfBirth, gender: form.gender as 'M' | 'F' | 'other',
          bloodGroup: form.bloodGroup || undefined,
          allergies: form.allergies, chronicConditions: form.chronicConditions,
          doctors: form.doctors, notes: form.notes,
          insurance: { provider: form.insProvider, memberId: form.insMemberId, coverage: Number(form.insCoverage), expiryDate: form.insExpiry || undefined },
          address: { street: form.addrStreet, city: form.addrCity, region: form.addrRegion, country: form.addrCountry },
          emergencyContact: { name: form.emergName, phone: form.emergPhone, relationship: form.emergRelation },
          isVip: form.isVip,
        };
        if (editPatient) {
          const r = await adminUpdatePatient(editPatient._id, payload);
          onSuccess(r.patient);
        } else {
          const r = await adminCreatePatient(payload);
          onSuccess(r.patient);
        }
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Une erreur est survenue.');
    } finally {
      setLoading(false);
    }
  };

  const isCreate = !editPatient;
  const lastStep = isDoctor ? 1 : 3;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', backdropFilter: 'blur(4px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 640, maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,0.2)' }}>

        {/* Header */}
        <div style={{ padding: '24px 28px 20px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: 'var(--neutral-900)' }}>
              {isCreate ? 'Nouveau patient' : `Modifier — ${editPatient?.user.firstName} ${editPatient?.user.lastName}`}
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>
              {isCreate ? 'Un email avec les identifiants sera envoyé automatiquement.' : 'Modification du dossier patient.'}
            </p>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--neutral-100)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={16} color="var(--neutral-600)"/>
          </button>
        </div>

        {/* Steps indicator */}
        <div style={{ padding: '16px 28px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', gap: 8 }}>
          {steps.map((s, i) => (
            <button key={i} onClick={() => setStep(i)} style={{
              flex: 1, padding: '8px 4px', borderRadius: 8, border: 'none', cursor: 'pointer',
              background: step === i ? 'var(--primary-50)' : 'transparent',
              color: step === i ? 'var(--primary-700)' : i < step ? 'var(--teal-600)' : 'var(--neutral-400)',
              fontWeight: step === i ? 700 : 500, fontSize: 12.5, textAlign: 'center',
              transition: 'all 0.15s',
            }}>
              <span style={{ display: 'block', fontSize: 16, marginBottom: 2 }}>
                {i < step ? '✓' : `${i + 1}`}
              </span>
              {s}
            </button>
          ))}
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px 28px' }}>
          {error && (
            <div style={{ padding: '10px 14px', background: 'var(--danger-50)', border: '1px solid var(--danger-100)', borderRadius: 10, marginBottom: 20, fontSize: 13, color: 'var(--danger-700)' }}>
              {error}
            </div>
          )}

          {isDoctor && step !== 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 13px', borderRadius: 8, background: '#FFFBEB', border: '1px solid #FDE68A', fontSize: 12.5, color: '#92400E', marginBottom: 16 }}>
              🔒 Section en lecture seule — seul l'onglet <strong style={{ marginLeft: 2 }}>Médical</strong> est modifiable par le médecin.
            </div>
          )}

          {/* ── Étape 1 : Identité ── */}
          {step === 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, ...(isDoctor ? { opacity: 0.5, pointerEvents: 'none' as const } : {}) }}>
              <Field label="Prénom" required><Input value={form.firstName} onChange={set('firstName')} placeholder="ex. Awa" required/></Field>
              <Field label="Nom" required><Input value={form.lastName} onChange={set('lastName')} placeholder="ex. Sarr" required/></Field>
              <Field label="Email" required>
                <Input value={form.email} onChange={set('email')} type="email" placeholder="patient@email.sn" required/>
              </Field>
              <Field label="Téléphone"><Input value={form.phone} onChange={set('phone')} placeholder="+221 77 000 00 00"/></Field>
              <Field label="Date de naissance" required>
                <Input value={form.dateOfBirth} onChange={set('dateOfBirth')} type="date" required/>
              </Field>
              <Field label="Genre" required>
                <Select value={form.gender} onChange={set('gender')} options={GENDERS.map(g => ({ value: g.v, label: g.l }))}/>
              </Field>
              <Field label="Ville">
                <Select value={form.addrCity} onChange={set('addrCity')}
                  options={REGIONS_SN.map(r => ({ value: r, label: r }))} placeholder="Sélectionner..."/>
              </Field>
              <Field label="Adresse">
                <Input value={form.addrStreet} onChange={set('addrStreet')} placeholder="ex. Rue 10, Médina"/>
              </Field>
              <div style={{ gridColumn: '1/3', display: 'flex', alignItems: 'center', gap: 10 }}>
                <input type="checkbox" id="vip" checked={form.isVip} onChange={e => set('isVip')(e.target.checked)}
                  style={{ width: 16, height: 16, cursor: 'pointer', accentColor: 'var(--primary-600)' }}/>
                <label htmlFor="vip" style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)', cursor: 'pointer' }}>Patient VIP</label>
              </div>
            </div>
          )}

          {/* ── Étape 2 : Dossier médical ── */}
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <Field label="Groupe sanguin">
                <Select value={form.bloodGroup} onChange={set('bloodGroup')} placeholder="— Non renseigné —"
                  options={BLOOD_GROUPS.map(b => ({ value: b, label: b }))}/>
              </Field>
              <Field label="Allergies connues">
                <TagInput tags={form.allergies} onChange={set('allergies')} placeholder="Tapez et appuyez sur Entrée..."/>
              </Field>
              <Field label="Conditions chroniques">
                <TagInput tags={form.chronicConditions} onChange={set('chronicConditions')} placeholder="ex. Diabète type 2, Hypertension..."/>
              </Field>
              {canEditDoctors && (
                <Field label="Médecins traitants">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '10px 12px' }}>
                    {allDoctors.length === 0 && <div style={{ fontSize: 13, color: 'var(--neutral-400)' }}>Aucun médecin disponible</div>}
                    {allDoctors.map(d => (
                      <label key={d._id} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', padding: '4px 0' }}>
                        <input type="checkbox"
                          checked={form.doctors.includes(d._id)}
                          onChange={e => {
                            const next = e.target.checked
                              ? [...form.doctors, d._id]
                              : form.doctors.filter(id => id !== d._id);
                            set('doctors')(next);
                          }}
                          style={{ accentColor: 'var(--primary-600)' }}
                        />
                        <Avatar name={`${d.user.firstName} ${d.user.lastName}`} size={28}/>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>Dr. {d.user.firstName} {d.user.lastName}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--neutral-500)' }}>{d.specialty}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </Field>
              )}
              <Field label="Notes internes">
                <textarea value={form.notes} onChange={e => set('notes')(e.target.value)} rows={3}
                  placeholder="Observations, contexte particulier..."
                  style={{ width: '100%', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '10px 14px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit', resize: 'vertical', boxSizing: 'border-box' }}
                />
              </Field>
            </div>
          )}

          {/* ── Étape 3 : Assurance ── */}
          {step === 2 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, ...(isDoctor ? { opacity: 0.5, pointerEvents: 'none' as const } : {}) }}>
              <Field label="Assureur" ><Input value={form.insProvider}  onChange={set('insProvider')}  placeholder="ex. IPM, IPRES, NSIA..."/></Field>
              <Field label="N° de membre"><Input value={form.insMemberId} onChange={set('insMemberId')} placeholder="ex. IPM-2024-0042"/></Field>
              <Field label="Taux de couverture (%)">
                <Input value={form.insCoverage} onChange={set('insCoverage')} type="number" placeholder="0 – 100"/>
              </Field>
              <Field label="Date d'expiration">
                <Input value={form.insExpiry} onChange={set('insExpiry')} type="date"/>
              </Field>
            </div>
          )}

          {/* ── Étape 4 : Contact d'urgence ── */}
          {step === 3 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, ...(isDoctor ? { opacity: 0.5, pointerEvents: 'none' as const } : {}) }}>
              <div style={{ gridColumn: '1/3' }}>
                <Field label="Nom du contact d'urgence">
                  <Input value={form.emergName} onChange={set('emergName')} placeholder="ex. Ibrahima Sarr"/>
                </Field>
              </div>
              <Field label="Téléphone"><Input value={form.emergPhone}    onChange={set('emergPhone')}    placeholder="+221 77 000 00 00"/></Field>
              <Field label="Relation" ><Input value={form.emergRelation} onChange={set('emergRelation')} placeholder="ex. Époux(se), Parent..."/></Field>
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: '16px 28px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between' }}>
          <Button variant="secondary" onClick={() => step > 0 ? setStep(s => s - 1) : onClose()} size="md">
            {step === 0 ? 'Annuler' : 'Précédent'}
          </Button>
          {step < lastStep
            ? <Button variant="primary" onClick={() => setStep(s => s + 1)} size="md" iconRight="arrow-right">Suivant</Button>
            : <Button variant="primary" onClick={handleSubmit} loading={loading} size="md">
                {loading ? 'Enregistrement…' : isCreate ? 'Créer le patient' : 'Enregistrer'}
              </Button>
          }
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════
// MODAL : NOUVELLE CONSULTATION
// ════════════════════════════════════════════════════════════════════════

function RecordModal({ patientId, editRecord, onClose, onSuccess }: {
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

function DocActions({ doc, authUser, onDelete }: {
  doc: PatientDocument;
  authUser: { _id: string; role: string } | null;
  onDelete: () => void;
}) {
  const [dlLoading, setDlLoading] = useState(false);

  const handleDownload = async () => {
    setDlLoading(true);
    try {
      await downloadDocumentFile(doc);
    } catch {
      alert('Erreur lors du téléchargement.');
    } finally {
      setDlLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
      <button
        onClick={handleDownload}
        disabled={dlLoading}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 8, background: dlLoading ? 'var(--neutral-100)' : 'var(--primary-50)', color: 'var(--primary-700)', fontSize: 12.5, fontWeight: 600, border: '1px solid var(--primary-200)', cursor: dlLoading ? 'default' : 'pointer' }}
      >
        {dlLoading ? '…' : '↓ Télécharger'}
      </button>
      {(authUser?.role === 'admin' || doc.uploadedBy?._id === authUser?._id) && (
        <button
          onClick={async () => {
            if (!await confirmDelete('Supprimer ce document ?')) return;
            await deletePatientDocument(doc._id);
            onDelete();
          }}
          style={{ padding: '6px 10px', borderRadius: 8, background: 'var(--danger-50)', color: 'var(--danger-600)', fontSize: 12.5, fontWeight: 600, border: '1px solid var(--danger-200)', cursor: 'pointer' }}
        >
          ✕
        </button>
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════
// MODAL : AJOUTER UN DOCUMENT
// ════════════════════════════════════════════════════════════════════════

function DocUploadModal({ patientId, onClose, onSuccess }: {
  patientId: string;
  onClose: () => void;
  onSuccess: (doc: PatientDocument) => void;
}) {
  const [file,        setFile]        = useState<File | null>(null);
  const [type,        setType]        = useState<DocType>('autre');
  const [title,       setTitle]       = useState('');
  const [description, setDescription] = useState('');
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async () => {
    if (!file)         { setError('Sélectionnez un fichier.'); return; }
    if (!title.trim()) { setError('Le titre est requis.');     return; }
    setLoading(true); setError('');
    try {
      const r = await uploadPatientDocument(patientId, file, { type, title, description: description || undefined });
      onSuccess(r.document);
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors du téléversement.');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 16, width: '100%', maxWidth: 480, padding: 28 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Ajouter un document</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 22, color: 'var(--neutral-400)', lineHeight: 1 }}>×</button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Field label="Type">
            <Select value={type} onChange={v => setType(v as DocType)} options={DOC_TYPE_OPTIONS}/>
          </Field>
          <Field label="Titre" required>
            <Input value={title} onChange={setTitle} placeholder="Ex : Bilan sanguin 08/06/2026"/>
          </Field>
          <Field label="Description">
            <textarea value={description} onChange={e => setDescription(e.target.value)}
              placeholder="Notes optionnelles" rows={2}
              style={{ width: '100%', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '10px 14px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit', resize: 'vertical', boxSizing: 'border-box' }}
            />
          </Field>
          <Field label="Fichier" required>
            <div
              onClick={() => fileRef.current?.click()}
              style={{ border: `2px dashed ${file ? 'var(--primary-400)' : 'var(--neutral-300)'}`, borderRadius: 10, padding: '20px 16px', textAlign: 'center', cursor: 'pointer', background: file ? 'var(--primary-50)' : 'var(--neutral-50)' }}
            >
              {file ? (
                <div style={{ fontSize: 13.5, color: 'var(--primary-700)', fontWeight: 600 }}>
                  <div style={{ marginBottom: 4 }}>📄 {file.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--neutral-500)', fontWeight: 400 }}>{fmtSize(file.size)}</div>
                </div>
              ) : (
                <div style={{ fontSize: 13.5, color: 'var(--neutral-500)' }}>
                  <div style={{ fontSize: 26, marginBottom: 6 }}>📂</div>
                  <div style={{ fontWeight: 600 }}>Cliquer pour sélectionner</div>
                  <div style={{ fontSize: 12, marginTop: 4 }}>PDF, image, Word, Excel · Max 20 Mo</div>
                </div>
              )}
              <input ref={fileRef} type="file" style={{ display: 'none' }}
                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt"
                onChange={e => { const f = e.target.files?.[0]; if (f) setFile(f); }}
              />
            </div>
          </Field>
          {error && <div style={{ color: 'var(--danger-600)', fontSize: 13, padding: '8px 12px', background: 'var(--danger-50)', borderRadius: 8 }}>{error}</div>}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', paddingTop: 4 }}>
            <Button variant="secondary" onClick={onClose}>Annuler</Button>
            <Button variant="primary" onClick={handleSubmit} loading={loading}>
              {loading ? 'Téléversement…' : 'Ajouter'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════
// MODAL : GÉNÉRER UN PDF (ORDONNANCE / ANALYSES)
// ════════════════════════════════════════════════════════════════════════

interface MedLine  { name: string; dosage: string; duration: string; instructions: string }
interface TestLine { name: string; code: string }

function PdfGeneratorModal({ patientId, type, onClose, onSuccess }: {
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

function PatientDossier({ patientId, onBack }: { patientId: string; onBack: () => void }) {
  const { user: authUser } = useAuth();
  const navigateTo = useNavigate();
  const [patient,       setPatient]       = useState<Patient | null>(null);
  const [records,        setRecords]        = useState<MedicalRecord[]>([]);
  const [appointments,   setAppointments]   = useState<Appointment[]>([]);
  const [patEmergencies, setPatEmergencies] = useState<EmergencyRecord[]>([]);
  const [patLabRequests,    setPatLabRequests]    = useState<LabRequestRecord[]>([]);
  const [patDispensings,    setPatDispensings]    = useState<DispensingRecord[]>([]);
  const [patInvoices,       setPatInvoices]       = useState<InvoiceRecord[]>([]);
  const [patImagingRequests,setPatImagingRequests]= useState<ImagingRequestRecord[]>([]);
  const [tab,               setTab]               = useState<'identity' | 'medical' | 'records' | 'appointments' | 'documents' | 'urgences' | 'analyses' | 'traitements' | 'factures' | 'imagerie'>('identity');
  const [loading,       setLoading]       = useState(true);
  const [editMode,      setEditMode]      = useState(false);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [editRecord,    setEditRecord]    = useState<MedicalRecord | null>(null);
  const [expandedRecord, setExpandedRecord] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [uploading,     setUploading]     = useState(false);
  const [documents,     setDocuments]     = useState<PatientDocument[]>([]);
  const [showDocUpload, setShowDocUpload] = useState(false);
  const [showPdfGen,    setShowPdfGen]    = useState<'ordonnance' | 'analyse' | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, rRes, aRes, dRes, emgRes, labRes, dispRes, invRes, imgRes] = await Promise.all([
        adminGetPatient(patientId),
        getPatientRecords(patientId),
        getPatientAppointments(patientId),
        getPatientDocuments(patientId).catch(() => ({ documents: [] })),
        getPatientEmergencies(patientId).catch(() => ({ emergencies: [] })),
        getPatientLabHistory(patientId).catch(() => ({ requests: [] })),
        getPatientDispensings(patientId).catch(() => ({ dispensings: [] })),
        getPatientInvoices(patientId).catch(() => ({ invoices: [] })),
        getPatientImagingHistory(patientId).catch(() => []),
      ]);
      setPatient(pRes.patient);
      setRecords(rRes.records);
      setAppointments(aRes.appointments);
      setDocuments(dRes.documents);
      setPatEmergencies(emgRes.emergencies);
      setPatLabRequests(labRes.requests);
      setPatDispensings(dispRes.dispensings);
      setPatInvoices(invRes.invoices);
      setPatImagingRequests(Array.isArray(imgRes) ? imgRes : []);
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !patient) return;
    setUploading(true);
    try {
      const r = await adminUploadPatientAvatar(patient._id, file);
      setPatient(p => p ? { ...p, user: { ...p.user, avatar: r.avatar } } : p);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!patient) return;
    if (!await confirmAction({ title: `Désactiver ${patient.user.firstName} ${patient.user.lastName} ?`, text: 'Le compte patient sera désactivé.', confirmLabel: 'Désactiver', danger: true })) return;
    await adminDeletePatient(patient._id);
    onBack();
  };

  const handleResendEmail = async () => {
    if (!patient) return;
    await adminResendWelcomeEmail(patient._id);
    alert('Email de bienvenue renvoyé avec un nouveau mot de passe temporaire.');
  };

  if (loading) return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="skeleton" style={{ width: 48, height: 48, borderRadius: '50%' }}/>
    </div>
  );

  if (!patient) return null;

  const u   = patient.user;
  const age = calcAge(patient.dateOfBirth);
  const name = `${u.firstName} ${u.lastName}`;

  // Vrai si l'utilisateur connecté suit ce patient (ou est admin)
  const isTreatingDoctor = authUser?.role === 'admin' ||
    (authUser?.role === 'doctor' &&
      (patient.doctors ?? []).some(d => (d as unknown as DoctorRef).user?._id === authUser._id));
  const canEdit = isTreatingDoctor;

  const TABS = [
    { id: 'identity',     label: 'Identité',                                          icon: 'user'     },
    { id: 'medical',      label: 'Dossier médical',                                   icon: 'activity' },
    { id: 'records',      label: `Consultations (${records.length})`,                 icon: 'document' },
    { id: 'appointments', label: `Rendez-vous (${appointments.length})`,              icon: 'calendar' },
    { id: 'documents',    label: `Documents (${documents.length})`,                   icon: 'document' },
    ...(patEmergencies.length > 0 ? [{ id: 'urgences', label: `Urgences (${patEmergencies.length})`, icon: 'activity' }] : []),
    ...(patLabRequests.length > 0     ? [{ id: 'analyses',  label: `Analyses (${patLabRequests.length})`,       icon: 'flask'    }] : []),
    ...(patImagingRequests.length > 0 ? [{ id: 'imagerie',  label: `Imagerie (${patImagingRequests.length})`,     icon: 'camera'   }] : []),
    ...(patDispensings.length > 0     ? [{ id: 'traitements',label: `Traitements (${patDispensings.length})`,    icon: 'package'  }] : []),
    ...(patInvoices.length > 0        ? [{ id: 'factures',   label: `Factures (${patInvoices.length})`,          icon: 'file-text'}] : []),
  ];

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

      {/* ── Header dossier ── */}
      <div style={{ background: 'linear-gradient(135deg, #0f2460 0%, #1e40af 55%, #1d4ed8 100%)', flexShrink: 0 }}>
        <div style={{ padding: '22px 32px 0' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 20 }}>

            {/* Bouton retour */}
            <button onClick={onBack} style={{ width: 38, height: 38, borderRadius: 10, background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.18)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 6 }}>
              <Icon name="arrow-left" size={16} color="white"/>
            </button>

            {/* Avatar */}
            <div style={{ position: 'relative', flexShrink: 0 }}>
              <div style={{ width: 68, height: 68, borderRadius: '50%', border: '2.5px solid rgba(255,255,255,0.6)', overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.25)' }}>
                <Avatar name={name} src={u.avatar} size={68}/>
              </div>
              {canEdit && (
                <button onClick={() => avatarInputRef.current?.click()}
                  style={{ position: 'absolute', bottom: 1, right: 1, width: 22, height: 22, borderRadius: '50%', background: '#10b981', border: '2px solid white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 6px rgba(0,0,0,0.2)' }}>
                  {uploading ? <span style={{ fontSize: 8, color: 'white' }}>…</span> : <Icon name="plus" size={11} color="white"/>}
                </button>
              )}
              <input ref={avatarInputRef} type="file" accept="image/*" onChange={handleAvatarUpload} style={{ display: 'none' }}/>
            </div>

            {/* Infos patient */}
            <div style={{ flex: 1, paddingTop: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'white', letterSpacing: '-0.025em' }}>{name}</h2>
                {patient.isVip && (
                  <span style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)', color: 'white', borderRadius: 6, padding: '2px 9px', fontSize: 11, fontWeight: 700, letterSpacing: '0.04em' }}>⭐ VIP</span>
                )}
                {!u.isActive && (
                  <span style={{ background: 'rgba(239,68,68,0.25)', border: '1px solid rgba(239,68,68,0.4)', color: '#fca5a5', borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>Désactivé</span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontFamily: 'var(--font-mono)', background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.18)', color: 'rgba(255,255,255,0.9)', borderRadius: 6, padding: '3px 9px', fontSize: 11.5, fontWeight: 600 }}>{patient.patientId}</span>
                <span style={{ color: 'rgba(255,255,255,0.65)', fontSize: 13 }}>{age > 0 ? `${age} ans` : '—'}</span>
                {patient.bloodGroup && (
                  <span style={{ background: 'rgba(239,68,68,0.25)', border: '1px solid rgba(239,68,68,0.35)', color: '#fca5a5', borderRadius: 6, padding: '3px 9px', fontSize: 11.5, fontWeight: 700 }}>🩸 {patient.bloodGroup}</span>
                )}
                <span style={{ color: 'rgba(255,255,255,0.65)', fontSize: 13 }}>{u.email}</span>
                {u.phone && <span style={{ color: 'rgba(255,255,255,0.65)', fontSize: 13 }}>{u.phone}</span>}
                {(patient.allergies?.length ?? 0) > 0 && (
                  <span style={{ background: 'rgba(239,68,68,0.2)', color: '#fca5a5', borderRadius: 6, padding: '3px 9px', fontSize: 11.5, fontWeight: 600 }}>⚠ {patient.allergies.length} allergie{patient.allergies.length > 1 ? 's' : ''}</span>
                )}
                {(patient.chronicConditions?.length ?? 0) > 0 && (
                  <span style={{ background: 'rgba(245,158,11,0.2)', color: '#fcd34d', borderRadius: 6, padding: '3px 9px', fontSize: 11.5, fontWeight: 600 }}>🔵 {patient.chronicConditions.length} condition{patient.chronicConditions.length > 1 ? 's' : ''}</span>
                )}
              </div>
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: 8, flexShrink: 0, paddingTop: 4 }}>
              {authUser?.role === 'admin' && (
                <button onClick={handleResendEmail} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 9, background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', color: 'rgba(255,255,255,0.9)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                  <Icon name="mail" size={13} color="white"/> Renvoyer email
                </button>
              )}
              {canEdit && (
                <button onClick={() => setEditMode(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 9, background: 'white', border: 'none', color: '#1e40af', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.15)', whiteSpace: 'nowrap' }}>
                  <Icon name="edit" size={13}/> Modifier
                </button>
              )}
              {authUser?.role === 'admin' && (
                <button onClick={handleDelete} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 9, background: 'rgba(239,68,68,0.18)', border: '1px solid rgba(239,68,68,0.3)', color: '#fca5a5', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                  <Icon name="trash" size={13} color="#fca5a5"/> {u.isActive ? 'Désactiver' : 'Désactivé'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Tabs — underline sur fond gradient */}
        <div style={{ display: 'flex', gap: 0, marginTop: 20, paddingLeft: 32, paddingRight: 32 }}>
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id as typeof tab)} style={{
              display: 'flex', alignItems: 'center', gap: 7,
              padding: '11px 16px', border: 'none', cursor: 'pointer', fontSize: 13,
              background: 'transparent', whiteSpace: 'nowrap',
              color: tab === t.id ? 'white' : 'rgba(255,255,255,0.5)',
              fontWeight: tab === t.id ? 700 : 500,
              borderBottom: tab === t.id ? '2.5px solid white' : '2.5px solid transparent',
              transition: 'color 0.15s',
            }}>
              <Icon name={t.icon} size={13} color={tab === t.id ? 'white' : 'rgba(255,255,255,0.5)'}/>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Contenu onglets ── */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '24px 28px', background: 'var(--neutral-50)' }}>

        {/* ── Identité ── */}
        {tab === 'identity' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 960 }}>

            {/* Carte principale : infos perso + adresse côte à côte */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>

              {/* Infos personnelles */}
              <div style={{ background: 'white', borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 12px rgba(0,0,0,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="user" size={18} color="#1d4ed8" strokeWidth={1.75}/></div>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>INFORMATIONS PERSONNELLES</span>
                </div>
                {[
                  { l: 'Prénom',    v: u.firstName },
                  { l: 'Nom',       v: u.lastName },
                  { l: 'Email',     v: u.email },
                  { l: 'Téléphone', v: u.phone || '—' },
                  { l: 'Genre',     v: patient.gender === 'M' ? 'Homme' : patient.gender === 'F' ? 'Femme' : 'Autre' },
                  { l: 'Naissance', v: `${fmtDate(patient.dateOfBirth)} · ${age > 0 ? `${age} ans` : '—'}` },
                ].map((r, i, arr) => (
                  <div key={r.l} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: i < arr.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                    <span style={{ fontSize: 12.5, color: '#9ca3af', fontWeight: 500 }}>{r.l}</span>
                    <span style={{ fontSize: 13.5, fontWeight: 600, color: '#111827', textAlign: 'right', maxWidth: 200 }}>{r.v}</span>
                  </div>
                ))}
              </div>

              {/* Adresse */}
              <div style={{ background: 'white', borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 12px rgba(0,0,0,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="map-pin" size={18} color="#15803d" strokeWidth={1.75}/></div>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>ADRESSE</span>
                </div>
                {[
                  { l: 'Rue',     v: patient.address?.street || '—' },
                  { l: 'Ville',   v: patient.address?.city   || '—' },
                  { l: 'Région',  v: patient.address?.region || '—' },
                  { l: 'Pays',    v: patient.address?.country || 'Sénégal' },
                ].map((r, i, arr) => (
                  <div key={r.l} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: i < arr.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                    <span style={{ fontSize: 12.5, color: '#9ca3af', fontWeight: 500 }}>{r.l}</span>
                    <span style={{ fontSize: 13.5, fontWeight: 600, color: '#111827' }}>{r.v}</span>
                  </div>
                ))}

                {/* Séparateur visuel */}
                <div style={{ margin: '18px 0 14px', borderTop: '1px solid #f3f4f6' }}/>

                {/* Contact urgence intégré */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: '#fff7ed', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="siren" size={18} color="#ea580c" strokeWidth={1.75}/></div>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>CONTACT D'URGENCE</span>
                </div>
                {[
                  { l: 'Nom',      v: patient.emergencyContact?.name || '—' },
                  { l: 'Tél.',     v: patient.emergencyContact?.phone || '—' },
                  { l: 'Relation', v: patient.emergencyContact?.relationship || '—' },
                ].map((r, i, arr) => (
                  <div key={r.l} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 0', borderBottom: i < arr.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                    <span style={{ fontSize: 12.5, color: '#9ca3af', fontWeight: 500 }}>{r.l}</span>
                    <span style={{ fontSize: 13.5, fontWeight: 600, color: '#111827' }}>{r.v}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Assurance — carte pleine largeur avec barre de couverture */}
            <div style={{ background: 'white', borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 12px rgba(0,0,0,0.06)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="shield" size={18} color="#15803d" strokeWidth={1.75}/></div>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>ASSURANCE MALADIE</span>
              </div>

              {patient.insurance?.provider ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 16 }}>
                  {[
                    { l: 'Assureur',   v: patient.insurance.provider,                iconName: 'building',  iconColor: '#6b7280' },
                    { l: 'N° membre',  v: patient.insurance.memberId || '—',          iconName: 'id-card',   iconColor: '#7c3aed' },
                    { l: 'Couverture', v: `${patient.insurance.coverage}%`,           iconName: 'chart-bar', iconColor: '#0369a1' },
                    { l: 'Expiration', v: fmtDate(patient.insurance.expiryDate),      iconName: 'calendar',  iconColor: '#b45309' },
                  ].map(r => (
                    <div key={r.l} style={{ background: '#f9fafb', borderRadius: 12, padding: '14px 16px' }}>
                      <div style={{ marginBottom: 6 }}><Icon name={r.iconName} size={18} color={r.iconColor} strokeWidth={1.75}/></div>
                      <div style={{ fontSize: 11.5, color: '#9ca3af', fontWeight: 500, marginBottom: 4 }}>{r.l}</div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#111827' }}>{r.v}</div>
                    </div>
                  ))}
                  {/* Barre de couverture */}
                  {patient.insurance.coverage > 0 && (
                    <div style={{ gridColumn: '1 / -1', marginTop: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#9ca3af', marginBottom: 6 }}>
                        <span>Taux de prise en charge</span>
                        <span style={{ fontWeight: 700, color: patient.insurance.coverage >= 75 ? '#059669' : patient.insurance.coverage >= 50 ? '#d97706' : '#dc2626' }}>{patient.insurance.coverage}%</span>
                      </div>
                      <div style={{ height: 7, background: '#f3f4f6', borderRadius: 99 }}>
                        <div style={{ height: '100%', width: `${patient.insurance.coverage}%`, borderRadius: 99, background: patient.insurance.coverage >= 75 ? '#10b981' : patient.insurance.coverage >= 50 ? '#f59e0b' : '#ef4444', transition: 'width 0.5s' }}/>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '16px 18px', background: '#f9fafb', borderRadius: 12, color: '#9ca3af', fontSize: 13 }}>
                  <Icon name="info" size={20} color="#9ca3af" strokeWidth={1.75}/>
                  <span>Aucune assurance maladie renseignée pour ce patient.</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Dossier médical ── */}
        {tab === 'medical' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 960 }}>

            {/* Rangée haute : Données essentielles + Allergies + Conditions */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>

              {/* Données biologiques */}
              <div style={{ background: 'white', borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 12px rgba(0,0,0,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="dna" size={18} color="#dc2626" strokeWidth={1.75}/></div>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>DONNÉES BIOLOGIQUES</span>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
                  {patient.bloodGroup && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', background: '#fff1f2', borderRadius: 12 }}>
                      <Icon name="activity" size={22} color="#dc2626" strokeWidth={2}/>
                      <div>
                        <div style={{ fontSize: 10, color: '#f87171', fontWeight: 600 }}>GROUPE SANGUIN</div>
                        <div style={{ fontSize: 18, fontWeight: 800, color: '#dc2626', letterSpacing: '-0.01em' }}>{patient.bloodGroup}</div>
                      </div>
                    </div>
                  )}
                  {patient.isVip && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', background: '#eff6ff', borderRadius: 12 }}>
                      <Icon name="star" size={22} color="#1d4ed8" strokeWidth={2}/>
                      <div>
                        <div style={{ fontSize: 10, color: '#60a5fa', fontWeight: 600 }}>STATUT</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: '#1d4ed8' }}>VIP</div>
                      </div>
                    </div>
                  )}
                  {!patient.bloodGroup && !patient.isVip && (
                    <div style={{ fontSize: 13, color: '#9ca3af' }}>Aucune donnée biologique renseignée</div>
                  )}
                </div>

                {patient.notes && (
                  <>
                    <div style={{ borderTop: '1px solid #f3f4f6', margin: '14px 0 14px' }}/>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                      <div style={{ width: 34, height: 34, borderRadius: 10, background: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="notes" size={18} color="#15803d" strokeWidth={1.75}/></div>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>NOTES CLINIQUES</span>
                    </div>
                    <p style={{ margin: 0, fontSize: 13.5, color: '#374151', lineHeight: 1.65, borderLeft: '3px solid #10b981', paddingLeft: 14, background: '#f9fafb', borderRadius: '0 10px 10px 0', padding: '12px 14px 12px 16px' }}>{patient.notes}</p>
                  </>
                )}
              </div>

              {/* Allergies + Conditions */}
              <div style={{ background: 'white', borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 12px rgba(0,0,0,0.06)' }}>
                {/* Allergies */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: '#fff1f2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="alert" size={18} color="#dc2626" strokeWidth={1.75}/></div>
                  <div style={{ flex: 1 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>ALLERGIES</span>
                  </div>
                  {patient.allergies?.length > 0 && (
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#dc2626', background: '#fee2e2', padding: '2px 8px', borderRadius: 99 }}>{patient.allergies.length}</span>
                  )}
                </div>
                {patient.allergies?.length > 0
                  ? <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 18 }}>
                      {patient.allergies.map(a => (
                        <span key={a} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 11px', background: '#fee2e2', color: '#b91c1c', fontSize: 12.5, fontWeight: 600, borderRadius: 99, border: '1px solid #fecaca' }}>
                          <Icon name="alert" size={11} color="#b91c1c" strokeWidth={2}/>{a}
                        </span>
                      ))}
                    </div>
                  : <div style={{ fontSize: 12.5, color: '#9ca3af', marginBottom: 18, fontStyle: 'italic' }}>Aucune allergie connue</div>
                }

                <div style={{ borderTop: '1px solid #f3f4f6', margin: '0 0 16px' }}/>

                {/* Conditions chroniques */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: '#fffbeb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="heart" size={18} color="#d97706" strokeWidth={1.75}/></div>
                  <div style={{ flex: 1 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>CONDITIONS CHRONIQUES</span>
                  </div>
                  {patient.chronicConditions?.length > 0 && (
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#d97706', background: '#fef3c7', padding: '2px 8px', borderRadius: 99 }}>{patient.chronicConditions.length}</span>
                  )}
                </div>
                {patient.chronicConditions?.length > 0
                  ? <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                      {patient.chronicConditions.map(c => (
                        <span key={c} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 11px', background: '#fef3c7', color: '#92400e', fontSize: 12.5, fontWeight: 600, borderRadius: 99, border: '1px solid #fde68a' }}>
                          <Icon name="heart" size={11} color="#d97706" strokeWidth={2}/>{c}
                        </span>
                      ))}
                    </div>
                  : <div style={{ fontSize: 12.5, color: '#9ca3af', fontStyle: 'italic' }}>Aucune condition chronique</div>
                }
              </div>
            </div>

            {/* Médecins traitants — carte pleine largeur */}
            {patient.doctors && patient.doctors.length > 0 && (
              <div style={{ background: 'white', borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 12px rgba(0,0,0,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="stethoscope" size={18} color="#1d4ed8" strokeWidth={1.75}/></div>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>MÉDECINS TRAITANTS</span>
                  <span style={{ marginLeft: 'auto', fontSize: 12, color: '#9ca3af' }}>{patient.doctors.length} médecin{patient.doctors.length > 1 ? 's' : ''}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
                  {patient.doctors.map(d => {
                    const doc = d as unknown as { _id: string; specialty: string; user: { firstName: string; lastName: string } };
                    const dName = `${doc.user?.firstName ?? ''} ${doc.user?.lastName ?? ''}`.trim() || 'Médecin';
                    return (
                      <div key={doc._id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', background: '#f9fafb', borderRadius: 14, border: '1px solid #f3f4f6', transition: 'box-shadow 0.15s' }}>
                        <div style={{ width: 46, height: 46, borderRadius: 14, background: 'linear-gradient(135deg, #1e40af, #3b82f6)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: 'white', fontWeight: 800, fontSize: 16 }}>
                          {doc.user?.firstName?.[0] ?? 'D'}{doc.user?.lastName?.[0] ?? ''}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 14, fontWeight: 700, color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Dr. {dName}</div>
                          {doc.specialty && <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{doc.specialty}</div>}
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
                            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#10b981', display: 'inline-block' }}/>
                            <span style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>Médecin traitant</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Consultations ── */}
        {tab === 'records' && (
          <div style={{ maxWidth: 900 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Historique des consultations</h3>
              {canEdit && (
                <Button variant="primary" size="sm" icon="plus" onClick={() => { setEditRecord(null); setShowRecordModal(true); }}>
                  Nouvelle consultation
                </Button>
              )}
            </div>

            {records.length === 0
              ? <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--neutral-400)' }}>
                  <div style={{ fontSize: 32, marginBottom: 12 }}>🩺</div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>Aucune consultation enregistrée</div>
                </div>
              : <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {records.map(r => {
                    const isExpanded = expandedRecord === r._id;
                    const docObj = r.doctor as { _id: string; specialty: string; user: { firstName: string; lastName: string } };
                    return (
                      <Card key={r._id} padding={0} style={{ overflow: 'hidden' }}>
                        {/* Summary row */}
                        <button onClick={() => setExpandedRecord(isExpanded ? null : r._id)}
                          style={{ width: '100%', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 14, background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
                          <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <Icon name="document" size={20} color="var(--primary-600)"/>
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                              <Badge tone={RECORD_TYPE_TONES[r.type] as 'primary'} size="xs">{RECORD_TYPE_LABELS[r.type]}</Badge>
                              {r.isConfidential && <Badge tone="danger" size="xs">Confidentiel</Badge>}
                              {r.diagnosis && <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-900)' }}>{r.diagnosis}</span>}
                            </div>
                            <div style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>
                              {fmtDate(r.date)} · Dr. {docObj?.user?.firstName} {docObj?.user?.lastName} · {docObj?.specialty}
                              {r.vitals?.heartRate && <span> · ❤ {r.vitals.heartRate} bpm</span>}
                              {r.vitals?.bloodPressure && <span> · BP {r.vitals.bloodPressure}</span>}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            {r.prescriptions.length > 0 && <Badge tone="info" size="xs">{r.prescriptions.length} Rx</Badge>}
                            <Icon name={isExpanded ? 'chevron-up' : 'chevron-down'} size={14} color="var(--neutral-400)"/>
                          </div>
                        </button>

                        {/* Expanded detail */}
                        {isExpanded && (
                          <div style={{ padding: '0 20px 20px', borderTop: '1px solid var(--neutral-100)' }}>
                            <div style={{ paddingTop: 16, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                              {r.chiefComplaint && (
                                <div>
                                  <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.05em', marginBottom: 6 }}>MOTIF</div>
                                  <div style={{ fontSize: 13.5 }}>{r.chiefComplaint}</div>
                                </div>
                              )}
                              {r.treatment && (
                                <div>
                                  <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.05em', marginBottom: 6 }}>TRAITEMENT</div>
                                  <div style={{ fontSize: 13.5 }}>{r.treatment}</div>
                                </div>
                              )}
                            </div>

                            {/* Constantes */}
                            {r.vitals && Object.values(r.vitals).some(Boolean) && (
                              <div style={{ marginTop: 14 }}>
                                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.05em', marginBottom: 8 }}>CONSTANTES</div>
                                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                                  {r.vitals.bloodPressure && <div style={{ padding: '6px 12px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 12.5 }}><strong>TA</strong> {r.vitals.bloodPressure}</div>}
                                  {r.vitals.heartRate     && <div style={{ padding: '6px 12px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 12.5 }}><strong>FC</strong> {r.vitals.heartRate} bpm</div>}
                                  {r.vitals.temperature   && <div style={{ padding: '6px 12px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 12.5 }}><strong>T°</strong> {r.vitals.temperature}°C</div>}
                                  {r.vitals.weight        && <div style={{ padding: '6px 12px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 12.5 }}><strong>Poids</strong> {r.vitals.weight} kg</div>}
                                  {r.vitals.oxygenSaturation && <div style={{ padding: '6px 12px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 12.5 }}><strong>SpO2</strong> {r.vitals.oxygenSaturation}%</div>}
                                  {r.vitals.bloodGlucose  && <div style={{ padding: '6px 12px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 12.5 }}><strong>Glyc.</strong> {r.vitals.bloodGlucose} g/L</div>}
                                </div>
                              </div>
                            )}

                            {/* Prescriptions */}
                            {r.prescriptions.length > 0 && (
                              <div style={{ marginTop: 14 }}>
                                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.05em', marginBottom: 8 }}>ORDONNANCE</div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                  {r.prescriptions.map((px, i) => (
                                    <div key={i} style={{ display: 'flex', gap: 12, padding: '8px 12px', background: 'var(--primary-50)', borderRadius: 8, fontSize: 13 }}>
                                      <strong style={{ minWidth: 140 }}>{px.medication}</strong>
                                      <span style={{ color: 'var(--neutral-600)' }}>{px.dosage} · {px.frequency} · {px.duration}</span>
                                      {px.instructions && <span style={{ color: 'var(--neutral-500)', fontStyle: 'italic' }}>({px.instructions})</span>}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {r.followUpDate && (
                              <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--teal-700)' }}>
                                <Icon name="calendar" size={14} color="var(--teal-600)"/>
                                Suivi prévu le {fmtDate(r.followUpDate)}
                              </div>
                            )}

                            {r.notes && (
                              <div style={{ marginTop: 12, padding: '10px 14px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 13, color: 'var(--neutral-600)', fontStyle: 'italic' }}>
                                {r.notes}
                              </div>
                            )}

                            {canEdit && (
                              <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
                                <Button variant="secondary" size="xs" icon="edit" onClick={() => { setEditRecord(r); setShowRecordModal(true); }}>Modifier</Button>
                                <Button variant="danger" size="xs" icon="trash" onClick={async () => {
                                  if (!await confirmDelete('Supprimer cette consultation ?')) return;
                                  await deletePatientRecord(patientId, r._id);
                                  setRecords(rs => rs.filter(x => x._id !== r._id));
                                }}>Supprimer</Button>
                              </div>
                            )}
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </div>
            }
          </div>
        )}

        {/* ── Rendez-vous ── */}
        {tab === 'appointments' && (
          <div style={{ maxWidth: 900 }}>
            <h3 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 700 }}>Historique des rendez-vous</h3>
            {appointments.length === 0
              ? <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--neutral-400)' }}>
                  <div style={{ fontSize: 32, marginBottom: 12 }}>📅</div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>Aucun rendez-vous enregistré</div>
                </div>
              : <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {appointments.map(a => (
                    <Card key={a._id} padding={16}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div style={{ textAlign: 'center', minWidth: 52, background: 'var(--primary-50)', borderRadius: 10, padding: '8px 0' }}>
                          <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--primary-700)', lineHeight: 1 }}>
                            {new Date(a.date).getDate()}
                          </div>
                          <div style={{ fontSize: 10.5, color: 'var(--primary-500)', textTransform: 'uppercase' }}>
                            {new Date(a.date).toLocaleDateString('fr-FR', { month: 'short' })}
                          </div>
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                            <span style={{ fontWeight: 600, fontSize: 14 }}>
                              Dr. {a.doctor?.user?.firstName} {a.doctor?.user?.lastName}
                            </span>
                            <Badge tone={APT_STATUS_TONE[a.status] as 'success'} size="xs">{APT_STATUS_LABEL[a.status]}</Badge>
                          </div>
                          <div style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>
                            {a.startTime} — {a.motif}
                            {a.fee > 0 && <span> · {a.fee.toLocaleString()} XOF</span>}
                          </div>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
            }
          </div>
        )}

        {/* ── Urgences ── */}
        {tab === 'urgences' && (() => {
          const LEVEL_COLORS: Record<number, { bg: string; text: string; label: string }> = {
            1: { bg: '#FEE2E2', text: '#DC2626', label: 'N1 · Immédiat' },
            2: { bg: '#FFEDD5', text: '#EA580C', label: 'N2 · Urgent' },
            3: { bg: '#FEF9C3', text: '#CA8A04', label: 'N3 · Semi-urgent' },
            4: { bg: '#DCFCE7', text: '#16A34A', label: 'N4 · Peu urgent' },
            5: { bg: '#DBEAFE', text: '#2563EB', label: 'N5 · Non urgent' },
          };
          const STATUS_LABEL: Record<string, { label: string; color: string }> = {
            'waiting':     { label: 'En attente',  color: '#CA8A04' },
            'in-progress': { label: 'En cours',    color: '#2563EB' },
            'discharged':  { label: 'Orienté',     color: '#16A34A' },
          };
          const ORIENTATION_LABEL: Record<string, string> = {
            hospitalisation: 'Hospitalisation',
            consultation:    'Consultation externe',
            sortie:          'Sortie domicile',
            transfert:       'Transfert',
            deces:           'Décès',
          };
          function fmtDate(iso: string) {
            const d = new Date(iso);
            return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
          }
          function fmtTime(iso: string) {
            const d = new Date(iso);
            return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
          }
          function calcDuration(from: string, to?: string): string {
            if (!to) return '—';
            const diff = Math.max(0, Math.floor((new Date(to).getTime() - new Date(from).getTime()) / 60000));
            if (diff < 60) return `${diff} min`;
            const h = Math.floor(diff / 60), m = diff % 60;
            return m > 0 ? `${h}h${m.toString().padStart(2, '0')}` : `${h}h`;
          }
          return (
            <div style={{ maxWidth: 900 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Historique des urgences</h3>
                <span style={{ fontSize: 12, color: 'var(--neutral-500)', background: 'var(--neutral-100)', padding: '4px 10px', borderRadius: 20 }}>
                  {patEmergencies.length} passage{patEmergencies.length > 1 ? 's' : ''}
                </span>
              </div>
              {patEmergencies.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
                  <div style={{ fontSize: 40, marginBottom: 12 }}>🚑</div>
                  <p style={{ margin: 0, fontWeight: 600 }}>Aucun passage aux urgences</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {patEmergencies.map(emg => {
                    const lc = LEVEL_COLORS[emg.triageLevel] ?? LEVEL_COLORS[3];
                    const st = STATUS_LABEL[emg.status] ?? { label: emg.status, color: '#6B7280' };
                    const doctor = emg.assignedDoctor as any;
                    const dept   = emg.department as any;
                    const destDept = emg.departmentDestination as any;
                    const duration = calcDuration(emg.arrivalTime, emg.dischargedAt ?? emg.takenInChargeAt);
                    return (
                      <Card key={emg._id} style={{ padding: 20, borderLeft: `4px solid ${lc.text}` }}>
                        {/* Header row */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                            <span style={{ background: lc.bg, color: lc.text, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700 }}>
                              {lc.label}
                            </span>
                            <span style={{ background: '#F1F5F9', color: st.color, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>
                              {st.label}
                            </span>
                            {emg.orientation && (
                              <span style={{ background: '#F0FDF4', color: '#15803D', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>
                                ↗ {ORIENTATION_LABEL[emg.orientation] ?? emg.orientation}
                              </span>
                            )}
                          </div>
                          <div style={{ textAlign: 'right', fontSize: 12, color: 'var(--neutral-500)', flexShrink: 0 }}>
                            <div style={{ fontWeight: 600, color: 'var(--neutral-700)' }}>{fmtDate(emg.arrivalTime)}</div>
                            <div>Arrivée {fmtTime(emg.arrivalTime)}</div>
                            {emg.dischargedAt && <div>Sortie {fmtTime(emg.dischargedAt)}</div>}
                          </div>
                        </div>
                        {/* Motif */}
                        <p style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600, color: 'var(--neutral-800)' }}>
                          {emg.motif}
                        </p>
                        {/* Details grid */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10, fontSize: 12, color: 'var(--neutral-600)' }}>
                          {doctor && (
                            <div>
                              <div style={{ fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 2 }}>Médecin</div>
                              <div>Dr {doctor.user?.firstName} {doctor.user?.lastName}</div>
                              {doctor.specialty && <div style={{ color: 'var(--neutral-400)' }}>{doctor.specialty}</div>}
                            </div>
                          )}
                          {dept && (
                            <div>
                              <div style={{ fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 2 }}>Service</div>
                              <div>{dept.name}</div>
                              {dept.floor && <div style={{ color: 'var(--neutral-400)' }}>{dept.floor}</div>}
                            </div>
                          )}
                          {emg.diagnosisRetenu && (
                            <div style={{ gridColumn: '1 / -1' }}>
                              <div style={{ fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 2 }}>Diagnostic retenu</div>
                              <div style={{ color: 'var(--neutral-800)' }}>{emg.diagnosisRetenu}</div>
                            </div>
                          )}
                          {destDept && (
                            <div>
                              <div style={{ fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 2 }}>Destination</div>
                              <div>{destDept.name}</div>
                            </div>
                          )}
                          {emg.dischargedAt && (
                            <div>
                              <div style={{ fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 2 }}>Durée totale</div>
                              <div>{calcDuration(emg.arrivalTime, emg.dischargedAt)}</div>
                            </div>
                          )}
                          {emg.ordonnanceSortie && (
                            <div style={{ gridColumn: '1 / -1' }}>
                              <div style={{ fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 2 }}>Ordonnance de sortie</div>
                              <div style={{ whiteSpace: 'pre-line', color: 'var(--neutral-700)', background: '#F8FAFC', padding: '8px 10px', borderRadius: 6, fontSize: 12 }}>{emg.ordonnanceSortie}</div>
                            </div>
                          )}
                        </div>
                        {/* Vitals */}
                        {emg.vitals && Object.values(emg.vitals).some(Boolean) && (
                          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--neutral-100)', display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12 }}>
                            {emg.vitals.bloodPressure    && <span><span style={{ color: 'var(--neutral-400)' }}>TA </span><strong>{emg.vitals.bloodPressure}</strong></span>}
                            {emg.vitals.heartRate        && <span><span style={{ color: 'var(--neutral-400)' }}>FC </span><strong>{emg.vitals.heartRate} bpm</strong></span>}
                            {emg.vitals.temperature      && <span><span style={{ color: 'var(--neutral-400)' }}>T° </span><strong>{emg.vitals.temperature}°C</strong></span>}
                            {emg.vitals.oxygenSaturation && <span><span style={{ color: 'var(--neutral-400)' }}>SpO₂ </span><strong>{emg.vitals.oxygenSaturation}%</strong></span>}
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* ── Analyses labo ── */}
        {tab === 'analyses' && (() => {
          const navigate = navigateTo;
          const LAB_STATUS: Record<string, { label: string; tone: string }> = {
            'requested':        { label: 'Reçue',          tone: 'info'    },
            'sample-collected': { label: 'Collecte faite', tone: 'warning' },
            'in-progress':      { label: 'En cours',       tone: 'accent'  },
            'completed':        { label: 'Terminée',       tone: 'success' },
            'cancelled':        { label: 'Annulée',        tone: 'danger'  },
          };
          const LAB_URGENCY: Record<string, string> = { routine: 'Routine', urgent: 'Urgent', stat: 'STAT' };
          const LAB_URGENCY_TONE: Record<string, string> = { routine: 'neutral', urgent: 'warning', stat: 'danger' };
          const FLAG_COLOR: Record<string, string> = { H: '#DC2626', HH: '#991B1B', L: '#2563EB', LL: '#1E40AF', POS: '#DC2626', NEG: '#16A34A' };
          function labFmtDate(iso?: string | null) {
            if (!iso) return '—';
            return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
          }
          return (
            <div style={{ maxWidth: 900 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Analyses de laboratoire</h3>
                <div style={{ display: 'flex', gap: 8 }}>
                  <span style={{ fontSize: 12, color: 'var(--neutral-500)', background: 'var(--neutral-100)', padding: '4px 10px', borderRadius: 20 }}>
                    {patLabRequests.length} demande{patLabRequests.length > 1 ? 's' : ''}
                  </span>
                  {canEdit && (
                    <button
                      onClick={() => navigate('/laboratoire', { state: { prescribeFor: { patientId: patient?._id, patientName: `${(patient?.user as any)?.firstName} ${(patient?.user as any)?.lastName}` } } })}
                      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 8, background: 'var(--teal-50)', border: '1.5px solid var(--teal-200)', color: 'var(--teal-700)', cursor: 'pointer', fontSize: 12.5, fontWeight: 600 }}>
                      <Icon name="plus" size={12}/>Prescrire analyses
                    </button>
                  )}
                </div>
              </div>
              {patLabRequests.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
                  <div style={{ fontSize: 40, marginBottom: 12 }}>🧪</div>
                  <p style={{ margin: 0, fontWeight: 600 }}>Aucune analyse prescrite</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {patLabRequests.map(req => {
                    const abnormCount = req.tests.filter(t => t.result?.isAbnormal).length;
                    const st = LAB_STATUS[req.status] ?? { label: req.status, tone: 'neutral' };
                    return (
                      <Card key={req._id} style={{ padding: 0, overflow: 'hidden', borderRadius: 14, border: `1.5px solid ${abnormCount > 0 ? 'var(--danger-200)' : 'var(--neutral-100)'}` }}>
                        {/* En-tête demande */}
                        <div style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12, background: abnormCount > 0 ? 'var(--danger-50)' : 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-100)' }}>
                          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color: 'var(--primary-700)' }}>{req.requestNumber}</span>
                            <Badge tone={st.tone as never} size="xs">{st.label}</Badge>
                            <Badge tone={LAB_URGENCY_TONE[req.urgency] as never} size="xs">{LAB_URGENCY[req.urgency]}</Badge>
                            {abnormCount > 0 && <Badge tone="danger" size="xs" icon="alert">{abnormCount} anormal{abnormCount > 1 ? 'aux' : ''}</Badge>}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{labFmtDate(req.createdAt)}</div>
                        </div>
                        {/* Tests */}
                        <div style={{ padding: '12px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {req.clinicalInfo && (
                            <div style={{ fontSize: 12.5, color: 'var(--neutral-600)', fontStyle: 'italic', marginBottom: 4 }}>📋 {req.clinicalInfo}</div>
                          )}
                          {req.tests.map((item, i) => {
                            const t = item.test;
                            const r = item.result;
                            return (
                              <div key={i} style={{
                                display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 12px', borderRadius: 9,
                                background: r?.isAbnormal ? 'var(--danger-50)' : (item.status === 'completed' ? 'var(--success-50)' : 'var(--neutral-50)'),
                                border: `1px solid ${r?.isAbnormal ? 'var(--danger-200)' : (item.status === 'completed' ? 'var(--success-200)' : 'var(--neutral-150)')}`,
                              }}>
                                <div style={{ flex: 1 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{ fontSize: 13, fontWeight: 600 }}>{t?.name ?? '—'}</span>
                                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, background: 'rgba(0,0,0,0.06)', padding: '1px 5px', borderRadius: 4 }}>{t?.code}</span>
                                    {item.status === 'pending' && <Badge tone="neutral" size="xs">En attente</Badge>}
                                  </div>
                                  {r && (
                                    <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                                      <span style={{ fontSize: 14, fontWeight: 800, color: r.isAbnormal ? 'var(--danger-700)' : 'var(--success-700)' }}>{r.value}</span>
                                      {r.flag && (
                                        <span style={{ fontSize: 11, fontWeight: 800, color: FLAG_COLOR[r.flag] ?? 'var(--neutral-700)', padding: '1px 7px', borderRadius: 5, background: `${FLAG_COLOR[r.flag] ?? '#666'}18` }}>{r.flag}</span>
                                      )}
                                      {t?.normalRange?.text && (
                                        <span style={{ fontSize: 11, color: 'var(--neutral-400)' }}>Réf: {t.normalRange.text}</span>
                                      )}
                                    </div>
                                  )}
                                  {r?.comment && (
                                    <div style={{ fontSize: 11.5, color: 'var(--neutral-600)', fontStyle: 'italic', marginTop: 3 }}>💬 {r.comment}</div>
                                  )}
                                </div>
                                {item.status === 'completed' && (
                                  <Badge tone={r?.isAbnormal ? 'danger' : 'success'} size="xs">{r?.isAbnormal ? 'Anormal' : 'Normal'}</Badge>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* ── Traitements dispensés ── */}
        {tab === 'traitements' && (() => {
          const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' XOF';
          const fmtDate  = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
          return (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Traitements dispensés</h3>
                <div style={{ display: 'flex', gap: 8 }}>
                  <span style={{ fontSize: 12, color: 'var(--neutral-500)', background: 'var(--neutral-100)', padding: '4px 10px', borderRadius: 20 }}>
                    {patDispensings.length} dispensation{patDispensings.length > 1 ? 's' : ''}
                  </span>
                  {canEdit && (
                    <button
                      onClick={() => navigateTo('/pharmacy', { state: { dispenseFor: { patientId: patient?._id, patientName: `${(patient?.user as any)?.firstName} ${(patient?.user as any)?.lastName}` } } })}
                      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 8, background: 'var(--success-50)', border: '1.5px solid var(--success-200)', color: 'var(--success-700)', cursor: 'pointer', fontSize: 12.5, fontWeight: 600 }}>
                      <Icon name="plus" size={12}/>Dispenser médicaments
                    </button>
                  )}
                </div>
              </div>
              {patDispensings.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--neutral-400)' }}>Aucune dispensation enregistrée</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {patDispensings.map(d => (
                    <Card key={d._id} style={{ padding: 0, overflow: 'hidden' }}>
                      <div style={{ padding: '12px 16px', background: 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Icon name="package" size={14} color="var(--success-600)"/>
                          <span style={{ fontSize: 13, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{d.dispensingNumber}</span>
                          <Badge tone={d.status === 'completed' ? 'success' : 'neutral'} size="xs">{d.status === 'completed' ? 'Dispensé' : 'Annulé'}</Badge>
                        </div>
                        <div style={{ display: 'flex', gap: 16, alignItems: 'center', fontSize: 12, color: 'var(--neutral-500)' }}>
                          <span>{fmtDate(d.dispensedAt)}</span>
                          <span style={{ fontWeight: 800, fontSize: 14, color: 'var(--success-700)' }}>{fmtPrice(d.totalAmount)}</span>
                        </div>
                      </div>
                      <div style={{ padding: '10px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {d.items.map((item, i) => (
                          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                            <div>
                              <span style={{ fontWeight: 600 }}>{(item.drug as any)?.name ?? '—'} {(item.drug as any)?.dosage}</span>
                              <span style={{ color: 'var(--neutral-400)', marginLeft: 8 }}>{(item.drug as any)?.form}</span>
                            </div>
                            <div style={{ color: 'var(--neutral-600)' }}>
                              {item.quantity} × {fmtPrice(item.unitPrice)} = <strong>{fmtPrice(item.totalPrice)}</strong>
                            </div>
                          </div>
                        ))}
                        {d.notes && <div style={{ marginTop: 4, fontSize: 12, color: 'var(--neutral-500)', fontStyle: 'italic' }}>Note : {d.notes}</div>}
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {/* ── Factures ── */}
        {tab === 'factures' && (() => {
          const STATUS_LABEL: Record<string, string> = { draft:'Brouillon', sent:'Envoyée', paid:'Payée', cancelled:'Annulée' };
          const STATUS_TONE: Record<string, any>     = { draft:'neutral', sent:'info', paid:'success', cancelled:'danger' };
          const PAY_LABEL: Record<string, string>    = { cash:'Espèces', mobile_money:'Mobile Money', insurance:'Assurance', card:'Carte', autre:'Autre' };
          const fmtP = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' XOF';
          const fmtD = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day:'2-digit', month:'short', year:'numeric' });
          return (
            <div style={{ maxWidth: 900 }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
                <h3 style={{ margin:0, fontSize:16, fontWeight:700 }}>Factures</h3>
                <span style={{ fontSize:12, color:'var(--neutral-500)', background:'var(--neutral-100)', padding:'4px 10px', borderRadius:20 }}>
                  {patInvoices.length} facture{patInvoices.length>1?'s':''}
                </span>
              </div>
              <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                {patInvoices.map(inv => (
                  <div key={inv._id} style={{ background:'white', borderRadius:12, border:'1px solid var(--neutral-100)', padding:'14px 18px' }}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: inv.lines.length>0?10:0 }}>
                      <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                        <span style={{ fontFamily:'var(--font-mono)', fontSize:12, fontWeight:800, background:'var(--neutral-100)', padding:'2px 8px', borderRadius:6 }}>{inv.invoiceNumber}</span>
                        <Badge tone={STATUS_TONE[inv.status]} size="xs">{STATUS_LABEL[inv.status]}</Badge>
                        {inv.paymentMethod && <span style={{ fontSize:11, color:'var(--success-600)' }}>{PAY_LABEL[inv.paymentMethod]}</span>}
                      </div>
                      <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                        <button onClick={() => { downloadInvoicePdf(inv._id, inv.invoiceNumber).catch(() => {}); }}
                          style={{ display:'flex', alignItems:'center', gap:4, padding:'5px 10px', borderRadius:7, border:'1px solid var(--neutral-200)', background:'white', cursor:'pointer', fontSize:11, fontWeight:600, color:'var(--neutral-500)' }}>
                          <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                          PDF
                        </button>
                        <div style={{ textAlign:'right' }}>
                          <div style={{ fontSize:16, fontWeight:800 }}>{fmtP(inv.totalAmount)}</div>
                          <div style={{ fontSize:11, color:'var(--neutral-400)' }}>{fmtD(inv.createdAt)}</div>
                        </div>
                      </div>
                    </div>
                    {inv.lines.slice(0,3).map((l, i) => (
                      <div key={i} style={{ fontSize:12, color:'var(--neutral-600)', display:'flex', justifyContent:'space-between', padding:'3px 0', borderTop:'1px solid var(--neutral-50)' }}>
                        <span>{l.description}</span>
                        <span style={{ fontWeight:600 }}>{fmtP(l.totalPrice)}</span>
                      </div>
                    ))}
                    {inv.lines.length > 3 && <div style={{ fontSize:11, color:'var(--neutral-400)', marginTop:4 }}>+{inv.lines.length-3} ligne{inv.lines.length-3>1?'s':''}</div>}
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* ── Imagerie ── */}
        {tab === 'imagerie' && (() => {
          const IMG_STATUS: Record<string, { label: string; tone: string }> = {
            'requested':   { label: 'Reçue',      tone: 'info'    },
            'scheduled':   { label: 'Planifiée',  tone: 'warning' },
            'in-progress': { label: 'En cours',   tone: 'primary' },
            'completed':   { label: 'Terminée',   tone: 'success' },
            'cancelled':   { label: 'Annulée',    tone: 'danger'  },
          };
          const IMG_URGENCY: Record<string, string> = { routine: 'Routine', urgent: 'Urgent', stat: 'STAT' };
          const IMG_URGENCY_TONE: Record<string, string> = { routine: 'neutral', urgent: 'warning', stat: 'danger' };
          function imgFmtDate(iso?: string) {
            if (!iso) return '—';
            return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
          }
          return (
            <div style={{ maxWidth: 900 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Examens d'imagerie</h3>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--neutral-500)', background: 'var(--neutral-100)', padding: '4px 10px', borderRadius: 20 }}>
                    {patImagingRequests.length} demande{patImagingRequests.length > 1 ? 's' : ''}
                  </span>
                  {canEdit && (
                    <button
                      onClick={() => navigateTo('/imagerie', { state: { prescribeFor: { patientId: patient?._id, patientName: `${(patient?.user as { firstName: string; lastName: string })?.firstName} ${(patient?.user as { firstName: string; lastName: string })?.lastName}` } } })}
                      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 8, background: 'var(--info-50)', border: '1.5px solid var(--info-200)', color: 'var(--info-700)', cursor: 'pointer', fontSize: 12.5, fontWeight: 600 }}>
                      <Icon name="plus" size={12}/> Prescrire imagerie
                    </button>
                  )}
                </div>
              </div>
              {patImagingRequests.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
                  <div style={{ fontSize: 40, marginBottom: 12 }}>🩻</div>
                  <p style={{ margin: 0, fontWeight: 600 }}>Aucun examen d'imagerie prescrit</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {patImagingRequests.map(req => {
                    const st = IMG_STATUS[req.status] ?? { label: req.status, tone: 'neutral' };
                    const completedExams = req.exams.filter(e => e.status === 'completed').length;
                    return (
                      <Card key={req._id} style={{ padding: 0, overflow: 'hidden', borderRadius: 14, border: '1px solid var(--neutral-100)' }}>
                        <div style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12, background: 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-100)' }}>
                          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color: 'var(--primary-700)' }}>{req.requestNumber}</span>
                            <Badge tone={st.tone as never} size="xs">{st.label}</Badge>
                            <Badge tone={IMG_URGENCY_TONE[req.urgency] as never} size="xs">{IMG_URGENCY[req.urgency]}</Badge>
                            <span style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{completedExams}/{req.exams.length} examen{req.exams.length > 1 ? 's' : ''} terminé{completedExams > 1 ? 's' : ''}</span>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{imgFmtDate(req.createdAt)}</div>
                        </div>
                        <div style={{ padding: '12px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {req.clinicalInfo && (
                            <div style={{ fontSize: 12.5, color: 'var(--neutral-600)', fontStyle: 'italic' }}>📋 {req.clinicalInfo}</div>
                          )}
                          {req.exams.map(exam => (
                            <div key={exam._id} style={{ padding: '8px 12px', borderRadius: 9, background: exam.status === 'completed' ? 'var(--success-50)' : 'var(--neutral-50)', border: `1px solid ${exam.status === 'completed' ? 'var(--success-200)' : 'var(--neutral-200)'}` }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                                <div>
                                  <div style={{ fontSize: 13, fontWeight: 600 }}>{exam.examType.name}</div>
                                  <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 2 }}>{exam.examType.bodyPart ?? ''}</div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                                  {exam.images.length > 0 && (
                                    <span style={{ fontSize: 11, color: 'var(--info-600)', background: 'var(--info-50)', padding: '2px 7px', borderRadius: 5, fontWeight: 600 }}>
                                      {exam.images.length} image{exam.images.length > 1 ? 's' : ''}
                                    </span>
                                  )}
                                  <Badge tone={exam.status === 'completed' ? 'success' : 'neutral'} size="xs">
                                    {exam.status === 'completed' ? 'Terminé' : 'En attente'}
                                  </Badge>
                                </div>
                              </div>
                              {exam.report && (
                                <div style={{ marginTop: 8, padding: '8px 10px', background: 'var(--teal-50)', borderRadius: 7, border: '1px solid var(--teal-200)' }}>
                                  <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--teal-700)', marginBottom: 3 }}>Compte-rendu</div>
                                  <p style={{ margin: '0 0 4px', fontSize: 12, color: 'var(--neutral-700)', lineHeight: 1.5 }}>{exam.report.text}</p>
                                  {exam.report.impression && (
                                    <p style={{ margin: 0, fontSize: 12, fontStyle: 'italic', color: 'var(--teal-800)' }}>
                                      <strong>Conclusion :</strong> {exam.report.impression}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* ── Documents ── */}
        {tab === 'documents' && (
          <div style={{ maxWidth: 900 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Documents du dossier</h3>
              {canEdit && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button variant="secondary" size="sm" icon="plus" onClick={() => setShowDocUpload(true)}>
                    Ajouter un document
                  </Button>
                  {authUser?.role === 'doctor' && (
                    <>
                      <Button variant="primary" size="sm" icon="document" onClick={() => setShowPdfGen('ordonnance')}>
                        Ordonnance
                      </Button>
                      <Button variant="secondary" size="sm" icon="document" onClick={() => setShowPdfGen('analyse')}>
                        Demande d'analyses
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>

            {documents.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--neutral-400)' }}>
                <div style={{ fontSize: 36, marginBottom: 12 }}>📁</div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>Aucun document dans ce dossier</div>
                {(authUser?.role === 'doctor' || authUser?.role === 'admin') && (
                  <div style={{ fontSize: 13, marginTop: 6 }}>Ajoutez un document ou générez une ordonnance PDF.</div>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {documents.map(doc => (
                  <Card key={doc._id} padding={16}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <div style={{ width: 42, height: 42, borderRadius: 10, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: 20 }}>
                        {doc.mimeType === 'application/pdf' ? '📄' : doc.mimeType.startsWith('image/') ? '🖼️' : '📎'}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--neutral-900)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{doc.title}</span>
                          <Badge tone={DOC_TYPE_TONE[doc.type] as 'primary'} size="xs">
                            {DOC_TYPE_OPTIONS.find(o => o.value === doc.type)?.label ?? doc.type}
                          </Badge>
                          {doc.isGenerated && <Badge tone="teal" size="xs">PDF généré</Badge>}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--neutral-500)', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          <span>{fmtDate(doc.createdAt)}</span>
                          <span>·</span>
                          <span>{doc.uploadedBy?.firstName} {doc.uploadedBy?.lastName}</span>
                          <span>·</span>
                          <span>{fmtSize(doc.size)}</span>
                          {doc.description && <><span>·</span><span style={{ fontStyle: 'italic' }}>{doc.description}</span></>}
                        </div>
                      </div>
                      <DocActions doc={doc} authUser={authUser} onDelete={() => setDocuments(ds => ds.filter(d => d._id !== doc._id))}/>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      {editMode && (
        <CreatePatientModal
          editPatient={patient}
          onClose={() => setEditMode(false)}
          onSuccess={p => { setPatient(p); setEditMode(false); }}
        />
      )}
      {showRecordModal && (
        <RecordModal
          patientId={patientId}
          editRecord={editRecord}
          onClose={() => setShowRecordModal(false)}
          onSuccess={r => {
            setRecords(rs => editRecord ? rs.map(x => x._id === r._id ? r : x) : [r, ...rs]);
            setShowRecordModal(false);
          }}
        />
      )}
      {showDocUpload && (
        <DocUploadModal
          patientId={patientId}
          onClose={() => setShowDocUpload(false)}
          onSuccess={d => { setDocuments(prev => [d, ...prev]); setShowDocUpload(false); }}
        />
      )}
      {showPdfGen && (
        <PdfGeneratorModal
          patientId={patientId}
          type={showPdfGen}
          onClose={() => setShowPdfGen(null)}
          onSuccess={d => { setDocuments(prev => [d, ...prev]); setShowPdfGen(null); }}
        />
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════
// LISTE DES PATIENTS
// ════════════════════════════════════════════════════════════════════════

function PatientsList({ onSelect }: { onSelect: (id: string) => void }) {
  const { user: authUser } = useAuth();
  const [patients,          setPatients]          = useState<Patient[]>([]);
  const [total,             setTotal]             = useState(0);
  const [page,              setPage]              = useState(1);
  const [search,            setSearch]            = useState('');
  const [filter,            setFilter]            = useState({ gender: '', bloodGroup: '' });
  const [loading,           setLoading]           = useState(true);
  const [showCreate,        setShowCreate]        = useState(false);
  const [myPatients,        setMyPatients]        = useState(false);
  const [exporting,         setExporting]         = useState(false);
  const [activeEmergencies, setActiveEmergencies] = useState<Map<string, ActiveEmergencyInfo>>(new Map());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, aer] = await Promise.all([
        adminGetAllPatients({ page, limit: 15, search: search || undefined, ...filter, myPatients: myPatients || undefined }),
        getActiveLinkedPatients().catch(() => ({ activeEmergencies: [] })),
      ]);
      setPatients(r.patients);
      setTotal(r.total);
      setActiveEmergencies(new Map(aer.activeEmergencies.map((e: ActiveEmergencyInfo) => [e.patientId, e])));
    } finally {
      setLoading(false);
    }
  }, [page, search, filter, myPatients]);

  useEffect(() => { load(); }, [load]);

  const handleExportPatients = async () => {
    setExporting(true);
    try {
      const r = await adminGetAllPatients({ limit: 999, search: search || undefined, ...filter, myPatients: myPatients || undefined });
      exportCSV(csvFilename('patients'), [
        'Prénom', 'Nom', 'Email', 'Téléphone', 'Date de naissance', 'Genre',
        'Groupe sanguin', 'Allergies', 'Pathologies chroniques',
        'Assureur', 'N° membre', 'Couverture %', 'VIP',
      ], r.patients.map((p: Patient) => [
        p.user.firstName,
        p.user.lastName,
        p.user.email,
        p.user.phone ?? '',
        p.dateOfBirth ? new Date(p.dateOfBirth).toLocaleDateString('fr-FR') : '',
        p.gender === 'M' ? 'Homme' : p.gender === 'F' ? 'Femme' : 'Autre',
        p.bloodGroup ?? '',
        (p.allergies ?? []).join(', '),
        (p.chronicConditions ?? []).join(', '),
        p.insurance?.provider ?? '',
        p.insurance?.memberId ?? '',
        p.insurance?.coverage ?? 0,
        p.isVip ? 'Oui' : 'Non',
      ]));
    } catch { /* silent */ }
    finally { setExporting(false); }
  };

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '20px 28px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>Patients · DPE</h1>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>
              {total} patient{total > 1 ? 's' : ''} enregistré{total > 1 ? 's' : ''}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {authUser?.role === 'doctor' && (
              <button
                onClick={() => { setMyPatients(v => !v); setPage(1); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '8px 14px', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600,
                  border: `1.5px solid ${myPatients ? 'var(--primary-400)' : 'var(--neutral-200)'}`,
                  background: myPatients ? 'var(--primary-50)' : 'white',
                  color: myPatients ? 'var(--primary-700)' : 'var(--neutral-600)',
                }}
              >
                <Icon name="user" size={13}/>
                Mes patients
              </button>
            )}
            <button
              onClick={handleExportPatients}
              disabled={exporting}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, cursor: exporting ? 'default' : 'pointer', fontSize: 13, fontWeight: 600, border: '1.5px solid var(--neutral-200)', background: 'white', color: 'var(--neutral-600)', opacity: exporting ? 0.6 : 1 }}
            >
              <Icon name={exporting ? 'loader' : 'download'} size={13}/>
              {exporting ? 'Export…' : 'Exporter CSV'}
            </button>
            {authUser?.role === 'admin' && (
              <Button variant="primary" icon="plus" onClick={() => setShowCreate(true)}>Nouveau patient</Button>
            )}
          </div>
        </div>

        {/* Barre de recherche & filtres */}
        <div style={{ display: 'flex', gap: 12 }}>
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, background: 'var(--neutral-50)', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '0 14px', height: 40 }}>
            <Icon name="search" size={15} color="var(--neutral-400)"/>
            <input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
              placeholder="Rechercher par nom, prénom, email..."
              style={{ flex: 1, border: 'none', outline: 'none', fontSize: 13.5, background: 'transparent', fontFamily: 'inherit' }}
            />
            {search && <button onClick={() => setSearch('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-400)', fontSize: 16, lineHeight: 1 }}>×</button>}
          </div>
          <select value={filter.gender} onChange={e => { setFilter(f => ({ ...f, gender: e.target.value })); setPage(1); }}
            style={{ border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '0 12px', fontSize: 13, height: 40, background: 'white', outline: 'none' }}>
            <option value="">Genre — tous</option>
            <option value="M">Homme</option>
            <option value="F">Femme</option>
          </select>
          <select value={filter.bloodGroup} onChange={e => { setFilter(f => ({ ...f, bloodGroup: e.target.value })); setPage(1); }}
            style={{ border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '0 12px', fontSize: 13, height: 40, background: 'white', outline: 'none' }}>
            <option value="">Groupe sg. — tous</option>
            {BLOOD_GROUPS.map(b => <option key={b} value={b}>{b}</option>)}
          </select>
        </div>
      </div>

      {/* Table */}
      <div style={{ flex: 1, overflowY: 'auto', background: 'var(--neutral-50)', padding: '16px 28px' }}>
        {loading
          ? <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[...Array(6)].map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 60, borderRadius: 10 }}/>
              ))}
            </div>
          : patients.length === 0
            ? <div style={{ textAlign: 'center', padding: '64px 0', color: 'var(--neutral-400)' }}>
                <div style={{ fontSize: 40, marginBottom: 16 }}>🩺</div>
                <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>Aucun patient trouvé</div>
                <div style={{ fontSize: 13 }}>Modifiez votre recherche ou créez un nouveau patient.</div>
              </div>
            : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {patients.map(p => {
                  const u   = p.user;
                  const age = calcAge(p.dateOfBirth);
                  const activeEmg = activeEmergencies.get(p._id);
                  const urgColors = activeEmg ? ['#DC2626','#EA580C','#CA8A04','#16A34A','#2563EB'][activeEmg.triageLevel - 1] : null;
                  return (
                    <button key={p._id} onClick={() => onSelect(p._id)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 14,
                        padding: '14px 18px', background: 'white', borderRadius: 12,
                        border: `1px solid ${activeEmg ? '#FECACA' : 'var(--neutral-100)'}`,
                        borderLeft: activeEmg ? `4px solid ${urgColors}` : undefined,
                        cursor: 'pointer', textAlign: 'left',
                        transition: 'box-shadow 0.15s', boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                      }}
                      onMouseEnter={e => (e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.08)')}
                      onMouseLeave={e => (e.currentTarget.style.boxShadow = '0 1px 2px rgba(0,0,0,0.03)')}
                    >
                      <Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatar} size={40}/>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--neutral-900)' }}>
                            {u.firstName} {u.lastName}
                          </span>
                          {activeEmg && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 20, background: '#FEF2F2', border: `1px solid #FECACA`, fontSize: 11, fontWeight: 800, color: urgColors! }}>
                              ⚡ URGENT · N{activeEmg.triageLevel}
                            </span>
                          )}
                          {p.isVip && <Badge tone="primary" size="xs">VIP</Badge>}
                          {!u.isActive && <Badge tone="danger" size="xs">Désactivé</Badge>}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--neutral-500)', display: 'flex', gap: 10 }}>
                          <span style={{ fontFamily: 'var(--font-mono)' }}>{p.patientId}</span>
                          <span>·</span>
                          <span>{age > 0 ? `${age} ans` : '—'}</span>
                          <span>·</span>
                          <span>{u.email}</span>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                        {p.bloodGroup && <Badge tone="neutral" size="xs">Gr. {p.bloodGroup}</Badge>}
                        {p.chronicConditions?.slice(0, 2).map(c => <Badge key={c} tone="warning" size="xs">{c}</Badge>)}
                        {(p.chronicConditions?.length ?? 0) > 2 && <Badge tone="neutral" size="xs">+{(p.chronicConditions?.length ?? 0) - 2}</Badge>}
                      </div>
                      <Icon name="chevron-right" size={14} color="var(--neutral-300)"/>
                    </button>
                  );
                })}

                {/* Pagination */}
                {total > 15 && (
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 8, paddingTop: 16 }}>
                    <Button variant="secondary" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
                      Précédent
                    </Button>
                    <span style={{ padding: '8px 14px', fontSize: 13, color: 'var(--neutral-600)' }}>
                      Page {page} / {Math.ceil(total / 15)}
                    </span>
                    <Button variant="secondary" size="sm" onClick={() => setPage(p => p + 1)} disabled={page >= Math.ceil(total / 15)}>
                      Suivant
                    </Button>
                  </div>
                )}
              </div>
            )
        }
      </div>

      {showCreate && (
        <CreatePatientModal
          onClose={() => setShowCreate(false)}
          onSuccess={p => { setShowCreate(false); load(); onSelect(p._id); }}
        />
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════
// PAGE PRINCIPALE
// ════════════════════════════════════════════════════════════════════════

export default function Patients() {
  const [view,       setView]       = useState<'list' | 'dossier'>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const location = useLocation();

  useEffect(() => {
    const state = location.state as { openPatientId?: string } | null;
    if (state?.openPatientId) {
      setSelectedId(state.openPatientId);
      setView('dossier');
      window.history.replaceState({}, '', location.pathname);
    }
  }, [location.state, location.pathname]);

  if (view === 'dossier' && selectedId) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <PatientDossier
          patientId={selectedId}
          onBack={() => { setView('list'); setSelectedId(null); }}
        />
      </div>
    );
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <PatientsList onSelect={id => { setSelectedId(id); setView('dossier'); }}/>
    </div>
  );
}
