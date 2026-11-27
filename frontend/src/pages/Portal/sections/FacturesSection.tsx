import { useState, useEffect } from 'react';
import { Badge } from '../../../components/ui';
import { usePatientAuth } from '../../../context/PatientAuthContext';
import { useDateFormatter, useCurrencySymbol } from '../../../context/SettingsContext';
import { getPatientInvoices, downloadInvoicePdf, type Invoice as InvoicePortal } from '../../../services/billing';

export default function FacturesSection() {
  const { fmtDate } = useDateFormatter();
  const cur = useCurrencySymbol();
  const { profile } = usePatientAuth();
  const [invoices,     setInvoices]     = useState<InvoicePortal[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [downloading,  setDownloading]  = useState<string | null>(null);

  const handleDownload = async (inv: InvoicePortal) => {
    setDownloading(inv._id);
    try { await downloadInvoicePdf(inv._id, inv.invoiceNumber); }
    catch { /* silent */ }
    finally { setDownloading(null); }
  };

  useEffect(() => {
    if (!profile?._id) return;
    getPatientInvoices(profile._id)
      .then(r => setInvoices(r.invoices))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [profile?._id]);

  const STATUS_LABEL: Record<string, string> = { draft:'Brouillon', sent:'Envoyée', partial:'Partiellement réglée', paid:'Payée', cancelled:'Annulée' };
  const STATUS_TONE:  Record<string, any>    = { draft:'neutral', sent:'info', partial:'warning', paid:'success', cancelled:'danger' };
  const PAY_LABEL:    Record<string, string> = { cash:'Espèces', mobile_money:'Mobile Money', insurance:'Assurance', card:'Carte', autre:'Autre' };
  const fmtP = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
  const fmtD = (d: string) => fmtDate(d);

  if (loading) return <div style={{ display:'flex', flexDirection:'column', gap:10 }}>{[1,2].map(i => <div key={i} className="skeleton" style={{ height:80, borderRadius:12 }}/>)}</div>;
  if (invoices.length === 0) return (
    <div style={{ textAlign:'center', padding:'60px 20px', color:'var(--neutral-400)' }}>
      <div style={{ fontSize:32, marginBottom:12 }}>🧾</div>
      <div style={{ fontSize:15, fontWeight:600 }}>Aucune facture</div>
      <div style={{ fontSize:13, marginTop:4 }}>Vos factures de consultation apparaîtront ici.</div>
    </div>
  );

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
      {invoices.map(inv => (
        <div key={inv._id} style={{ background:'white', borderRadius:14, border:'1px solid var(--neutral-100)', padding:'16px 20px', boxShadow:'0 1px 4px rgba(0,0,0,0.05)' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:10 }}>
            <div>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:4 }}>
                <span style={{ fontFamily:'var(--font-mono)', fontSize:12, fontWeight:800, background:'var(--neutral-100)', padding:'2px 8px', borderRadius:6 }}>{inv.invoiceNumber}</span>
                <Badge tone={STATUS_TONE[inv.status]} size="xs">{STATUS_LABEL[inv.status]}</Badge>
              </div>
              <div style={{ fontSize:12, color:'var(--neutral-400)' }}>{fmtD(inv.createdAt)}</div>
            </div>
            <div style={{ textAlign:'right', display:'flex', flexDirection:'column', alignItems:'flex-end', gap:4 }}>
              <div style={{ fontSize:18, fontWeight:800, color:'var(--neutral-900)' }}>{fmtP(inv.totalAmount)}</div>
              {inv.discount > 0 && <div style={{ fontSize:11, color:'var(--success-600)' }}>dont −{fmtP(inv.discount)} de remise</div>}
              {inv.paymentMethod && inv.paidAt && (
                <div style={{ fontSize:11, color:'var(--success-600)', display:'flex', alignItems:'center', gap:4 }}>
                  ✓ {PAY_LABEL[inv.paymentMethod]} · {fmtD(inv.paidAt)}
                </div>
              )}
              <button onClick={() => handleDownload(inv)} disabled={downloading === inv._id}
                style={{ display:'flex', alignItems:'center', gap:4, padding:'5px 10px', borderRadius:7, border:'1px solid var(--neutral-200)', background:'white', cursor:downloading===inv._id?'default':'pointer', fontSize:11, fontWeight:600, color:'var(--neutral-500)', opacity:downloading===inv._id?0.5:1, marginTop:2 }}>
                <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  {downloading===inv._id ? <><path d="M21 12a9 9 0 1 1-6.219-8.56"/></> : <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></>}
                </svg>
                PDF
              </button>
            </div>
          </div>
          {inv.lines.length > 0 && (
            <div style={{ borderTop:'1px solid var(--neutral-100)', paddingTop:10, display:'flex', flexDirection:'column', gap:4 }}>
              {inv.lines.slice(0, 4).map((l, i) => (
                <div key={i} style={{ display:'flex', justifyContent:'space-between', fontSize:12.5, color:'var(--neutral-700)' }}>
                  <span>{l.description}</span>
                  <span style={{ fontWeight:600, whiteSpace:'nowrap', marginLeft:12 }}>{fmtP(l.totalPrice)}</span>
                </div>
              ))}
              {inv.lines.length > 4 && <div style={{ fontSize:11, color:'var(--neutral-400)' }}>+{inv.lines.length-4} autre{inv.lines.length-4>1?'s':''} ligne{inv.lines.length-4>1?'s':''}</div>}
            </div>
          )}
          {inv.notes && <div style={{ marginTop:8, fontSize:12, color:'var(--neutral-500)', fontStyle:'italic' }}>{inv.notes}</div>}
        </div>
      ))}
    </div>
  );
}

// ── Mes traitements ──────────────────────────────────────────────────────────
