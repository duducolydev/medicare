import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import Button  from '../components/ui/Button';
import Badge   from '../components/ui/Badge';
import Icon    from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import { useCurrencySymbol, useDateFormatter } from '../context/SettingsContext';
import {
  getInvoices, getInvoiceStats, createInvoice, updateInvoice,
  sendInvoice, cancelInvoice, downloadInvoicePdf,
  type Invoice, type InvoiceStats, type InvoiceLineType,
} from '../services/billing';
import {
  createPayment, METHOD_LABEL as CASH_METHOD_LABEL, METHOD_COLOR, METHOD_ICON,
  COUNTER_METHODS, type PaymentMethod as CashMethod,
} from '../services/payments';
import { getConsultations, type Consultation } from '../services/consultations';
import { getLabRequests, type LabRequest }      from '../services/laboratory';
import { getPatientDispensings, type Dispensing } from '../services/pharmacy';
import { getAdmissions, type Admission }        from '../services/hospitalisation';
import { getInterventions, type BlocIntervention } from '../services/bloc';
import { getPatientImagingHistory, type ImagingRequest } from '../services/imaging';
import { getDeliveries, type Delivery }         from '../services/maternite';
import { adminGetAllPatients } from '../services/patients';
import { getInsurers, type Insurer } from '../services/insurance';
import type { Patient } from '../types';
import { exportCSV, csvFilename } from '../utils/csv';
import { confirmAction } from '../lib/confirm';

// ── Constantes ────────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<string, string> = {
  draft: 'Brouillon', sent: 'Envoyée', partial: 'Partiellement réglée', paid: 'Payée', cancelled: 'Annulée',
};
const STATUS_TONE: Record<string, 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'teal' | 'info'> = {
  draft: 'neutral', sent: 'info', partial: 'warning', paid: 'success', cancelled: 'danger',
};
const PAYMENT_LABEL: Record<string, string> = {
  cash: 'Espèces', mobile_money: 'Mobile Money', insurance: 'Assurance', card: 'Carte bancaire', autre: 'Autre',
};
const DELIVERY_TYPE_LABEL: Record<string, string> = {
  vaginal: 'Voie basse', cesarean: 'Césarienne', forceps: 'Forceps', vacuum: 'Ventouse',
};
const LINE_TYPE_COLOR: Record<string, string> = {
  consultation: 'var(--primary-600)', lab: 'var(--teal-600)',
  pharmacy: 'var(--success-600)',
  hospitalisation: '#7C3AED', bloc: '#DB2777', imagerie: '#0891B2', maternite: '#D97706',
  other: 'var(--neutral-500)',
};
const LINE_TYPE_LABEL: Record<string, string> = {
  consultation: 'Consultation', lab: 'Labo', pharmacy: 'Pharma',
  hospitalisation: 'Séjour', bloc: 'Bloc', imagerie: 'Imagerie', maternite: 'Maternité',
  other: 'Autre',
};

/** Sources facturables disponibles pour un patient. */
interface BillingSources {
  consultations:   Consultation[];
  labRequests:     LabRequest[];
  dispensings:     Dispensing[];
  admissions:      Admission[];
  interventions:   BlocIntervention[];
  imagingRequests: ImagingRequest[];
  deliveries:      Delivery[];
}

/** Nuits facturables d'un séjour — même règle que le backend : minuits franchis, minimum 1. */
function nights(a: Admission): number {
  const start = new Date(a.admissionDate); start.setHours(0, 0, 0, 0);
  const end   = a.dischargeDate ? new Date(a.dischargeDate) : new Date();
  end.setHours(0, 0, 0, 0);
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000));
}

function admissionAmount(a: Admission): number {
  return nights(a) * ((a.roomRef as any)?.dailyRate ?? 0);
}

function imagingAmount(r: ImagingRequest): number {
  return (r.exams ?? []).reduce((s, e) => s + ((e.examType as any)?.price ?? 0), 0);
}
const TABS: { id: string; label: string }[] = [
  { id: 'all', label: 'Toutes' },
  { id: 'draft', label: 'Brouillons' },
  { id: 'sent',  label: 'Envoyées' },
  { id: 'partial', label: 'Partielles' },
  { id: 'paid',  label: 'Payées' },
  { id: 'cancelled', label: 'Annulées' },
];

const inputSt: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)',
  fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box',
  fontFamily: 'inherit', color: 'var(--neutral-900)', background: 'white',
};
// ── PayModal ──────────────────────────────────────────────────────────────────

