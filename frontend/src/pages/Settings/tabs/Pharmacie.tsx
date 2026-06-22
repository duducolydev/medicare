import React, { useState, useEffect, useMemo } from 'react';
import Button  from '../../../components/ui/Button';
import Badge   from '../../../components/ui/Badge';
import Icon    from '../../../components/ui/Icon';
import {
  getDrugs, createDrug, updateDrug, deactivateDrug, permanentDeleteDrug,
  type Drug, type DrugCategory, type DrugForm,
} from '../../../services/pharmacy';
import { confirmDelete } from '../../../lib/confirm';

// ── Constantes ────────────────────────────────────────────────────────────────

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

const FORM_LABEL: Record<DrugForm, string> = {
  'comprimé':     'Comprimé',
  'gélule':       'Gélule',
  'sirop':        'Sirop',
  'injectable':   'Injectable',
  'pommade':      'Pommade',
  'suppositoire': 'Suppositoire',
  'patch':        'Patch',
  'collyre':      'Collyre',
  'suspension':   'Suspension',
  'autre':        'Autre',
};

const CATEGORIES = Object.keys(CATEGORY_LABEL) as DrugCategory[];
const FORMS      = Object.keys(FORM_LABEL)     as DrugForm[];

function fmtPrice(n: number) { return new Intl.NumberFormat('fr-FR').format(n) + ' XOF'; }

const inputSt: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)',
  fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box',
  fontFamily: 'inherit', color: 'var(--neutral-900)', background: 'white',
};

// ── Modal créer / modifier ────────────────────────────────────────────────────

const EMPTY_FORM = {
  name: '', brandName: '', form: '' as DrugForm | '', formLabel: '',
  dosage: '', unit: 'comprimé', category: '' as DrugCategory | '', categoryLabel: '',
  description: '', requiresPrescription: true,
  alertThreshold: '10', defaultSalePrice: '', isActive: true,
};

