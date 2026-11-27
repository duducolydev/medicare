import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Badge, Button } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import { useCurrencySymbol, useDateFormatter } from '../context/SettingsContext';
import {
  getSuppliers, createSupplier, updateSupplier, deactivateSupplier,
  type Supplier,
} from '../services/suppliers';
import {
  getSupplyItems, createSupplyItem, updateSupplyItem, deactivateSupplyItem,
  adjustStock, getMovements, getAlerts,
  type SupplyItem, type SupplyMovement, type SupplyCategory, type SupplyMovementType,
} from '../services/supply';
import {
  getPurchaseOrders, createPurchaseOrder, updatePurchaseOrder, sendPurchaseOrder,
  receivePurchaseOrder, cancelPurchaseOrder, deletePurchaseOrder,
  type PurchaseOrder, type PurchaseOrderStatus, type PurchaseItemKind,
  type OrderableItem, type ReceiveLine,
} from '../services/purchaseOrders';
import { getDrugs, type Drug } from '../services/pharmacy';
import { confirmAction, confirmDelete } from '../lib/confirm';

// ── Constantes ─────────────────────────────────────────────────────────────────

type View = 'fournisseurs' | 'stock' | 'commandes' | 'mouvements';

const CATEGORY_LABEL: Record<SupplyCategory, string> = {
  consommable_medical: 'Consommable médical',
  materiel:            'Matériel',
  fourniture_bureau:   'Fourniture de bureau',
  linge_hygiene:       'Linge & hygiène',
  autre:               'Autre',
};

const CATEGORY_TONE: Record<SupplyCategory, 'primary'|'info'|'neutral'|'teal'> = {
  consommable_medical: 'primary',
  materiel:            'info',
  fourniture_bureau:   'neutral',
  linge_hygiene:       'teal',
  autre:               'neutral',
};

const CATEGORIES = Object.keys(CATEGORY_LABEL) as SupplyCategory[];

const STOCK_STATUS_TONE: Record<string, 'success'|'warning'|'danger'> = {
  ok: 'success', low: 'warning', out: 'danger',
};
const STOCK_STATUS_LABEL: Record<string, string> = {
  ok: 'OK', low: 'Stock bas', out: 'Rupture',
};

const MOVEMENT_TONE: Record<SupplyMovementType, 'success'|'danger'|'neutral'> = {
  entry: 'success', exit: 'danger', adjustment: 'neutral',
};
const MOVEMENT_LABEL: Record<SupplyMovementType, string> = {
  entry: 'Entrée', exit: 'Sortie', adjustment: 'Ajustement',
};

const STATUS_TONE: Record<PurchaseOrderStatus, 'neutral'|'info'|'warning'|'success'|'danger'> = {
  draft: 'neutral', sent: 'info', partially_received: 'warning', received: 'success', cancelled: 'danger',
};
const STATUS_LABEL: Record<PurchaseOrderStatus, string> = {
  draft: 'Brouillon', sent: 'Envoyée', partially_received: 'Partiellement reçue', received: 'Reçue', cancelled: 'Annulée',
};

const inputSt: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)',
  fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box',
  fontFamily: 'inherit', color: 'var(--neutral-900)', background: 'white',
};
const labelSt: React.CSSProperties = {
  fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block',
};

