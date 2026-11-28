import { useState } from 'react';
import Button from '../../../components/ui/Button';
import Icon from '../../../components/ui/Icon';
import { useCurrencySymbol } from '../../../context/SettingsContext';
import { updateInvoice, LINE_TYPE_LABEL, type Invoice, type InvoiceLineType } from '../../../services/billing';
import { inputSt } from '../shared';

interface EditLine { description: string; quantity: number; unitPrice: number; type: InvoiceLineType; }

export default function InvoiceEditModal({ invoice, onClose, onSaved }: { invoice: Invoice; onClose: () => void; onSaved: (inv: Invoice) => void }) {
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