function DrugModal({ drug, onClose, onSaved }: {
  drug: Drug | null;
  onClose: () => void;
  onSaved: (d: Drug) => void;
}) {
  const isEdit = !!drug;
  const [form,   setForm]   = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  useEffect(() => {
    if (drug) {
      setForm({
        name:                 drug.name,
        brandName:            drug.brandName ?? '',
        form:                 drug.form,
        formLabel:            drug.formLabel ?? '',
        dosage:               drug.dosage ?? '',
        unit:                 drug.unit,
        category:             drug.category,
        categoryLabel:        drug.categoryLabel ?? '',
        description:          drug.description ?? '',
        requiresPrescription: drug.requiresPrescription,
        alertThreshold:       String(drug.alertThreshold),
        defaultSalePrice:     String(drug.defaultSalePrice),
        isActive:             drug.isActive,
      });
    } else {
      setForm({ ...EMPTY_FORM });
    }
  }, [drug]);

  const set = (k: keyof typeof form, v: string | boolean) => setForm(p => ({ ...p, [k]: v }));

  const handleSave = async () => {
    if (!form.name.trim())    { setError('Le nom DCI est requis.'); return; }
    if (!form.form)           { setError('La forme galénique est requise.'); return; }
    if (!form.category)       { setError('La catégorie est requise.'); return; }
    if (!form.defaultSalePrice) { setError('Le prix de vente est requis.'); return; }

    const payload: Partial<Drug> = {
      name:                 form.name.trim(),
      brandName:            form.brandName.trim() || undefined,
      form:                 form.form as DrugForm,
      formLabel:            form.form === 'autre' ? (form.formLabel.trim() || undefined) : undefined,
      dosage:               form.dosage.trim() || undefined,
      unit:                 form.unit.trim() || 'unité',
      category:             form.category as DrugCategory,
      categoryLabel:        form.category === 'autre' ? (form.categoryLabel.trim() || undefined) : undefined,
      description:          form.description.trim() || undefined,
      requiresPrescription: form.requiresPrescription,
      alertThreshold:       parseInt(form.alertThreshold) || 10,
      defaultSalePrice:     parseFloat(form.defaultSalePrice),
      isActive:             form.isActive,
    };

    setSaving(true); setError('');
    try {
      let saved: Drug;
      if (isEdit && drug) {
        const r = await updateDrug(drug._id, payload);
        saved = r.drug;
      } else {
        const r = await createDrug(payload);
        saved = r.drug;
      }
      onSaved(saved); onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors de la sauvegarde.');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth: 620, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,0.18)' }}>
        <div style={{ padding: '22px 24px 16px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 3 }}>{isEdit ? 'MODIFIER' : 'NOUVEAU MÉDICAMENT'}</div>
            <div style={{ fontSize: 18, fontWeight: 800 }}>{isEdit ? form.name || '—' : 'Ajouter un médicament'}</div>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 9, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>

        <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Nom DCI + Marque */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>NOM DCI *</label>
              <input value={form.name} onChange={e => set('name', e.target.value)} placeholder="ex. Amoxicilline" style={inputSt}/>
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>NOM DE MARQUE</label>
              <input value={form.brandName} onChange={e => set('brandName', e.target.value)} placeholder="ex. Clamoxyl" style={inputSt}/>
            </div>
          </div>

          {/* Forme + Dosage + Unité */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>FORME GALÉNIQUE *</label>
              <select value={form.form} onChange={e => { set('form', e.target.value); if (e.target.value !== 'autre') set('formLabel', ''); }} style={inputSt}>
                <option value="">Sélectionner…</option>
                {FORMS.map(f => <option key={f} value={f}>{FORM_LABEL[f]}</option>)}
              </select>
              {form.form === 'autre' && (
                <input
                  value={form.formLabel}
                  onChange={e => set('formLabel', e.target.value)}
                  placeholder="Préciser la forme (ex. spray nasal, poudre…)"
                  autoFocus
                  style={{ ...inputSt, marginTop: 8, borderColor: 'var(--primary-300)', background: 'var(--primary-50)' }}
                />
              )}
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>DOSAGE</label>
              <input value={form.dosage} onChange={e => set('dosage', e.target.value)} placeholder="ex. 500 mg, 10 mg/5 mL" style={inputSt}/>
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>UNITÉ DE STOCK</label>
              <input value={form.unit} onChange={e => set('unit', e.target.value)} placeholder="ex. comprimé, flacon" style={inputSt}/>
            </div>
          </div>

          {/* Catégorie */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>CATÉGORIE *</label>
            <select value={form.category} onChange={e => { set('category', e.target.value); if (e.target.value !== 'autre') set('categoryLabel', ''); }} style={inputSt}>
              <option value="">Sélectionner…</option>
              {CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
            </select>
            {form.category === 'autre' && (
              <input
                value={form.categoryLabel}
                onChange={e => set('categoryLabel', e.target.value)}
                placeholder="Préciser la catégorie (ex. ophtalmologie, dermatologie…)"
                autoFocus
                style={{ ...inputSt, marginTop: 8, borderColor: 'var(--primary-300)', background: 'var(--primary-50)' }}
              />
            )}
          </div>

          {/* Description */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>DESCRIPTION / INDICATIONS</label>
            <textarea value={form.description} onChange={e => set('description', e.target.value)}
              rows={2} placeholder="Indications principales, contre-indications importantes…"
              style={{ ...inputSt, resize: 'vertical' }}/>
          </div>

          {/* Prix + Seuil */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>PRIX DE VENTE PAR DÉFAUT (XOF) *</label>
              <input type="number" min={0} value={form.defaultSalePrice} onChange={e => set('defaultSalePrice', e.target.value)} placeholder="ex. 150" style={inputSt}/>
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>SEUIL D'ALERTE STOCK</label>
              <input type="number" min={0} value={form.alertThreshold} onChange={e => set('alertThreshold', e.target.value)} placeholder="10" style={inputSt}/>
            </div>
          </div>

          {/* Options */}
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', background: 'var(--neutral-50)', borderRadius: 10, border: '1px solid var(--neutral-150)' }}>
              <input type="checkbox" id="rxReq" checked={form.requiresPrescription} onChange={e => set('requiresPrescription', e.target.checked)} style={{ width: 17, height: 17 }}/>
              <label htmlFor="rxReq" style={{ fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Sur ordonnance (Rx)</label>
            </div>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', background: 'var(--neutral-50)', borderRadius: 10, border: '1px solid var(--neutral-150)' }}>
              <input type="checkbox" id="isActiveChk" checked={form.isActive} onChange={e => set('isActive', e.target.checked)} style={{ width: 17, height: 17 }}/>
              <label htmlFor="isActiveChk" style={{ fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Médicament actif</label>
            </div>
          </div>
        </div>

        {error && <div style={{ margin: '0 24px', padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}

        <div style={{ padding: '16px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
          <Button variant="primary" size="md" loading={saving} onClick={handleSave}>
            {isEdit ? 'Enregistrer les modifications' : 'Créer le médicament'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Onglet principal ──────────────────────────────────────────────────────────

export default function TabPharmacie() {
  const [drugs,        setDrugs]        = useState<Drug[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [search,       setSearch]       = useState('');
  const [catFilter,    setCatFilter]    = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [editDrug,     setEditDrug]     = useState<Drug | null>(null);
  const [showModal,    setShowModal]    = useState(false);
  const [toggling,     setToggling]     = useState<string | null>(null);
  const [deleting,     setDeleting]     = useState<string | null>(null);
  const [deleteError,  setDeleteError]  = useState('');

  const load = () => {
    setLoading(true);
    getDrugs({ includeInactive: true })
      .then(r => setDrugs(r.drugs))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    let list = drugs;
    if (!showInactive) list = list.filter(d => d.isActive);
    if (catFilter)     list = list.filter(d => d.category === catFilter);
    if (search) {
      const s = search.toLowerCase();
      list = list.filter(d => d.name.toLowerCase().includes(s) || (d.brandName ?? '').toLowerCase().includes(s) || (d.dosage ?? '').toLowerCase().includes(s));
    }
    return list;
  }, [drugs, showInactive, catFilter, search]);

  const handleSaved = (saved: Drug) => {
    setDrugs(prev => {
      const idx = prev.findIndex(d => d._id === saved._id);
      if (idx >= 0) { const next = [...prev]; next[idx] = saved; return next; }
      return [saved, ...prev];
    });
  };

  const handleToggle = async (drug: Drug) => {
    setToggling(drug._id);
    try {
      if (drug.isActive) {
        await deactivateDrug(drug._id);
        handleSaved({ ...drug, isActive: false });
      } else {
        const r = await updateDrug(drug._id, { isActive: true });
        handleSaved(r.drug);
      }
    } catch { }
    finally { setToggling(null); }
  };

  const handleDelete = async (drug: Drug) => {
    setDeleteError('');
    if (!await confirmDelete(`Supprimer "${drug.name}" ?`, 'Cette action est irréversible. Les lots de stock associés seront également supprimés.')) return;
    setDeleting(drug._id);
    try {
      await permanentDeleteDrug(drug._id);
      setDrugs(prev => prev.filter(d => d._id !== drug._id));
    } catch (e: any) {
      setDeleteError(e?.response?.data?.message ?? 'Erreur lors de la suppression.');
    } finally { setDeleting(null); }
  };

  const activeCount   = drugs.filter(d => d.isActive).length;
  const inactiveCount = drugs.filter(d => !d.isActive).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* Stats */}
      <div style={{ display: 'flex', gap: 12 }}>
        {[
          { label: 'Médicaments actifs',   value: activeCount,   color: 'var(--success-600)', bg: 'var(--success-50)'  },
          { label: 'Médicaments inactifs',  value: inactiveCount, color: 'var(--neutral-500)', bg: 'var(--neutral-100)' },
          { label: 'Total dans le catalogue',value: drugs.length, color: 'var(--primary-600)', bg: 'var(--primary-50)'  },
        ].map(s => (
          <div key={s.label} style={{ flex: 1, padding: '14px 18px', background: s.bg, borderRadius: 12 }}>
            <div style={{ fontSize: 24, fontWeight: 800, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: 'var(--neutral-600)', marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Barre outils */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 200, display: 'flex', alignItems: 'center', gap: 8, background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '8px 12px' }}>
          <Icon name="search" size={14} color="var(--neutral-400)"/>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher par DCI, marque, dosage…"
            style={{ border: 'none', outline: 'none', fontSize: 13, flex: 1, fontFamily: 'inherit' }}/>
        </div>
        <select value={catFilter} onChange={e => setCatFilter(e.target.value)}
          style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white', fontFamily: 'inherit' }}>
          <option value="">Toutes catégories</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
        </select>
        <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, cursor: 'pointer', padding: '9px 12px', background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 10, whiteSpace: 'nowrap' }}>
          <input type="checkbox" checked={showInactive} onChange={e => setShowInactive(e.target.checked)} style={{ width: 15, height: 15 }}/>
          Afficher inactifs
        </label>
        <Button variant="primary" size="md" onClick={() => { setEditDrug(null); setShowModal(true); }} iconLeft="plus">
          Nouveau médicament
        </Button>
      </div>

      {/* Tableau */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 52, borderRadius: 10 }}/>)}
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)', background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)' }}>
          <Icon name="package" size={32} color="var(--neutral-300)"/>
          <div style={{ marginTop: 12, fontSize: 14, fontWeight: 600 }}>Aucun médicament trouvé</div>
        </div>
      ) : (
        <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--neutral-50)', borderBottom: '1.5px solid var(--neutral-100)' }}>
                {['Médicament (DCI)', 'Marque', 'Forme / Dosage', 'Catégorie', 'Rx', 'Seuil alerte', 'P.U. vente', 'Statut', 'Actions'].map(h => (
                  <th key={h} style={{ padding: '11px 14px', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textAlign: 'left', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>{h.toUpperCase()}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((d, i) => (
                <tr key={d._id} style={{ borderBottom: i < filtered.length - 1 ? '1px solid var(--neutral-50)' : 'none', opacity: d.isActive ? 1 : 0.55 }}>
                  <td style={{ padding: '11px 14px' }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700 }}>{d.name}</div>
                    {d.description && <div style={{ fontSize: 11.5, color: 'var(--neutral-400)', marginTop: 2, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.description}</div>}
                  </td>
                  <td style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--neutral-600)' }}>{d.brandName || <span style={{ color: 'var(--neutral-300)' }}>—</span>}</td>
                  <td style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--neutral-700)' }}>
                    <span style={{ textTransform: 'capitalize' }}>{d.form === 'autre' && d.formLabel ? d.formLabel : d.form}</span>
                    {d.dosage && <span style={{ color: 'var(--neutral-400)' }}> · {d.dosage}</span>}
                  </td>
                  <td style={{ padding: '11px 14px' }}>
                    <Badge tone={CATEGORY_TONE[d.category] ?? 'neutral'} size="xs">
                      {d.category === 'autre' && d.categoryLabel ? d.categoryLabel : (CATEGORY_LABEL[d.category] ?? d.category)}
                    </Badge>
                  </td>
                  <td style={{ padding: '11px 14px' }}>
                    {d.requiresPrescription
                      ? <Badge tone="warning" size="xs">Rx</Badge>
                      : <Badge tone="neutral" size="xs">OTC</Badge>
                    }
                  </td>
                  <td style={{ padding: '11px 14px', fontSize: 13, color: 'var(--neutral-700)', fontWeight: 600 }}>{d.alertThreshold} {d.unit}</td>
                  <td style={{ padding: '11px 14px', fontSize: 13.5, fontWeight: 800, color: 'var(--neutral-800)' }}>{fmtPrice(d.defaultSalePrice)}</td>
                  <td style={{ padding: '11px 14px' }}>
                    {d.isActive ? <Badge tone="success" size="xs">Actif</Badge> : <Badge tone="neutral" size="xs">Inactif</Badge>}
                  </td>
                  <td style={{ padding: '11px 14px' }}>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button onClick={() => { setEditDrug(d); setShowModal(true); }} title="Modifier"
                        style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Icon name="edit" size={13} color="var(--neutral-500)"/>
                      </button>
                      <button onClick={() => handleToggle(d)} disabled={toggling === d._id} title={d.isActive ? 'Désactiver' : 'Réactiver'}
                        style={{ width: 30, height: 30, borderRadius: 8, border: `1px solid ${d.isActive ? 'var(--warning-200)' : 'var(--success-200)'}`, background: d.isActive ? 'var(--warning-50)' : 'var(--success-50)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: toggling === d._id ? 0.5 : 1 }}>
                        <Icon name={d.isActive ? 'eye-off' : 'eye'} size={13} color={d.isActive ? 'var(--warning-600)' : 'var(--success-600)'}/>
                      </button>
                      <button onClick={() => handleDelete(d)} disabled={deleting === d._id} title="Supprimer définitivement"
                        style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid var(--danger-200)', background: 'var(--danger-50)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: deleting === d._id ? 0.5 : 1 }}>
                        <Icon name="trash" size={13} color="var(--danger-600)"/>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {deleteError && (
        <div style={{ padding: '12px 16px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 10, border: '1px solid var(--danger-200)', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{deleteError}</span>
          <button onClick={() => setDeleteError('')} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: 'var(--danger-500)', lineHeight: 1 }}>×</button>
        </div>
      )}

      {showModal && <DrugModal drug={editDrug} onClose={() => setShowModal(false)} onSaved={handleSaved}/>}
    </div>
  );
}