function ModalShell({ title, eyebrow, onClose, maxWidth = 520, children, footer }: {
  title: string; eyebrow: string; onClose: () => void; maxWidth?: number;
  children: React.ReactNode; footer: React.ReactNode;
}) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,0.18)' }}>
        <div style={{ padding: '22px 24px 16px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 3 }}>{eyebrow}</div>
            <div style={{ fontSize: 18, fontWeight: 800 }}>{title}</div>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 9, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>
        <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {children}
        </div>
        <div style={{ padding: '16px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10, flexShrink: 0 }}>
          {footer}
        </div>
      </div>
    </div>
  );
}

// ── Modale Fournisseur ────────────────────────────────────────────────────────

function SupplierModal({ supplier, onClose, onSaved }: {
  supplier: Supplier | null; onClose: () => void; onSaved: () => void;
}) {
  const [form, setForm] = useState({
    name: supplier?.name ?? '', contactName: supplier?.contactName ?? '', phone: supplier?.phone ?? '',
    email: supplier?.email ?? '', address: supplier?.address ?? '', notes: supplier?.notes ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');
  const set = (k: keyof typeof form, v: string) => setForm(p => ({ ...p, [k]: v }));

  const handleSave = async () => {
    if (!form.name) { setError('Le nom est obligatoire.'); return; }
    setSaving(true); setError('');
    try {
      if (supplier) await updateSupplier(supplier._id, form);
      else await createSupplier(form);
      onSaved(); onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors de la sauvegarde.');
    } finally { setSaving(false); }
  };

  return (
    <ModalShell
      eyebrow="FOURNISSEUR" title={supplier ? 'Modifier le fournisseur' : 'Nouveau fournisseur'} onClose={onClose}
      footer={<>
        <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
        <Button variant="primary" size="md" loading={saving} onClick={handleSave}>Enregistrer</Button>
      </>}
    >
      <div>
        <label style={labelSt}>NOM *</label>
        <input value={form.name} onChange={e => set('name', e.target.value)} placeholder="ex. Sénégal Bureau Plus" style={inputSt}/>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          <label style={labelSt}>CONTACT</label>
          <input value={form.contactName} onChange={e => set('contactName', e.target.value)} placeholder="Nom du contact" style={inputSt}/>
        </div>
        <div>
          <label style={labelSt}>TÉLÉPHONE</label>
          <input value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+221 …" style={inputSt}/>
        </div>
      </div>
      <div>
        <label style={labelSt}>EMAIL</label>
        <input value={form.email} onChange={e => set('email', e.target.value)} placeholder="contact@fournisseur.sn" style={inputSt}/>
      </div>
      <div>
        <label style={labelSt}>ADRESSE</label>
        <input value={form.address} onChange={e => set('address', e.target.value)} placeholder="Adresse" style={inputSt}/>
      </div>
      <div>
        <label style={labelSt}>NOTES</label>
        <textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={2} style={{ ...inputSt, resize: 'vertical' }}/>
      </div>
      {error && <div style={{ padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}
    </ModalShell>
  );
}

// ── Modale Article de stock ───────────────────────────────────────────────────

function SupplyItemModal({ item, onClose, onSaved }: {
  item: SupplyItem | null; onClose: () => void; onSaved: () => void;
}) {
  const cur = useCurrencySymbol();
  const [form, setForm] = useState({
    name: item?.name ?? '', reference: item?.reference ?? '', category: item?.category ?? 'consommable_medical' as SupplyCategory,
    unit: item?.unit ?? 'unité', alertThreshold: String(item?.alertThreshold ?? 10),
    unitCostPrice: item?.unitCostPrice != null ? String(item.unitCostPrice) : '', description: item?.description ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');
  const set = (k: keyof typeof form, v: string) => setForm(p => ({ ...p, [k]: v }));

  const handleSave = async () => {
    if (!form.name || !form.unit) { setError('Le nom et l\'unité sont obligatoires.'); return; }
    setSaving(true); setError('');
    try {
      const payload = {
        name: form.name, reference: form.reference || undefined, category: form.category, unit: form.unit,
        alertThreshold: parseInt(form.alertThreshold) || 0,
        unitCostPrice: form.unitCostPrice ? parseFloat(form.unitCostPrice) : undefined,
        description: form.description || undefined,
      };
      if (item) await updateSupplyItem(item._id, payload);
      else await createSupplyItem(payload);
      onSaved(); onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors de la sauvegarde.');
    } finally { setSaving(false); }
  };

  return (
    <ModalShell
      eyebrow="CATALOGUE" title={item ? "Modifier l'article" : 'Nouvel article'} onClose={onClose}
      footer={<>
        <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
        <Button variant="primary" size="md" loading={saving} onClick={handleSave}>Enregistrer</Button>
      </>}
    >
      <div>
        <label style={labelSt}>NOM *</label>
        <input value={form.name} onChange={e => set('name', e.target.value)} placeholder="ex. Gants d'examen latex" style={inputSt}/>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          <label style={labelSt}>RÉFÉRENCE</label>
          <input value={form.reference} onChange={e => set('reference', e.target.value)} placeholder="ex. GAN-M" style={inputSt}/>
        </div>
        <div>
          <label style={labelSt}>CATÉGORIE *</label>
          <select value={form.category} onChange={e => set('category', e.target.value)} style={inputSt}>
            {CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
          </select>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
        <div>
          <label style={labelSt}>UNITÉ *</label>
          <input value={form.unit} onChange={e => set('unit', e.target.value)} placeholder="ex. boîte" style={inputSt}/>
        </div>
        <div>
          <label style={labelSt}>SEUIL D'ALERTE</label>
          <input type="number" min={0} value={form.alertThreshold} onChange={e => set('alertThreshold', e.target.value)} style={inputSt}/>
        </div>
        <div>
          <label style={labelSt}>P.U. ACHAT ({cur})</label>
          <input type="number" min={0} value={form.unitCostPrice} onChange={e => set('unitCostPrice', e.target.value)} style={inputSt}/>
        </div>
      </div>
      <div>
        <label style={labelSt}>DESCRIPTION</label>
        <textarea value={form.description} onChange={e => set('description', e.target.value)} rows={2} style={{ ...inputSt, resize: 'vertical' }}/>
      </div>
      {error && <div style={{ padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}
    </ModalShell>
  );
}

// ── Modale Ajustement de stock ────────────────────────────────────────────────

function AdjustStockModal({ item, onClose, onSaved }: {
  item: SupplyItem; onClose: () => void; onSaved: () => void;
}) {
  const [type, setType]     = useState<SupplyMovementType>('entry');
  const [qty,  setQty]      = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  const handleSave = async () => {
    const n = parseInt(qty);
    if (!n || n <= 0) { setError('Quantité invalide.'); return; }
    setSaving(true); setError('');
    try {
      await adjustStock(item._id, { quantity: type === 'exit' ? -n : n, type, reason: reason || undefined });
      onSaved(); onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors de l\'ajustement.');
    } finally { setSaving(false); }
  };

  return (
    <ModalShell
      eyebrow="MOUVEMENT DE STOCK" title={item.name} onClose={onClose} maxWidth={460}
      footer={<>
        <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
        <Button variant="primary" size="md" loading={saving} onClick={handleSave}>Valider</Button>
      </>}
    >
      <div style={{ padding: '10px 14px', background: 'var(--neutral-50)', borderRadius: 10, fontSize: 13 }}>
        Stock actuel : <strong>{item.currentStock} {item.unit}</strong>
      </div>
      <div>
        <label style={labelSt}>TYPE DE MOUVEMENT</label>
        <div style={{ display: 'flex', gap: 8 }}>
          {(['entry','exit','adjustment'] as SupplyMovementType[]).map(t => (
            <button key={t} onClick={() => setType(t)} style={{
              flex: 1, padding: '9px 12px', borderRadius: 9, cursor: 'pointer', fontSize: 13, fontWeight: 600,
              border: `1.5px solid ${type === t ? 'var(--primary-400)' : 'var(--neutral-200)'}`,
              background: type === t ? 'var(--primary-50)' : 'white', color: type === t ? 'var(--primary-700)' : 'var(--neutral-600)',
            }}>{MOVEMENT_LABEL[t]}</button>
          ))}
        </div>
      </div>
      <div>
        <label style={labelSt}>QUANTITÉ *</label>
        <input type="number" min={1} value={qty} onChange={e => setQty(e.target.value)} placeholder="ex. 20" style={inputSt}/>
      </div>
      <div>
        <label style={labelSt}>MOTIF</label>
        <input value={reason} onChange={e => setReason(e.target.value)} placeholder="ex. Inventaire, casse, don…" style={inputSt}/>
      </div>
      {error && <div style={{ padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}
    </ModalShell>
  );
}

// ── Modale Commande fournisseur (création / édition brouillon) ───────────────

interface OrderLineDraft { itemId: string; itemKind: PurchaseItemKind; quantityOrdered: string; unitPrice: string; }

function PurchaseOrderModal({ order, suppliers, items, drugs, onClose, onSaved }: {
  order: PurchaseOrder | null; suppliers: Supplier[]; items: SupplyItem[]; drugs: Drug[];
  onClose: () => void; onSaved: () => void;
}) {
  const cur      = useCurrencySymbol();
  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
  const [supplierId, setSupplierId] = useState(order?.supplier?._id ?? '');
  const [expectedDate, setExpectedDate] = useState(order?.expectedDate ? order.expectedDate.slice(0, 10) : '');
  const [notes, setNotes] = useState(order?.notes ?? '');
  const [lines, setLines] = useState<OrderLineDraft[]>(
    order?.items.map(l => ({ itemId: l.item._id, itemKind: l.itemKind ?? 'supply', quantityOrdered: String(l.quantityOrdered), unitPrice: String(l.unitPrice) }))
    ?? [{ itemId: '', itemKind: 'supply', quantityOrdered: '', unitPrice: '' }]
  );
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  const setLine = (i: number, patch: Partial<OrderLineDraft>) =>
    setLines(p => p.map((l, idx) => idx === i ? { ...l, ...patch } : l));
  const addLine    = () => setLines(p => [...p, { itemId: '', itemKind: 'supply', quantityOrdered: '', unitPrice: '' }]);
  const removeLine = (i: number) => setLines(p => p.filter((_, idx) => idx !== i));

  const total = lines.reduce((s, l) => s + (parseInt(l.quantityOrdered) || 0) * (parseFloat(l.unitPrice) || 0), 0);

  const handleSave = async () => {
    const validLines = lines.filter(l => l.itemId && parseInt(l.quantityOrdered) > 0 && parseFloat(l.unitPrice) >= 0);
    if (!supplierId) { setError('Sélectionnez un fournisseur.'); return; }
    if (!validLines.length) { setError('Ajoutez au moins un article.'); return; }
    setSaving(true); setError('');
    try {
      const payload = {
        supplierId,
        items: validLines.map(l => ({ itemId: l.itemId, itemKind: l.itemKind, quantityOrdered: parseInt(l.quantityOrdered), unitPrice: parseFloat(l.unitPrice) })),
        expectedDate: expectedDate || undefined,
        notes: notes || undefined,
      };
      if (order) await updatePurchaseOrder(order._id, payload);
      else await createPurchaseOrder(payload);
      onSaved(); onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors de la sauvegarde.');
    } finally { setSaving(false); }
  };

  return (
    <ModalShell
      eyebrow="COMMANDE FOURNISSEUR" title={order ? `Modifier ${order.orderNumber}` : 'Nouvelle commande'} onClose={onClose} maxWidth={640}
      footer={<>
        <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
        <Button variant="primary" size="md" loading={saving} onClick={handleSave}>Enregistrer le brouillon</Button>
      </>}
    >
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          <label style={labelSt}>FOURNISSEUR *</label>
          <select value={supplierId} onChange={e => setSupplierId(e.target.value)} style={inputSt}>
            <option value="">Sélectionner…</option>
            {suppliers.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label style={labelSt}>DATE PRÉVUE</label>
          <input type="date" value={expectedDate} onChange={e => setExpectedDate(e.target.value)} style={inputSt}/>
        </div>
      </div>

      <div>
        <label style={labelSt}>ARTICLES *</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {lines.map((l, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {/* Consommables et médicaments dans une même commande :
                  la valeur porte la nature de l'article (supply/drug). */}
              <select value={l.itemId ? `${l.itemKind}:${l.itemId}` : ''} onChange={e => {
                const [kind, id] = e.target.value.split(':');
                if (!id) { setLine(i, { itemId: '', itemKind: 'supply' }); return; }
                const cost = kind === 'drug'
                  ? undefined
                  : items.find(x => x._id === id)?.unitCostPrice;
                setLine(i, {
                  itemId: id,
                  itemKind: kind as PurchaseItemKind,
                  unitPrice: cost != null && !l.unitPrice ? String(cost) : l.unitPrice,
                });
              }} style={{ ...inputSt, flex: 3 }}>
                <option value="">Article…</option>
                {items.length > 0 && (
                  <optgroup label="Consommables & matériel">
                    {items.map(it => <option key={it._id} value={`supply:${it._id}`}>{it.name}</option>)}
                  </optgroup>
                )}
                {drugs.length > 0 && (
                  <optgroup label="Médicaments (Pharmacie)">
                    {drugs.map(d => (
                      <option key={d._id} value={`drug:${d._id}`}>
                        {d.name}{d.dosage ? ` ${d.dosage}` : ''}{d.formLabel ? ` — ${d.formLabel}` : ''}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              <input type="number" min={1} placeholder="Qté" value={l.quantityOrdered} onChange={e => setLine(i, { quantityOrdered: e.target.value })} style={{ ...inputSt, flex: 1 }}/>
              <input type="number" min={0} placeholder="P.U." value={l.unitPrice} onChange={e => setLine(i, { unitPrice: e.target.value })} style={{ ...inputSt, flex: 1 }}/>
              <button onClick={() => removeLine(i)} disabled={lines.length === 1} style={{ width: 32, height: 32, flexShrink: 0, borderRadius: 8, border: '1px solid var(--danger-200)', background: 'var(--danger-50)', cursor: lines.length === 1 ? 'not-allowed' : 'pointer', opacity: lines.length === 1 ? 0.5 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="trash" size={12} color="var(--danger-600)"/>
              </button>
            </div>
          ))}
        </div>
        <button onClick={addLine} style={{ marginTop: 8, fontSize: 12.5, color: 'var(--primary-600)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4, padding: 0 }}>
          <Icon name="plus" size={12}/>Ajouter une ligne
        </button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--neutral-50)', borderRadius: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Total estimé</span>
        <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--primary-700)' }}>{fmtPrice(total)}</span>
      </div>

      <div>
        <label style={labelSt}>NOTES</label>
        <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} style={{ ...inputSt, resize: 'vertical' }}/>
      </div>
      {error && <div style={{ padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}
    </ModalShell>
  );
}

// ── Modale Réception ──────────────────────────────────────────────────────────

function ReceiveModal({ order, onClose, onSaved }: {
  order: PurchaseOrder; onClose: () => void; onSaved: () => void;
}) {
  const pending = order.items.filter(l => l.quantityReceived < l.quantityOrdered);
  const [qtys, setQtys] = useState<Record<string, string>>(
    Object.fromEntries(pending.map(l => [l.item._id, String(l.quantityOrdered - l.quantityReceived)]))
  );
  // Médicaments : informations de lot, obligatoires pour la traçabilité
  const [batches, setBatches] = useState<Record<string, { batchNumber: string; expirationDate: string; unitSalePrice: string }>>(
    Object.fromEntries(pending.filter(l => l.itemKind === 'drug').map(l => [
      l.item._id,
      { batchNumber: '', expirationDate: '', unitSalePrice: String((l.item as OrderableItem).defaultSalePrice ?? '') },
    ]))
  );
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  const setBatch = (id: string, patch: Partial<{ batchNumber: string; expirationDate: string; unitSalePrice: string }>) =>
    setBatches(p => ({ ...p, [id]: { ...p[id], ...patch } }));

  const handleSave = async () => {
    const items: ReceiveLine[] = pending
      .map(l => {
        const qty = parseInt(qtys[l.item._id]) || 0;
        const b   = batches[l.item._id];
        return l.itemKind === 'drug'
          ? { itemId: l.item._id, quantityReceived: qty,
              batchNumber: b?.batchNumber?.trim() || undefined,
              expirationDate: b?.expirationDate || undefined,
              unitSalePrice: b?.unitSalePrice ? Number(b.unitSalePrice) : undefined }
          : { itemId: l.item._id, quantityReceived: qty };
      })
      .filter(l => l.quantityReceived > 0);
    if (!items.length) { setError('Indiquez au moins une quantité reçue.'); return; }

    // Un médicament sans date de péremption serait refusé côté serveur :
    // on le signale avant l'envoi, avec le nom du produit concerné.
    const missing = pending.find(l =>
      l.itemKind === 'drug'
      && (parseInt(qtys[l.item._id]) || 0) > 0
      && !batches[l.item._id]?.expirationDate
    );
    if (missing) { setError(`Indiquez la date de péremption du lot pour ${missing.item.name}.`); return; }

    setSaving(true); setError('');
    try {
      await receivePurchaseOrder(order._id, items);
      onSaved(); onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors de la réception.');
    } finally { setSaving(false); }
  };

  return (
    <ModalShell
      eyebrow="RÉCEPTION" title={`Réceptionner ${order.orderNumber}`} onClose={onClose} maxWidth={560}
      footer={<>
        <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
        <Button variant="primary" size="md" loading={saving} onClick={handleSave}>Confirmer la réception</Button>
      </>}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {pending.map(l => {
          const isDrug = l.itemKind === 'drug';
          return (
            <div key={l.item._id} style={{ padding: '10px 12px', background: 'var(--neutral-50)', borderRadius: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                    {l.item.name}
                    {isDrug && (
                      <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 5, background: 'var(--success-50)', color: 'var(--success-700)' }}>
                        MÉDICAMENT
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>
                    Commandé : {l.quantityOrdered} {l.item.unit ?? 'unité'} · Déjà reçu : {l.quantityReceived}
                  </div>
                </div>
                <input type="number" min={0} max={l.quantityOrdered - l.quantityReceived}
                  value={qtys[l.item._id] ?? ''} onChange={e => setQtys(p => ({ ...p, [l.item._id]: e.target.value }))}
                  style={{ ...inputSt, width: 90 }}/>
              </div>

              {/* Un médicament entre en stock sous forme de lot daté */}
              {isDrug && (parseInt(qtys[l.item._id]) || 0) > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: 8, marginTop: 10, paddingTop: 10, borderTop: '1px dashed var(--neutral-200)' }}>
                  <div>
                    <label style={{ ...labelSt, fontSize: 10 }}>N° DE LOT</label>
                    <input value={batches[l.item._id]?.batchNumber ?? ''}
                      onChange={e => setBatch(l.item._id, { batchNumber: e.target.value })}
                      placeholder="auto si vide" style={{ ...inputSt, padding: '7px 10px', fontSize: 12.5 }}/>
                  </div>
                  <div>
                    <label style={{ ...labelSt, fontSize: 10 }}>PÉREMPTION *</label>
                    <input type="date" value={batches[l.item._id]?.expirationDate ?? ''}
                      onChange={e => setBatch(l.item._id, { expirationDate: e.target.value })}
                      style={{ ...inputSt, padding: '7px 10px', fontSize: 12.5 }}/>
                  </div>
                  <div>
                    <label style={{ ...labelSt, fontSize: 10 }}>PRIX DE VENTE</label>
                    <input type="number" min={0} value={batches[l.item._id]?.unitSalePrice ?? ''}
                      onChange={e => setBatch(l.item._id, { unitSalePrice: e.target.value })}
                      placeholder="tarif catalogue" style={{ ...inputSt, padding: '7px 10px', fontSize: 12.5 }}/>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {error && <div style={{ padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}
    </ModalShell>
  );
}

// ── Card Commande (ligne dépliable) ───────────────────────────────────────────

function OrderCard({ order, canManage, isAdmin, onEdit, onSend, onReceive, onCancel, onDelete }: {
  order: PurchaseOrder; canManage: boolean; isAdmin: boolean;
  onEdit: (o: PurchaseOrder) => void; onSend: (o: PurchaseOrder) => void;
  onReceive: (o: PurchaseOrder) => void; onCancel: (o: PurchaseOrder) => void; onDelete: (o: PurchaseOrder) => void;
}) {
  const cur       = useCurrencySymbol();
  const fmtPrice  = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
  const { fmtDate } = useDateFormatter();
  const [expanded, setExpanded] = useState(false);
  return (
    <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
      <div style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }} onClick={() => setExpanded(p => !p)}>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 800, background: 'var(--primary-50)', color: 'var(--primary-700)', padding: '2px 8px', borderRadius: 6 }}>{order.orderNumber}</span>
            <Badge tone={STATUS_TONE[order.status]} size="xs">{STATUS_LABEL[order.status]}</Badge>
          </div>
          <div style={{ fontSize: 14, fontWeight: 700 }}>{order.supplier?.name}</div>
          <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>
            {order.items.length} article{order.items.length > 1 ? 's' : ''} · {fmtDate(order.orderDate)}
            {order.expectedDate && ` · Prévu le ${fmtDate(order.expectedDate)}`}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--primary-700)' }}>{fmtPrice(order.totalAmount)}</div>
          <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color="var(--neutral-400)"/>
        </div>
      </div>
      {expanded && (
        <div style={{ borderTop: '1px solid var(--neutral-50)', padding: '12px 18px' }}>
          <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--neutral-50)' }}>
                {['Article', 'Commandé', 'Reçu', 'P.U.', 'Total'].map(h => (
                  <th key={h} style={{ padding: '7px 10px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.04em' }}>{h.toUpperCase()}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {order.items.map((line, i) => (
                <tr key={i} style={{ borderTop: '1px solid var(--neutral-50)' }}>
                  <td style={{ padding: '8px 10px', fontWeight: 600 }}>{line.item?.name}</td>
                  <td style={{ padding: '8px 10px' }}>{line.quantityOrdered} {line.item?.unit}</td>
                  <td style={{ padding: '8px 10px', color: line.quantityReceived < line.quantityOrdered ? 'var(--warning-700)' : 'var(--success-700)', fontWeight: 700 }}>{line.quantityReceived}</td>
                  <td style={{ padding: '8px 10px' }}>{fmtPrice(line.unitPrice)}</td>
                  <td style={{ padding: '8px 10px', fontWeight: 700 }}>{fmtPrice(line.quantityOrdered * line.unitPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {order.notes && <div style={{ marginTop: 10, fontSize: 12, color: 'var(--neutral-500)', fontStyle: 'italic' }}>Note : {order.notes}</div>}
          {canManage && (
            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              {order.status === 'draft' && (
                <>
                  {isAdmin && <button onClick={() => onDelete(order)} style={{ fontSize: 12, color: 'var(--danger-600)', background: 'var(--danger-50)', border: '1px solid var(--danger-200)', borderRadius: 8, padding: '6px 14px', cursor: 'pointer' }}>Supprimer</button>}
                  <button onClick={() => onEdit(order)} style={{ fontSize: 12, color: 'var(--neutral-700)', background: 'white', border: '1px solid var(--neutral-200)', borderRadius: 8, padding: '6px 14px', cursor: 'pointer' }}>Modifier</button>
                  <button onClick={() => onSend(order)} style={{ fontSize: 12, color: 'var(--primary-700)', background: 'var(--primary-50)', border: '1px solid var(--primary-200)', borderRadius: 8, padding: '6px 14px', cursor: 'pointer' }}>Envoyer</button>
                </>
              )}
              {(order.status === 'sent' || order.status === 'partially_received') && (
                <>
                  {order.status === 'sent' && <button onClick={() => onCancel(order)} style={{ fontSize: 12, color: 'var(--danger-600)', background: 'var(--danger-50)', border: '1px solid var(--danger-200)', borderRadius: 8, padding: '6px 14px', cursor: 'pointer' }}>Annuler</button>}
                  <button onClick={() => onReceive(order)} style={{ fontSize: 12, color: 'var(--success-700)', background: 'var(--success-50)', border: '1px solid var(--success-200)', borderRadius: 8, padding: '6px 14px', cursor: 'pointer' }}>Réceptionner</button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function Approvisionnement() {
  const { user } = useAuth();
  const cur      = useCurrencySymbol();
  const fmtPrice   = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
  const { fmtDateTime } = useDateFormatter();
  const canManage = ['admin', 'staff'].includes(user?.role ?? '');
  const isAdmin   = user?.role === 'admin';

  const [view, setView] = useState<View>('stock');

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [items,     setItems]     = useState<SupplyItem[]>([]);
  // Catalogue Pharmacie : les médicaments sont commandables comme les consommables
  const [drugs,     setDrugs]     = useState<Drug[]>([]);
  const [orders,    setOrders]    = useState<PurchaseOrder[]>([]);
  const [movements, setMovements] = useState<SupplyMovement[]>([]);
  const [alerts,    setAlerts]    = useState<{ lowStock: SupplyItem[]; alertCount: number } | null>(null);

  const [loadingSup, setLoadingSup] = useState(true);
  const [loadingIt,  setLoadingIt]  = useState(true);
  const [loadingOrd, setLoadingOrd] = useState(true);
  const [loadingMov, setLoadingMov] = useState(false);

  const [supSearch, setSupSearch] = useState('');
  const [itSearch,  setItSearch]  = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [lowOnly,   setLowOnly]   = useState(false);
  const [statusFilter, setStatusFilter] = useState('');

  const [modal, setModal] = useState<'supplier'|'item'|'adjust'|'order'|'receive'|null>(null);
  const [supplierTarget, setSupplierTarget] = useState<Supplier | null>(null);
  const [itemTarget,     setItemTarget]     = useState<SupplyItem | null>(null);
  const [orderTarget,    setOrderTarget]    = useState<PurchaseOrder | null>(null);

  const loadSuppliers = useCallback(() => { setLoadingSup(true); getSuppliers().then(r => setSuppliers(r.suppliers)).catch(() => {}).finally(() => setLoadingSup(false)); }, []);
  const loadItems     = useCallback(() => { setLoadingIt(true); getSupplyItems().then(r => setItems(r.items)).catch(() => {}).finally(() => setLoadingIt(false)); }, []);
  const loadOrders     = useCallback(() => { setLoadingOrd(true); getPurchaseOrders().then(r => setOrders(r.orders)).catch(() => {}).finally(() => setLoadingOrd(false)); }, []);
  const loadMovements = useCallback(() => { setLoadingMov(true); getMovements().then(r => setMovements(r.movements)).catch(() => {}).finally(() => setLoadingMov(false)); }, []);
  const loadAlerts    = useCallback(() => { getAlerts().then(r => setAlerts(r)).catch(() => {}); }, []);

  // Échec silencieux : si la Pharmacie est désactivée, seuls les consommables sont commandables
  const loadDrugs     = useCallback(() => { getDrugs().then(r => setDrugs(r.drugs ?? [])).catch(() => setDrugs([])); }, []);

  useEffect(() => { loadSuppliers(); loadItems(); loadOrders(); loadAlerts(); loadDrugs(); }, []);
  useEffect(() => { if (view === 'mouvements' && movements.length === 0) loadMovements(); }, [view]);

  const filteredSuppliers = useMemo(() => {
    if (!supSearch) return suppliers;
    const s = supSearch.toLowerCase();
    return suppliers.filter(x => x.name.toLowerCase().includes(s) || (x.contactName ?? '').toLowerCase().includes(s));
  }, [suppliers, supSearch]);

  const filteredItems = useMemo(() => {
    let list = items;
    if (catFilter) list = list.filter(i => i.category === catFilter);
    if (lowOnly)   list = list.filter(i => i.stockStatus !== 'ok');
    if (itSearch) {
      const s = itSearch.toLowerCase();
      list = list.filter(i => i.name.toLowerCase().includes(s) || (i.reference ?? '').toLowerCase().includes(s));
    }
    return list;
  }, [items, catFilter, lowOnly, itSearch]);

  const filteredOrders = useMemo(() => {
    if (!statusFilter) return orders;
    return orders.filter(o => o.status === statusFilter);
  }, [orders, statusFilter]);

  const totalItems    = items.length;
  const alertingItems = items.filter(i => i.stockStatus !== 'ok').length;
  const totalValue    = items.reduce((s, i) => s + i.currentStock * (i.unitCostPrice ?? 0), 0);
  const activeOrders  = orders.filter(o => ['draft', 'sent', 'partially_received'].includes(o.status)).length;

  const refreshAfterStockChange = () => { loadItems(); loadAlerts(); loadMovements(); };
  const refreshAfterOrderChange = () => { loadOrders(); loadItems(); loadAlerts(); loadMovements(); };

  const handleDeactivateSupplier = async (s: Supplier) => {
    if (!await confirmAction({ title: `Désactiver ${s.name} ?`, confirmLabel: 'Désactiver', danger: true })) return;
    try { await deactivateSupplier(s._id); loadSuppliers(); } catch { alert('Erreur lors de la désactivation.'); }
  };

  const handleDeactivateItem = async (it: SupplyItem) => {
    if (!await confirmDelete(`Désactiver "${it.name}" ?`)) return;
    try { await deactivateSupplyItem(it._id); loadItems(); } catch { alert('Erreur lors de la désactivation.'); }
  };

  const handleSendOrder = async (o: PurchaseOrder) => {
    if (!await confirmAction({ title: `Envoyer la commande ${o.orderNumber} ?`, confirmLabel: 'Envoyer', danger: false })) return;
    try { await sendPurchaseOrder(o._id); loadOrders(); } catch { alert('Erreur lors de l\'envoi.'); }
  };

  const handleCancelOrder = async (o: PurchaseOrder) => {
    if (!await confirmAction({ title: `Annuler la commande ${o.orderNumber} ?`, confirmLabel: 'Annuler la commande', danger: true })) return;
    try { await cancelPurchaseOrder(o._id); loadOrders(); } catch { alert('Erreur lors de l\'annulation.'); }
  };

  const handleDeleteOrder = async (o: PurchaseOrder) => {
    if (!await confirmDelete(`Supprimer la commande ${o.orderNumber} ?`)) return;
    try { await deletePurchaseOrder(o._id); loadOrders(); } catch { alert('Erreur lors de la suppression.'); }
  };

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

      {/* Topbar */}
      <div style={{ padding: '20px 28px 0', background: 'white', borderBottom: '1px solid var(--neutral-100)', flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 4 }}>MODULE</div>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>Approvisionnement</h1>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            {alerts && alerts.alertCount > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: 'var(--warning-50)', border: '1px solid var(--warning-200)', borderRadius: 10, fontSize: 12.5, fontWeight: 600, color: 'var(--warning-700)' }}>
                <Icon name="alert" size={14} color="var(--warning-600)"/>
                {alerts.alertCount} alerte{alerts.alertCount > 1 ? 's' : ''}
              </div>
            )}
            {canManage && view === 'fournisseurs' && (
              <Button variant="primary" size="md" icon="plus" onClick={() => { setSupplierTarget(null); setModal('supplier'); }}>Nouveau fournisseur</Button>
            )}
            {canManage && view === 'stock' && (
              <Button variant="primary" size="md" icon="plus" onClick={() => { setItemTarget(null); setModal('item'); }}>Nouvel article</Button>
            )}
            {canManage && view === 'commandes' && (
              <Button variant="primary" size="md" icon="plus" onClick={() => { setOrderTarget(null); setModal('order'); }}>Nouvelle commande</Button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 0 }}>
          {[
            { id: 'fournisseurs' as View, label: 'Fournisseurs', icon: 'building' },
            { id: 'stock'        as View, label: 'Stock',        icon: 'package' },
            { id: 'commandes'    as View, label: 'Commandes',    icon: 'file-text' },
            { id: 'mouvements'   as View, label: 'Mouvements',   icon: 'activity' },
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

        {/* ── Fournisseurs ── */}
        {view === 'fournisseurs' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '8px 12px', maxWidth: 360 }}>
              <Icon name="search" size={14} color="var(--neutral-400)"/>
              <input value={supSearch} onChange={e => setSupSearch(e.target.value)} placeholder="Rechercher un fournisseur…"
                style={{ border: 'none', outline: 'none', fontSize: 13, flex: 1, fontFamily: 'inherit' }}/>
            </div>

            {loadingSup ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 56, borderRadius: 10 }}/>)}
              </div>
            ) : filteredSuppliers.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', color: 'var(--neutral-400)' }}>
                <Icon name="building" size={32} color="var(--neutral-300)"/>
                <div style={{ marginTop: 12, fontSize: 14, fontWeight: 600 }}>Aucun fournisseur trouvé</div>
              </div>
            ) : (
              <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--neutral-50)', borderBottom: '1.5px solid var(--neutral-100)' }}>
                      {['Nom', 'Contact', 'Téléphone', 'Email', 'Actions'].map(h => (
                        <th key={h} style={{ padding: '11px 14px', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textAlign: 'left', letterSpacing: '0.04em' }}>{h.toUpperCase()}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSuppliers.map((s, i) => (
                      <tr key={s._id} style={{ borderBottom: i < filteredSuppliers.length - 1 ? '1px solid var(--neutral-50)' : 'none' }}>
                        <td style={{ padding: '12px 14px', fontSize: 13.5, fontWeight: 700 }}>{s.name}</td>
                        <td style={{ padding: '12px 14px', fontSize: 12.5, color: 'var(--neutral-600)' }}>{s.contactName || <span style={{ color: 'var(--neutral-300)' }}>—</span>}</td>
                        <td style={{ padding: '12px 14px', fontSize: 12.5, color: 'var(--neutral-600)' }}>{s.phone || <span style={{ color: 'var(--neutral-300)' }}>—</span>}</td>
                        <td style={{ padding: '12px 14px', fontSize: 12.5, color: 'var(--neutral-600)' }}>{s.email || <span style={{ color: 'var(--neutral-300)' }}>—</span>}</td>
                        <td style={{ padding: '12px 14px' }}>
                          {canManage && (
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button onClick={() => { setSupplierTarget(s); setModal('supplier'); }} title="Modifier"
                                style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--neutral-700)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                <Icon name="edit" size={11}/>Modifier
                              </button>
                              {isAdmin && (
                                <button onClick={() => handleDeactivateSupplier(s)} title="Désactiver"
                                  style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid var(--danger-200)', background: 'var(--danger-50)', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--danger-700)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <Icon name="x" size={11}/>Désactiver
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ── Stock ── */}
        {view === 'stock' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 12 }}>
              {[
                { label: 'Articles actifs',      value: totalItems,           color: 'var(--primary-700)', bg: 'var(--primary-50)' },
                { label: 'Alertes stock',         value: alertingItems,        color: 'var(--warning-700)', bg: 'var(--warning-50)' },
                { label: 'Valeur estimée stock',  value: fmtPrice(totalValue), color: 'var(--success-700)', bg: 'var(--success-50)', big: true },
              ].map(s => (
                <div key={s.label} style={{ flex: 1, padding: '14px 18px', background: s.bg, borderRadius: 12 }}>
                  <div style={{ fontSize: (s as any).big ? 16 : 24, fontWeight: 800, color: s.color }}>{s.value}</div>
                  <div style={{ fontSize: 12, color: 'var(--neutral-600)', marginTop: 2 }}>{s.label}</div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 200, display: 'flex', alignItems: 'center', gap: 8, background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '8px 12px' }}>
                <Icon name="search" size={14} color="var(--neutral-400)"/>
                <input value={itSearch} onChange={e => setItSearch(e.target.value)} placeholder="Rechercher un article…"
                  style={{ border: 'none', outline: 'none', fontSize: 13, flex: 1, fontFamily: 'inherit' }}/>
              </div>
              <select value={catFilter} onChange={e => setCatFilter(e.target.value)}
                style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white', fontFamily: 'inherit' }}>
                <option value="">Toutes catégories</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
              </select>
              <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, cursor: 'pointer', padding: '9px 12px', background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 10, whiteSpace: 'nowrap' }}>
                <input type="checkbox" checked={lowOnly} onChange={e => setLowOnly(e.target.checked)} style={{ width: 15, height: 15 }}/>
                Alertes uniquement
              </label>
            </div>

            {loadingIt ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 56, borderRadius: 10 }}/>)}
              </div>
            ) : filteredItems.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', color: 'var(--neutral-400)' }}>
                <Icon name="package" size={32} color="var(--neutral-300)"/>
                <div style={{ marginTop: 12, fontSize: 14, fontWeight: 600 }}>Aucun article trouvé</div>
              </div>
            ) : (
              <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--neutral-50)', borderBottom: '1.5px solid var(--neutral-100)' }}>
                      {['Article', 'Catégorie', 'Stock', 'P.U. achat', 'Statut', 'Actions'].map(h => (
                        <th key={h} style={{ padding: '11px 14px', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textAlign: 'left', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>{h.toUpperCase()}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.map((it, i) => (
                      <tr key={it._id} style={{ borderBottom: i < filteredItems.length - 1 ? '1px solid var(--neutral-50)' : 'none' }}>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontSize: 13.5, fontWeight: 700 }}>{it.name}</div>
                          {it.reference && <div style={{ fontSize: 11.5, color: 'var(--neutral-400)', fontFamily: 'var(--font-mono)' }}>{it.reference}</div>}
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <Badge tone={CATEGORY_TONE[it.category] ?? 'neutral'} size="xs">{CATEGORY_LABEL[it.category] ?? it.category}</Badge>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontSize: 15, fontWeight: 800, color: it.stockStatus === 'out' ? 'var(--danger-700)' : it.stockStatus === 'low' ? 'var(--warning-700)' : 'var(--neutral-800)' }}>
                            {it.currentStock} <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--neutral-400)' }}>{it.unit}</span>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>Seuil: {it.alertThreshold}</div>
                        </td>
                        <td style={{ padding: '12px 14px', fontSize: 13.5, fontWeight: 700 }}>{it.unitCostPrice != null ? fmtPrice(it.unitCostPrice) : <span style={{ color: 'var(--neutral-300)' }}>—</span>}</td>
                        <td style={{ padding: '12px 14px' }}>
                          <Badge tone={STOCK_STATUS_TONE[it.stockStatus ?? 'ok']} size="xs">{STOCK_STATUS_LABEL[it.stockStatus ?? 'ok']}</Badge>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          {canManage && (
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button onClick={() => { setItemTarget(it); setModal('adjust'); }} title="Ajuster le stock"
                                style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid var(--success-200)', background: 'var(--success-50)', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--success-700)', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 4 }}>
                                <Icon name="plus" size={11}/>Stock
                              </button>
                              <button onClick={() => { setItemTarget(it); setModal('item'); }} title="Modifier"
                                style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--neutral-700)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                <Icon name="edit" size={11}/>
                              </button>
                              {isAdmin && (
                                <button onClick={() => handleDeactivateItem(it)} title="Désactiver"
                                  style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid var(--danger-200)', background: 'var(--danger-50)', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--danger-700)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <Icon name="x" size={11}/>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ── Commandes ── */}
        {view === 'commandes' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 12 }}>
              {[
                { label: 'Commandes en cours', value: activeOrders, color: 'var(--primary-700)', bg: 'var(--primary-50)' },
                { label: 'Total commandes',     value: orders.length, color: 'var(--neutral-700)', bg: 'var(--neutral-100)' },
              ].map(s => (
                <div key={s.label} style={{ flex: 1, padding: '14px 18px', background: s.bg, borderRadius: 12 }}>
                  <div style={{ fontSize: 24, fontWeight: 800, color: s.color }}>{s.value}</div>
                  <div style={{ fontSize: 12, color: 'var(--neutral-600)', marginTop: 2 }}>{s.label}</div>
                </div>
              ))}
            </div>

            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
              style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white', fontFamily: 'inherit', maxWidth: 240 }}>
              <option value="">Tous les statuts</option>
              {(Object.keys(STATUS_LABEL) as PurchaseOrderStatus[]).map(st => <option key={st} value={st}>{STATUS_LABEL[st]}</option>)}
            </select>

            {loadingOrd
              ? Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 80, borderRadius: 14 }}/>)
              : filteredOrders.length === 0
                ? (
                  <div style={{ textAlign: 'center', padding: '60px 20px', background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', color: 'var(--neutral-400)' }}>
                    <Icon name="file-text" size={32} color="var(--neutral-300)"/>
                    <div style={{ marginTop: 12, fontSize: 14, fontWeight: 600 }}>Aucune commande trouvée</div>
                  </div>
                )
                : filteredOrders.map(o => (
                  <OrderCard key={o._id} order={o} canManage={canManage} isAdmin={isAdmin}
                    onEdit={o2 => { setOrderTarget(o2); setModal('order'); }}
                    onSend={handleSendOrder}
                    onReceive={o2 => { setOrderTarget(o2); setModal('receive'); }}
                    onCancel={handleCancelOrder}
                    onDelete={handleDeleteOrder}
                  />
                ))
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
                      {['Date', 'Article', 'Type', 'Quantité', 'Référence', 'Par'].map(h => (
                        <th key={h} style={{ padding: '11px 14px', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textAlign: 'left', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>{h.toUpperCase()}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {movements.map((m, i) => (
                      <tr key={m._id} style={{ borderBottom: i < movements.length - 1 ? '1px solid var(--neutral-50)' : 'none' }}>
                        <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--neutral-500)', whiteSpace: 'nowrap' }}>{fmtDateTime(m.createdAt)}</td>
                        <td style={{ padding: '10px 14px' }}>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>{m.item?.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{m.item?.unit}</div>
                        </td>
                        <td style={{ padding: '10px 14px' }}>
                          <Badge tone={MOVEMENT_TONE[m.type] ?? 'neutral'} size="xs">{MOVEMENT_LABEL[m.type] ?? m.type}</Badge>
                        </td>
                        <td style={{ padding: '10px 14px', fontSize: 14, fontWeight: 800, color: m.quantity > 0 ? 'var(--success-700)' : 'var(--danger-700)' }}>
                          {m.quantity > 0 ? '+' : ''}{m.quantity}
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
      {modal === 'supplier' && (
        <SupplierModal supplier={supplierTarget} onClose={() => { setModal(null); setSupplierTarget(null); }} onSaved={loadSuppliers}/>
      )}
      {modal === 'item' && (
        <SupplyItemModal item={itemTarget} onClose={() => { setModal(null); setItemTarget(null); }} onSaved={() => { loadItems(); loadAlerts(); }}/>
      )}
      {modal === 'adjust' && itemTarget && (
        <AdjustStockModal item={itemTarget} onClose={() => { setModal(null); setItemTarget(null); }} onSaved={refreshAfterStockChange}/>
      )}
      {modal === 'order' && (
        <PurchaseOrderModal order={orderTarget} suppliers={suppliers} items={items} drugs={drugs}
          onClose={() => { setModal(null); setOrderTarget(null); }} onSaved={loadOrders}/>
      )}
      {modal === 'receive' && orderTarget && (
        <ReceiveModal order={orderTarget} onClose={() => { setModal(null); setOrderTarget(null); }} onSaved={refreshAfterOrderChange}/>
      )}
    </div>
  );
}
