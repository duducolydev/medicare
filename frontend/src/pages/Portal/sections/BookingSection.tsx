import { useState, useEffect, useMemo } from 'react';
import { Badge, Avatar, Button, Card } from '../../../components/ui';
import Icon from '../../../components/ui/Icon';
import { usePatientAuth } from '../../../context/PatientAuthContext';
import { useCurrencySymbol } from '../../../context/SettingsContext';
import {
  fetchPortalDepartments, fetchPortalDoctors, generateSlots, getNextAvailableLabel,
  getNextWorkdays, formatDateLabel, formatDateShort, createPatientAppointment,
  type PortalDepartment, type PortalDoctor, type BookingPayload,
} from '../../../services/portal';
import { DAY_MAP } from '../shared';

export default function BookingSection({ onBack }: { onBack: () => void }) {
  const cur = useCurrencySymbol();
  const { profile } = usePatientAuth();
  const [step, setStep] = useState(0);
  const [departments, setDepartments] = useState<PortalDepartment[]>([]);
  const [doctors,     setDoctors]     = useState<PortalDoctor[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [selectedDept, setSelectedDept] = useState<PortalDepartment | null>(null);
  const [selectedDoc,  setSelectedDoc]  = useState<PortalDoctor | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [motif,            setMotif]            = useState('');
  const [consultationType, setConsultationType] = useState<'in-person' | 'teleconsultation'>('in-person');
  const [confirmed,        setConfirmed]        = useState(false);
  const [submitting,       setSubmitting]       = useState(false);
  const [error,            setError]            = useState('');

  const workdays = useMemo(() => getNextWorkdays(7), []);

  useEffect(() => {
    fetchPortalDepartments().then(setDepartments).catch(() => {}).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedDept) return;
    setLoading(true); setDoctors([]);
    fetchPortalDoctors(selectedDept._id).then(setDoctors).catch(() => {}).finally(() => setLoading(false));
  }, [selectedDept]);

  const slots = useMemo(() => selectedDoc && selectedDate ? generateSlots(selectedDoc, selectedDate) : [], [selectedDoc, selectedDate]);

  const goBack = () => {
    if (step === 0) { onBack(); return; }
    setStep(s => s - 1); setSelectedSlot(null); setMotif(''); setConsultationType('in-person'); setError('');
    if (step === 1) { setSelectedDept(null); setDoctors([]); }
    if (step === 2) { setSelectedDoc(null); setSelectedDate(null); }
  };

  const handleConfirm = async () => {
    if (!profile || !selectedDoc || !selectedDept || !selectedDate || !selectedSlot) return;
    setSubmitting(true); setError('');
    try {
      const dayAvail = selectedDoc.availability.find(a => a.day === DAY_MAP[selectedDate.getDay()]);
      const duration = dayAvail?.slotDuration ?? 30;
      const [h, m]   = selectedSlot.split(':').map(Number);
      const endMin   = h * 60 + m + duration;
      const endTime  = `${String(Math.floor(endMin / 60)).padStart(2,'0')}:${String(endMin % 60).padStart(2,'0')}`;
      await createPatientAppointment({ patient: profile._id, doctor: selectedDoc._id, department: selectedDept._id, date: selectedDate.toISOString(), startTime: selectedSlot, endTime, motif: motif || 'Consultation', type: consultationType, fee: selectedDoc.consultationFee } as BookingPayload);
      setConfirmed(true);
    } catch { setError('Une erreur est survenue. Veuillez réessayer.'); }
    finally  { setSubmitting(false); }
  };

  const STEP_LABELS = ['Choisir une spécialité', 'Choisir un médecin', 'Choisir un créneau'];

  if (confirmed && selectedDoc && selectedDept && selectedDate && selectedSlot) {
    return (
      <div style={{ padding: '40px 32px', maxWidth: 600 }}>
        <Card padding={40} style={{ textAlign: 'center' }}>
          <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'var(--success-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
            <Icon name="check-circle" size={36} color="var(--success-600)"/>
          </div>
          <h2 style={{ fontSize: 24, fontWeight: 800, margin: '0 0 8px' }}>Rendez-vous confirmé !</h2>
          <p style={{ color: 'var(--neutral-500)', marginBottom: 32 }}>Votre rendez-vous a bien été enregistré dans le système.</p>
          <div style={{ background: 'var(--neutral-50)', borderRadius: 14, padding: 20, marginBottom: 28, textAlign: 'left' }}>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 16 }}>
              <Avatar name={`${selectedDoc.user.firstName} ${selectedDoc.user.lastName}`} size={48}/>
              <div>
                <div style={{ fontWeight: 700, fontSize: 17 }}>Dr. {selectedDoc.user.firstName} {selectedDoc.user.lastName}</div>
                <div style={{ fontSize: 13, color: 'var(--neutral-500)' }}>{selectedDoc.specialty}</div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {[{ i:'stethoscope',l:'Spécialité',v:selectedDept.name},{i:'calendar',l:'Date',v:formatDateLabel(selectedDate)},{i:'clock',l:'Heure',v:selectedSlot},{i:'video',l:'Type',v:consultationType==='teleconsultation'?'Téléconsultation':'Présentiel'},{i:'file',l:'Motif',v:motif||'Consultation'},{i:'wallet',l:'Tarif',v:`${selectedDoc.consultationFee.toLocaleString('fr-FR')} ${cur}`}].map(r=>(
                <div key={r.l} style={{ display:'flex',gap:8,alignItems:'center',padding:'8px 10px',background:'white',borderRadius:8 }}>
                  <Icon name={r.i} size={13} color="var(--primary-700)"/>
                  <div><div style={{fontSize:10,color:'var(--neutral-500)',fontWeight:600}}>{r.l.toUpperCase()}</div><div style={{fontSize:12.5,fontWeight:600}}>{r.v}</div></div>
                </div>
              ))}
            </div>
          </div>
          <Badge tone="info" icon="bell" style={{ marginBottom: 24 }}>Un rappel SMS vous sera envoyé 24h avant</Badge>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <Button variant="secondary" size="md" icon="calendar" onClick={() => onBack()}>Mes rendez-vous</Button>
            <Button variant="primary" size="md" icon="home" onClick={onBack}>Retour à l'accueil</Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div style={{ padding: '28px 32px', maxWidth: 960 }}>
      {/* Header étape */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <button onClick={goBack} style={{ width: 38, height: 38, borderRadius: 10, background: 'white', border: '1px solid var(--neutral-200)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="arrow-left" size={16}/>
        </button>
        <div>
          <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', fontWeight: 600 }}>ÉTAPE {step + 1} / 3</div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{STEP_LABELS[step]}</div>
        </div>
        <div style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
          {[0,1,2].map(s => (
            <div key={s} style={{ height: 4, width: 60, borderRadius: 2, background: s <= step ? 'var(--accent)' : 'var(--neutral-200)', transition: 'background 0.2s' }}/>
          ))}
        </div>
      </div>

      {/* Étape 0 — Département */}
      {step === 0 && (
        loading
          ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
              {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 130, borderRadius: 14 }}/>)}
            </div>
          : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
              {departments.map(d => (
                <button key={d._id} onClick={() => { setSelectedDept(d); setStep(1); }}
                  style={{ padding: '24px 20px', borderRadius: 14, background: 'white', border: '1.5px solid var(--neutral-200)', textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 16, transition: 'border-color 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--primary-300)'}
                  onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--neutral-200)'}>
                  <div style={{ width: 52, height: 52, borderRadius: 14, background: 'var(--sky-100)', color: 'var(--primary-700)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={d.icon} size={24} strokeWidth={1.5}/>
                  </div>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>{d.name}</div>
                    {d.description && <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{d.description}</div>}
                  </div>
                </button>
              ))}
            </div>
      )}

      {/* Étape 1 — Médecin */}
      {step === 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {selectedDept && <div style={{ fontSize: 13, color: 'var(--neutral-500)', marginBottom: 4, display: 'flex', gap: 6, alignItems: 'center' }}><Icon name={selectedDept.icon} size={14} color="var(--primary-700)"/>{selectedDept.name}</div>}
          {loading
            ? Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 90, borderRadius: 14 }}/>)
            : doctors.map(d => {
                const fullName = `${d.user.firstName} ${d.user.lastName}`;
                return (
                  <button key={d._id} onClick={() => { setSelectedDoc(d); setSelectedDate(workdays[0]); setStep(2); }}
                    style={{ padding: '18px 20px', borderRadius: 14, background: 'white', border: '1.5px solid var(--neutral-200)', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 16 }}
                    onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--primary-300)'}
                    onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--neutral-200)'}>
                    <Avatar name={fullName} size={52}/>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 2 }}>Dr. {fullName}</div>
                      <div style={{ fontSize: 13, color: 'var(--neutral-500)', marginBottom: 6 }}>
                        {d.specialty} · {d.experience} ans d'expérience · ⭐ {d.rating.toFixed(1)}
                      </div>
                      <Badge tone="teal" size="sm" icon="clock">{getNextAvailableLabel(d)}</Badge>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--primary-700)' }}>{d.consultationFee.toLocaleString('fr-FR')}</div>
                      <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{cur} / consult.</div>
                    </div>
                    <Icon name="chevron-right" size={18} color="var(--neutral-300)"/>
                  </button>
                );
              })
          }
        </div>
      )}

      {/* Étape 2 — Date + Créneau */}
      {step === 2 && selectedDoc && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: 24 }}>
          {/* Colonne gauche — récap + date */}
          <div>
            <Card padding={20} style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 14 }}>
                <Avatar name={`${selectedDoc.user.firstName} ${selectedDoc.user.lastName}`} size={48}/>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>Dr. {selectedDoc.user.firstName} {selectedDoc.user.lastName}</div>
                  <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{selectedDoc.specialty}</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary-700)', marginTop: 4 }}>{selectedDoc.consultationFee.toLocaleString('fr-FR')} {cur}</div>
                </div>
              </div>
              {selectedDept && <Badge tone="primary" size="sm" icon={selectedDept.icon}>{selectedDept.name}</Badge>}
            </Card>

            <Card padding={20}>
              <div className="label-tiny" style={{ marginBottom: 14 }}>CHOISIR UNE DATE</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {workdays.map((d, i) => {
                  const { day, num } = formatDateShort(d);
                  const isSelected  = selectedDate?.getTime() === d.getTime();
                  const hasSlots    = generateSlots(selectedDoc, d).length > 0;
                  const months      = ['jan','fév','mars','avr','mai','juin','juil','août','sep','oct','nov','déc'];
                  return (
                    <button key={i} onClick={() => { setSelectedDate(d); setSelectedSlot(null); }} disabled={!hasSlots}
                      style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 10, border: `1.5px solid ${isSelected ? 'var(--primary-700)' : 'var(--neutral-200)'}`, background: isSelected ? 'var(--primary-700)' : 'white', opacity: hasSlots ? 1 : 0.4, cursor: hasSlots ? 'pointer' : 'default' }}>
                      <div style={{ width: 36, height: 36, borderRadius: 8, background: isSelected ? 'rgba(255,255,255,0.15)' : 'var(--neutral-50)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <div style={{ fontSize: 9, fontWeight: 600, color: isSelected ? 'rgba(255,255,255,0.7)' : 'var(--neutral-400)', lineHeight: 1 }}>{day.toUpperCase()}</div>
                        <div style={{ fontSize: 16, fontWeight: 800, color: isSelected ? 'white' : 'var(--neutral-900)', lineHeight: 1 }}>{num}</div>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 500, color: isSelected ? 'white' : 'var(--neutral-700)' }}>
                        {day} {num} {months[d.getMonth()]}
                      </div>
                      {hasSlots && <div style={{ marginLeft: 'auto', fontSize: 11, color: isSelected ? 'rgba(255,255,255,0.7)' : 'var(--neutral-400)' }}>
                        {generateSlots(selectedDoc, d).length} créneaux
                      </div>}
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Colonne droite — créneaux + motif + confirm */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {selectedDate && (
              <Card padding={24}>
                <div className="label-tiny" style={{ marginBottom: 16 }}>
                  CRÉNEAUX — {formatDateLabel(selectedDate).toUpperCase()}
                </div>
                {slots.length === 0
                  ? <div style={{ textAlign: 'center', color: 'var(--neutral-400)', fontSize: 13, padding: '20px 0' }}>Aucun créneau disponible ce jour</div>
                  : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                      {slots.map(s => (
                        <button key={s} onClick={() => setSelectedSlot(s)}
                          style={{ padding: '10px 0', borderRadius: 10, fontFamily: 'var(--font-mono)', fontSize: 14, fontWeight: 600, background: selectedSlot === s ? 'var(--primary-700)' : 'white', color: selectedSlot === s ? 'white' : 'var(--neutral-800)', border: `1.5px solid ${selectedSlot === s ? 'var(--primary-700)' : 'var(--neutral-200)'}`, cursor: 'pointer' }}>
                          {s}
                        </button>
                      ))}
                    </div>
                }
              </Card>
            )}

            {selectedSlot && (
              <Card padding={24}>
                <div className="label-tiny" style={{ marginBottom: 12 }}>MOTIF DE CONSULTATION</div>
                <textarea value={motif} onChange={e => setMotif(e.target.value)}
                  placeholder="Décrivez brièvement votre motif de consultation…"
                  rows={3}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid var(--neutral-200)', fontSize: 13, fontFamily: 'inherit', outline: 'none', resize: 'none', boxSizing: 'border-box' }}
                />
              </Card>
            )}

            {selectedSlot && (
              <Card padding={24}>
                <div className="label-tiny" style={{ marginBottom: 14 }}>TYPE DE CONSULTATION</div>
                <div style={{ display: 'flex', gap: 10 }}>
                  {([
                    { value: 'in-person'       as const, icon: 'stethoscope', label: 'Présentiel',       desc: 'En cabinet médical'  },
                    { value: 'teleconsultation' as const, icon: 'video',       label: 'Téléconsultation', desc: 'Par vidéo en ligne'   },
                  ] as const).map(opt => {
                    const active = consultationType === opt.value;
                    return (
                      <button key={opt.value} onClick={() => setConsultationType(opt.value)}
                        style={{
                          flex: 1, padding: '14px 16px', borderRadius: 12, cursor: 'pointer', textAlign: 'left',
                          border: `2px solid ${active ? 'var(--primary-700)' : 'var(--neutral-200)'}`,
                          background: active ? 'var(--primary-50)' : 'white',
                          transition: 'border-color 0.15s, background 0.15s',
                        }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: active ? 'var(--primary-100)' : 'var(--neutral-100)' }}>
                            <Icon name={opt.icon} size={18} color={active ? 'var(--primary-700)' : 'var(--neutral-400)'}/>
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 13.5, fontWeight: 700, color: active ? 'var(--primary-700)' : 'var(--neutral-800)' }}>{opt.label}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--neutral-400)', marginTop: 1 }}>{opt.desc}</div>
                          </div>
                          {active && <Icon name="check-circle" size={16} color="var(--primary-700)"/>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}

            {error && (
              <div style={{ padding: '12px 16px', background: 'var(--danger-50)', borderRadius: 10, fontSize: 13, color: 'var(--danger-700)', display: 'flex', gap: 8, alignItems: 'center' }}>
                <Icon name="alert" size={14} color="var(--danger-600)"/>{error}
              </div>
            )}

            {selectedSlot && (
              <Button variant="accent" size="lg" fullWidth icon="check" loading={submitting} onClick={handleConfirm}>
                {submitting ? 'Réservation en cours…' : 'Confirmer le rendez-vous'}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Section Mes rendez-vous ───────────────────────────────────────────────────
