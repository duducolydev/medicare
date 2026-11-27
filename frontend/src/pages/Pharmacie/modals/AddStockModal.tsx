import { useState, useEffect } from 'react';
import { Button } from '../../../components/ui';
import Icon from '../../../components/ui/Icon';
import { useCurrencySymbol } from '../../../context/SettingsContext';
import { addStock, getDrugs, type Drug, type DrugWithStock } from '../../../services/pharmacy';
import { inputSt } from '../shared';

export default function AddStockModal({ drug, onClose, onSaved }: {
  drug: DrugWithStock | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const cur = useCurrencySymbol();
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
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>P.U. ACHAT ({cur}) *</label>
              <input type="number" min={0} value={form.unitCostPrice} onChange={e => set('unitCostPrice', e.target.value)} placeholder="100" style={inputSt}/>
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>P.U. VENTE ({cur}) *</label>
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
