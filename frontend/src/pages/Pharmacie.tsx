import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Badge, Button, Card } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import {
  getStock, getDispensings, getMovements, getBatchesForDrug, addStock,
  createDispensing, cancelDispensing, getAlerts,
  getDrugs,
  type Drug, type DrugWithStock, type Dispensing, type StockMovement,
  type StockBatch, type DrugCategory, type MovementType,
} from '../services/pharmacy';
import { adminGetAllPatients } from '../services/patients';
import type { Patient } from '../types';
import { confirmAction, confirmDelete } from '../lib/confirm';

// ── Constantes ─────────────────────────────────────────────────────────────────

type View = 'stock' | 'dispensations' | 'mouvements';

const CATEGORY_LABEL: Record<DrugCategory, string> = {
  antibiotique:      'Antibiotique',
  antalgique:        'Antalgique / AINS',
  antihypertenseur:  'Antihypertenseur',
  antidiabétique:    'Antidiabétique',
  antipaludéen:      'Antipaludéen',
  cardiovasculaire:  'Cardiovasculaire',
  neurologie:        'Neurologie',
  gynécologie:       'Gynécologie',
  gastroenterologie: 'Gastro-entérologie',
  respiratoire:      'Respiratoire',
  autre:             'Autre',
};

const CATEGORY_TONE: Record<DrugCategory, 'warning'|'neutral'|'danger'|'primary'|'teal'|'info'|'success'> = {
  antibiotique:      'warning',
  antalgique:        'neutral',
  antihypertenseur:  'danger',
  antidiabétique:    'primary',
  antipaludéen:      'teal',
  cardiovasculaire:  'danger',
  neurologie:        'info',
  gynécologie:       'teal',
  gastroenterologie: 'neutral',
  respiratoire:      'primary',
  autre:             'neutral',
};

const CATEGORIES = Object.keys(CATEGORY_LABEL) as DrugCategory[];

const STOCK_STATUS_TONE: Record<string, 'success'|'warning'|'danger'> = {
  ok:  'success',
  low: 'warning',
  out: 'danger',
};
const STOCK_STATUS_LABEL: Record<string, string> = {
  ok:  'OK',
  low: 'Stock bas',
  out: 'Rupture',
};

const MOVEMENT_TONE: Record<MovementType, 'success'|'primary'|'neutral'|'warning'> = {
  entry:       'success',
  dispensing:  'primary',
  adjustment:  'neutral',
  expiry:      'warning',
};
const MOVEMENT_LABEL: Record<MovementType, string> = {
  entry:       'Entrée',
  dispensing:  'Dispensation',
  adjustment:  'Ajustement',
  expiry:      'Péremption',
};

function fmtDate(d: string | Date, short = false) {
  const dt = typeof d === 'string' ? new Date(d) : d;
  if (short) return dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
  return dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function fmtPrice(n: number) { return new Intl.NumberFormat('fr-FR').format(n) + ' XOF'; }
function daysUntil(d: string) {
  const diff = Math.ceil((new Date(d).getTime() - Date.now()) / 86400_000);
  return diff;
}

const inputSt: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)',
  fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box',
  fontFamily: 'inherit', color: 'var(--neutral-900)', background: 'white',
};

// ── Modale Ajouter stock ──────────────────────────────────────────────────────

