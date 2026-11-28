import { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import Button from '../../components/ui/Button';
import Icon from '../../components/ui/Icon';
import { useAuth } from '../../context/AuthContext';
import { useCurrencySymbol, useDateFormatter } from '../../context/SettingsContext';
import {
  getInvoices, getInvoiceStats, sendInvoice, cancelInvoice,
  type Invoice, type InvoiceStats,
} from '../../services/billing';
import { exportCSV, csvFilename } from '../../utils/csv';
import { confirmAction } from '../../lib/confirm';
import { TABS, inputSt } from './shared';
import InvoiceCard from './InvoiceCard';
import PayModal from './modals/PayModal';
import InvoiceEditModal from './modals/InvoiceEditModal';
import NewInvoiceModal from './modals/NewInvoiceModal';

/**
 * Facturation : factures, règlements et rattachement des actes.
 *
 * Le fichier unique de ~1 240 lignes a été découpé sans changer le
 * comportement ; les tests de rendu posés avant le découpage servent de
 * contrôle (`index.test.tsx`).
 */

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
