import { useState, useEffect, useMemo } from 'react';
import Button from '../../../components/ui/Button';
import Icon from '../../../components/ui/Icon';
import { useCurrencySymbol, useDateFormatter } from '../../../context/SettingsContext';
import { createInvoice, type Invoice } from '../../../services/billing';
import { getConsultations } from '../../../services/consultations';
import { getLabRequests, type LabRequest } from '../../../services/laboratory';
import { getPatientDispensings, type Dispensing } from '../../../services/pharmacy';
import { getAdmissions } from '../../../services/hospitalisation';
import { getInterventions } from '../../../services/bloc';
import { getPatientImagingHistory, type ImagingRequest } from '../../../services/imaging';
import { getDeliveries } from '../../../services/maternite';
import { adminGetAllPatients } from '../../../services/patients';
import { getInsurers, type Insurer } from '../../../services/insurance';
import type { Patient } from '../../../types';
import { DELIVERY_TYPE_LABEL, inputSt, nights, admissionAmount, imagingAmount, type BillingSources } from '../shared';

interface ManualLine { description: string; quantity: number; unitPrice: number; }

export default function NewInvoiceModal({
  initialPatient, initialConsultationId, onClose, onSaved,
}: {
  initialPatient?: { _id: string; name: string } | null;
  initialConsultationId?: string;
  onClose: () => void;
  onSaved: (inv: Invoice) => void;
}) {
  type SelPat = { _id: string; name: string; insurance?: { provider: string; coverage: number; memberId?: string; insurer?: string } };

  const cur      = useCurrencySymbol();
  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
  const { fmtDate } = useDateFormatter();
  const [patSearch,      setPatSearch]      = useState(initialPatient?.name ?? '');
  const [patResults,     setPatResults]     = useState<Patient[]>([]);
  const [selectedPat,    setSelectedPat]    = useState<SelPat | null>(initialPatient ?? null);
  const [sources,        setSources]        = useState<BillingSources | null>(null);
  const [loadSrc,        setLoadSrc]        = useState(false);
  const [selConsId,      setSelConsId]      = useState(initialConsultationId ?? '');
  const [selLabIds,      setSelLabIds]      = useState<string[]>([]);
  const [selDispIds,     setSelDispIds]     = useState<string[]>([]);
  const [selAdmIds,      setSelAdmIds]      = useState<string[]>([]);
  const [selBlocIds,     setSelBlocIds]     = useState<string[]>([]);
  const [selImgIds,      setSelImgIds]      = useState<string[]>([]);
  const [selDelivIds,    setSelDelivIds]    = useState<string[]>([]);
  const [manualLines,    setManualLines]    = useState<ManualLine[]>([]);
  const [discount,       setDiscount]       = useState('');
  const [applyInsurance, setApplyInsurance] = useState(false);
  const [notes,          setNotes]          = useState('');
  const [saving,         setSaving]         = useState(false);
  const [error,          setError]          = useState('');

  // Patient search — fetch all on mount, filter as user types
  useEffect(() => {
    if (selectedPat) { setPatResults([]); return; }
    const delay = patSearch.trim() ? 250 : 0;
    const t = setTimeout(async () => {
      try {
        const r = await adminGetAllPatients({ search: patSearch.trim() || undefined, limit: 10 });
        setPatResults(r.patients ?? []);
      } catch { setPatResults([]); }
    }, delay);
    return () => clearTimeout(t);
  }, [patSearch, selectedPat]);

  // Fetch sources when patient selected.
  // allSettled : un module désactivé ou interdit ne doit pas vider toute la liste.
  useEffect(() => {
    if (!selectedPat) { setSources(null); return; }
    const pid = selectedPat._id;
    setLoadSrc(true);
    Promise.allSettled([
      getConsultations({ patient: pid, limit: 10 }),
      getLabRequests({ patient: pid, limit: 20 }),
      getPatientDispensings(pid),
      getAdmissions({ patient: pid, limit: 20 }),
      getInterventions({ patient: pid }),
      getPatientImagingHistory(pid),
      getDeliveries({ patient: pid }),
    ]).then(([c, l, d, a, b, i, m]) => setSources({
      consultations:   c.status === 'fulfilled' ? c.value.consultations : [],
      labRequests:     l.status === 'fulfilled' ? l.value.requests.filter((r: LabRequest) => r.status !== 'cancelled') : [],
      dispensings:     d.status === 'fulfilled' ? d.value.dispensings.filter((x: Dispensing) => x.status === 'completed') : [],
      // Seuls les séjours terminés sont facturables (le nombre de nuits est alors figé)
      admissions:      a.status === 'fulfilled' ? a.value.admissions.filter(x => x.status === 'discharged' && (x.roomRef as any)?.dailyRate > 0) : [],
      interventions:   b.status === 'fulfilled' ? b.value.interventions.filter(x => x.status === 'completed' && x.fee > 0) : [],
      imagingRequests: i.status === 'fulfilled' ? i.value.filter((x: ImagingRequest) => x.status === 'completed') : [],
      deliveries:      m.status === 'fulfilled' ? m.value.deliveries.filter(x => x.status === 'completed' && x.fee > 0) : [],
    })).finally(() => setLoadSrc(false));
  }, [selectedPat]);

  const previewSubtotal = useMemo(() => {
    let total = 0;
    if (sources) {
      for (const req of sources.labRequests.filter(r => selLabIds.includes(r._id))) {
        for (const item of req.tests) {
          if ((item.test as any)?.price) total += (item.test as any).price;
        }
      }
      for (const d of sources.dispensings.filter(d => selDispIds.includes(d._id))) {
        total += d.totalAmount;
      }
      for (const a of sources.admissions.filter(a => selAdmIds.includes(a._id))) {
        total += admissionAmount(a);
      }
      for (const b of sources.interventions.filter(b => selBlocIds.includes(b._id))) {
        total += b.fee;
      }
      for (const r of sources.imagingRequests.filter(r => selImgIds.includes(r._id))) {
        total += imagingAmount(r);
      }
      for (const d of sources.deliveries.filter(d => selDelivIds.includes(d._id))) {
        total += d.fee;
      }
    }
    for (const l of manualLines) total += (l.quantity || 1) * (l.unitPrice || 0);
    return total;
  }, [sources, selLabIds, selDispIds, selAdmIds, selBlocIds, selImgIds, selDelivIds, manualLines]);

  // Organisme conventionne du patient : sa grille par acte prime sur le taux
  // du contrat, mais le calcul exact est fait par le serveur a l'enregistrement.
  const [insurers, setInsurers] = useState<Insurer[]>([]);
  useEffect(() => {
    getInsurers({ active: true }).then(r => setInsurers(r.insurers)).catch(() => setInsurers([]));
  }, []);
  const patInsurer = useMemo(
    () => insurers.find(i => i._id === selectedPat?.insurance?.insurer) ?? null,
    [insurers, selectedPat],
  );

  const insuranceAmount = useMemo(() => {
    if (!applyInsurance || !selectedPat?.insurance?.coverage) return 0;
    return Math.round(previewSubtotal * selectedPat.insurance.coverage / 100);
  }, [applyInsurance, selectedPat, previewSubtotal]);

  const previewTotal = useMemo(() => {
    if (applyInsurance) return Math.max(0, previewSubtotal - insuranceAmount);
    return Math.max(0, previewSubtotal - (parseFloat(discount) || 0));
  }, [previewSubtotal, applyInsurance, insuranceAmount, discount]);

  const addManualLine = () => setManualLines(p => [...p, { description: '', quantity: 1, unitPrice: 0 }]);
  const setML = (i: number, k: keyof ManualLine, v: string | number) =>
    setManualLines(p => p.map((l, idx) => idx === i ? { ...l, [k]: v } : l));

  const handleCreate = async () => {
    if (!selectedPat) { setError('Sélectionnez un patient.'); return; }
    const nothingSelected = !selConsId
      && selLabIds.length === 0 && selDispIds.length === 0
      && selAdmIds.length === 0 && selBlocIds.length === 0
      && selImgIds.length === 0 && selDelivIds.length === 0
      && !manualLines.some(l => l.description.trim());
    if (nothingSelected) { setError('Ajoutez au moins un élément à facturer.'); return; }
    setSaving(true); setError('');
    try {
      const extra = manualLines.filter(l => l.description.trim()).map(l => ({
        description: l.description, quantity: l.quantity || 1, unitPrice: l.unitPrice || 0,
        totalPrice: (l.quantity || 1) * (l.unitPrice || 0), type: 'other' as const,
      }));
      const ins = applyInsurance && selectedPat.insurance?.provider ? selectedPat.insurance : null;
      const { invoice } = await createInvoice({
        patientId:          selectedPat._id,
        consultationId:     selConsId  || undefined,
        labRequestIds:      selLabIds,
        dispensingIds:      selDispIds,
        admissionIds:       selAdmIds,
        interventionIds:    selBlocIds,
        imagingRequestIds:  selImgIds,
        deliveryIds:        selDelivIds,
        extraLines:         extra,
        discount:           ins ? 0 : (parseFloat(discount) || 0),
        notes:              notes.trim() || undefined,
        insuranceProvider:  ins?.provider,
        insuranceCoverage:  ins?.coverage,
        insurerId:          ins && selectedPat.insurance?.insurer ? selectedPat.insurance.insurer : undefined,
      });
      onSaved(invoice); onClose();
    } catch (e: any) { setError(e?.response?.data?.message ?? 'Erreur lors de la création.'); setSaving(false); }
  };

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.4)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1000, padding:20 }}>
      <div style={{ background:'white', borderRadius:18, width:'100%', maxWidth:1000, maxHeight:'92vh', display:'flex', flexDirection:'column', boxShadow:'0 24px 80px rgba(0,0,0,0.18)' }}>
        <div style={{ padding:'22px 24px 16px', borderBottom:'1px solid var(--neutral-100)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div>
            <div style={{ fontSize:11, fontWeight:700, color:'var(--neutral-400)', letterSpacing:'0.06em', marginBottom:3 }}>NOUVELLE FACTURE</div>
            <div style={{ fontSize:18, fontWeight:800 }}>Créer un brouillon</div>
          </div>
          <button onClick={onClose} style={{ width:32, height:32, borderRadius:9, border:'1px solid var(--neutral-200)', background:'white', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>

        <div style={{ flex:1, overflow:'auto', padding:'20px 24px', display:'flex', flexDirection:'column', gap:18, minHeight:360 }}>

          {/* Patient */}
          <div>
            <label style={{ fontSize:11, fontWeight:700, color:'var(--neutral-500)', letterSpacing:'0.06em', marginBottom:6, display:'block' }}>PATIENT *</label>
            {selectedPat ? (
              <div style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 14px', background:'var(--primary-50)', borderRadius:10, border:'1.5px solid var(--primary-200)' }}>
                <Icon name="user" size={14} color="var(--primary-600)"/>
                <span style={{ fontSize:13, fontWeight:600, color:'var(--primary-700)', flex:1 }}>{selectedPat.name}</span>
                <button onClick={() => { setSelectedPat(null); setPatSearch(''); setSources(null); setSelConsId(''); setSelLabIds([]); setSelDispIds([]); setSelAdmIds([]); setSelBlocIds([]); setSelImgIds([]); setSelDelivIds([]); setApplyInsurance(false); }}
                  style={{ background:'none', border:'none', cursor:'pointer', padding:0 }}>
                  <Icon name="x" size={13} color="var(--primary-500)"/>
                </button>
              </div>
            ) : (
              <div style={{ position:'relative' }}>
                <input value={patSearch} onChange={e => setPatSearch(e.target.value)}
                  placeholder="Rechercher un patient…" style={inputSt} autoFocus/>
                {patResults.length > 0 && (
                  <div style={{ position:'absolute', top:'100%', left:0, right:0, background:'white', border:'1px solid var(--neutral-200)', borderRadius:10, boxShadow:'0 8px 24px rgba(0,0,0,0.12)', zIndex:10, maxHeight:220, overflow:'auto', marginTop:4 }}>
                    {patResults.map((p: any) => (
                      <button key={p._id} onClick={() => { setSelectedPat({ _id: p._id, name: `${p.user.firstName} ${p.user.lastName}`, insurance: p.insurance?.provider ? { provider: p.insurance.provider, coverage: p.insurance.coverage ?? 0, memberId: p.insurance.memberId } : undefined }); setPatSearch(''); setPatResults([]); }}
                        style={{ display:'block', width:'100%', padding:'10px 14px', background:'none', border:'none', cursor:'pointer', textAlign:'left', fontSize:13, borderBottom:'1px solid var(--neutral-50)' }}>
                        <span style={{ fontWeight:600 }}>{p.user.firstName} {p.user.lastName}</span>
                        {p.patientId && <span style={{ fontSize:11, color:'var(--neutral-400)', marginLeft:8 }}>#{p.patientId}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {selectedPat && (
            <div style={{ display:'grid', gridTemplateColumns:'55% 1fr', gap:20, alignItems:'start' }}>

              {/* Left: sources */}
              <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
                {loadSrc ? (
                  <div style={{ display:'flex', gap:8, flexDirection:'column' }}>
                    {[1,2,3].map(i => <div key={i} className="skeleton" style={{ height:52, borderRadius:10 }}/>)}
                  </div>
                ) : sources && (
                  <>
                    {/* Consultations */}
                    {sources.consultations.length > 0 && (
                      <div>
                        <label style={{ fontSize:11, fontWeight:700, color:'var(--primary-600)', letterSpacing:'0.06em', marginBottom:8, display:'block' }}>CONSULTATIONS</label>
                        <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                          {sources.consultations.map(c => (
                            <label key={c._id} style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 12px', borderRadius:10, border:`1.5px solid ${selConsId===c._id?'var(--primary-300)':'var(--neutral-200)'}`, background:selConsId===c._id?'var(--primary-50)':'white', cursor:'pointer' }}>
                              <input type="radio" name="cons" checked={selConsId===c._id} onChange={() => setSelConsId(selConsId===c._id?'':c._id)} style={{ accentColor:'var(--primary-600)' }}/>
                              <div style={{ flex:1 }}>
                                <div style={{ fontSize:12.5, fontWeight:600 }}>{c.type==='follow-up'?'Suivi':c.type==='consultation'?'Consultation':c.type} — Dr {c.doctor.user.firstName} {c.doctor.user.lastName}</div>
                                <div style={{ fontSize:11, color:'var(--neutral-400)' }}>{fmtDate(c.date)}{c.diagnosis?` · ${c.diagnosis.slice(0,40)}…`:''}</div>
                              </div>
                              {c.doctor.consultationFee != null
                                ? <span style={{ fontSize:10, fontWeight:700, color:'var(--primary-600)', fontFamily:'var(--font-mono)' }}>{fmtPrice(c.doctor.consultationFee)}</span>
                                : <span style={{ fontSize:10, color:'var(--warning-600)', fontStyle:'italic' }}>tarif non défini</span>
                              }
                            </label>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Lab requests */}
                    {sources.labRequests.length > 0 && (
                      <div>
                        <label style={{ fontSize:11, fontWeight:700, color:'var(--teal-600)', letterSpacing:'0.06em', marginBottom:8, display:'block' }}>DEMANDES D'ANALYSES</label>
                        <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                          {sources.labRequests.map(r => {
                            const total = r.tests.reduce((s, t) => s + ((t.test as any)?.price ?? 0), 0);
                            const checked = selLabIds.includes(r._id);
                            return (
                              <label key={r._id} style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 12px', borderRadius:10, border:`1.5px solid ${checked?'var(--teal-300)':'var(--neutral-200)'}`, background:checked?'var(--teal-50)':'white', cursor:'pointer' }}>
                                <input type="checkbox" checked={checked} onChange={() => setSelLabIds(p => checked ? p.filter(x=>x!==r._id) : [...p, r._id])} style={{ accentColor:'var(--teal-600)' }}/>
                                <div style={{ flex:1 }}>
                                  <div style={{ fontSize:12.5, fontWeight:600 }}>{r.requestNumber} — {r.tests.length} analyse{r.tests.length>1?'s':''}</div>
                                  <div style={{ fontSize:11, color:'var(--neutral-400)' }}>{r.tests.map(t=>(t.test as any)?.name).filter(Boolean).slice(0,3).join(', ')}</div>
                                </div>
                                {total > 0 && <span style={{ fontSize:12, fontWeight:700, color:'var(--teal-700)', whiteSpace:'nowrap' }}>{fmtPrice(total)}</span>}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Dispensings */}
                    {sources.dispensings.length > 0 && (
                      <div>
                        <label style={{ fontSize:11, fontWeight:700, color:'var(--success-600)', letterSpacing:'0.06em', marginBottom:8, display:'block' }}>DISPENSATIONS</label>
                        <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                          {sources.dispensings.map(d => {
                            const checked = selDispIds.includes(d._id);
                            return (
                              <label key={d._id} style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 12px', borderRadius:10, border:`1.5px solid ${checked?'var(--success-300)':'var(--neutral-200)'}`, background:checked?'var(--success-50)':'white', cursor:'pointer' }}>
                                <input type="checkbox" checked={checked} onChange={() => setSelDispIds(p => checked ? p.filter(x=>x!==d._id) : [...p, d._id])} style={{ accentColor:'var(--success-600)' }}/>
                                <div style={{ flex:1 }}>
                                  <div style={{ fontSize:12.5, fontWeight:600 }}>{d.dispensingNumber} — {d.items.length} médicament{d.items.length>1?'s':''}</div>
                                  <div style={{ fontSize:11, color:'var(--neutral-400)' }}>{fmtDate(d.dispensedAt)}</div>
                                </div>
                                <span style={{ fontSize:12, fontWeight:700, color:'var(--success-700)', whiteSpace:'nowrap' }}>{fmtPrice(d.totalAmount)}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Hospitalisation — séjours clôturés, facturés à la nuit */}
                    {sources.admissions.length > 0 && (
                      <div>
                        <label style={{ fontSize:11, fontWeight:700, color:'#7C3AED', letterSpacing:'0.06em', marginBottom:8, display:'block' }}>SÉJOURS</label>
                        <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                          {sources.admissions.map(a => {
                            const checked = selAdmIds.includes(a._id);
                            const n = nights(a);
                            return (
                              <label key={a._id} style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 12px', borderRadius:10, border:`1.5px solid ${checked?'#C4B5FD':'var(--neutral-200)'}`, background:checked?'#F5F3FF':'white', cursor:'pointer' }}>
                                <input type="checkbox" checked={checked} onChange={() => setSelAdmIds(p => checked ? p.filter(x=>x!==a._id) : [...p, a._id])} style={{ accentColor:'#7C3AED' }}/>
                                <div style={{ flex:1 }}>
                                  <div style={{ fontSize:12.5, fontWeight:600 }}>{a.room ?? 'Chambre'} — {n} nuit{n>1?'s':''}</div>
                                  <div style={{ fontSize:11, color:'var(--neutral-400)' }}>{fmtDate(a.admissionDate)} → {a.dischargeDate ? fmtDate(a.dischargeDate) : '—'}</div>
                                </div>
                                <span style={{ fontSize:12, fontWeight:700, color:'#6D28D9', whiteSpace:'nowrap' }}>{fmtPrice(admissionAmount(a))}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Bloc opératoire — interventions terminées */}
                    {sources.interventions.length > 0 && (
                      <div>
                        <label style={{ fontSize:11, fontWeight:700, color:'#DB2777', letterSpacing:'0.06em', marginBottom:8, display:'block' }}>INTERVENTIONS</label>
                        <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                          {sources.interventions.map(b => {
                            const checked = selBlocIds.includes(b._id);
                            return (
                              <label key={b._id} style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 12px', borderRadius:10, border:`1.5px solid ${checked?'#FBCFE8':'var(--neutral-200)'}`, background:checked?'#FDF2F8':'white', cursor:'pointer' }}>
                                <input type="checkbox" checked={checked} onChange={() => setSelBlocIds(p => checked ? p.filter(x=>x!==b._id) : [...p, b._id])} style={{ accentColor:'#DB2777' }}/>
                                <div style={{ flex:1 }}>
                                  <div style={{ fontSize:12.5, fontWeight:600 }}>{b.interventionType} ({b.interventionNumber})</div>
                                  <div style={{ fontSize:11, color:'var(--neutral-400)' }}>{fmtDate(b.scheduledAt)} · Dr {b.surgeon?.user?.firstName} {b.surgeon?.user?.lastName}</div>
                                </div>
                                <span style={{ fontSize:12, fontWeight:700, color:'#BE185D', whiteSpace:'nowrap' }}>{fmtPrice(b.fee)}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Imagerie — demandes terminées */}
                    {sources.imagingRequests.length > 0 && (
                      <div>
                        <label style={{ fontSize:11, fontWeight:700, color:'#0891B2', letterSpacing:'0.06em', marginBottom:8, display:'block' }}>IMAGERIE</label>
                        <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                          {sources.imagingRequests.map(r => {
                            const checked = selImgIds.includes(r._id);
                            const amount  = imagingAmount(r);
                            return (
                              <label key={r._id} style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 12px', borderRadius:10, border:`1.5px solid ${checked?'#A5F3FC':'var(--neutral-200)'}`, background:checked?'#ECFEFF':'white', cursor:'pointer' }}>
                                <input type="checkbox" checked={checked} onChange={() => setSelImgIds(p => checked ? p.filter(x=>x!==r._id) : [...p, r._id])} style={{ accentColor:'#0891B2' }}/>
                                <div style={{ flex:1 }}>
                                  <div style={{ fontSize:12.5, fontWeight:600 }}>{r.requestNumber} — {r.exams?.length ?? 0} examen{(r.exams?.length ?? 0)>1?'s':''}</div>
                                  <div style={{ fontSize:11, color:'var(--neutral-400)' }}>{(r.exams ?? []).map(e => (e.examType as any)?.name).filter(Boolean).slice(0,3).join(', ')}</div>
                                </div>
                                {amount > 0
                                  ? <span style={{ fontSize:12, fontWeight:700, color:'#0E7490', whiteSpace:'nowrap' }}>{fmtPrice(amount)}</span>
                                  : <span style={{ fontSize:10, color:'var(--warning-600)', fontStyle:'italic' }}>tarif non défini</span>}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Maternité — accouchements terminés */}
                    {sources.deliveries.length > 0 && (
                      <div>
                        <label style={{ fontSize:11, fontWeight:700, color:'#D97706', letterSpacing:'0.06em', marginBottom:8, display:'block' }}>ACCOUCHEMENTS</label>
                        <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
                          {sources.deliveries.map(d => {
                            const checked = selDelivIds.includes(d._id);
                            return (
                              <label key={d._id} style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 12px', borderRadius:10, border:`1.5px solid ${checked?'#FDE68A':'var(--neutral-200)'}`, background:checked?'#FFFBEB':'white', cursor:'pointer' }}>
                                <input type="checkbox" checked={checked} onChange={() => setSelDelivIds(p => checked ? p.filter(x=>x!==d._id) : [...p, d._id])} style={{ accentColor:'#D97706' }}/>
                                <div style={{ flex:1 }}>
                                  <div style={{ fontSize:12.5, fontWeight:600 }}>{d.deliveryNumber} — {DELIVERY_TYPE_LABEL[d.deliveryType] ?? d.deliveryType}</div>
                                  <div style={{ fontSize:11, color:'var(--neutral-400)' }}>{fmtDate(d.deliveryDate)}</div>
                                </div>
                                <span style={{ fontSize:12, fontWeight:700, color:'#B45309', whiteSpace:'nowrap' }}>{fmtPrice(d.fee)}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {sources.consultations.length===0 && sources.labRequests.length===0 && sources.dispensings.length===0
                      && sources.admissions.length===0 && sources.interventions.length===0
                      && sources.imagingRequests.length===0 && sources.deliveries.length===0 && (
                      <div style={{ padding:'16px 20px', background:'var(--neutral-50)', borderRadius:10, color:'var(--neutral-500)', fontSize:13, textAlign:'center' }}>
                        Aucun acte facturable disponible pour ce patient.
                        <div style={{ fontSize:11.5, marginTop:6, color:'var(--neutral-400)' }}>
                          Les séjours, interventions et accouchements ne sont facturables qu'une fois terminés et tarifés.
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Right: manual lines + discount + notes + total */}
              <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
                {/* Lignes manuelles */}
                <div>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
                    <label style={{ fontSize:11, fontWeight:700, color:'var(--neutral-500)', letterSpacing:'0.06em' }}>LIGNES MANUELLES</label>
                    <button onClick={addManualLine} style={{ display:'flex', alignItems:'center', gap:5, padding:'4px 10px', borderRadius:7, border:'1px solid var(--neutral-200)', background:'white', cursor:'pointer', fontSize:12, color:'var(--neutral-600)' }}>
                      <Icon name="plus" size={11}/> Ajouter
                    </button>
                  </div>
                  {manualLines.length === 0 && (
                    <div style={{ padding:'14px', background:'var(--neutral-50)', borderRadius:10, color:'var(--neutral-400)', fontSize:12, textAlign:'center' }}>
                      Cliquez sur "Ajouter" pour une ligne libre
                    </div>
                  )}
                  {manualLines.map((l, i) => (
                    <div key={i} style={{ display:'grid', gridTemplateColumns:'1fr 50px 80px 32px', gap:6, marginBottom:6, alignItems:'center' }}>
                      <input value={l.description} onChange={e => setML(i,'description',e.target.value)}
                        placeholder="Description" style={{ ...inputSt, fontSize:12 }}/>
                      <input type="number" min={1} value={l.quantity} onChange={e => setML(i,'quantity',parseInt(e.target.value)||1)}
                        style={{ ...inputSt, fontSize:12 }}/>
                      <input type="number" min={0} value={l.unitPrice} onChange={e => setML(i,'unitPrice',parseFloat(e.target.value)||0)}
                        placeholder="Prix" style={{ ...inputSt, fontSize:12 }}/>
                      <button onClick={() => setManualLines(p => p.filter((_,idx)=>idx!==i))} style={{ width:32, height:32, borderRadius:8, border:'1px solid var(--danger-200)', background:'var(--danger-50)', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}>
                        <Icon name="trash-2" size={12} color="var(--danger-600)"/>
                      </button>
                    </div>
                  ))}
                </div>

                {/* Assurance */}
                {selectedPat?.insurance?.provider && selectedPat.insurance.coverage > 0 && (
                  <div style={{ padding:'12px 14px', background:'#eff6ff', borderRadius:10, border:'1px solid #bfdbfe' }}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:8 }}>
                      <div>
                        <div style={{ fontSize:9.5, fontWeight:700, color:'#1d4ed8', letterSpacing:'0.06em', marginBottom:2 }}>ASSURANCE MALADIE</div>
                        <div style={{ fontSize:13, fontWeight:800, color:'#1e3a8a' }}>{selectedPat.insurance.provider}</div>
                        {selectedPat.insurance.memberId && <div style={{ fontSize:10.5, color:'#3b82f6' }}>N° {selectedPat.insurance.memberId}</div>}
                      </div>
                      <div style={{ fontSize:20, fontWeight:900, color:'#1d4ed8' }}>{selectedPat.insurance.coverage}%</div>
                    </div>
                    <label style={{ display:'flex', alignItems:'center', gap:7, cursor:'pointer' }}>
                      <input type="checkbox" checked={applyInsurance} onChange={e => { setApplyInsurance(e.target.checked); if (e.target.checked) setDiscount(''); }} style={{ accentColor:'#2563eb', width:14, height:14 }}/>
                      <span style={{ fontSize:12, fontWeight:600, color:'#1d4ed8' }}>Appliquer la prise en charge</span>
                    </label>
                    {applyInsurance && (patInsurer?.rules?.length ?? 0) > 0 && (
                      <div style={{ marginTop:8, fontSize:10.5, color:'#1d4ed8' }}>
                        Grille conventionnée ({patInsurer!.rules.length} règle{patInsurer!.rules.length > 1 ? 's' : ''} par acte) :
                        le montant définitif est calculé à l'enregistrement.
                      </div>
                    )}
                    {applyInsurance && previewSubtotal > 0 && (
                      <div style={{ marginTop:8, padding:'6px 8px', background:'#dbeafe', borderRadius:7, fontSize:11, color:'#1e40af', display:'flex', flexDirection:'column', gap:2 }}>
                        <div style={{ display:'flex', justifyContent:'space-between' }}>
                          <span>Part assureur ({selectedPat.insurance.coverage}%)</span>
                          <strong>{fmtPrice(insuranceAmount)}</strong>
                        </div>
                        <div style={{ display:'flex', justifyContent:'space-between' }}>
                          <span>Part patient</span>
                          <strong>{fmtPrice(Math.max(0, previewSubtotal - insuranceAmount))}</strong>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Remise */}
                {!applyInsurance && (
                  <div>
                    <label style={{ fontSize:11, fontWeight:700, color:'var(--neutral-500)', letterSpacing:'0.06em', marginBottom:6, display:'block' }}>REMISE ({cur})</label>
                    <input type="number" min={0} value={discount} onChange={e => setDiscount(e.target.value)} placeholder="0" style={inputSt}/>
                  </div>
                )}

                {/* Notes */}
                <div>
                  <label style={{ fontSize:11, fontWeight:700, color:'var(--neutral-500)', letterSpacing:'0.06em', marginBottom:6, display:'block' }}>NOTES</label>
                  <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3}
                    style={{ ...inputSt, resize:'vertical' }} placeholder="Informations complémentaires…"/>
                </div>

                {/* Total */}
                <div style={{ padding:'14px 16px', background: applyInsurance ? '#eff6ff' : 'var(--primary-50)', borderRadius:12, border:`1px solid ${applyInsurance ? '#bfdbfe' : 'var(--primary-100)'}` }}>
                  <div style={{ fontSize:11, color: applyInsurance ? '#3b82f6' : 'var(--primary-500)', marginBottom:4 }}>
                    {applyInsurance ? 'Part patient (estimation)' : 'Estimation (pharmacie + labo)'}
                  </div>
                  <div style={{ fontSize:20, fontWeight:800, color: applyInsurance ? '#1d4ed8' : 'var(--primary-700)' }}>{fmtPrice(previewTotal)}</div>
                </div>
              </div>

            </div>
          )}
        </div>

        {error && <div style={{ margin:'0 24px', padding:'10px 14px', background:'var(--danger-50)', color:'var(--danger-700)', borderRadius:8, fontSize:13 }}>{error}</div>}
        <div style={{ padding:'16px 24px', borderTop:'1px solid var(--neutral-100)', display:'flex', justifyContent:'flex-end', gap:10 }}>
          <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
          <Button variant="primary" size="md" loading={saving} onClick={handleCreate} disabled={!selectedPat} icon="file-text">
            Créer le brouillon
          </Button>
        </div>
      </div>
    </div>
  );
}
