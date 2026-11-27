import { Badge } from '../../../components/ui';
import type { Invoice as InvoiceRecord } from '../../../services/billing';

/** Factures du patient. Extrait de `PatientDossier` sans modification du rendu. */
interface Props {
  invoices: InvoiceRecord[];
  fmtDate: (d?: string | Date | null) => string;
  onDownload: (id: string, invoiceNumber: string) => void;
}

export default function FacturesTab({ invoices, fmtDate, onDownload }: Props) {
  const STATUS_LABEL: Record<string, string> = { draft:'Brouillon', sent:'Envoyée', partial:'Partiellement réglée', paid:'Payée', cancelled:'Annulée' };
  const STATUS_TONE: Record<string, any>     = { draft:'neutral', sent:'info', partial:'warning', paid:'success', cancelled:'danger' };
  const PAY_LABEL: Record<string, string>    = { cash:'Espèces', mobile_money:'Mobile Money', insurance:'Assurance', card:'Carte', autre:'Autre' };
  const fmtP = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' XOF';
  return (
    <div style={{ maxWidth: 900 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20 }}>
        <h3 style={{ margin:0, fontSize:16, fontWeight:700 }}>Factures</h3>
        <span style={{ fontSize:12, color:'var(--neutral-500)', background:'var(--neutral-100)', padding:'4px 10px', borderRadius:20 }}>
          {invoices.length} facture{invoices.length>1?'s':''}
        </span>
      </div>
      <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
        {invoices.map(inv => (
          <div key={inv._id} style={{ background:'white', borderRadius:12, border:'1px solid var(--neutral-100)', padding:'14px 18px' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: inv.lines.length>0?10:0 }}>
              <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                <span style={{ fontFamily:'var(--font-mono)', fontSize:12, fontWeight:800, background:'var(--neutral-100)', padding:'2px 8px', borderRadius:6 }}>{inv.invoiceNumber}</span>
                <Badge tone={STATUS_TONE[inv.status]} size="xs">{STATUS_LABEL[inv.status]}</Badge>
                {inv.paymentMethod && <span style={{ fontSize:11, color:'var(--success-600)' }}>{PAY_LABEL[inv.paymentMethod]}</span>}
              </div>
              <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                <button onClick={() => onDownload(inv._id, inv.invoiceNumber)}
                  style={{ display:'flex', alignItems:'center', gap:4, padding:'5px 10px', borderRadius:7, border:'1px solid var(--neutral-200)', background:'white', cursor:'pointer', fontSize:11, fontWeight:600, color:'var(--neutral-500)' }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                  PDF
                </button>
                <div style={{ textAlign:'right' }}>
                  <div style={{ fontSize:16, fontWeight:800 }}>{fmtP(inv.totalAmount)}</div>
                  <div style={{ fontSize:11, color:'var(--neutral-400)' }}>{fmtDate(inv.createdAt)}</div>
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
}
