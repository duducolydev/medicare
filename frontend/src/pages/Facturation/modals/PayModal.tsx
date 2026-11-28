import { useState } from 'react';
import Button from '../../../components/ui/Button';
import Badge from '../../../components/ui/Badge';
import Icon from '../../../components/ui/Icon';
import { useCurrencySymbol } from '../../../context/SettingsContext';
import type { Invoice } from '../../../services/billing';
import {
  createPayment, METHOD_LABEL as CASH_METHOD_LABEL, METHOD_COLOR, METHOD_ICON,
  COUNTER_METHODS, type PaymentMethod as CashMethod,
} from '../../../services/payments';
import { inputSt } from '../shared';

export default function PayModal({ invoice, onClose, onPaid }: { invoice: Invoice; onClose: () => void; onPaid: (inv: Invoice) => void }) {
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
