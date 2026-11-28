import { useState, useEffect, useMemo } from 'react';
import { Badge, Avatar, Button } from '../../../components/ui';
import Icon from '../../../components/ui/Icon';
import { useCurrencySymbol } from '../../../context/SettingsContext';
import {
  createLabRequest,
  type LabTest, type LabRequest, type LabUrgency, type LabCategory,
} from '../../../services/laboratory';
import { adminGetAllPatients } from '../../../services/patients';
import { api } from '../../../services/api';
import type { Patient, Doctor } from '../../../types';
import { CATEGORY_LABEL, CATEGORY_COLOR, URGENCY_LABEL, URGENCY_TONE } from '../shared';

export default function NewRequestModal({
  labTests,
  prefill,
  onClose,
  onCreated,
}: {
  labTests:  LabTest[];
  prefill?:  { patientId?: string; patientName?: string; doctorId?: string; consultationId?: string };
  onClose:   () => void;
  onCreated: (r: LabRequest) => void;
}) {
  const cur      = useCurrencySymbol();
  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
  const [step,         setStep]         = useState(0);
  const [patientQuery, setPatientQuery] = useState(prefill?.patientName ?? '');
  const [patients,     setPatients]     = useState<Patient[]>([]);
  const [selPatient,   setSelPatient]   = useState<Patient | null>(null);
  const [doctors,      setDoctors]      = useState<Doctor[]>([]);
  const [selDoctorId,  setSelDoctorId]  = useState(prefill?.doctorId ?? '');
  const [urgency,      setUrgency]      = useState<LabUrgency>('routine');
  const [clinicalInfo, setClinicalInfo] = useState('');
  const [selTests,     setSelTests]     = useState<Set<string>>(new Set());
  const [catFilter,    setCatFilter]    = useState('');
  const [testSearch,   setTestSearch]   = useState('');
  const [saving,       setSaving]       = useState(false);
  const [error,        setError]        = useState('');

  // Pré-sélection patient via prefill
  useEffect(() => {
    if (prefill?.patientId) {
      api.get(`/patients/${prefill.patientId}`).then(r => {
        setSelPatient(r.data.patient);
        setStep(1);
      }).catch(() => {});
    }
  }, [prefill?.patientId]);

  // Recherche patients
  useEffect(() => {
    if (patientQuery.length < 2) { setPatients([]); return; }
    const t = setTimeout(() => {
      adminGetAllPatients({ search: patientQuery, limit: 8 }).then(r => setPatients(r.patients));
    }, 300);
    return () => clearTimeout(t);
  }, [patientQuery]);

  // Charger les médecins
  useEffect(() => {
    api.get('/doctors').then(r => setDoctors(r.data.doctors ?? [])).catch(() => {});
  }, []);

  const filteredTests = useMemo(() => {
    let list = labTests.filter(t => t.isActive);
    if (catFilter) list = list.filter(t => t.category === catFilter);
    if (testSearch) {
      const s = testSearch.toLowerCase();
      list = list.filter(t => t.name.toLowerCase().includes(s) || t.code.toLowerCase().includes(s));
    }
    return list;
  }, [labTests, catFilter, testSearch]);

  const selectedCost = useMemo(() =>
    labTests.filter(t => selTests.has(t._id)).reduce((acc, t) => acc + t.price, 0),
  [labTests, selTests]);

  const toggleTest = (id: string) =>
    setSelTests(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });

  const handleCreate = async () => {
    if (!selPatient) { setError('Sélectionner un patient.'); return; }
    if (!selDoctorId) { setError('Sélectionner un médecin.'); return; }
    if (selTests.size === 0) { setError('Sélectionner au moins une analyse.'); return; }
    setSaving(true);
    setError('');
    try {
      const r = await createLabRequest({
        patientId:       selPatient._id,
        doctorId:        selDoctorId,
        testIds:         Array.from(selTests),
        urgency,
        clinicalInfo:    clinicalInfo.trim() || undefined,
        consultationId:  prefill?.consultationId,
      });
      onCreated(r.request);
      onClose();
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Erreur lors de la création.');
    } finally {
      setSaving(false);
    }
  };

  const STEPS = ['Patient', 'Analyses', 'Confirmer'];
  const patName = selPatient ? `${(selPatient.user as any).firstName} ${(selPatient.user as any).lastName}` : '';

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth: 680, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,0.2)' }}>

        {/* Header */}
        <div style={{ padding: '22px 24px 16px', borderBottom: '1px solid var(--neutral-100)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div style={{ fontSize: 17, fontWeight: 800 }}>Nouvelle demande d'analyses</div>
            <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 9, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={14}/>
            </button>
          </div>
          {/* Steps */}
          <div style={{ display: 'flex', gap: 6 }}>
            {STEPS.map((s, i) => (
              <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div style={{
                  width: 26, height: 26, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700,
                  background: i < step ? 'var(--success-500)' : (i === step ? 'var(--primary-600)' : 'var(--neutral-100)'),
                  color: i <= step ? 'white' : 'var(--neutral-400)',
                }}>
                  {i < step ? <Icon name="check" size={12} color="white"/> : i + 1}
                </div>
                <span style={{ fontSize: 12.5, fontWeight: i === step ? 700 : 500, color: i === step ? 'var(--primary-700)' : 'var(--neutral-500)' }}>{s}</span>
                {i < STEPS.length - 1 && <span style={{ color: 'var(--neutral-300)', marginLeft: 2 }}>›</span>}
              </div>
            ))}
          </div>
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px' }}>

          {/* Step 0 : Patient + Médecin + Urgence */}
          {step === 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>PATIENT *</label>
                {selPatient ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'var(--primary-50)', borderRadius: 10, border: '1.5px solid var(--primary-200)' }}>
                    <Avatar name={patName} size={36}/>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{patName}</div>
                      {selPatient.patientId && <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontFamily: 'var(--font-mono)' }}>{selPatient.patientId}</div>}
                    </div>
                    <button onClick={() => setSelPatient(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-400)' }}>
                      <Icon name="x" size={14}/>
                    </button>
                  </div>
                ) : (
                  <div style={{ position: 'relative' }}>
                    <input
                      value={patientQuery}
                      onChange={e => setPatientQuery(e.target.value)}
                      placeholder="Rechercher par nom…"
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                    />
                    {patients.length > 0 && (
                      <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'white', borderRadius: 10, border: '1px solid var(--neutral-200)', boxShadow: '0 8px 32px rgba(0,0,0,0.12)', zIndex: 10, marginTop: 4 }}>
                        {patients.map(p => {
                          const n = `${(p.user as any).firstName} ${(p.user as any).lastName}`;
                          return (
                            <button key={p._id} onClick={() => { setSelPatient(p); setPatients([]); setPatientQuery(n); }}
                              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', width: '100%', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
                              <Avatar name={n} size={30}/>
                              <div><div style={{ fontSize: 13, fontWeight: 600 }}>{n}</div><div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{p.patientId}</div></div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>MÉDECIN PRESCRIPTEUR *</label>
                <select
                  value={selDoctorId}
                  onChange={e => setSelDoctorId(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white' }}
                >
                  <option value="">Sélectionner un médecin…</option>
                  {doctors.map((d: any) => (
                    <option key={d._id} value={d._id}>
                      Dr. {d.user?.firstName} {d.user?.lastName} · {d.specialty}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 8, display: 'block' }}>URGENCE</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {(['routine', 'urgent', 'stat'] as LabUrgency[]).map(u => (
                    <button key={u} onClick={() => setUrgency(u)} style={{
                      flex: 1, padding: '10px 12px', borderRadius: 10, border: `1.5px solid ${urgency === u ? `var(--${URGENCY_TONE[u]}-400)` : 'var(--neutral-200)'}`,
                      background: urgency === u ? `var(--${URGENCY_TONE[u]}-50)` : 'white',
                      cursor: 'pointer', fontSize: 13, fontWeight: urgency === u ? 700 : 500,
                      color: urgency === u ? `var(--${URGENCY_TONE[u]}-700)` : 'var(--neutral-600)',
                    }}>
                      {URGENCY_LABEL[u]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>CONTEXTE CLINIQUE</label>
                <textarea
                  value={clinicalInfo}
                  onChange={e => setClinicalInfo(e.target.value)}
                  rows={3}
                  placeholder="Motif, diagnostic suspecté, informations pertinentes pour le laboratoire…"
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, fontFamily: 'inherit', outline: 'none', resize: 'vertical', boxSizing: 'border-box' }}
                />
              </div>
            </div>
          )}

          {/* Step 1 : Sélection analyses */}
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  value={testSearch}
                  onChange={e => setTestSearch(e.target.value)}
                  placeholder="Rechercher une analyse (NFS, Glycémie…)"
                  style={{ flex: 1, padding: '9px 14px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none' }}
                />
                <select
                  value={catFilter}
                  onChange={e => setCatFilter(e.target.value)}
                  style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white' }}
                >
                  <option value="">Toutes catégories</option>
                  {(Object.entries(CATEGORY_LABEL) as [LabCategory, string][]).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>

              {selTests.size > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: 'var(--primary-50)', borderRadius: 8, border: '1px solid var(--primary-200)' }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--primary-700)' }}>
                    {selTests.size} analyse{selTests.size > 1 ? 's' : ''} sélectionnée{selTests.size > 1 ? 's' : ''}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary-800)' }}>{fmtPrice(selectedCost)}</span>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 380, overflowY: 'auto' }}>
                {filteredTests.map(t => {
                  const checked = selTests.has(t._id);
                  return (
                    <button key={t._id} onClick={() => toggleTest(t._id)} style={{
                      display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 10,
                      border: `1.5px solid ${checked ? 'var(--primary-300)' : 'var(--neutral-150)'}`,
                      background: checked ? 'var(--primary-50)' : 'var(--neutral-25, white)', cursor: 'pointer', textAlign: 'left',
                    }}>
                      <div style={{
                        width: 20, height: 20, borderRadius: 6, border: `2px solid ${checked ? 'var(--primary-500)' : 'var(--neutral-300)'}`,
                        background: checked ? 'var(--primary-500)' : 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                      }}>
                        {checked && <Icon name="check" size={11} color="white"/>}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 13.5, fontWeight: 600 }}>{t.name}</span>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, background: 'var(--neutral-100)', padding: '1px 5px', borderRadius: 4 }}>{t.code}</span>
                          <Badge tone={CATEGORY_COLOR[t.category] as never} size="xs">{CATEGORY_LABEL[t.category]}</Badge>
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--neutral-400)', marginTop: 2 }}>
                          Délai {t.turnaroundHours}h{t.unit ? ` · ${t.unit}` : ''}{t.normalRange?.text ? ` · Réf: ${t.normalRange.text}` : ''}
                        </div>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--neutral-700)', flexShrink: 0 }}>
                        {fmtPrice(t.price)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 2 : Confirmation */}
          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ padding: '14px 16px', background: 'var(--neutral-50)', borderRadius: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', marginBottom: 8 }}>RÉCAPITULATIF</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                  <div><span style={{ fontWeight: 600 }}>Patient :</span> {patName}</div>
                  <div><span style={{ fontWeight: 600 }}>Médecin :</span> {doctors.find((d: any) => d._id === selDoctorId) ? `Dr. ${(doctors.find((d: any) => d._id === selDoctorId) as any)?.user?.firstName} ${(doctors.find((d: any) => d._id === selDoctorId) as any)?.user?.lastName}` : '—'}</div>
                  <div><span style={{ fontWeight: 600 }}>Urgence :</span> {URGENCY_LABEL[urgency]}</div>
                  {clinicalInfo && <div><span style={{ fontWeight: 600 }}>Contexte :</span> {clinicalInfo}</div>}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', marginBottom: 8 }}>ANALYSES ({selTests.size})</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {labTests.filter(t => selTests.has(t._id)).map(t => (
                    <div key={t._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--neutral-50)', borderRadius: 9 }}>
                      <div>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>{t.name}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, marginLeft: 8, color: 'var(--neutral-500)' }}>{t.code}</span>
                      </div>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{fmtPrice(t.price)}</span>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', borderTop: '2px solid var(--neutral-200)', fontWeight: 800, fontSize: 14 }}>
                    <span>Total estimé</span>
                    <span style={{ color: 'var(--primary-700)' }}>{fmtPrice(selectedCost)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {error && <div style={{ margin: '0 24px', padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}

        {/* Footer */}
        <div style={{ padding: '16px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', gap: 10 }}>
          <Button variant="secondary" onClick={step === 0 ? onClose : () => setStep(s => s - 1)} size="md">
            {step === 0 ? 'Annuler' : '← Retour'}
          </Button>
          {step < 2
            ? <Button variant="primary" onClick={() => { setError(''); setStep(s => s + 1); }} size="md" iconRight="arrow-right">Suivant</Button>
            : <Button variant="primary" onClick={handleCreate} loading={saving} size="md">Créer la demande</Button>
          }
        </div>
      </div>
    </div>
  );
}