function AddStockModal({ drug, onClose, onSaved }: {
  drug: DrugWithStock | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [drugs,    setDrugs]    = useState<Drug[]>([]);
  const [form,     setForm]     = useState({ drugId: drug?._id ?? '', batchNumber: '', expirationDate: '', quantity: '', unitCostPrice: '', unitSalePrice: drug?.defaultSalePrice ? String(drug.defaultSalePrice) : '', supplier: '' });
  const [saving,   setSaving]   = useState(false);
  const [error,    setError]    = useState('');

  useEffect(() => {
    getDrugs().then(r => setDrugs(r.drugs)).catch(() => {});
    if (drug) {
      setForm(p => ({ ...p, drugId: drug._id, unitSalePrice: String(drug.defaultSalePrice) }));
    }
  }, [drug]);

  const set = (k: keyof typeof form, v: string) => setForm(p => ({ ...p, [k]: v }));

  const handleSave = async () => {
    if (!form.drugId || !form.batchNumber || !form.expirationDate || !form.quantity || !form.unitCostPrice || !form.unitSalePrice) {
      setError('Tous les champs obligatoires doivent être remplis.'); return;
    }
    setSaving(true); setError('');
    try {
      await addStock({
        drugId:         form.drugId,
        batchNumber:    form.batchNumber,
        expirationDate: form.expirationDate,
        quantity:       parseInt(form.quantity),
        unitCostPrice:  parseFloat(form.unitCostPrice),
        unitSalePrice:  parseFloat(form.unitSalePrice),
        supplier:       form.supplier || undefined,
      });
      onSaved(); onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors de la sauvegarde.');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth: 520, boxShadow: '0 24px 80px rgba(0,0,0,0.18)' }}>
        <div style={{ padding: '22px 24px 16px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 3 }}>RÉCEPTION STOCK</div>
            <div style={{ fontSize: 18, fontWeight: 800 }}>Ajouter un lot</div>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 9, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>
        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>MÉDICAMENT *</label>
            <select value={form.drugId} onChange={e => {
              const d = drugs.find(x => x._id === e.target.value);
              setForm(p => ({ ...p, drugId: e.target.value, unitSalePrice: d ? String(d.defaultSalePrice) : p.unitSalePrice }));
            }} style={inputSt}>
              <option value="">Sélectionner…</option>
              {drugs.map(d => <option key={d._id} value={d._id}>{d.name} {d.dosage} ({d.form})</option>)}
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>N° DE LOT *</label>
              <input value={form.batchNumber} onChange={e => set('batchNumber', e.target.value)} placeholder="ex. AMX-2026-001" style={inputSt}/>
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>DATE D'EXPIRATION *</label>
              <input type="date" value={form.expirationDate} onChange={e => set('expirationDate', e.target.value)} style={inputSt}/>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>QUANTITÉ *</label>
              <input type="number" min={1} value={form.quantity} onChange={e => set('quantity', e.target.value)} placeholder="100" style={inputSt}/>
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>P.U. ACHAT (XOF) *</label>
              <input type="number" min={0} value={form.unitCostPrice} onChange={e => set('unitCostPrice', e.target.value)} placeholder="100" style={inputSt}/>
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>P.U. VENTE (XOF) *</label>
              <input type="number" min={0} value={form.unitSalePrice} onChange={e => set('unitSalePrice', e.target.value)} placeholder="150" style={inputSt}/>
            </div>
          </div>
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>FOURNISSEUR</label>
            <input value={form.supplier} onChange={e => set('supplier', e.target.value)} placeholder="ex. Laborex Sénégal" style={inputSt}/>
          </div>
          {error && <div style={{ padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}
        </div>
        <div style={{ padding: '16px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
          <Button variant="primary" size="md" loading={saving} onClick={handleSave}>Enregistrer le lot</Button>
        </div>
      </div>
    </div>
  );
}

// ── Modale Nouvelle dispensation ──────────────────────────────────────────────

interface DispensingDraftItem { drug: DrugWithStock; quantity: number; }

function NewDispensingModal({ prefill, onClose, onSaved }: {
  prefill?: { patientId: string; patientName: string; consultationId?: string; emergencyId?: string };
  onClose: () => void;
  onSaved: (d: Dispensing) => void;
}) {
  const [step,       setStep]       = useState<1|2|3>(prefill ? 2 : 1);
  const [patients,   setPatients]   = useState<Patient[]>([]);
  const [patSearch,  setPatSearch]  = useState(prefill?.patientName ?? '');
  const [selPatient, setSelPatient] = useState<Patient | null>(null);
  const [drugs,      setDrugs]      = useState<DrugWithStock[]>([]);
  const [drugSearch, setDrugSearch] = useState('');
  const [items,      setItems]      = useState<DispensingDraftItem[]>([]);
  const [notes,      setNotes]      = useState('');
  const [saving,     setSaving]     = useState(false);
  const [error,      setError]      = useState('');

  useEffect(() => {
    adminGetAllPatients().then(r => setPatients(r.patients ?? [])).catch(() => {});
    getStock().then(r => setDrugs(r.stock)).catch(() => {});
  }, []);

  useEffect(() => {
    if (prefill && patients.length) {
      const p = patients.find(x => x._id === prefill.patientId);
      if (p) setSelPatient(p);
    }
  }, [prefill, patients]);

  const filteredDrugs = useMemo(() => {
    const s = drugSearch.toLowerCase();
    return drugs.filter(d => d.currentStock > 0 && (d.name.toLowerCase().includes(s) || (d.brandName ?? '').toLowerCase().includes(s)));
  }, [drugs, drugSearch]);

  const addItem = (drug: DrugWithStock) => {
    setItems(p => {
      if (p.find(i => i.drug._id === drug._id)) return p;
      return [...p, { drug, quantity: 1 }];
    });
  };

  const setQty = (drugId: string, qty: number) =>
    setItems(p => p.map(i => i.drug._id === drugId ? { ...i, quantity: Math.max(1, Math.min(qty, i.drug.currentStock)) } : i));

  const removeItem = (drugId: string) =>
    setItems(p => p.filter(i => i.drug._id !== drugId));

  const total = items.reduce((s, i) => s + i.quantity * i.drug.defaultSalePrice, 0);

  const handleSubmit = async () => {
    if (!selPatient) { setError('Sélectionnez un patient.'); return; }
    if (!items.length) { setError('Ajoutez au moins un médicament.'); return; }
    setSaving(true); setError('');
    try {
      const res = await createDispensing({
        patientId:       selPatient._id,
        items:           items.map(i => ({ drugId: i.drug._id, quantity: i.quantity })),
        consultationId:  prefill?.consultationId,
        emergencyId:     prefill?.emergencyId,
        notes:           notes || undefined,
      });
      onSaved(res.dispensing);
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors de la dispensation.');
    } finally { setSaving(false); }
  };

  const patFiltered = useMemo(() => {
    if (!patSearch) return patients.slice(0, 8);
    const s = patSearch.toLowerCase();
    return patients.filter(p =>
      `${p.user?.firstName} ${p.user?.lastName}`.toLowerCase().includes(s)
    ).slice(0, 8);
  }, [patients, patSearch]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth: 640, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,0.18)' }}>

        {/* Header */}
        <div style={{ padding: '22px 24px 14px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 3 }}>NOUVELLE DISPENSATION — ÉTAPE {step}/3</div>
            <div style={{ fontSize: 18, fontWeight: 800 }}>{step === 1 ? 'Sélectionner le patient' : step === 2 ? 'Ajouter les médicaments' : 'Confirmer la dispensation'}</div>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 9, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px' }}>

          {/* Étape 1 : Patient */}
          {step === 1 && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '9px 12px', marginBottom: 12 }}>
                <Icon name="search" size={14} color="var(--neutral-400)"/>
                <input value={patSearch} onChange={e => setPatSearch(e.target.value)}
                  placeholder="Rechercher un patient…" autoFocus
                  style={{ border: 'none', outline: 'none', fontSize: 13, flex: 1, fontFamily: 'inherit' }}/>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {patFiltered.map(p => (
                  <button key={p._id} onClick={() => { setSelPatient(p); setStep(2); }}
                    style={{
                      padding: '12px 14px', borderRadius: 10, border: `2px solid ${selPatient?._id === p._id ? 'var(--primary-400)' : 'var(--neutral-150)'}`,
                      background: selPatient?._id === p._id ? 'var(--primary-50)' : 'white',
                      display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', textAlign: 'left',
                    }}>
                    <div style={{ width: 38, height: 38, borderRadius: '50%', background: 'var(--primary-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 800, color: 'var(--primary-600)', flexShrink: 0 }}>
                      {p.user?.firstName?.[0]}{p.user?.lastName?.[0]}
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{p.user?.firstName} {p.user?.lastName}</div>
                      <div style={{ fontSize: 12, color: 'var(--neutral-400)' }}>{p.patientId}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Étape 2 : Médicaments */}
          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {selPatient && (
                <div style={{ padding: '10px 14px', background: 'var(--primary-50)', borderRadius: 10, fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Icon name="user" size={14} color="var(--primary-600)"/>
                  {selPatient.user?.firstName} {selPatient.user?.lastName}
                  {!prefill && <button onClick={() => setStep(1)} style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--primary-600)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>Changer</button>}
                </div>
              )}

              {/* Search + add drug */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '9px 12px' }}>
                <Icon name="search" size={14} color="var(--neutral-400)"/>
                <input value={drugSearch} onChange={e => setDrugSearch(e.target.value)}
                  placeholder="Rechercher un médicament (DCI ou marque)…"
                  style={{ border: 'none', outline: 'none', fontSize: 13, flex: 1, fontFamily: 'inherit' }}/>
              </div>

              {drugSearch && (
                <div style={{ border: '1px solid var(--neutral-100)', borderRadius: 10, overflow: 'hidden', maxHeight: 200, overflowY: 'auto' }}>
                  {filteredDrugs.length === 0
                    ? <div style={{ padding: 16, fontSize: 13, color: 'var(--neutral-400)', textAlign: 'center' }}>Aucun médicament trouvé ou en stock</div>
                    : filteredDrugs.slice(0, 6).map(d => (
                        <button key={d._id} onClick={() => { addItem(d); setDrugSearch(''); }}
                          style={{ width: '100%', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--neutral-50)', background: 'white', cursor: 'pointer', textAlign: 'left' }}>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>{d.name} {d.dosage}</div>
                            <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{d.brandName} · {d.form} · Stock : {d.currentStock} {d.unit}</div>
                          </div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary-600)' }}>{fmtPrice(d.defaultSalePrice)}/{d.unit}</div>
                        </button>
                      ))
                  }
                </div>
              )}

              {/* Selected items */}
              {items.length > 0 && (
                <div style={{ border: '1px solid var(--neutral-100)', borderRadius: 12, overflow: 'hidden' }}>
                  {items.map(item => (
                    <div key={item.drug._id} style={{ padding: '12px 14px', borderBottom: '1px solid var(--neutral-50)', display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600 }}>{item.drug.name} {item.drug.dosage}</div>
                        <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{item.drug.form} · {fmtPrice(item.drug.defaultSalePrice)}/{item.drug.unit} · Dispo: {item.drug.currentStock}</div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button onClick={() => setQty(item.drug._id, item.quantity - 1)} style={{ width: 28, height: 28, borderRadius: 7, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 800, fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>−</button>
                        <span style={{ width: 36, textAlign: 'center', fontSize: 14, fontWeight: 700 }}>{item.quantity}</span>
                        <button onClick={() => setQty(item.drug._id, item.quantity + 1)} style={{ width: 28, height: 28, borderRadius: 7, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 800, fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700, minWidth: 80, textAlign: 'right' }}>{fmtPrice(item.quantity * item.drug.defaultSalePrice)}</div>
                      <button onClick={() => removeItem(item.drug._id)} style={{ width: 28, height: 28, borderRadius: 7, border: '1px solid var(--danger-200)', background: 'var(--danger-50)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Icon name="trash" size={12} color="var(--danger-600)"/>
                      </button>
                    </div>
                  ))}
                  <div style={{ padding: '10px 14px', background: 'var(--neutral-50)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>Total</span>
                    <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--primary-700)' }}>{fmtPrice(total)}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Étape 3 : Confirmation */}
          {step === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ padding: '14px 16px', background: 'var(--neutral-50)', borderRadius: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.05em', marginBottom: 8 }}>RÉCAPITULATIF</div>
                <div style={{ fontSize: 14, marginBottom: 4 }}><strong>Patient :</strong> {selPatient?.user?.firstName} {selPatient?.user?.lastName}</div>
                {items.map(item => (
                  <div key={item.drug._id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '3px 0', borderBottom: '1px solid var(--neutral-100)' }}>
                    <span>{item.drug.name} {item.drug.dosage} × {item.quantity} {item.drug.unit}</span>
                    <span style={{ fontWeight: 600 }}>{fmtPrice(item.quantity * item.drug.defaultSalePrice)}</span>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15, fontWeight: 800, marginTop: 8 }}>
                  <span>Total</span><span style={{ color: 'var(--primary-700)' }}>{fmtPrice(total)}</span>
                </div>
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>NOTES (OPTIONNEL)</label>
                <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3}
                  placeholder="Ordonnance, traitement lié, remarques…"
                  style={{ ...inputSt, resize: 'vertical' }}/>
              </div>
            </div>
          )}

          {error && <div style={{ marginTop: 12, padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}
        </div>

        {/* Footer */}
        <div style={{ padding: '16px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between' }}>
          <div>
            {step > 1 && !prefill && <Button variant="secondary" size="md" onClick={() => setStep((step - 1) as 1|2|3)}>Retour</Button>}
            {step === 2 && prefill  && <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            {step === 1 && <Button variant="primary" size="md" disabled={!selPatient} onClick={() => setStep(2)}>Continuer</Button>}
            {step === 2 && <Button variant="primary" size="md" disabled={items.length === 0} onClick={() => setStep(3)}>Voir le récap →</Button>}
            {step === 3 && <Button variant="primary" size="md" loading={saving} onClick={handleSubmit}>Confirmer la dispensation</Button>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Card dispensation ─────────────────────────────────────────────────────────

function DispensingCard({ d, onCancel }: { d: Dispensing; onCancel: (id: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const { user } = useAuth();
  return (
    <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
      <div style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }} onClick={() => setExpanded(p => !p)}>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 800, background: 'var(--primary-50)', color: 'var(--primary-700)', padding: '2px 8px', borderRadius: 6 }}>{d.dispensingNumber}</span>
            <Badge tone={d.status === 'completed' ? 'success' : 'neutral'} size="xs">{d.status === 'completed' ? 'Dispensé' : 'Annulé'}</Badge>
          </div>
          <div style={{ fontSize: 14, fontWeight: 700 }}>{d.patient?.user?.firstName} {d.patient?.user?.lastName}</div>
          <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>
            {d.items.length} médicament{d.items.length > 1 ? 's' : ''} · {fmtDate(d.dispensedAt)} · {d.dispensedBy?.firstName} {d.dispensedBy?.lastName}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--primary-700)' }}>{fmtPrice(d.totalAmount)}</div>
          <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color="var(--neutral-400)"/>
        </div>
      </div>
      {expanded && (
        <div style={{ borderTop: '1px solid var(--neutral-50)', padding: '12px 18px' }}>
          <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--neutral-50)' }}>
                {['Médicament', 'Forme', 'Qté', 'P.U.', 'Total'].map(h => (
                  <th key={h} style={{ padding: '7px 10px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.04em' }}>{h.toUpperCase()}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.items.map((item, i) => (
                <tr key={i} style={{ borderTop: '1px solid var(--neutral-50)' }}>
                  <td style={{ padding: '8px 10px', fontWeight: 600 }}>{item.drug?.name} {item.drug?.dosage}</td>
                  <td style={{ padding: '8px 10px', color: 'var(--neutral-500)' }}>{item.drug?.form}</td>
                  <td style={{ padding: '8px 10px' }}>{item.quantity} {item.drug?.unit}</td>
                  <td style={{ padding: '8px 10px' }}>{fmtPrice(item.unitPrice)}</td>
                  <td style={{ padding: '8px 10px', fontWeight: 700 }}>{fmtPrice(item.totalPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {d.notes && <div style={{ marginTop: 10, fontSize: 12, color: 'var(--neutral-500)', fontStyle: 'italic' }}>Note : {d.notes}</div>}
          {d.status === 'completed' && user?.role === 'admin' && (
            <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={() => onCancel(d._id)} style={{ fontSize: 12, color: 'var(--danger-600)', background: 'var(--danger-50)', border: '1px solid var(--danger-200)', borderRadius: 8, padding: '6px 14px', cursor: 'pointer' }}>
                Annuler la dispensation
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function Pharmacie() {
  const location  = useLocation();
  const navigate  = useNavigate();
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
                <Button variant="secondary" size="md" iconLeft="package" onClick={() => { setStockTarget(null); setShowModal('stock'); }}>Ajouter stock</Button>
                <Button variant="primary"   size="md" iconLeft="plus"    onClick={() => { setPrefill(undefined); setShowModal('dispensing'); }}>Nouvelle dispensation</Button>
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
                                  {fmtDate(d.earliestExpiry, true)}{expireDays !== null && expireDays <= 30 && ` (J-${expireDays})`}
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
                                <button onClick={() => { setPrefill(undefined); setShowModal('dispensing'); }}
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
                    <span style={{ fontWeight: 700, color: 'var(--warning-700)' }}>Expire {fmtDate(b.expirationDate, true)} (J-{daysUntil(b.expirationDate)})</span>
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
                        <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--neutral-500)', whiteSpace: 'nowrap' }}>{fmtDate(m.createdAt)}</td>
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
          onClose={() => { setShowModal(null); setPrefill(undefined); }}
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
