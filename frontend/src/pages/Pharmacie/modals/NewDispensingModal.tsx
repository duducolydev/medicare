import { useState, useEffect, useMemo } from 'react';
import { Button } from '../../../components/ui';
import Icon from '../../../components/ui/Icon';
import { useCurrencySymbol, useDateFormatter } from '../../../context/SettingsContext';
import {
  getStock, createDispensing, getPendingPrescriptions,
  type PendingPrescription, type DrugWithStock, type Dispensing,
} from '../../../services/pharmacy';
import { api } from '../../../services/api';
import { adminGetAllPatients } from '../../../services/patients';
import type { Patient } from '../../../types';
import { inputSt } from '../shared';

export interface DispensingDraftItem { drug: DrugWithStock; quantity: number; }

export default function NewDispensingModal({ prefill, prefillDrug, onClose, onSaved }: {
  prefill?: { patientId: string; patientName: string; consultationId?: string; emergencyId?: string };
  prefillDrug?: DrugWithStock;
  onClose: () => void;
  onSaved: (d: Dispensing) => void;
}) {
  const cur      = useCurrencySymbol();
  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
  const { fmtDate } = useDateFormatter();
  const [step,       setStep]       = useState<1|2|3>(prefill ? 2 : 1);
  const [patients,   setPatients]   = useState<Patient[]>([]);
  const [patSearch,  setPatSearch]  = useState(prefill?.patientName ?? '');
  const [selPatient, setSelPatient] = useState<Patient | null>(null);
  const [drugs,      setDrugs]      = useState<DrugWithStock[]>([]);
  const [drugSearch, setDrugSearch] = useState('');
  const [items,      setItems]      = useState<DispensingDraftItem[]>(
    prefillDrug ? [{ drug: prefillDrug, quantity: 1 }] : []
  );
  const [notes,      setNotes]      = useState('');
  const [saving,     setSaving]     = useState(false);
  const [error,      setError]      = useState('');
  // Ordonnances du patient reliées au catalogue et pas encore délivrées
  const [pendingRx,  setPendingRx]  = useState<PendingPrescription[]>([]);
  const [usedRx,     setUsedRx]     = useState<{ recordId: string; lineIndex: number }[]>([]);

  useEffect(() => {
    getStock().then(r => setDrugs(r.stock)).catch(() => {});
    if (prefill?.patientId) {
      api.get(`/patients/${prefill.patientId}`).then((r: any) => setSelPatient(r.data.patient)).catch(() => {});
    }
  }, []);

  // Charger les ordonnances en attente dès qu'un patient est choisi
  useEffect(() => {
    if (!selPatient) { setPendingRx([]); setUsedRx([]); return; }
    getPendingPrescriptions(selPatient._id)
      .then(r => setPendingRx(r.prescriptions ?? []))
      .catch(() => setPendingRx([]));
  }, [selPatient]);

  /** Reprend une ligne d'ordonnance dans la dispensation en cours. */
  const addFromPrescription = (rx: PendingPrescription) => {
    const stockDrug = drugs.find(d => d._id === rx.drug._id);
    if (!stockDrug || stockDrug.currentStock <= 0) {
      setError(`${rx.drug.name} : stock épuisé, délivrance impossible.`);
      return;
    }
    setError('');
    const qty = Math.max(1, Math.min(rx.quantity, stockDrug.currentStock));
    setItems(p => p.find(i => i.drug._id === stockDrug._id)
      ? p.map(i => i.drug._id === stockDrug._id ? { ...i, quantity: qty } : i)
      : [...p, { drug: stockDrug, quantity: qty }]);
    setUsedRx(p => p.some(x => x.recordId === rx.recordId && x.lineIndex === rx.lineIndex)
      ? p : [...p, { recordId: rx.recordId, lineIndex: rx.lineIndex }]);
  };

  /** Reprend toute l'ordonnance disponible en stock. */
  const addAllPrescriptions = () => {
    for (const rx of pendingRx) {
      const stockDrug = drugs.find(d => d._id === rx.drug._id);
      if (stockDrug && stockDrug.currentStock > 0) addFromPrescription(rx);
    }
  };

  // Recherche patients côté serveur avec debounce (évite de charger tout le registre)
  useEffect(() => {
    if (patSearch.length < 2) { setPatients([]); return; }
    const t = setTimeout(() => {
      adminGetAllPatients({ search: patSearch, limit: 8 }).then(r => setPatients(r.patients ?? [])).catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [patSearch]);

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
        // Marque les lignes d'ordonnance servies comme délivrées
        prescriptionRefs: usedRx.length > 0 ? usedRx : undefined,
      });
      onSaved(res.dispensing);
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors de la dispensation.');
    } finally { setSaving(false); }
  };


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
                {patients.map(p => (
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

              {/* Ordonnances en attente — évite de ressaisir ce que le médecin a prescrit */}
              {pendingRx.length > 0 && (
                <div style={{ border: '1.5px solid var(--primary-200)', borderRadius: 12, overflow: 'hidden', background: 'var(--primary-50)' }}>
                  <div style={{ padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid var(--primary-100)' }}>
                    <Icon name="file-text" size={14} color="var(--primary-600)"/>
                    <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--primary-700)' }}>
                      ORDONNANCE{pendingRx.length > 1 ? 'S' : ''} À DÉLIVRER ({pendingRx.length})
                    </span>
                    <button onClick={addAllPrescriptions}
                      style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 700, color: 'var(--primary-700)', background: 'white', border: '1px solid var(--primary-200)', borderRadius: 7, padding: '4px 10px', cursor: 'pointer' }}>
                      Tout reprendre
                    </button>
                  </div>
                  {pendingRx.map(rx => {
                    const used    = usedRx.some(x => x.recordId === rx.recordId && x.lineIndex === rx.lineIndex);
                    const noStock = rx.availableStock <= 0;
                    return (
                      <div key={`${rx.recordId}-${rx.lineIndex}`}
                        style={{ padding: '10px 14px', borderBottom: '1px solid var(--primary-100)', display: 'flex', alignItems: 'center', gap: 10, background: used ? 'var(--success-50)' : 'transparent' }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>
                            {rx.drug.name}{rx.drug.dosage ? ` ${rx.drug.dosage}` : ''}
                            <span style={{ fontWeight: 400, color: 'var(--neutral-500)' }}> · {rx.quantity} {rx.drug.unit ?? 'unité'}</span>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>
                            {rx.dosage}{rx.duration ? ` · ${rx.duration}` : ''}
                            {rx.doctorName ? ` · Dr ${rx.doctorName}` : ''} · {fmtDate(rx.date)}
                          </div>
                          {noStock && <div style={{ fontSize: 11, color: 'var(--danger-600)', fontWeight: 600, marginTop: 2 }}>Stock épuisé</div>}
                        </div>
                        {used
                          ? <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--success-700)', display: 'flex', alignItems: 'center', gap: 4 }}>
                              <Icon name="check" size={12} color="var(--success-600)"/> Reprise
                            </span>
                          : <button onClick={() => addFromPrescription(rx)} disabled={noStock}
                              style={{ fontSize: 12, fontWeight: 700, color: noStock ? 'var(--neutral-400)' : 'var(--primary-700)', background: 'white', border: `1px solid ${noStock ? 'var(--neutral-200)' : 'var(--primary-200)'}`, borderRadius: 7, padding: '5px 11px', cursor: noStock ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap' }}>
                              Délivrer
                            </button>
                        }
                      </div>
                    );
                  })}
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
