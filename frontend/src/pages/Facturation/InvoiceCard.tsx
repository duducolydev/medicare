import { useState } from 'react';
import Badge from '../../components/ui/Badge';
import Icon from '../../components/ui/Icon';
import { useCurrencySymbol, useDateFormatter } from '../../context/SettingsContext';
import { downloadInvoicePdf, LINE_TYPE_LABEL, type Invoice } from '../../services/billing';
import { STATUS_LABEL, STATUS_TONE, PAYMENT_LABEL, LINE_TYPE_COLOR } from './shared';

export default function InvoiceCard({ invoice, expanded, onToggle, onEdit, onPay, onSend, onCancel, isAdmin }: {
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
