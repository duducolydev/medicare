import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Badge, Button } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import { useDateFormatter, useCurrencySymbol } from '../context/SettingsContext';
import {
  getEquipments, createEquipment, updateEquipment, addMaintenance, deleteEquipment, getStats,
  type Equipment, type EquipmentStatus, type EquipmentCategory, type MaintenanceType, type EquipmentStats,
} from '../services/equipment';
import { confirmDelete } from '../lib/confirm';

// ── Constantes ────────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<EquipmentStatus, string> = {
  operational: 'Opérationnel',
  maintenance: 'En maintenance',
  broken:      'En panne',
  retired:     'Retiré',
};
const STATUS_TONE: Record<EquipmentStatus, string> = {
  operational: 'success', maintenance: 'warning', broken: 'danger', retired: 'neutral',
};
const STATUS_COLOR: Record<EquipmentStatus, string> = {
  operational: '#16a34a', maintenance: '#d97706', broken: '#dc2626', retired: '#6b7280',
};

const CATEGORY_LABEL: Record<EquipmentCategory, string> = {
  diagnostic:   'Diagnostic',
  therapeutic:  'Thérapeutique',
  surgical:     'Chirurgical',
  laboratory:   'Laboratoire',
  it:           'Informatique',
  furniture:    'Mobilier médical',
  vehicle:      'Véhicule',
  other:        'Autre',
};
const CATEGORY_ICON: Record<EquipmentCategory, string> = {
  diagnostic: 'activity', therapeutic: 'heart', surgical: 'scissors', laboratory: 'flask',
  it: 'monitor', furniture: 'home', vehicle: 'truck', other: 'settings',
};

const MAINT_LABEL: Record<MaintenanceType, string> = {
  preventive:  'Préventive',
  corrective:  'Corrective',
  calibration: 'Étalonnage',
};

function daysUntil(d: string): number {
  return Math.ceil((new Date(d).getTime() - Date.now()) / 86400000);
}

// ── Stat card ─────────────────────────────────────────────────────────────────

