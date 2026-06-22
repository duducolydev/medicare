import React, { useState, useEffect, useMemo } from 'react';
import Button   from '../../../components/ui/Button';
import Badge    from '../../../components/ui/Badge';
import Icon     from '../../../components/ui/Icon';
import {
  getLabTests, createLabTest, updateLabTest, deleteLabTestEntry, permanentDeleteLabTest,
  type LabTest, type LabCategory,
} from '../../../services/laboratory';
import { confirmDelete } from '../../../lib/confirm';

// ── Constantes ────────────────────────────────────────────────────────────────

const CATEGORY_LABEL: Record<LabCategory, string> = {
  hematologie:   'Hématologie',
  biochimie:     'Biochimie',
  microbiologie: 'Microbiologie',
  immunologie:   'Immunologie',
  hormonologie:  'Hormonologie',
  coagulation:   'Coagulation',
  urologie:      'Urologie',
  parasitologie: 'Parasitologie',
  autre:         'Autre',
};

const CATEGORY_TONE: Record<LabCategory, 'danger' | 'primary' | 'warning' | 'teal' | 'info' | 'success' | 'neutral'> = {
  hematologie:   'danger',
  biochimie:     'primary',
  microbiologie: 'warning',
  immunologie:   'teal',
  hormonologie:  'info',
  coagulation:   'info',
  urologie:      'success',
  parasitologie: 'neutral',
  autre:         'neutral',
};

const CATEGORIES = Object.keys(CATEGORY_LABEL) as LabCategory[];

const inputSt: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)',
  fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box',
  fontFamily: 'inherit', color: 'var(--neutral-900)', background: 'white',
};

function fmtPrice(n: number) {
  return new Intl.NumberFormat('fr-FR').format(n) + ' XOF';
}

// ── Modal créer / modifier une analyse ───────────────────────────────────────

const EMPTY_FORM = {
  name: '', code: '', category: '' as LabCategory | '', categoryLabel: '',
  description: '', unit: '', normalRangeText: '',
  normalRangeMin: '', normalRangeMax: '',
  price: '', turnaroundHours: '24', isActive: true,
};