function PayModal({ invoice, onClose, onPaid }: { invoice: Invoice; onClose: () => void; onPaid: (inv: Invoice) => void }) {
  const cur      = useCurrencySymbol();
  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
  const paid     = invoice.amountPaid ?? 0;
  const balance  = invoice.totalAmount - paid;

  const [method,    setMethod]    = useState<CashMethod>('cash');
  const [amount,    setAmount]    = useState(String(balance));
  const [reference, setReference] = useState('');
  const [saving,    setSaving]    = useState(false);
  const [error,     setError]     = useState('');
  const value = Number(amount) || 0;

  // L'encaissement passe par la Caisse : un reçu numéroté est émis et la session
  // de caisse du guichetier est créditée lorsqu'il s'agit d'espèces.
  const handle = async () => {
    setSaving(true); setError('');
    try {
      const { invoice: updated } = await createPayment({
        invoiceId: invoice._id,
        amount:    value,
        method,
        reference: reference.trim() || undefined,
      });
      onPaid(updated as Invoice);
      onClose();
    } catch (e: any) { setError(e?.response?.data?.message ?? 'Erreur.'); setSaving(false); }
  };

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.4)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1000, padding:20 }}>
      <div style={{ background:'white', borderRadius:16, width:460, maxHeight:'92vh', overflowY:'auto', padding:28, boxShadow:'0 20px 60px rgba(0,0,0,0.18)' }}>
        <div style={{ fontSize:16, fontWeight:800, marginBottom:6 }}>Encaisser la facture</div>
        <div style={{ fontSize:13, color:'var(--neutral-500)', marginBottom:16 }}>
          {invoice.invoiceNumber} — total {fmtPrice(invoice.totalAmount)}
        </div>

        <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:18 }}>
          {paid > 0 && <Badge tone="success" size="sm">Déjà réglé {fmtPrice(paid)}</Badge>}
          <Badge tone="warning" size="sm">Reste à payer {fmtPrice(balance)}</Badge>
        </div>

        <label style={{ fontSize:11, fontWeight:700, color:'var(--neutral-500)', letterSpacing:'0.06em', marginBottom:6, display:'block' }}>MOYEN DE PAIEMENT</label>
        <div style={{ display:'flex', flexWrap:'wrap', gap:6, marginBottom:16 }}>
          {COUNTER_METHODS.map(m => (
            <button key={m} onClick={() => setMethod(m)}
              style={{ padding:'7px 12px', borderRadius:20, border:'1.5px solid ' + (method===m ? METHOD_COLOR[m] : 'var(--neutral-200)'), background: method===m ? METHOD_COLOR[m] + '14' : 'white', color: method===m ? METHOD_COLOR[m] : 'var(--neutral-600)', fontSize:12.5, fontWeight: method===m ? 700 : 500, cursor:'pointer', display:'flex', alignItems:'center', gap:6 }}>
              <Icon name={METHOD_ICON[m]} size={13} color="currentColor"/>
              {CASH_METHOD_LABEL[m]}
            </button>
          ))}
        </div>

        <div style={{ display:'flex', gap:12 }}>
          <div style={{ flex:1 }}>
            <label style={{ fontSize:11, fontWeight:700, color:'var(--neutral-500)', letterSpacing:'0.06em', marginBottom:6, display:'block' }}>MONTANT ({cur})</label>
            <input type="number" min={1} max={balance} value={amount} onChange={e => setAmount(e.target.value)} style={inputSt}/>
            {value > 0 && value < balance && (
              <div style={{ marginTop:6, fontSize:11.5, color:'var(--warning-700)', fontWeight:600 }}>
                Règlement partiel — reste {fmtPrice(balance - value)}
              </div>
            )}
          </div>
          <div style={{ flex:1 }}>
            <label style={{ fontSize:11, fontWeight:700, color:'var(--neutral-500)', letterSpacing:'0.06em', marginBottom:6, display:'block' }}>RÉFÉRENCE</label>
            <input value={reference} onChange={e => setReference(e.target.value)} style={inputSt} placeholder="N° de transaction"/>
          </div>
        </div>

        {method === 'cash' && (
          <div style={{ marginTop:14, fontSize:11.5, color:'var(--neutral-500)' }}>
            Un règlement en espèces exige une caisse ouverte (module Caisse &amp; Paiements).
          </div>
        )}

        {error && <div style={{ marginTop:12, fontSize:12, color:'var(--danger-600)', background:'var(--danger-50)', padding:'8px 12px', borderRadius:8 }}>{error}</div>}
        <div style={{ display:'flex', gap:10, justifyContent:'flex-end', marginTop:20 }}>
          <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
          <Button variant="primary" size="md" loading={saving} disabled={saving || value <= 0 || value > balance} onClick={handle} icon="check">
            Encaisser {value > 0 ? fmtPrice(value) : ''}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── InvoiceEditModal ──────────────────────────────────────────────────────────

interface EditLine { description: string; quantity: number; unitPrice: number; type: InvoiceLineType; }