function StatCard({ label, value, icon, color }: { label: string; value: number; icon: string; color: string }) {
  return (
    <div style={{ background: 'white', borderRadius: 14, padding: '16px 20px', border: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 130 }}>
      <div style={{ width: 38, height: 38, borderRadius: 10, background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name={icon} size={17} color={color}/>
      </div>
      <div>
        <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--neutral-900)', lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 2, fontWeight: 500 }}>{label}</div>
      </div>
    </div>
  );
}

// ── Modale Équipement ─────────────────────────────────────────────────────────

function EquipmentModal({
  initial, onClose, onSaved,
}: {
  initial?: Equipment;
  onClose:  () => void;
  onSaved:  (e: Equipment) => void;
}) {
  const cur = useCurrencySymbol();
  const [name, setName]         = useState(initial?.name ?? '');
  const [category, setCategory] = useState<EquipmentCategory>(initial?.category ?? 'diagnostic');
  const [status, setStatus]     = useState<EquipmentStatus>(initial?.status ?? 'operational');
  const [location, setLocation] = useState(initial?.location ?? '');
  const [brand, setBrand]       = useState(initial?.brand ?? '');
  const [model, setModel]       = useState(initial?.modelName ?? '');
  const [serial, setSerial]     = useState(initial?.serialNumber ?? '');
  const [purchaseDate, setPurchaseDate] = useState(initial?.purchaseDate?.slice(0,10) ?? '');
  const [purchasePrice, setPurchasePrice] = useState(initial?.purchasePrice?.toString() ?? '');
  const [warranty, setWarranty] = useState(initial?.warrantyExpiry?.slice(0,10) ?? '');
  const [nextMaint, setNextMaint] = useState(initial?.nextMaintenanceAt?.slice(0,10) ?? '');
  const [notes, setNotes]       = useState(initial?.notes ?? '');
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');

  const submit = async () => {
    if (!name || !location) { setError('Nom et emplacement sont requis.'); return; }
    setLoading(true); setError('');
    try {
      const payload = { name, category, status, location, brand: brand||undefined, modelName: model||undefined, serialNumber: serial||undefined, purchaseDate: purchaseDate||undefined, purchasePrice: purchasePrice ? Number(purchasePrice) : undefined, warrantyExpiry: warranty||undefined, nextMaintenanceAt: nextMaint||undefined, notes: notes||undefined };
      const saved = initial
        ? await updateEquipment(initial._id, payload)
        : await createEquipment(payload);
      onSaved(saved);
      onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  const inp: React.CSSProperties = { width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 600, maxHeight: '92vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '20px 24px 14px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{initial ? 'Modifier l\'équipement' : 'Ajouter un équipement'}</h2>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={14}/></button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Nom *</label>
              <input value={name} onChange={e => setName(e.target.value)} style={inp} placeholder="Ex : Échographe portable"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Catégorie *</label>
              <select value={category} onChange={e => setCategory(e.target.value as EquipmentCategory)} style={{ ...inp, background: 'white' }}>
                {(Object.keys(CATEGORY_LABEL) as EquipmentCategory[]).map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Statut *</label>
              <select value={status} onChange={e => setStatus(e.target.value as EquipmentStatus)} style={{ ...inp, background: 'white' }}>
                {(Object.keys(STATUS_LABEL) as EquipmentStatus[]).map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Emplacement / Service *</label>
              <input value={location} onChange={e => setLocation(e.target.value)} style={inp} placeholder="Ex : Cardiologie, Salle 3"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Marque</label>
              <input value={brand} onChange={e => setBrand(e.target.value)} style={inp} placeholder="GE, Philips, Siemens…"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Modèle</label>
              <input value={model} onChange={e => setModel(e.target.value)} style={inp}/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>N° de série</label>
              <input value={serial} onChange={e => setSerial(e.target.value)} style={inp}/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Prix d'achat ({cur})</label>
              <input type="number" value={purchasePrice} onChange={e => setPurchasePrice(e.target.value)} style={inp} min={0}/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Date d'achat</label>
              <input type="date" value={purchaseDate} onChange={e => setPurchaseDate(e.target.value)} style={inp}/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Fin de garantie</label>
              <input type="date" value={warranty} onChange={e => setWarranty(e.target.value)} style={inp}/>
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Prochaine maintenance prévue</label>
              <input type="date" value={nextMaint} onChange={e => setNextMaint(e.target.value)} style={inp}/>
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Notes</label>
              <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} style={{ ...inp, resize: 'vertical' }}/>
            </div>
          </div>
          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>
        <div style={{ padding: '12px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} onClick={submit} disabled={!name || !location}>{initial ? 'Enregistrer' : 'Ajouter'}</Button>
        </div>
      </div>
    </div>
  );
}

// ── Modale Maintenance ────────────────────────────────────────────────────────

function MaintenanceModal({ eq, onClose, onSaved }: { eq: Equipment; onClose: () => void; onSaved: (e: Equipment) => void }) {
  const cur = useCurrencySymbol();
  const [type, setType]           = useState<MaintenanceType>('preventive');
  const [description, setDescription] = useState('');
  const [cost, setCost]           = useState('');
  const [provider, setProvider]   = useState('');
  const [nextDue, setNextDue]     = useState('');
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState('');

  const submit = async () => {
    if (!description.trim()) { setError('La description est requise.'); return; }
    setLoading(true); setError('');
    try {
      const saved = await addMaintenance(eq._id, { type, description, cost: cost ? Number(cost) : undefined, provider: provider||undefined, nextDueDate: nextDue||undefined });
      onSaved(saved); onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  const inp: React.CSSProperties = { width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1001, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth: 500, boxShadow: '0 20px 50px rgba(0,0,0,0.18)' }}>
        <div style={{ padding: '18px 22px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Enregistrer une maintenance</h3>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={14}/></button>
        </div>
        <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--neutral-600)' }}>Équipement : <strong>{eq.name}</strong> · {eq.equipmentNumber}</p>
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Type *</label>
            <div style={{ display: 'flex', gap: 6 }}>
              {(Object.keys(MAINT_LABEL) as MaintenanceType[]).map(t => (
                <button key={t} onClick={() => setType(t)} style={{ flex: 1, padding: '7px 6px', borderRadius: 8, border: `2px solid ${type===t ? 'var(--primary-500)' : 'var(--neutral-200)'}`, background: type===t ? 'var(--primary-50)' : 'white', color: type===t ? 'var(--primary-700)' : 'var(--neutral-500)', fontWeight: type===t ? 700 : 500, fontSize: 12, cursor: 'pointer' }}>
                  {MAINT_LABEL[t]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Description *</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} style={{ ...inp, resize: 'vertical' }} placeholder="Opérations effectuées, observations…"/>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Coût ({cur})</label>
              <input type="number" value={cost} onChange={e => setCost(e.target.value)} style={inp} min={0}/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Prestataire</label>
              <input value={provider} onChange={e => setProvider(e.target.value)} style={inp}/>
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Prochaine échéance</label>
              <input type="date" value={nextDue} onChange={e => setNextDue(e.target.value)} style={inp}/>
            </div>
          </div>
          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>
        <div style={{ padding: '12px 22px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} onClick={submit}>Enregistrer</Button>
        </div>
      </div>
    </div>
  );
}

// ── Carte équipement ──────────────────────────────────────────────────────────

function EquipmentCard({ eq, isAdmin, onUpdate, onDelete }: { eq: Equipment; isAdmin: boolean; onUpdate: (e: Equipment) => void; onDelete: (id: string) => void }) {
  const { fmtDate: fmtShort } = useDateFormatter();
  const cur = useCurrencySymbol();
  const [expanded, setExpanded]   = useState(false);
  const [editModal, setEditModal] = useState(false);
  const [maintModal, setMaintModal] = useState(false);
  const [deleting, setDeleting]   = useState(false);

  const daysNext = eq.nextMaintenanceAt ? daysUntil(eq.nextMaintenanceAt) : null;
  const maintAlert = daysNext !== null && daysNext <= 30;
  const warrantyExpired = eq.warrantyExpiry && new Date(eq.warrantyExpiry) < new Date();

  return (
    <div style={{ background: 'white', borderRadius: 13, border: `1.5px solid ${eq.status === 'broken' ? '#fca5a5' : maintAlert ? '#fde68a' : 'var(--neutral-100)'}`, marginBottom: 8, overflow: 'hidden' }}>
      <button onClick={() => setExpanded(e => !e)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '13px 16px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
        <div style={{ width: 38, height: 38, borderRadius: 10, background: `${STATUS_COLOR[eq.status]}14`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name={CATEGORY_ICON[eq.category]} size={17} color={STATUS_COLOR[eq.status]}/>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', marginBottom: 2 }}>
            <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--primary-700)', fontWeight: 700 }}>{eq.equipmentNumber}</span>
            <Badge tone={STATUS_TONE[eq.status] as never} size="sm">{STATUS_LABEL[eq.status]}</Badge>
            {maintAlert && <span style={{ fontSize: 11, padding: '2px 7px', borderRadius: 5, background: '#fef9c3', color: '#b45309', fontWeight: 700 }}>⚠ Maintenance {daysNext! <= 0 ? 'dépassée' : `dans ${daysNext}j`}</span>}
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--neutral-900)' }}>{eq.name}</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 1 }}>
            <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{CATEGORY_LABEL[eq.category]}</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>·</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{eq.location}</span>
            {eq.brand && <><span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>·</span><span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{eq.brand}{eq.modelName ? ` ${eq.modelName}` : ''}</span></>}
          </div>
        </div>
        <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={15} color="var(--neutral-400)"/>
      </button>

      {expanded && (
        <div style={{ borderTop: '1px solid var(--neutral-100)', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 8 }}>
            {[
              { label: 'N° de série', value: eq.serialNumber || '—' },
              { label: 'Date d\'achat', value: eq.purchaseDate ? fmtShort(eq.purchaseDate) : '—' },
              { label: 'Prix d\'achat', value: eq.purchasePrice ? `${eq.purchasePrice.toLocaleString('fr-FR')} ${cur}` : '—' },
              { label: 'Garantie', value: eq.warrantyExpiry ? `${fmtShort(eq.warrantyExpiry)}${warrantyExpired ? ' (expirée)' : ''}` : '—' },
              { label: 'Dernière maintenance', value: eq.lastMaintenanceAt ? fmtShort(eq.lastMaintenanceAt) : 'Jamais' },
              { label: 'Prochaine maintenance', value: eq.nextMaintenanceAt ? fmtShort(eq.nextMaintenanceAt) : '—' },
            ].map(f => (
              <div key={f.label} style={{ padding: '8px 10px', background: 'var(--neutral-50)', borderRadius: 8 }}>
                <div style={{ fontSize: 10.5, color: 'var(--neutral-400)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 2 }}>{f.label}</div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-800)' }}>{f.value}</div>
              </div>
            ))}
          </div>

          {eq.notes && (
            <div style={{ padding: '8px 10px', background: 'var(--neutral-50)', borderRadius: 8 }}>
              <div style={{ fontSize: 10.5, color: 'var(--neutral-400)', fontWeight: 600, textTransform: 'uppercase', marginBottom: 3 }}>Notes</div>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--neutral-700)' }}>{eq.notes}</p>
            </div>
          )}

          {/* Historique maintenance */}
          {eq.maintenanceHistory.length > 0 && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--neutral-700)', marginBottom: 6 }}>Historique des interventions</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {eq.maintenanceHistory.slice().reverse().map(m => (
                  <div key={m._id} style={{ padding: '8px 10px', background: 'var(--neutral-50)', borderRadius: 8, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', gap: 6, marginBottom: 2, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--primary-700)' }}>{MAINT_LABEL[m.type]}</span>
                        <span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>·</span>
                        <span style={{ fontSize: 11.5, color: 'var(--neutral-500)' }}>{fmtShort(m.date)}</span>
                        {m.provider && <><span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>·</span><span style={{ fontSize: 11.5, color: 'var(--neutral-500)' }}>{m.provider}</span></>}
                      </div>
                      <p style={{ margin: 0, fontSize: 12.5, color: 'var(--neutral-700)' }}>{m.description}</p>
                      {m.cost && <div style={{ fontSize: 11.5, color: 'var(--neutral-400)', marginTop: 2 }}>Coût : {m.cost.toLocaleString('fr-FR')} {cur}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {isAdmin && (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <Button variant="ghost" size="sm" icon="settings" onClick={() => setMaintModal(true)}>Maintenance</Button>
              <Button variant="secondary" size="sm" icon="edit" onClick={() => setEditModal(true)}>Modifier</Button>
              <Button
                variant="danger" size="sm" icon="trash" loading={deleting}
                onClick={async () => {
                  const ok = await confirmDelete(`Supprimer "${eq.name}" ?`, `L'équipement ${eq.equipmentNumber} sera supprimé définitivement.`);
                  if (!ok) return;
                  setDeleting(true);
                  try { await deleteEquipment(eq._id); onDelete(eq._id); }
                  catch { setDeleting(false); }
                }}
              >Supprimer</Button>
            </div>
          )}
        </div>
      )}

      {editModal  && <EquipmentModal initial={eq} onClose={() => setEditModal(false)}   onSaved={updated => { onUpdate(updated); setEditModal(false); }}/>}
      {maintModal && <MaintenanceModal eq={eq}  onClose={() => setMaintModal(false)} onSaved={updated => { onUpdate(updated); setMaintModal(false); }}/>}
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function Equipements() {
  const { user }  = useAuth();
  const isAdmin   = user?.role === 'admin';

  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [stats, setStats]           = useState<EquipmentStats | null>(null);
  const [loading, setLoading]       = useState(true);
  const [filterStatus, setFilterStatus]     = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [search, setSearch]         = useState('');
  const [showAdd, setShowAdd]       = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, s] = await Promise.all([
        getEquipments(),
        isAdmin ? getStats() : Promise.resolve(null),
      ]);
      setEquipments(res.equipments);
      if (s) setStats(s);
    } finally { setLoading(false); }
  }, [isAdmin]);

  useEffect(() => { load(); }, [load]);

  const handleUpdate = (updated: Equipment) =>
    setEquipments(prev => prev.map(e => e._id === updated._id ? updated : e));

  const handleDelete = (id: string) =>
    setEquipments(prev => prev.filter(e => e._id !== id));

  const filtered = useMemo(() => {
    let list = equipments;
    if (filterStatus)   list = list.filter(e => e.status === filterStatus);
    if (filterCategory) list = list.filter(e => e.category === filterCategory);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(e =>
        e.name.toLowerCase().includes(q) ||
        e.equipmentNumber.toLowerCase().includes(q) ||
        e.location.toLowerCase().includes(q) ||
        (e.brand ?? '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [equipments, filterStatus, filterCategory, search]);

  const broken  = equipments.filter(e => e.status === 'broken').length;
  const dueSoon = equipments.filter(e => e.nextMaintenanceAt && daysUntil(e.nextMaintenanceAt) <= 30 && e.status !== 'retired').length;

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '18px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Équipements</h1>
          <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>Inventaire et suivi de maintenance du matériel médical</p>
        </div>
        {isAdmin && <Button variant="primary" icon="plus" onClick={() => setShowAdd(true)}>Ajouter un équipement</Button>}
      </div>

      {stats && (
        <div style={{ padding: '14px 28px 0', display: 'flex', gap: 10, flexWrap: 'wrap', flexShrink: 0 }}>
          <StatCard label="Total actif"       value={stats.total}       icon="settings"    color="var(--primary-600)"/>
          <StatCard label="Opérationnels"     value={stats.operational} icon="check-circle" color="var(--success-600)"/>
          <StatCard label="En maintenance"    value={stats.maintenance} icon="tool"        color="var(--warning-600)"/>
          <StatCard label="En panne"          value={stats.broken}      icon="alert"       color="var(--danger-600)"/>
          <StatCard label="Maintenance < 30j" value={stats.dueSoon}     icon="clock"       color="var(--teal-600)"/>
        </div>
      )}

      <div style={{ padding: '12px 28px 0', display: 'flex', gap: 10, flexWrap: 'wrap', flexShrink: 0 }}>
        {/* Alertes */}
        {(broken > 0 || dueSoon > 0) && (
          <div style={{ width: '100%', padding: '10px 14px', background: broken > 0 ? '#fef2f2' : '#fefce8', borderRadius: 10, border: `1px solid ${broken > 0 ? '#fca5a5' : '#fde68a'}`, display: 'flex', gap: 8, alignItems: 'center' }}>
            <Icon name="alert" size={14} color={broken > 0 ? '#dc2626' : '#b45309'}/>
            <span style={{ fontSize: 13, color: broken > 0 ? '#991b1b' : '#92400e' }}>
              {broken > 0 && <strong>{broken} équipement{broken>1?'s':''} en panne</strong>}
              {broken > 0 && dueSoon > 0 && ' · '}
              {dueSoon > 0 && <strong>{dueSoon} maintenance{dueSoon>1?'s':''} à prévoir dans 30 jours</strong>}
            </span>
          </div>
        )}

        {/* Filtres */}
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <Icon name="search" size={13} color="var(--neutral-400)" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }}/>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Nom, N°, emplacement, marque…"
            style={{ width: '100%', padding: '8px 12px 8px 32px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box' as const }}/>
        </div>
        <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{ padding: '8px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, background: 'white' }}>
          <option value="">Tous statuts</option>
          {(Object.keys(STATUS_LABEL) as EquipmentStatus[]).map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)} style={{ padding: '8px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, background: 'white' }}>
          <option value="">Toutes catégories</option>
          {(Object.keys(CATEGORY_LABEL) as EquipmentCategory[]).map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
        </select>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 28px' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>Chargement…</div>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>
            <Icon name="settings" size={36} color="var(--neutral-200)"/>
            <p style={{ margin: '12px 0 0', fontSize: 14 }}>Aucun équipement trouvé.</p>
          </div>
        ) : (
          filtered.map(e => <EquipmentCard key={e._id} eq={e} isAdmin={isAdmin} onUpdate={handleUpdate} onDelete={handleDelete}/>)
        )}
      </div>

      {showAdd && (
        <EquipmentModal
          onClose={() => setShowAdd(false)}
          onSaved={e => { setEquipments(prev => [e, ...prev]); setShowAdd(false); }}
        />
      )}
    </div>
  );
}