function LabTestModal({
  test, onClose, onSaved,
}: { test: LabTest | null; onClose: () => void; onSaved: (t: LabTest) => void }) {
  const isEdit = !!test;
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  useEffect(() => {
    if (test) {
      setForm({
        name:             test.name,
        code:             test.code,
        category:         test.category,
        categoryLabel:    test.categoryLabel ?? '',
        description:      test.description ?? '',
        unit:             test.unit ?? '',
        normalRangeText:  test.normalRange?.text  ?? '',
        normalRangeMin:   test.normalRange?.min  != null ? String(test.normalRange.min)  : '',
        normalRangeMax:   test.normalRange?.max  != null ? String(test.normalRange.max)  : '',
        price:            String(test.price),
        turnaroundHours:  String(test.turnaroundHours),
        isActive:         test.isActive,
      });
    } else {
      setForm({ ...EMPTY_FORM });
    }
  }, [test]);

  const set = (k: keyof typeof form, v: string | boolean) =>
    setForm(p => ({ ...p, [k]: v }));

  const handleSave = async () => {
    if (!form.name.trim())     { setError('Le nom est requis.'); return; }
    if (!form.code.trim())     { setError('Le code est requis.'); return; }
    if (!form.category)        { setError('La catégorie est requise.'); return; }
    if (!form.price)           { setError('Le tarif est requis.'); return; }

    const payload: Partial<LabTest> = {
      name:            form.name.trim(),
      code:            form.code.trim().toUpperCase(),
      category:        form.category as LabCategory,
      categoryLabel:   form.category === 'autre' ? (form.categoryLabel.trim() || undefined) : undefined,
      description:     form.description.trim() || undefined,
      unit:            form.unit.trim()        || undefined,
      price:           parseFloat(form.price),
      turnaroundHours: parseInt(form.turnaroundHours) || 24,
      isActive:        form.isActive,
      normalRange: (form.normalRangeText || form.normalRangeMin || form.normalRangeMax) ? {
        text: form.normalRangeText.trim() || undefined,
        min:  form.normalRangeMin ? parseFloat(form.normalRangeMin) : undefined,
        max:  form.normalRangeMax ? parseFloat(form.normalRangeMax) : undefined,
      } : undefined,
    };

    setSaving(true); setError('');
    try {
      let saved: LabTest;
      if (isEdit && test) {
        const r = await updateLabTest(test._id, payload);
        saved = r.test;
      } else {
        const r = await createLabTest(payload);
        saved = r.test;
      }
      onSaved(saved);
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth: 600, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,0.18)' }}>

        {/* Header */}
        <div style={{ padding: '22px 24px 16px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 3 }}>
              {isEdit ? 'MODIFIER' : 'NOUVELLE ANALYSE'}
            </div>
            <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.01em' }}>
              {isEdit ? form.name || '—' : 'Ajouter une analyse'}
            </div>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 9, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>

          {/* Nom + Code */}
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>NOM DE L'ANALYSE *</label>
              <input value={form.name} onChange={e => set('name', e.target.value)}
                placeholder="ex. Numération Formule Sanguine" style={inputSt}/>
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>CODE *</label>
              <input value={form.code} onChange={e => set('code', e.target.value.toUpperCase())}
                placeholder="ex. NFS" style={{ ...inputSt, fontFamily: 'var(--font-mono)', textTransform: 'uppercase', letterSpacing: '0.04em' }}/>
            </div>
          </div>

          {/* Catégorie + Unité */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>CATÉGORIE *</label>
              <select value={form.category} onChange={e => { set('category', e.target.value); set('categoryLabel', ''); }} style={inputSt}>
                <option value="">Sélectionner…</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
              </select>
              {form.category === 'autre' && (
                <input
                  value={form.categoryLabel}
                  onChange={e => set('categoryLabel', e.target.value)}
                  placeholder="Préciser la catégorie (ex. ophtalmologie, toxicologie…)"
                  autoFocus
                  style={{ ...inputSt, marginTop: 8, borderColor: 'var(--primary-300)', background: 'var(--primary-50)' }}
                />
              )}
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>UNITÉ DE MESURE</label>
              <input value={form.unit} onChange={e => set('unit', e.target.value)}
                placeholder="ex. g/dL, mmol/L, U/L…" style={inputSt}/>
            </div>
          </div>

          {/* Description */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>DESCRIPTION</label>
            <textarea value={form.description} onChange={e => set('description', e.target.value)}
              rows={2} placeholder="Description optionnelle de l'analyse…"
              style={{ ...inputSt, resize: 'vertical' }}/>
          </div>

          {/* Valeurs de référence */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>VALEURS DE RÉFÉRENCE</label>
            <input value={form.normalRangeText} onChange={e => set('normalRangeText', e.target.value)}
              placeholder="ex. 4.0 - 10.0 G/L, ou Négatif, ou voir tableau…" style={inputSt}/>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 8 }}>
              <input type="number" value={form.normalRangeMin} onChange={e => set('normalRangeMin', e.target.value)}
                placeholder="Min numérique (optionnel)" style={{ ...inputSt, fontSize: 12 }}/>
              <input type="number" value={form.normalRangeMax} onChange={e => set('normalRangeMax', e.target.value)}
                placeholder="Max numérique (optionnel)" style={{ ...inputSt, fontSize: 12 }}/>
            </div>
          </div>

          {/* Tarif + Délai */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>TARIF (XOF) *</label>
              <input type="number" min={0} value={form.price} onChange={e => set('price', e.target.value)}
                placeholder="ex. 5000" style={inputSt}/>
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>DÉLAI DE RENDU (heures)</label>
              <input type="number" min={1} value={form.turnaroundHours} onChange={e => set('turnaroundHours', e.target.value)}
                placeholder="ex. 24" style={inputSt}/>
            </div>
          </div>

          {/* Statut actif */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: 'var(--neutral-50)', borderRadius: 10, border: '1px solid var(--neutral-150)' }}>
            <input type="checkbox" id="isActive" checked={form.isActive} onChange={e => set('isActive', e.target.checked)} style={{ width: 17, height: 17 }}/>
            <div>
              <label htmlFor="isActive" style={{ fontSize: 13.5, fontWeight: 600, cursor: 'pointer', display: 'block' }}>Analyse active</label>
              <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>Si désactivée, l'analyse n'apparaît plus dans le sélecteur lors de la création de demandes.</div>
            </div>
          </div>
        </div>

        {error && (
          <div style={{ margin: '0 24px', padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>
            {error}
          </div>
        )}

        {/* Footer */}
        <div style={{ padding: '16px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
          <Button variant="primary" size="md" loading={saving} onClick={handleSave}>
            {isEdit ? 'Enregistrer les modifications' : 'Créer l\'analyse'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Onglet principal ──────────────────────────────────────────────────────────

export default function TabLaboratoire() {
  const [tests,          setTests]          = useState<LabTest[]>([]);
  const [loading,        setLoading]        = useState(true);
  const [search,         setSearch]         = useState('');
  const [catFilter,      setCatFilter]      = useState('');
  const [showInactive,   setShowInactive]   = useState(false);
  const [editTest,       setEditTest]       = useState<LabTest | null>(null);
  const [showModal,      setShowModal]      = useState(false);
  const [toggling,       setToggling]       = useState<string | null>(null);
  const [deleting,       setDeleting]       = useState<string | null>(null);
  const [deleteError,    setDeleteError]    = useState('');

  const load = () => {
    setLoading(true);
    getLabTests({ includeInactive: true })
      .then(r => setTests(r.tests))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    let list = tests;
    if (!showInactive) list = list.filter(t => t.isActive);
    if (catFilter)     list = list.filter(t => t.category === catFilter);
    if (search) {
      const s = search.toLowerCase();
      list = list.filter(t => t.name.toLowerCase().includes(s) || t.code.toLowerCase().includes(s) || (t.description ?? '').toLowerCase().includes(s));
    }
    return list;
  }, [tests, showInactive, catFilter, search]);

  const handleSaved = (saved: LabTest) => {
    setTests(prev => {
      const idx = prev.findIndex(t => t._id === saved._id);
      if (idx >= 0) { const next = [...prev]; next[idx] = saved; return next; }
      return [saved, ...prev];
    });
  };

  const handleDelete = async (test: LabTest) => {
    if (!await confirmDelete(`Supprimer "${test.name}" ?`, 'Cette action est irréversible. L\'analyse sera refusée si elle est déjà utilisée dans des demandes.')) return;
    setDeleting(test._id); setDeleteError('');
    try {
      await permanentDeleteLabTest(test._id);
      setTests(prev => prev.filter(t => t._id !== test._id));
    } catch (e: any) {
      setDeleteError(e?.response?.data?.message ?? 'Erreur lors de la suppression.');
    } finally {
      setDeleting(null);
    }
  };

  const handleToggleActive = async (test: LabTest) => {
    setToggling(test._id);
    try {
      const updated = await updateLabTest(test._id, { isActive: !test.isActive });
      handleSaved(updated.test);
    } catch { }
    finally { setToggling(null); }
  };

  const activeCount   = tests.filter(t => t.isActive).length;
  const inactiveCount = tests.filter(t => !t.isActive).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* Résumé stats */}
      <div style={{ display: 'flex', gap: 12 }}>
        {[
          { label: 'Analyses actives',     value: activeCount,   color: 'var(--success-600)', bg: 'var(--success-50)' },
          { label: 'Analyses inactives',   value: inactiveCount, color: 'var(--neutral-500)', bg: 'var(--neutral-100)' },
          { label: 'Total dans le catalogue', value: tests.length,  color: 'var(--primary-600)', bg: 'var(--primary-50)' },
        ].map(s => (
          <div key={s.label} style={{ flex: 1, padding: '14px 18px', background: s.bg, borderRadius: 12 }}>
            <div style={{ fontSize: 24, fontWeight: 800, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: 'var(--neutral-600)', marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Barre d'outils */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 200, display: 'flex', alignItems: 'center', gap: 8, background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '8px 12px' }}>
          <Icon name="search" size={14} color="var(--neutral-400)"/>
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Rechercher par nom, code, description…"
            style={{ border: 'none', outline: 'none', fontSize: 13, flex: 1, fontFamily: 'inherit' }}/>
        </div>

        <select value={catFilter} onChange={e => setCatFilter(e.target.value)}
          style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white', fontFamily: 'inherit' }}>
          <option value="">Toutes catégories</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
        </select>

        <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, cursor: 'pointer', padding: '9px 12px', background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 10, whiteSpace: 'nowrap' }}>
          <input type="checkbox" checked={showInactive} onChange={e => setShowInactive(e.target.checked)} style={{ width: 15, height: 15 }}/>
          Afficher inactives
        </label>

        <Button variant="primary" size="md" onClick={() => { setEditTest(null); setShowModal(true); }} iconLeft="plus">
          Nouvelle analyse
        </Button>
      </div>

      {deleteError && (
        <div style={{ padding: '10px 16px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 10, fontSize: 13, border: '1px solid var(--danger-200)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <Icon name="alert-circle" size={14} color="var(--danger-600)"/>
          <span style={{ flex: 1 }}>{deleteError}</span>
          <button onClick={() => setDeleteError('')} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
            <Icon name="x" size={13} color="var(--danger-500)"/>
          </button>
        </div>
      )}

      {/* Tableau */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton" style={{ height: 52, borderRadius: 10 }}/>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)', background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)' }}>
          <Icon name="flask" size={32} color="var(--neutral-300)"/>
          <div style={{ marginTop: 12, fontSize: 14, fontWeight: 600 }}>Aucune analyse trouvée</div>
          <div style={{ marginTop: 4, fontSize: 13 }}>Modifiez les filtres ou créez une nouvelle analyse.</div>
        </div>
      ) : (
        <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--neutral-50)', borderBottom: '1.5px solid var(--neutral-100)' }}>
                {['Code', 'Analyse', 'Catégorie', 'Unité', 'Valeurs de référence', 'Délai', 'Tarif', 'Statut', 'Actions'].map(h => (
                  <th key={h} style={{ padding: '11px 14px', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textAlign: 'left', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>
                    {h.toUpperCase()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((t, i) => (
                <tr key={t._id} style={{
                  borderBottom: i < filtered.length - 1 ? '1px solid var(--neutral-50)' : 'none',
                  opacity: t.isActive ? 1 : 0.55,
                  transition: 'opacity 0.2s',
                }}>
                  <td style={{ padding: '11px 14px' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 800, background: 'var(--neutral-100)', padding: '3px 8px', borderRadius: 6, letterSpacing: '0.04em' }}>
                      {t.code}
                    </span>
                  </td>
                  <td style={{ padding: '11px 14px' }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>{t.name}</div>
                    {t.description && (
                      <div style={{ fontSize: 11.5, color: 'var(--neutral-400)', marginTop: 2, maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {t.description}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '11px 14px' }}>
                    <Badge tone={CATEGORY_TONE[t.category] ?? 'neutral'} size="xs">
                      {t.category === 'autre' && t.categoryLabel ? t.categoryLabel : (CATEGORY_LABEL[t.category] ?? t.category)}
                    </Badge>
                  </td>
                  <td style={{ padding: '11px 14px', fontSize: 12, color: 'var(--neutral-500)', fontFamily: 'var(--font-mono)' }}>
                    {t.unit || <span style={{ color: 'var(--neutral-300)' }}>—</span>}
                  </td>
                  <td style={{ padding: '11px 14px', fontSize: 12, color: 'var(--neutral-600)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {t.normalRange?.text || <span style={{ color: 'var(--neutral-300)' }}>—</span>}
                  </td>
                  <td style={{ padding: '11px 14px', fontSize: 12, color: 'var(--neutral-600)', whiteSpace: 'nowrap' }}>
                    {t.turnaroundHours}h
                  </td>
                  <td style={{ padding: '11px 14px', fontSize: 13.5, fontWeight: 700, whiteSpace: 'nowrap', color: 'var(--neutral-800)' }}>
                    {fmtPrice(t.price)}
                  </td>
                  <td style={{ padding: '11px 14px' }}>
                    {t.isActive
                      ? <Badge tone="success" size="xs">Active</Badge>
                      : <Badge tone="neutral" size="xs">Inactive</Badge>
                    }
                  </td>
                  <td style={{ padding: '11px 14px' }}>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        onClick={() => { setEditTest(t); setShowModal(true); }}
                        title="Modifier"
                        style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Icon name="edit" size={13} color="var(--neutral-500)"/>
                      </button>
                      <button
                        onClick={() => handleToggleActive(t)}
                        disabled={toggling === t._id}
                        title={t.isActive ? 'Désactiver' : 'Réactiver'}
                        style={{ width: 30, height: 30, borderRadius: 8, border: `1px solid ${t.isActive ? 'var(--warning-200)' : 'var(--success-200)'}`, background: t.isActive ? 'var(--warning-50)' : 'var(--success-50)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: toggling === t._id ? 0.5 : 1 }}>
                        <Icon name={t.isActive ? 'eye-off' : 'eye'} size={13} color={t.isActive ? 'var(--warning-600)' : 'var(--success-600)'}/>
                      </button>
                      <button
                        onClick={() => handleDelete(t)}
                        disabled={deleting === t._id}
                        title="Supprimer définitivement"
                        style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid var(--danger-200)', background: 'var(--danger-50)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: deleting === t._id ? 0.5 : 1 }}>
                        <Icon name="trash-2" size={13} color="var(--danger-600)"/>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <LabTestModal
          test={editTest}
          onClose={() => setShowModal(false)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
