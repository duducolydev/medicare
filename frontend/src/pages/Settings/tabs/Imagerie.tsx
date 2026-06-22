import React, { useState, useEffect, useMemo } from 'react';
import Button from '../../../components/ui/Button';
import Badge  from '../../../components/ui/Badge';
import Icon   from '../../../components/ui/Icon';
import {
  getExamTypes, createExamType, updateExamType, deleteExamType,
  type ImagingExamType, type ImagingCategory,
} from '../../../services/imaging';

// ── Constantes ────────────────────────────────────────────────────────────────

const CATEGORY_LABEL: Record<ImagingCategory, string> = {
  radiologie:    'Radiologie',
  scanner:       'Scanner (TDM)',
  irm:           'IRM',
  echographie:   'Échographie',
  mammographie:  'Mammographie',
  scintigraphie: 'Scintigraphie',
  autre:         'Autre',
};

const CATEGORY_TONE: Record<ImagingCategory, 'primary' | 'teal' | 'info' | 'success' | 'warning' | 'neutral'> = {
  radiologie:    'primary',
  scanner:       'teal',
  irm:           'info',
  echographie:   'success',
  mammographie:  'warning',
  scintigraphie: 'neutral',
  autre:         'neutral',
};

const CATEGORIES = Object.keys(CATEGORY_LABEL) as ImagingCategory[];

const inputSt: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)',
  fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box',
  fontFamily: 'inherit', color: 'var(--neutral-900)', background: 'white',
};

function fmtPrice(n: number) {
  return new Intl.NumberFormat('fr-FR').format(n) + ' XOF';
}

// ── Modale créer / modifier un examen ─────────────────────────────────────────

const EMPTY_FORM = {
  name: '', code: '', category: '' as ImagingCategory | '',
  bodyPart: '', description: '', preparation: '',
  price: '', turnaroundHours: '24', isActive: true,
};