function InvoiceEditModal({ invoice, onClose, onSaved }: { invoice: Invoice; onClose: () => void; onSaved: (inv: Invoice) => void }) {
  const [lines,         setLines]         = useState<EditLine[]>(invoice.lines.map(l => ({ description: l.description, quantity: l.quantity, unitPrice: l.unitPrice, type: l.type })));
  const [discount,      setDiscount]      = useState(String(invoice.insuranceCoverage ? 0 : invoice.discount));
  const [notes,         setNotes]         = useState(invoice.notes ?? '');
  const [useInsurance,  setUseInsurance]  = useState(!!invoice.insuranceCoverage);
  const [insProvider,   setInsProvider]   = useState(invoice.insuranceProvider ?? '');
  const [insCoverage,   setInsCoverage]   = useState(String(invoice.insuranceCoverage ?? ''));
  const [saving,        setSaving]        = useState(false);
  const [error,         setError]         = useState('');
  const cur      = useCurrencySymbol();
  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;

  const subtotal = lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0);
  const insAmt   = useInsurance && insCoverage ? Math.round(subtotal * parseFloat(insCoverage) / 100) : 0;
  const totalAmount = Math.max(0, subtotal - (useInsurance ? insAmt : (parseFloat(discount) || 0)));

  const setLine = (i: number, k: keyof EditLine, v: string | number) =>
    setLines(prev => prev.map((l, idx) => idx === i ? { ...l, [k]: v } : l));

  const addLine = () => setLines(prev => [...prev, { description: '', quantity: 1, unitPrice: 0, type: 'other' }]);
  const delLine = (i: number) => setLines(prev => prev.filter((_, idx) => idx !== i));

  const handleSave = async () => {
    setSaving(true); setError('');
    try {
      const payload = lines.filter(l => l.description.trim()).map(l => ({
        description: l.description, quantity: l.quantity, unitPrice: l.unitPrice,
        totalPrice: l.quantity * l.unitPrice, type: l.type,
      }));
      const data: Parameters<typeof updateInvoice>[1] = {
        lines: payload, notes: notes.trim() || undefined,
      };
      if (useInsurance && insCoverage) {
        data.insuranceProvider = insProvider.trim() || undefined;
        data.insuranceCoverage = parseFloat(insCoverage);
      } else if (!useInsurance && invoice.insuranceCoverage) {
        data.clearInsurance = true;
        data.discount = parseFloat(discount) || 0;
      } else {
        data.discount = parseFloat(discount) || 0;
      }
      const { invoice: saved } = await updateInvoice(invoice._id, data);
      onSaved(saved); onClose();
    } catch (e: any) { setError(e?.response?.data?.message ?? 'Erreur.'); }
    finally { setSaving(false); }
  };

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.4)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1000, padding:20 }}>
      <div style={{ background:'white', borderRadius:18, width:'100%', maxWidth:680, maxHeight:'90vh', display:'flex', flexDirection:'column', boxShadow:'0 24px 80px rgba(0,0,0,0.18)' }}>
        <div style={{ padding:'22px 24px 16px', borderBottom:'1px solid var(--neutral-100)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div>
            <div style={{ fontSize:11, fontWeight:700, color:'var(--neutral-400)', letterSpacing:'0.06em', marginBottom:3 }}>MODIFIER BROUILLON</div>
            <div style={{ fontSize:18, fontWeight:800 }}>{invoice.invoiceNumber}</div>
          </div>
          <button onClick={onClose} style={{ width:32, height:32, borderRadius:9, border:'1px solid var(--neutral-200)', background:'white', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>

        <div style={{ flex:1, overflow:'auto', padding:'20px 24px', display:'flex', flexDirection:'column', gap:14 }}>
          {/* Lines */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 80px 100px 80px 36px', gap:6, alignItems:'center' }}>
            {['Description','Qté','Prix unit.','Type',''].map(h => (
              <div key={h} style={{ fontSize:10, fontWeight:700, color:'var(--neutral-400)', letterSpacing:'0.06em' }}>{h}</div>
            ))}
          </div>
          {lines.map((l, i) => (
            <div key={i} style={{ display:'grid', gridTemplateColumns:'1fr 80px 100px 80px 36px', gap:6, alignItems:'center' }}>
              <input value={l.description} onChange={e => setLine(i, 'description', e.target.value)}
                placeholder="Description de la ligne" style={{ ...inputSt, fontSize:12 }}/>
              <input type="number" min={1} value={l.quantity} onChange={e => setLine(i, 'quantity', parseInt(e.target.value) || 1)}
                style={{ ...inputSt, fontSize:12 }}/>
              <input type="number" min={0} value={l.unitPrice} onChange={e => setLine(i, 'unitPrice', parseFloat(e.target.value) || 0)}
                style={{ ...inputSt, fontSize:12 }}/>
              <select value={l.type} onChange={e => setLine(i, 'type', e.target.value)} style={{ ...inputSt, fontSize:11, padding:'9px 6px' }}>
                {Object.entries(LINE_TYPE_LABEL).map(([v, lb]) => <option key={v} value={v}>{lb}</option>)}
              </select>
              <button onClick={() => delLine(i)} style={{ width:32, height:32, borderRadius:8, border:'1px solid var(--danger-200)', background:'var(--danger-50)', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}>
                <Icon name="trash-2" size={12} color="var(--danger-600)"/>
              </button>
            </div>
          ))}
          <button onClick={addLine} style={{ display:'flex', alignItems:'center', gap:6, padding:'8px 12px', borderRadius:9, border:'1.5px dashed var(--primary-300)', background:'var(--primary-50)', cursor:'pointer', color:'var(--primary-600)', fontSize:12, fontWeight:600, width:'fit-content' }}>
            <Icon name="plus" size={12} color="var(--primary-600)"/> Ajouter une ligne
          </button>

          {/* Assurance / Remise */}
          <div style={{ padding:'14px 16px', background:'var(--neutral-50)', borderRadius:12, display:'flex', flexDirection:'column', gap:10 }}>
            <label style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer', fontSize:13, fontWeight:600, color:'var(--neutral-700)' }}>
              <input type="checkbox" checked={useInsurance} onChange={e => setUseInsurance(e.target.checked)} style={{ accentColor:'var(--primary-600)', width:15, height:15 }}/>
              Prise en charge assurance
            </label>
            {useInsurance ? (
              <div style={{ display:'grid', gridTemplateColumns:'1fr 120px', gap:10 }}>
                <div>
                  <label style={{ fontSize:10, fontWeight:700, color:'var(--neutral-400)', letterSpacing:'0.06em', marginBottom:4, display:'block' }}>ASSUREUR</label>
                  <input value={insProvider} onChange={e => setInsProvider(e.target.value)} placeholder="Ex : NSIA, IPM Sonatel…" style={{ ...inputSt, fontSize:12 }}/>
                </div>
                <div>
                  <label style={{ fontSize:10, fontWeight:700, color:'var(--neutral-400)', letterSpacing:'0.06em', marginBottom:4, display:'block' }}>COUVERTURE %</label>
                  <input type="number" min={0} max={100} value={insCoverage} onChange={e => setInsCoverage(e.target.value)} placeholder="80" style={{ ...inputSt, fontSize:12 }}/>
                </div>
                {insCoverage && <div style={{ gridColumn:'1/-1', fontSize:12, color:'var(--primary-700)' }}>
                  Part assureur : {fmtPrice(insAmt)}  ·  Part patient : {fmtPrice(totalAmount)}
                </div>}
              </div>
            ) : (
              <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                <div style={{ flex:1 }}>
                  <label style={{ fontSize:10, fontWeight:700, color:'var(--neutral-400)', letterSpacing:'0.06em', marginBottom:4, display:'block' }}>REMISE ({cur})</label>
                  <input type="number" min={0} value={discount} onChange={e => setDiscount(e.target.value)} style={{ ...inputSt, fontSize:12 }}/>
                </div>
              </div>
            )}
            <div style={{ fontSize:12, color:'var(--neutral-500)', borderTop:'1px solid var(--neutral-200)', paddingTop:8 }}>
              Sous-total : {fmtPrice(subtotal)}
              <span style={{ fontWeight:800, color:'var(--neutral-900)', fontSize:15, marginLeft:16 }}>Total : {fmtPrice(totalAmount)}</span>
            </div>
          </div>
          <div>
            <label style={{ fontSize:11, fontWeight:700, color:'var(--neutral-500)', letterSpacing:'0.06em', marginBottom:6, display:'block' }}>NOTES</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
              style={{ ...inputSt, resize:'vertical' }} placeholder="Observations, informations complémentaires…"/>
          </div>
        </div>

        {error && <div style={{ margin:'0 24px', padding:'10px 14px', background:'var(--danger-50)', color:'var(--danger-700)', borderRadius:8, fontSize:13 }}>{error}</div>}
        <div style={{ padding:'16px 24px', borderTop:'1px solid var(--neutral-100)', display:'flex', justifyContent:'flex-end', gap:10 }}>
          <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
          <Button variant="primary" size="md" loading={saving} onClick={handleSave}>Enregistrer les modifications</Button>
        </div>
      </div>
    </div>
  );
}

// ── NewInvoiceModal ───────────────────────────────────────────────────────────

interface ManualLine { description: string; quantity: number; unitPrice: number; }

function NewInvoiceModal({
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

// ── InvoiceCard ───────────────────────────────────────────────────────────────

function InvoiceCard({ invoice, expanded, onToggle, onEdit, onPay, onSend, onCancel, isAdmin }: {
  invoice: Invoice; expanded: boolean;
  onToggle: () => void;
  onEdit:   () => void;
  onPay:    () => void;
  onSend:   () => void;
  onCancel: () => void;
  isAdmin:  boolean;
}) {
  const { fmtDate } = useDateFormatter();
  const [downloading, setDownloading] = useState(false);
  const cur      = useCurrencySymbol();
  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
  const handleDownload = async () => {
    setDownloading(true);
    try { await downloadInvoicePdf(invoice._id, invoice.invoiceNumber); }
    catch { /* silent */ }
    finally { setDownloading(false); }
  };

  const pat  = invoice.patient;
  const name = `${pat.user.firstName} ${pat.user.lastName}`;
  const typesCovered = [...new Set(invoice.lines.map(l => l.type))];

  return (
    <div style={{ background:'white', borderRadius:14, border:'1px solid var(--neutral-100)', overflow:'hidden', transition:'box-shadow 0.2s' }}>
      {/* Header row */}
      <button onClick={onToggle} style={{ width:'100%', display:'flex', alignItems:'center', gap:12, padding:'14px 18px', background:'none', border:'none', cursor:'pointer', textAlign:'left' }}>
        <div style={{ flex:'0 0 auto', display:'flex', flexDirection:'column', alignItems:'flex-start', gap:3, minWidth:160 }}>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:12, fontWeight:800, background:'var(--neutral-100)', padding:'2px 8px', borderRadius:6 }}>{invoice.invoiceNumber}</span>
          <Badge tone={STATUS_TONE[invoice.status]} size="xs">{STATUS_LABEL[invoice.status]}</Badge>
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:13.5, fontWeight:700, color:'var(--neutral-900)' }}>{name}</div>
          <div style={{ fontSize:11.5, color:'var(--neutral-400)', marginTop:2, display:'flex', gap:8 }}>
            <span>{fmtDate(invoice.createdAt)}</span>
            <span>·</span>
            <span>{invoice.lines.length} ligne{invoice.lines.length>1?'s':''}</span>
            {typesCovered.map(t => (
              <span key={t} style={{ color: LINE_TYPE_COLOR[t], fontWeight:600 }}>{LINE_TYPE_LABEL[t]}</span>
            ))}
          </div>
        </div>
        <div style={{ flex:'0 0 auto', textAlign:'right' }}>
          <div style={{ fontSize:16, fontWeight:800, color:'var(--neutral-900)' }}>{fmtPrice(invoice.totalAmount)}</div>
          {invoice.discount > 0 && <div style={{ fontSize:11, color:'var(--success-600)' }}>−{fmtPrice(invoice.discount)} remise</div>}
          {invoice.status === 'partial' && (
            <div style={{ fontSize:11, color:'var(--warning-700)', fontWeight:700 }}>
              reste {fmtPrice(invoice.totalAmount - (invoice.amountPaid ?? 0))}
            </div>
          )}
        </div>
        <Icon name={expanded?'chevron-up':'chevron-down'} size={14} color="var(--neutral-400)"/>
      </button>

      {/* Expanded detail */}
      {expanded && (
        <div style={{ borderTop:'1px solid var(--neutral-100)', padding:'16px 18px', display:'flex', flexDirection:'column', gap:14 }}>
          {/* Lines table */}
          <table style={{ width:'100%', borderCollapse:'collapse', fontSize:12.5 }}>
            <thead>
              <tr style={{ background:'var(--neutral-50)' }}>
                {['Description','Qté','P.U.','Total','Type'].map(h => (
                  <th key={h} style={{ padding:'7px 10px', textAlign:'left', fontSize:10, fontWeight:700, color:'var(--neutral-400)', letterSpacing:'0.05em' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {invoice.lines.map((l, i) => (
                <tr key={i} style={{ borderBottom:'1px solid var(--neutral-50)' }}>
                  <td style={{ padding:'8px 10px', color:'var(--neutral-800)' }}>{l.description}</td>
                  <td style={{ padding:'8px 10px', color:'var(--neutral-500)', textAlign:'center' }}>{l.quantity}</td>
                  <td style={{ padding:'8px 10px', color:'var(--neutral-600)', fontFamily:'var(--font-mono)' }}>{fmtPrice(l.unitPrice)}</td>
                  <td style={{ padding:'8px 10px', fontWeight:700, fontFamily:'var(--font-mono)' }}>{fmtPrice(l.totalPrice)}</td>
                  <td style={{ padding:'8px 10px' }}>
                    <span style={{ fontSize:10, fontWeight:700, color: LINE_TYPE_COLOR[l.type], background:'var(--neutral-50)', padding:'2px 7px', borderRadius:6 }}>
                      {LINE_TYPE_LABEL[l.type]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Footer: totals + meta + actions */}
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-end', gap:16, flexWrap:'wrap' }}>
            <div style={{ fontSize:12, color:'var(--neutral-500)', display:'flex', flexDirection:'column', gap:3 }}>
              {invoice.discount > 0 && <span>Sous-total : {fmtPrice(invoice.subtotal)}</span>}
              {invoice.discount > 0 && (
                <span style={{ color:'var(--success-600)' }}>
                  {invoice.insuranceCoverage
                    ? `Prise en charge (${invoice.insuranceCoverage}%) :`
                    : 'Remise :'
                  } -{fmtPrice(invoice.discount)}
                </span>
              )}
              {invoice.paymentMethod && invoice.status === 'paid' && (
                <span style={{ display:'flex', alignItems:'center', gap:4 }}>
                  <Icon name="check-circle" size={12} color="var(--success-500)"/>
                  Payée via {PAYMENT_LABEL[invoice.paymentMethod]}{invoice.paidAt ? ` • ${fmtDate(invoice.paidAt)}` : ''}
                </span>
              )}
              {invoice.status === 'partial' && (
                <>
                  <span style={{ color:'var(--success-600)' }}>Encaissé : {fmtPrice(invoice.amountPaid ?? 0)}</span>
                  <span style={{ color:'var(--warning-700)', fontWeight:700 }}>
                    Reste à payer : {fmtPrice(invoice.totalAmount - (invoice.amountPaid ?? 0))}
                  </span>
                </>
              )}
              {invoice.sentAt && !invoice.paidAt && (
                <span style={{ display:'flex', alignItems:'center', gap:4 }}>
                  <Icon name="send" size={12} color="var(--info-500)"/>
                  Envoyée le {fmtDate(invoice.sentAt)}
                </span>
              )}
              {invoice.notes && <span style={{ fontStyle:'italic' }}>{invoice.notes}</span>}
            </div>
            <div style={{ display:'flex', alignItems:'center', gap:12 }}>
              <button onClick={handleDownload} disabled={downloading} style={{ display:'flex', alignItems:'center', gap:5, padding:'6px 12px', borderRadius:8, border:'1px solid var(--neutral-200)', background:downloading?'var(--neutral-50)':'white', cursor:downloading?'default':'pointer', fontSize:11.5, fontWeight:600, color:'var(--neutral-600)', opacity:downloading?0.6:1 }}>
                <Icon name={downloading?'loader':'download'} size={12} color={downloading?'var(--neutral-400)':undefined}/>PDF
              </button>
              <div style={{ fontSize:18, fontWeight:800, color:'var(--neutral-900)' }}>{fmtPrice(invoice.totalAmount)}</div>
            </div>
          </div>

          {/* Action buttons */}
          {invoice.status !== 'paid' && invoice.status !== 'cancelled' && (
            <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
              {(invoice.status === 'draft' || invoice.status === 'sent') && (
                <button onClick={onEdit} style={{ display:'flex', alignItems:'center', gap:6, padding:'7px 14px', borderRadius:9, border:'1.5px solid var(--neutral-200)', background:'white', cursor:'pointer', fontSize:12, fontWeight:600, color:'var(--neutral-700)' }}>
                  <Icon name="edit" size={12}/>Modifier
                </button>
              )}
              {invoice.status === 'draft' && (
                <button onClick={onSend} style={{ display:'flex', alignItems:'center', gap:6, padding:'7px 14px', borderRadius:9, border:'1.5px solid var(--info-300)', background:'var(--info-50)', cursor:'pointer', fontSize:12, fontWeight:600, color:'var(--info-700)' }}>
                  <Icon name="send" size={12}/>Envoyer
                </button>
              )}
              <button onClick={onPay} style={{ display:'flex', alignItems:'center', gap:6, padding:'7px 14px', borderRadius:9, border:'1.5px solid var(--success-300)', background:'var(--success-50)', cursor:'pointer', fontSize:12, fontWeight:600, color:'var(--success-700)' }}>
                <Icon name="check-circle" size={12}/>Encaisser
              </button>
              {isAdmin && (
                <button onClick={onCancel} style={{ display:'flex', alignItems:'center', gap:6, padding:'7px 14px', borderRadius:9, border:'1.5px solid var(--danger-200)', background:'var(--danger-50)', cursor:'pointer', fontSize:12, fontWeight:600, color:'var(--danger-700)' }}>
                  <Icon name="x-circle" size={12}/>Annuler
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function Facturation() {
  const { user } = useAuth();
  const { fmtDate } = useDateFormatter();
  const cur      = useCurrencySymbol();
  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
  const location = useLocation();
  const autoFill = (location.state as any)?.invoiceFor as { patientId: string; patientName: string; consultationId?: string } | undefined;

  const [invoices,     setInvoices]     = useState<Invoice[]>([]);
  const [stats,        setStats]        = useState<InvoiceStats | null>(null);
  const [loading,      setLoading]      = useState(true);
  const [loadingMore,  setLoadingMore]  = useState(false);
  const [page,         setPage]         = useState(1);
  const [totalPages,   setTotalPages]   = useState(1);
  const [total,        setTotal]        = useState(0);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search,       setSearch]       = useState('');
  const [dateFrom,     setDateFrom]     = useState('');
  const [dateTo,       setDateTo]       = useState('');
  const [expandedId,   setExpandedId]   = useState<string | null>(null);
  const [showNew,      setShowNew]      = useState(false);
  const [editInvoice,  setEditInvoice]  = useState<Invoice | null>(null);
  const [payInvoice,   setPayInvoice]   = useState<Invoice | null>(null);
  const [,             setActionId]     = useState<string | null>(null);
  const [actionError,  setActionError]  = useState('');
  const [exporting,    setExporting]    = useState(false);

  const isAdmin = user?.role === 'admin';
  const PAGE_SIZE = 20;

  const load = useCallback(async (p = 1) => {
    if (p === 1) setLoading(true); else setLoadingMore(true);
    try {
      const r = await getInvoices({ status: statusFilter === 'all' ? undefined : statusFilter, search, dateFrom, dateTo, page: p, limit: PAGE_SIZE });
      setInvoices(prev => p === 1 ? r.invoices : [...prev, ...r.invoices]);
      setPage(r.page);
      setTotalPages(r.totalPages);
      setTotal(r.total);
    } finally { if (p === 1) setLoading(false); else setLoadingMore(false); }
  }, [statusFilter, search, dateFrom, dateTo]);

  const loadStats = useCallback(() => {
    getInvoiceStats().then(setStats).catch(() => {});
  }, []);

  useEffect(() => { load(1); }, [load]);
  useEffect(() => { loadStats(); }, [loadStats]);

  // Handle autoFill from Consultations page
  useEffect(() => {
    if (autoFill) {
      setShowNew(true);
      window.history.replaceState({}, '');
    }
  }, [autoFill]);

  const handleExportInvoices = async () => {
    setExporting(true);
    try {
      const r = await getInvoices({
        status: statusFilter === 'all' ? undefined : statusFilter,
        search, dateFrom, dateTo, page: 1, limit: 999,
      });
      const STATUS_FR: Record<string, string> = { draft: 'Brouillon', sent: 'Envoyée', paid: 'Payée', cancelled: 'Annulée' };
      const METHOD_FR: Record<string, string> = { cash: 'Espèces', card: 'Carte', mobile_money: 'Mobile Money', insurance: 'Assurance', bank_transfer: 'Virement' };
      exportCSV(csvFilename('factures'), [
        'N° Facture', 'Patient', 'Date création', 'Statut',
        'Mode de paiement', `Sous-total (${cur})`, `Réduction (${cur})`, `Total (${cur})`,
        'Assureur', 'Couverture %', 'Date paiement',
      ], r.invoices.map((inv: Invoice) => {
        const p = inv.patient as any;
        const patName = p?.user ? `${p.user.firstName} ${p.user.lastName}` : '';
        return [
          inv.invoiceNumber,
          patName,
          fmtDate(inv.createdAt),
          STATUS_FR[inv.status] ?? inv.status,
          inv.paymentMethod ? (METHOD_FR[inv.paymentMethod] ?? inv.paymentMethod) : '',
          inv.subtotal ?? '',
          inv.discount ?? 0,
          inv.totalAmount,
          inv.insuranceProvider ?? '',
          inv.insuranceCoverage ?? '',
          inv.paidAt ? fmtDate(inv.paidAt) : '',
        ];
      }));
    } catch { /* silent */ }
    finally { setExporting(false); }
  };

  const handleSaved = (inv: Invoice) => {
    setInvoices(prev => {
      const idx = prev.findIndex(i => i._id === inv._id);
      if (idx >= 0) { const next = [...prev]; next[idx] = inv; return next; }
      return [inv, ...prev];
    });
    loadStats();
  };

  const handleSend = async (inv: Invoice) => {
    if (!await confirmAction({ title: `Envoyer la facture ${inv.invoiceNumber} ?`, text: 'Un email sera envoyé au patient.', confirmLabel: 'Envoyer', danger: false })) return;
    setActionId(inv._id); setActionError('');
    try { handleSaved((await sendInvoice(inv._id)).invoice); }
    catch (e: any) { setActionError(e?.response?.data?.message ?? 'Erreur.'); }
    finally { setActionId(null); }
  };

  const handleCancel = async (inv: Invoice) => {
    if (!await confirmAction({ title: `Annuler la facture ${inv.invoiceNumber} ?`, text: 'Cette action est irréversible.', confirmLabel: 'Annuler la facture', danger: true })) return;
    setActionId(inv._id); setActionError('');
    try { handleSaved((await cancelInvoice(inv._id)).invoice); }
    catch (e: any) { setActionError(e?.response?.data?.message ?? 'Erreur.'); }
    finally { setActionId(null); }
  };

  const statChips = stats ? [
    { label: 'Brouillons',      value: stats.draft,          color: 'var(--neutral-600)', bg: 'var(--neutral-100)' },
    { label: 'Envoyées',        value: stats.sent,           color: 'var(--info-600)',    bg: 'var(--info-50)'     },
    { label: 'Payées (total)',  value: stats.paid,           color: 'var(--success-700)', bg: 'var(--success-50)'  },
    { label: 'Encaissé ce mois',value: fmtPrice(stats.paidThisMonth), color: 'var(--primary-700)', bg: 'var(--primary-50)' },
  ] : [];

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:20, padding:'24px 28px', maxWidth:1100, margin:'0 auto', width:'100%', boxSizing:'border-box' }}>

      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
        <div>
          <div style={{ fontSize:22, fontWeight:900, letterSpacing:'-0.01em', color:'var(--neutral-900)' }}>Facturation</div>
          <div style={{ fontSize:13.5, color:'var(--neutral-500)', marginTop:2 }}>Gestion des factures patients</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={handleExportInvoices}
            disabled={exporting}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, cursor: exporting ? 'default' : 'pointer', fontSize: 13, fontWeight: 600, border: '1.5px solid var(--neutral-200)', background: 'white', color: 'var(--neutral-600)', opacity: exporting ? 0.6 : 1 }}
          >
            <Icon name={exporting ? 'loader' : 'download'} size={13}/>
            {exporting ? 'Export…' : 'Exporter CSV'}
          </button>
          <Button variant="primary" size="md" icon="plus" onClick={() => setShowNew(true)}>Nouvelle facture</Button>
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div style={{ display:'flex', gap:12, flexWrap:'wrap' }}>
          {statChips.map(s => (
            <div key={s.label} style={{ flex:'1 1 160px', padding:'14px 18px', background:s.bg, borderRadius:12 }}>
              <div style={{ fontSize:typeof s.value==='number'?24:16, fontWeight:800, color:s.color }}>{s.value}</div>
              <div style={{ fontSize:12, color:'var(--neutral-600)', marginTop:2 }}>{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div style={{ display:'flex', gap:10, flexWrap:'wrap', alignItems:'center' }}>
        <div style={{ display:'flex', borderRadius:10, overflow:'hidden', border:'1.5px solid var(--neutral-200)', background:'white' }}>
          {TABS.map(t => (
            <button key={t.id} onClick={() => setStatusFilter(t.id)}
              style={{ padding:'8px 16px', border:'none', borderRight:'1px solid var(--neutral-200)', cursor:'pointer', fontSize:12.5, fontWeight: statusFilter===t.id?700:500, background: statusFilter===t.id?'var(--primary-600)':'white', color: statusFilter===t.id?'white':'var(--neutral-600)', transition:'all 0.15s', whiteSpace:'nowrap' }}>
              {t.label}
            </button>
          ))}
        </div>
        <div style={{ flex:1, minWidth:200, display:'flex', alignItems:'center', gap:8, background:'white', border:'1.5px solid var(--neutral-200)', borderRadius:10, padding:'8px 12px' }}>
          <Icon name="search" size={14} color="var(--neutral-400)"/>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="N° facture ou nom du patient…"
            style={{ border:'none', outline:'none', fontSize:13, flex:1, fontFamily:'inherit' }}/>
        </div>
        <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
          style={{ ...inputSt, width:'auto', flex:'0 0 auto', fontSize:12 }}/>
        <span style={{ fontSize:12, color:'var(--neutral-400)' }}>au</span>
        <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
          style={{ ...inputSt, width:'auto', flex:'0 0 auto', fontSize:12 }}/>
      </div>

      {/* Error banner */}
      {actionError && (
        <div style={{ padding:'10px 16px', background:'var(--danger-50)', color:'var(--danger-700)', borderRadius:10, fontSize:13, border:'1px solid var(--danger-200)', display:'flex', alignItems:'center', gap:10 }}>
          <Icon name="alert-circle" size={14} color="var(--danger-600)"/>
          <span style={{ flex:1 }}>{actionError}</span>
          <button onClick={() => setActionError('')} style={{ background:'none', border:'none', cursor:'pointer', padding:0 }}>
            <Icon name="x" size={13} color="var(--danger-500)"/>
          </button>
        </div>
      )}

      {/* Invoice list */}
      {loading ? (
        <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
          {[1,2,3,4].map(i => <div key={i} className="skeleton" style={{ height:68, borderRadius:14 }}/>)}
        </div>
      ) : invoices.length === 0 ? (
        <div style={{ textAlign:'center', padding:'60px 20px', color:'var(--neutral-400)', background:'white', borderRadius:14, border:'1px solid var(--neutral-100)' }}>
          <Icon name="file-text" size={32} color="var(--neutral-300)"/>
          <div style={{ marginTop:12, fontSize:14, fontWeight:600 }}>Aucune facture trouvée</div>
          <div style={{ marginTop:4, fontSize:13 }}>Modifiez les filtres ou créez une nouvelle facture.</div>
        </div>
      ) : (
        <>
          <div style={{ fontSize:12, color:'var(--neutral-400)', textAlign:'right' }}>
            {invoices.length} / {total} facture{total > 1 ? 's' : ''}
          </div>
          <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
            {invoices.map(inv => (
              <InvoiceCard
                key={inv._id}
                invoice={inv}
                expanded={expandedId === inv._id}
                onToggle={() => setExpandedId(expandedId === inv._id ? null : inv._id)}
                onEdit={()   => setEditInvoice(inv)}
                onPay={()    => setPayInvoice(inv)}
                onSend={()   => handleSend(inv)}
                onCancel={() => handleCancel(inv)}
                isAdmin={isAdmin}
              />
            ))}
          </div>
          {page < totalPages && (
            <button
              onClick={() => load(page + 1)}
              disabled={loadingMore}
              style={{ alignSelf:'center', padding:'10px 28px', borderRadius:10, border:'1.5px solid var(--neutral-200)', background:'white', cursor:loadingMore?'default':'pointer', fontSize:13, fontWeight:600, color:'var(--neutral-600)', opacity:loadingMore?0.6:1, display:'flex', alignItems:'center', gap:8 }}>
              <Icon name={loadingMore ? 'loader' : 'chevron-down'} size={14} color="var(--neutral-400)"/>
              {loadingMore ? 'Chargement…' : 'Charger plus'}
            </button>
          )}
        </>
      )}

      {/* Modals */}
      {showNew && (
        <NewInvoiceModal
          initialPatient={autoFill ? { _id: autoFill.patientId, name: autoFill.patientName } : null}
          initialConsultationId={autoFill?.consultationId}
          onClose={() => setShowNew(false)}
          onSaved={inv => { handleSaved(inv); setExpandedId(inv._id); }}
        />
      )}
      {editInvoice && (
        <InvoiceEditModal
          invoice={editInvoice}
          onClose={() => setEditInvoice(null)}
          onSaved={inv => { handleSaved(inv); setEditInvoice(null); }}
        />
      )}
      {payInvoice && (
        <PayModal
          invoice={payInvoice}
          onClose={() => setPayInvoice(null)}
          onPaid={inv => { handleSaved(inv); setPayInvoice(null); }}
        />
      )}
    </div>
  );
}
