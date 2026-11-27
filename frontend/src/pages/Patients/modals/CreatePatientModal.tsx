import { useState, useEffect } from 'react';
import { Avatar, Button } from '../../../components/ui';
import Icon from '../../../components/ui/Icon';
import { useAuth } from '../../../context/AuthContext';
import {
  adminCreatePatient, adminUpdatePatient,
  type CreatePatientPayload,
} from '../../../services/patients';
import { getInsurers, type Insurer } from '../../../services/insurance';
import type { Patient, Doctor } from '../../../types';
import { api } from '../../../services/api';
import {
  BLOOD_GROUPS, GENDERS, REGIONS_SN, TagInput, Field, Input, Select,
} from '../shared';

interface PatientFormData {
  firstName: string; lastName: string; email: string; phone: string;
  dateOfBirth: string; gender: string;
  bloodGroup: string;
  allergies: string[]; chronicConditions: string[];
  doctors: string[];
  notes: string;
  insProvider: string; insMemberId: string; insCoverage: string; insExpiry: string; insInsurer: string;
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
  insProvider: '', insMemberId: '', insCoverage: '0', insExpiry: '', insInsurer: '',
  addrStreet: '', addrCity: 'Dakar', addrRegion: '', addrCountry: 'Sénégal',
  emergName: '', emergPhone: '', emergRelation: '',
  isVip: false,
});

export default function CreatePatientModal({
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
      insInsurer: p.insurance?.insurer ?? '',
      insCoverage: String(p.insurance?.coverage ?? 0), insExpiry: p.insurance?.expiryDate?.slice(0, 10) ?? '',
      addrStreet: p.address?.street ?? '', addrCity: p.address?.city ?? 'Dakar',
      addrRegion: p.address?.region ?? '', addrCountry: p.address?.country ?? 'Sénégal',
      emergName: p.emergencyContact?.name ?? '', emergPhone: p.emergencyContact?.phone ?? '',
      emergRelation: p.emergencyContact?.relationship ?? '',
      isVip: p.isVip,
    };
  });
  const [allDoctors, setAllDoctors] = useState<Doctor[]>([]);
  const [insurerList, setInsurerList] = useState<Insurer[]>([]);
  const [loading,    setLoading]    = useState(false);
  const [error,      setError]      = useState('');

  const set = (k: keyof PatientFormData) => (v: unknown) => setForm(f => ({ ...f, [k]: v }));

  useEffect(() => {
    api.get('/doctors').then(r => setAllDoctors(r.data.doctors)).catch(() => {});
    // Référentiel des organismes payeurs : le module Assurances peut être désactivé
    getInsurers({ active: true }).then(r => setInsurerList(r.insurers)).catch(() => setInsurerList([]));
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
          insurance: {
            provider: form.insProvider, memberId: form.insMemberId,
            coverage: Number(form.insCoverage), expiryDate: form.insExpiry || undefined,
            // Rattachement au referentiel : conditionne le tiers payant et les bordereaux
            insurer: form.insInsurer || undefined,
          },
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
              <Field label="Assureur">
                <select
                  value={form.insInsurer || (form.insProvider ? '__free' : '')}
                  onChange={e => {
                    const v = e.target.value;
                    if (v === '' || v === '__free') {
                      // Organisme hors convention : le nom reste saisi a la main
                      setForm(f => ({ ...f, insInsurer: '', insProvider: v === '__free' ? f.insProvider : '', insCoverage: v === '' ? '0' : f.insCoverage }));
                      return;
                    }
                    const ins = insurerList.find(i => i._id === v);
                    setForm(f => ({
                      ...f,
                      insInsurer:  v,
                      insProvider: ins?.name ?? f.insProvider,
                      // Le taux du contrat sert de repli : la grille de l'organisme primera
                      insCoverage: ins ? String(ins.defaultCoverage) : f.insCoverage,
                    }));
                  }}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13.5, fontFamily: 'inherit', background: 'white', color: 'var(--neutral-900)' }}
                >
                  <option value="">Aucun</option>
                  {insurerList.map(i => <option key={i._id} value={i._id}>{i.name}</option>)}
                  <option value="__free">Autre (hors convention)</option>
                </select>
                {!form.insInsurer && form.insProvider !== '' && (
                  <div style={{ marginTop: 8 }}>
                    <Input value={form.insProvider} onChange={set('insProvider')} placeholder="Nom de l'organisme"/>
                  </div>
                )}
              </Field>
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
