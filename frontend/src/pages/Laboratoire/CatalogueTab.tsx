import { useState, useMemo } from 'react';
import { Badge, Button } from '../../components/ui';
import Icon from '../../components/ui/Icon';
import { useAuth } from '../../context/AuthContext';
import { useCurrencySymbol } from '../../context/SettingsContext';
import {
  createLabTest, updateLabTest, type LabTest, type LabCategory,
} from '../../services/laboratory';
import { CATEGORY_LABEL, CATEGORY_COLOR } from './shared';

export default function CatalogueTab({ labTests, onRefresh }: { labTests: LabTest[]; onRefresh: () => void }) {
  const { user } = useAuth();
  const cur      = useCurrencySymbol();
  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
  const isAdmin  = user?.role === 'admin';
  const [search,  setSearch]  = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editTest,  setEditTest]  = useState<LabTest | null>(null);
  const [saving,    setSaving]    = useState(false);
  const [form,      setForm]      = useState<Partial<LabTest>>({});

  const filtered = useMemo(() => {
    let list = labTests;
    if (catFilter) list = list.filter(t => t.category === catFilter);
    if (search) {
      const s = search.toLowerCase();
      list = list.filter(t => t.name.toLowerCase().includes(s) || t.code.toLowerCase().includes(s));
    }
    return list;
  }, [labTests, catFilter, search]);

  const openCreate = () => { setForm({ isActive: true, turnaroundHours: 24, price: 0 }); setEditTest(null); setShowModal(true); };
  const openEdit   = (t: LabTest) => { setForm({ ...t }); setEditTest(t); setShowModal(true); };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (editTest) { await updateLabTest(editTest._id, form); }
      else          { await createLabTest(form); }
      onRefresh();
      setShowModal(false);
    } catch { }
    finally { setSaving(false); }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '20px 28px', flex: 1, overflow: 'auto' }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <input
          value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Rechercher analyse…"
          style={{ flex: 1, padding: '9px 14px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none' }}
        />
        <select value={catFilter} onChange={e => setCatFilter(e.target.value)}
          style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white' }}>
          <option value="">Toutes catégories</option>
          {(Object.entries(CATEGORY_LABEL) as [LabCategory, string][]).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        {isAdmin && (
          <Button variant="primary" size="sm" onClick={openCreate} icon="plus">Ajouter</Button>
        )}
      </div>

      {/* Table */}
      <div style={{ border: '1px solid var(--neutral-100)', borderRadius: 12, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-100)' }}>
              {['Code', 'Analyse', 'Catégorie', 'Unité', 'Valeurs réf.', 'Délai', 'Tarif', ''].map(h => (
                <th key={h} style={{ padding: '10px 14px', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textAlign: 'left', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((t, i) => (
              <tr key={t._id} style={{ borderBottom: i < filtered.length - 1 ? '1px solid var(--neutral-50)' : 'none' }}>
                <td style={{ padding: '10px 14px' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, background: 'var(--neutral-100)', padding: '2px 7px', borderRadius: 5 }}>{t.code}</span>
                </td>
                <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 600 }}>{t.name}</td>
                <td style={{ padding: '10px 14px' }}>
                  <Badge tone={CATEGORY_COLOR[t.category] as never} size="xs">{CATEGORY_LABEL[t.category]}</Badge>
                </td>
                <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--neutral-500)', fontFamily: 'var(--font-mono)' }}>{t.unit || '—'}</td>
                <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--neutral-600)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {t.normalRange?.text || '—'}
                </td>
                <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--neutral-600)', whiteSpace: 'nowrap' }}>{t.turnaroundHours}h</td>
                <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>{fmtPrice(t.price)}</td>
                <td style={{ padding: '10px 14px' }}>
                  {isAdmin && (
                    <button onClick={() => openEdit(t)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-400)', padding: 4 }}>
                      <Icon name="edit" size={14}/>
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal create/edit test */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
          <div style={{ background: 'white', borderRadius: 16, width: '100%', maxWidth: 520, boxShadow: '0 24px 80px rgba(0,0,0,0.15)', overflow: 'hidden' }}>
            <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between' }}>
              <div style={{ fontSize: 16, fontWeight: 800 }}>{editTest ? 'Modifier l\'analyse' : 'Nouvelle analyse'}</div>
              <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><Icon name="x" size={16}/></button>
            </div>
            <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              {(['name', 'code', 'unit'] as const).map(field => (
                <div key={field}>
                  <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 5, display: 'block' }}>{field.toUpperCase()}</label>
                  <input value={(form as any)[field] ?? ''} onChange={e => setForm(p => ({ ...p, [field]: e.target.value }))}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}/>
                </div>
              ))}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>CATÉGORIE</label>
                  <select value={form.category ?? ''} onChange={e => setForm(p => ({ ...p, category: e.target.value as LabCategory }))}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white' }}>
                    <option value="">…</option>
                    {(Object.entries(CATEGORY_LABEL) as [LabCategory, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>TARIF (XOF)</label>
                  <input type="number" value={form.price ?? 0} onChange={e => setForm(p => ({ ...p, price: +e.target.value }))}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}/>
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>DÉLAI (h)</label>
                  <input type="number" value={form.turnaroundHours ?? 24} onChange={e => setForm(p => ({ ...p, turnaroundHours: +e.target.value }))}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}/>
                </div>
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>VALEURS DE RÉFÉRENCE</label>
                <input value={form.normalRange?.text ?? ''} onChange={e => setForm(p => ({ ...p, normalRange: { ...p.normalRange, text: e.target.value } }))}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}/>
              </div>
            </div>
            <div style={{ padding: '14px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button variant="secondary" size="md" onClick={() => setShowModal(false)}>Annuler</Button>
              <Button variant="primary" size="md" loading={saving} onClick={handleSave}>Enregistrer</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
