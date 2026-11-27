import { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { Badge, Button } from '../../components/ui';
import Icon from '../../components/ui/Icon';
import { useAuth } from '../../context/AuthContext';
import { useCurrencySymbol, useDateFormatter } from '../../context/SettingsContext';
import {
  getStock, getDispensings, getMovements, cancelDispensing, getAlerts,
  type DrugWithStock, type Dispensing, type StockMovement,
} from '../../services/pharmacy';
import { confirmAction } from '../../lib/confirm';
import {
  type View, CATEGORY_LABEL, CATEGORY_TONE, CATEGORIES,
  STOCK_STATUS_TONE, STOCK_STATUS_LABEL, MOVEMENT_LABEL, MOVEMENT_TONE, daysUntil,
} from './shared';
import AddStockModal from './modals/AddStockModal';
import NewDispensingModal from './modals/NewDispensingModal';
import DispensingCard from './DispensingCard';

/**
 * Écran Pharmacie & Stock : état du stock, dispensations et mouvements.
 *
 * Le fichier unique de ~920 lignes a été découpé par responsabilité (modales,
 * carte de dispensation, constantes) sans changer le comportement ; les tests
 * de rendu posés avant le découpage servent de contrôle.
 */

export default function Pharmacie() {
  const { fmtDate, fmtDateTime } = useDateFormatter();
  const cur      = useCurrencySymbol();
  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
  const location  = useLocation();
  const { user }  = useAuth();

  const [view,            setView]            = useState<View>('stock');
  const [stock,           setStock]           = useState<DrugWithStock[]>([]);
  const [dispensings,     setDispensings]     = useState<Dispensing[]>([]);
  const [movements,       setMovements]       = useState<StockMovement[]>([]);
  const [alerts,          setAlerts]          = useState<{ lowStock: any[]; expiringBatches: any[]; alertCount: number } | null>(null);
  const [loadingStock,    setLoadingStock]    = useState(true);
  const [loadingDisp,     setLoadingDisp]     = useState(true);
  const [loadingMov,      setLoadingMov]      = useState(false);
  const [stockSearch,     setStockSearch]     = useState('');
  const [catFilter,       setCatFilter]       = useState('');
  const [showOutOnly,     setShowOutOnly]     = useState(false);
  const [showModal,       setShowModal]       = useState<'dispensing' | 'stock' | null>(null);
  const [stockTarget,     setStockTarget]     = useState<DrugWithStock | null>(null);
  const [prefill,         setPrefill]         = useState<{ patientId: string; patientName: string; consultationId?: string; emergencyId?: string } | undefined>();
  const [prefillDrug,     setPrefillDrug]     = useState<DrugWithStock | undefined>();

  const loadStock       = useCallback(() => { setLoadingStock(true); getStock().then(r => setStock(r.stock)).catch(() => {}).finally(() => setLoadingStock(false)); }, []);
  const loadDispensings = useCallback(() => { setLoadingDisp(true); getDispensings().then(r => setDispensings(r.dispensings)).catch(() => {}).finally(() => setLoadingDisp(false)); }, []);
  const loadMovements   = useCallback(() => { setLoadingMov(true); getMovements().then(r => setMovements(r.movements)).catch(() => {}).finally(() => setLoadingMov(false)); }, []);

  useEffect(() => {
    loadStock();
    loadDispensings();
    getAlerts().then(r => setAlerts(r)).catch(() => {});
  }, []);

  useEffect(() => {
    if (view === 'mouvements' && movements.length === 0) loadMovements();
  }, [view]);

  // Cross-module prefill from Consultations/Urgences
  useEffect(() => {
    const state = location.state as any;
    if (state?.dispenseFor) {
      setPrefill(state.dispenseFor);
      setShowModal('dispensing');
      window.history.replaceState({}, '');
    }
  }, []);

  const handleCancelDispensing = async (id: string) => {
    if (!await confirmAction({ title: 'Annuler cette dispensation ?', text: 'Le stock sera remis à jour.', confirmLabel: 'Annuler la dispensation', danger: true })) return;
    try {
      await cancelDispensing(id);
      loadDispensings(); loadStock();
    } catch { alert('Erreur lors de l\'annulation.'); }
  };

  const filteredStock = useMemo(() => {
    let list = stock;
    if (catFilter)   list = list.filter(d => d.category === catFilter);
    if (showOutOnly) list = list.filter(d => d.stockStatus !== 'ok');
    if (stockSearch) {
      const s = stockSearch.toLowerCase();
      list = list.filter(d => d.name.toLowerCase().includes(s) || (d.brandName ?? '').toLowerCase().includes(s));
    }
    return list;
  }, [stock, catFilter, showOutOnly, stockSearch]);

  const totalDrugs    = stock.length;
  const alertingDrugs = stock.filter(d => d.stockStatus !== 'ok').length;
  const totalValue    = stock.reduce((s, d) => s + d.currentStock * d.defaultSalePrice, 0);

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

      {/* Topbar */}
      <div style={{ padding: '20px 28px 0', background: 'white', borderBottom: '1px solid var(--neutral-100)', flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 4 }}>MODULE</div>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>Pharmacie & Stock</h1>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            {alerts && alerts.alertCount > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: 'var(--warning-50)', border: '1px solid var(--warning-200)', borderRadius: 10, fontSize: 12.5, fontWeight: 600, color: 'var(--warning-700)' }}>
                <Icon name="alert-triangle" size={14} color="var(--warning-600)"/>
                {alerts.alertCount} alerte{alerts.alertCount > 1 ? 's' : ''}
              </div>
            )}
            {['admin','staff'].includes(user?.role ?? '') && (
              <>
                <Button variant="secondary" size="md" icon="package" onClick={() => { setStockTarget(null); setShowModal('stock'); }}>Ajouter stock</Button>
                <Button variant="primary"   size="md" icon="plus"    onClick={() => { setPrefill(undefined); setShowModal('dispensing'); }}>Nouvelle dispensation</Button>
              </>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 0 }}>
          {[
            { id: 'stock'        as View, label: 'Stock',          icon: 'package'    },
            { id: 'dispensations'as View, label: 'Dispensations',  icon: 'clipboard'  },
            { id: 'mouvements'   as View, label: 'Mouvements',     icon: 'activity'   },
          ].map(t => (
            <button key={t.id} onClick={() => setView(t.id)} style={{
              padding: '10px 20px', border: 'none', background: 'none', cursor: 'pointer',
              fontSize: 14, fontWeight: view === t.id ? 700 : 500,
              color: view === t.id ? 'var(--primary-700)' : 'var(--neutral-500)',
              borderBottom: view === t.id ? '2.5px solid var(--primary-600)' : '2.5px solid transparent',
              display: 'flex', alignItems: 'center', gap: 7, transition: 'all 0.15s',
            }}>
              <Icon name={t.icon} size={15}/>{t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Contenu */}
      <div style={{ flex: 1, overflow: 'auto', background: 'var(--neutral-50)', padding: 24 }}>

        {/* ── Stock ── */}
        {view === 'stock' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Stats */}
            <div style={{ display: 'flex', gap: 12 }}>
              {[
                { label: 'Médicaments actifs',  value: totalDrugs,                        color: 'var(--primary-700)',  bg: 'var(--primary-50)'  },
                { label: 'Alertes stock',        value: alertingDrugs,                     color: 'var(--warning-700)', bg: 'var(--warning-50)'  },
                { label: 'Valeur estimée stock', value: fmtPrice(totalValue), color: 'var(--success-700)', bg: 'var(--success-50)', big: true },
              ].map(s => (
                <div key={s.label} style={{ flex: 1, padding: '14px 18px', background: s.bg, borderRadius: 12 }}>
                  <div style={{ fontSize: (s as any).big ? 16 : 24, fontWeight: 800, color: s.color }}>{s.value}</div>
                  <div style={{ fontSize: 12, color: 'var(--neutral-600)', marginTop: 2 }}>{s.label}</div>
                </div>
              ))}
            </div>

            {/* Filtres */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 200, display: 'flex', alignItems: 'center', gap: 8, background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '8px 12px' }}>
                <Icon name="search" size={14} color="var(--neutral-400)"/>
                <input value={stockSearch} onChange={e => setStockSearch(e.target.value)} placeholder="Rechercher médicament…"
                  style={{ border: 'none', outline: 'none', fontSize: 13, flex: 1, fontFamily: 'inherit' }}/>
              </div>
              <select value={catFilter} onChange={e => setCatFilter(e.target.value)}
                style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white', fontFamily: 'inherit' }}>
                <option value="">Toutes catégories</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
              </select>
              <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, cursor: 'pointer', padding: '9px 12px', background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 10, whiteSpace: 'nowrap' }}>
                <input type="checkbox" checked={showOutOnly} onChange={e => setShowOutOnly(e.target.checked)} style={{ width: 15, height: 15 }}/>
                Alertes uniquement
              </label>
            </div>

            {/* Tableau stock */}
            {loadingStock ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 56, borderRadius: 10 }}/>)}
              </div>
            ) : filteredStock.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', color: 'var(--neutral-400)' }}>
                <Icon name="package" size={32} color="var(--neutral-300)"/>
                <div style={{ marginTop: 12, fontSize: 14, fontWeight: 600 }}>Aucun médicament trouvé</div>
              </div>
            ) : (
              <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--neutral-50)', borderBottom: '1.5px solid var(--neutral-100)' }}>
                      {['Médicament', 'Catégorie', 'Forme', 'Stock', 'Prochaine expiration', 'P.U. vente', 'Statut', 'Actions'].map(h => (
                        <th key={h} style={{ padding: '11px 14px', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textAlign: 'left', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>{h.toUpperCase()}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStock.map((d, i) => {
                      const expireDays = d.earliestExpiry ? daysUntil(d.earliestExpiry) : null;
                      return (
                        <tr key={d._id} style={{ borderBottom: i < filteredStock.length - 1 ? '1px solid var(--neutral-50)' : 'none' }}>
                          <td style={{ padding: '12px 14px' }}>
                            <div style={{ fontSize: 13.5, fontWeight: 700 }}>{d.name} {d.dosage}</div>
                            {d.brandName && <div style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>{d.brandName}</div>}
                          </td>
                          <td style={{ padding: '12px 14px' }}>
                            <Badge tone={CATEGORY_TONE[d.category] ?? 'neutral'} size="xs">{CATEGORY_LABEL[d.category] ?? d.category}</Badge>
                          </td>
                          <td style={{ padding: '12px 14px', fontSize: 12.5, color: 'var(--neutral-600)', textTransform: 'capitalize' }}>{d.form}</td>
                          <td style={{ padding: '12px 14px' }}>
                            <div style={{ fontSize: 15, fontWeight: 800, color: d.stockStatus === 'out' ? 'var(--danger-700)' : d.stockStatus === 'low' ? 'var(--warning-700)' : 'var(--neutral-800)' }}>
                              {d.currentStock} <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--neutral-400)' }}>{d.unit}</span>
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>Seuil: {d.alertThreshold}</div>
                          </td>
                          <td style={{ padding: '12px 14px', fontSize: 12 }}>
                            {d.earliestExpiry
                              ? <span style={{ color: expireDays !== null && expireDays <= 30 ? 'var(--warning-700)' : 'var(--neutral-600)', fontWeight: expireDays !== null && expireDays <= 30 ? 700 : 400 }}>
                                  {fmtDate(d.earliestExpiry)}{expireDays !== null && expireDays <= 30 && ` (J-${expireDays})`}
                                </span>
                              : <span style={{ color: 'var(--neutral-300)' }}>—</span>
                            }
                          </td>
                          <td style={{ padding: '12px 14px', fontSize: 13.5, fontWeight: 700 }}>{fmtPrice(d.defaultSalePrice)}</td>
                          <td style={{ padding: '12px 14px' }}>
                            <Badge tone={STOCK_STATUS_TONE[d.stockStatus]} size="xs">{STOCK_STATUS_LABEL[d.stockStatus]}</Badge>
                          </td>
                          <td style={{ padding: '12px 14px' }}>
                            <div style={{ display: 'flex', gap: 4 }}>
                              {['admin','staff'].includes(user?.role ?? '') && (
                                <button onClick={() => { setStockTarget(d); setShowModal('stock'); }}
                                  title="Ajouter stock"
                                  style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid var(--success-200)', background: 'var(--success-50)', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--success-700)', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <Icon name="plus" size={11}/>Stock
                                </button>
                              )}
                              {['admin','staff'].includes(user?.role ?? '') && (
                                <button onClick={() => { setPrefill(undefined); setPrefillDrug(d); setShowModal('dispensing'); }}
                                  title="Dispenser"
                                  style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid var(--primary-200)', background: 'var(--primary-50)', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--primary-700)', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <Icon name="clipboard" size={11}/>Dispenser
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Alertes expiration */}
            {alerts && alerts.expiringBatches.length > 0 && (
              <div style={{ background: 'white', borderRadius: 14, border: '1.5px solid var(--warning-200)', overflow: 'hidden' }}>
                <div style={{ padding: '12px 18px', background: 'var(--warning-50)', display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid var(--warning-100)' }}>
                  <Icon name="alert-triangle" size={16} color="var(--warning-600)"/>
                  <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--warning-800)' }}>Lots à péremption proche (≤ 30 jours)</span>
                </div>
                {alerts.expiringBatches.map((b: any) => (
                  <div key={b._id} style={{ padding: '10px 18px', borderBottom: '1px solid var(--neutral-50)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                    <div>
                      <span style={{ fontWeight: 600 }}>{b.drug?.name} {b.drug?.dosage}</span>
                      <span style={{ color: 'var(--neutral-400)', marginLeft: 8 }}>Lot {b.batchNumber} · {b.quantity} {b.drug?.unit}</span>
                    </div>
                    <span style={{ fontWeight: 700, color: 'var(--warning-700)' }}>Expire {fmtDate(b.expirationDate)} (J-{daysUntil(b.expirationDate)})</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Dispensations ── */}
        {view === 'dispensations' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {loadingDisp
              ? Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 80, borderRadius: 14 }}/>)
              : dispensings.length === 0
                ? (
                  <div style={{ textAlign: 'center', padding: '60px 20px', background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', color: 'var(--neutral-400)' }}>
                    <Icon name="clipboard" size={32} color="var(--neutral-300)"/>
                    <div style={{ marginTop: 12, fontSize: 14, fontWeight: 600 }}>Aucune dispensation enregistrée</div>
                  </div>
                )
                : dispensings.map(d => <DispensingCard key={d._id} d={d} onCancel={handleCancelDispensing}/>)
            }
          </div>
        )}

        {/* ── Mouvements ── */}
        {view === 'mouvements' && (
          <div>
            {loadingMov ? (
              Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 52, borderRadius: 10, marginBottom: 8 }}/>)
            ) : (
              <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--neutral-50)', borderBottom: '1.5px solid var(--neutral-100)' }}>
                      {['Date', 'Médicament', 'Type', 'Quantité', 'Lot', 'Référence', 'Par'].map(h => (
                        <th key={h} style={{ padding: '11px 14px', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textAlign: 'left', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>{h.toUpperCase()}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {movements.map((m, i) => (
                      <tr key={m._id} style={{ borderBottom: i < movements.length - 1 ? '1px solid var(--neutral-50)' : 'none' }}>
                        <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--neutral-500)', whiteSpace: 'nowrap' }}>{fmtDateTime(m.createdAt)}</td>
                        <td style={{ padding: '10px 14px' }}>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>{m.drug?.name} {m.drug?.dosage}</div>
                          <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{m.drug?.form}</div>
                        </td>
                        <td style={{ padding: '10px 14px' }}>
                          <Badge tone={MOVEMENT_TONE[m.type] ?? 'neutral'} size="xs">{MOVEMENT_LABEL[m.type] ?? m.type}</Badge>
                        </td>
                        <td style={{ padding: '10px 14px', fontSize: 14, fontWeight: 800, color: m.quantity > 0 ? 'var(--success-700)' : 'var(--danger-700)' }}>
                          {m.quantity > 0 ? '+' : ''}{m.quantity}
                        </td>
                        <td style={{ padding: '10px 14px', fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--neutral-500)' }}>
                          {m.batch?.batchNumber ?? <span style={{ color: 'var(--neutral-300)' }}>—</span>}
                        </td>
                        <td style={{ padding: '10px 14px', fontSize: 12, fontFamily: 'var(--font-mono)' }}>
                          {m.reference ?? <span style={{ color: 'var(--neutral-300)' }}>—</span>}
                        </td>
                        <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--neutral-600)' }}>
                          {m.performedBy?.firstName} {m.performedBy?.lastName}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {movements.length === 0 && (
                  <div style={{ textAlign: 'center', padding: 40, color: 'var(--neutral-400)', fontSize: 14 }}>Aucun mouvement enregistré</div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modales */}
      {showModal === 'dispensing' && (
        <NewDispensingModal
          prefill={prefill}
          prefillDrug={prefillDrug}
          onClose={() => { setShowModal(null); setPrefill(undefined); setPrefillDrug(undefined); }}
          onSaved={() => { loadDispensings(); loadStock(); }}
        />
      )}
      {showModal === 'stock' && (
        <AddStockModal
          drug={stockTarget}
          onClose={() => { setShowModal(null); setStockTarget(null); }}
          onSaved={() => { loadStock(); }}
        />
      )}
    </div>
  );
}