function ExamTypeModal({
  examType, onClose, onSaved,
}: { examType: ImagingExamType | null; onClose: () => void; onSaved: (t: ImagingExamType) => void }) {
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  useEffect(() => {
    if (examType) {
      setForm({
        name:            examType.name,
        code:            examType.code,
        category:        examType.category,
        bodyPart:        examType.bodyPart ?? '',
        description:     examType.description ?? '',
        preparation:     examType.preparation ?? '',
        price:           String(examType.price),
        turnaroundHours: String(examType.turnaroundHours),
        isActive:        examType.isActive,
      });
    } else {
      setForm({ ...EMPTY_FORM });
    }
  }, [examType]);

  const set = (k: keyof typeof EMPTY_FORM, v: unknown) =>
    setForm(f => ({ ...f, [k]: v }));

  const handleSave = async () => {
    if (!form.name.trim() || !form.code.trim() || !form.category) {
      setError('Nom, code et catégorie sont requis.'); return;
    }
    if (isNaN(Number(form.price)) || Number(form.price) < 0) {
      setError('Prix invalide.'); return;
    }
    setSaving(true); setError('');
    try {
      const body = {
        name:            form.name.trim(),
        code:            form.code.trim().toUpperCase(),
        category:        form.category as ImagingCategory,
        bodyPart:        form.bodyPart.trim() || undefined,
        description:     form.description.trim() || undefined,
        preparation:     form.preparation.trim() || undefined,
        price:           Number(form.price),
        turnaroundHours: Number(form.turnaroundHours) || 24,
        isActive:        form.isActive,
      };
      const saved = examType
        ? await updateExamType(examType._id, body)
        : await createExamType(body);
      onSaved(saved);
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setSaving(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth: 540, maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 50px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            {examType ? 'Modifier l\'examen' : 'Nouvel examen d\'imagerie'}
          </h3>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Nom *</label>
              <input value={form.name} onChange={e => set('name', e.target.value)} style={inputSt} placeholder="Radiographie thoracique"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Code *</label>
              <input value={form.code} onChange={e => set('code', e.target.value.toUpperCase())} style={inputSt} placeholder="RX-THORAX"/>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Catégorie *</label>
              <select value={form.category} onChange={e => set('category', e.target.value)} style={{ ...inputSt, background: 'white' }}>
                <option value="">-- Choisir --</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Zone anatomique</label>
              <input value={form.bodyPart} onChange={e => set('bodyPart', e.target.value)} style={inputSt} placeholder="Thorax, Abdomen, Crâne…"/>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Prix (XOF) *</label>
              <input type="number" value={form.price} onChange={e => set('price', e.target.value)} style={inputSt} min={0} placeholder="25000"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Délai rendu (heures)</label>
              <input type="number" value={form.turnaroundHours} onChange={e => set('turnaroundHours', e.target.value)} style={inputSt} min={1} placeholder="24"/>
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Préparation requise</label>
            <input value={form.preparation} onChange={e => set('preparation', e.target.value)} style={inputSt} placeholder="À jeun 4h, allergie au contraste à signaler…"/>
          </div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Description</label>
            <textarea value={form.description} onChange={e => set('description', e.target.value)} rows={2}
              style={{ ...inputSt, resize: 'vertical' }} placeholder="Optionnel — description complémentaire"/>
          </div>

          {examType && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input type="checkbox" checked={form.isActive} onChange={e => set('isActive', e.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--primary-600)' }}/>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>Examen actif</span>
            </label>
          )}

          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>

        <div style={{ padding: '14px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={saving} disabled={!form.name || !form.code || !form.category || !form.price} onClick={handleSave}>
            {examType ? 'Enregistrer' : 'Créer'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Onglet principal ──────────────────────────────────────────────────────────

export default function TabImagerie() {
  const [examTypes,   setExamTypes]   = useState<ImagingExamType[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [modalItem,   setModalItem]   = useState<ImagingExamType | null | undefined>(undefined);
  const [filterCat,   setFilterCat]   = useState<ImagingCategory | ''>('');
  const [showInactive,setShowInactive]= useState(false);
  const [search,      setSearch]      = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const data = await getExamTypes({ includeInactive: true });
      setExamTypes(data);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    let list = examTypes;
    if (!showInactive) list = list.filter(t => t.isActive);
    if (filterCat) list = list.filter(t => t.category === filterCat);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(t =>
        t.name.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        (t.bodyPart ?? '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [examTypes, filterCat, showInactive, search]);

  const handleSaved = (saved: ImagingExamType) => {
    setExamTypes(prev => {
      const exists = prev.find(t => t._id === saved._id);
      return exists ? prev.map(t => t._id === saved._id ? saved : t) : [saved, ...prev];
    });
    setModalItem(undefined);
  };

  const handleDelete = async (et: ImagingExamType) => {
    if (!window.confirm(`Désactiver « ${et.name} » ?`)) return;
    await deleteExamType(et._id);
    setExamTypes(prev => prev.map(t => t._id === et._id ? { ...t, isActive: false } : t));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Barre d'outils */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <Icon name="search" size={14} color="var(--neutral-400)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}/>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un examen…"
            style={{ ...inputSt, paddingLeft: 32 }}/>
        </div>
        <select value={filterCat} onChange={e => setFilterCat(e.target.value as ImagingCategory | '')}
          style={{ ...inputSt, width: 'auto', minWidth: 160 }}>
          <option value="">Toutes catégories</option>
          {CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
        </select>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--neutral-600)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
          <input type="checkbox" checked={showInactive} onChange={e => setShowInactive(e.target.checked)} style={{ accentColor: 'var(--primary-600)' }}/>
          Inclure inactifs
        </label>
        <Button variant="primary" icon="plus" size="sm" onClick={() => setModalItem(null)}>
          Ajouter
        </Button>
      </div>

      {/* Stats rapides */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {[
          { label: 'Total',   value: examTypes.length,                           color: 'var(--primary-600)' },
          { label: 'Actifs',  value: examTypes.filter(t => t.isActive).length,   color: 'var(--success-600)' },
          { label: 'Inactifs',value: examTypes.filter(t => !t.isActive).length,  color: 'var(--neutral-400)' },
        ].map(s => (
          <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', background: 'white', borderRadius: 10, border: '1px solid var(--neutral-200)' }}>
            <span style={{ fontSize: 18, fontWeight: 800, color: s.color }}>{s.value}</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-500)', fontWeight: 500 }}>{s.label}</span>
          </div>
        ))}
      </div>

      {/* Tableau */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--neutral-400)' }}>Chargement…</div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--neutral-400)', fontSize: 13 }}>Aucun examen trouvé.</div>
      ) : (
        <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-200)', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-200)' }}>
                {['Examen', 'Catégorie', 'Zone', 'Prix', 'Délai', 'Préparation', 'Statut', ''].map(h => (
                  <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--neutral-500)', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((et, i) => (
                <tr key={et._id} style={{ borderBottom: i < filtered.length - 1 ? '1px solid var(--neutral-100)' : 'none', background: et.isActive ? 'white' : 'var(--neutral-50)', opacity: et.isActive ? 1 : 0.6 }}>
                  <td style={{ padding: '12px 14px' }}>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{et.name}</div>
                    <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--neutral-400)', marginTop: 1 }}>{et.code}</div>
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <Badge tone={CATEGORY_TONE[et.category]} size="sm">{CATEGORY_LABEL[et.category]}</Badge>
                  </td>
                  <td style={{ padding: '12px 14px', fontSize: 13, color: 'var(--neutral-600)' }}>{et.bodyPart ?? '—'}</td>
                  <td style={{ padding: '12px 14px', fontSize: 13, fontWeight: 700, color: 'var(--primary-700)', whiteSpace: 'nowrap' }}>{fmtPrice(et.price)}</td>
                  <td style={{ padding: '12px 14px', fontSize: 12, color: 'var(--neutral-500)' }}>{et.turnaroundHours}h</td>
                  <td style={{ padding: '12px 14px', maxWidth: 200 }}>
                    {et.preparation
                      ? <span style={{ fontSize: 11.5, color: 'var(--warning-700)', background: 'var(--warning-50)', padding: '2px 7px', borderRadius: 5 }}>⚠ Oui</span>
                      : <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>—</span>
                    }
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <Badge tone={et.isActive ? 'success' : 'neutral'} size="sm">{et.isActive ? 'Actif' : 'Inactif'}</Badge>
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button onClick={() => setModalItem(et)} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px', borderRadius: 6, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)' }}>
                        <Icon name="edit" size={11}/> Modifier
                      </button>
                      {et.isActive && (
                        <button onClick={() => handleDelete(et)} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 8px', borderRadius: 6, border: '1px solid var(--danger-200)', background: 'var(--danger-50)', cursor: 'pointer', fontSize: 12, color: 'var(--danger-600)' }}>
                          <Icon name="slash" size={11}/>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalItem !== undefined && (
        <ExamTypeModal
          examType={modalItem}
          onClose={() => setModalItem(undefined)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
