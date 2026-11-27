import React, { useState, useEffect, useRef } from 'react';
import { useSettings } from '../../../context/SettingsContext';
import { api } from '../../../services/api';
import { Input, Select } from '../../../components/ui/Input';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Icon from '../../../components/ui/Icon';

const STRUCTURE_TYPES = [
  { value: 'cabinet',      label: 'Cabinet médical'     },
  { value: 'clinique',     label: 'Clinique'            },
  { value: 'hopital',      label: 'Hôpital'             },
  { value: 'centre-sante', label: 'Centre de santé'     },
  { value: 'dispensaire',  label: 'Dispensaire'         },
  { value: 'polyclinique', label: 'Polyclinique'        },
  { value: 'laboratoire',  label: 'Laboratoire médical' },
  { value: 'pharmacie',    label: 'Pharmacie'           },
];

type Toast = { type: 'success' | 'error'; msg: string } | null;

export default function TabGeneral() {
  const { settings, refresh } = useSettings();
  const [form, setForm] = useState({ ...settings });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<Toast>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setForm({ ...settings }); }, [settings]);

  const set = (key: string, value: unknown) => setForm(f => ({ ...f, [key]: value }) as typeof f);
  const setAddr = (key: string, value: string) => setForm(f => ({ ...f, address: { ...f.address, [key]: value } }) as typeof f);

  const handleLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500_000) { setToast({ type: 'error', msg: 'Logo trop grand (max 500 Ko)' }); return; }
    const reader = new FileReader();
    reader.onload = () => set('logo', reader.result as string);
    reader.readAsDataURL(file);
  };

  const save = async () => {
    setSaving(true);
    try {
      await api.patch('/settings', form);
      await refresh();
      setToast({ type: 'success', msg: 'Paramètres enregistrés avec succès.' });
    } catch {
      setToast({ type: 'error', msg: 'Erreur lors de la sauvegarde.' });
    } finally {
      setSaving(false);
      setTimeout(() => setToast(null), 3500);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* Toast */}
      {toast && (
        <div style={{ padding: '12px 18px', borderRadius: 12, background: toast.type === 'success' ? 'var(--success-50)' : 'var(--danger-50)', border: `1px solid ${toast.type === 'success' ? 'var(--success-500)' : 'var(--danger-500)'}33`, display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, color: toast.type === 'success' ? 'var(--success-700)' : 'var(--danger-700)' }}>
          <Icon name={toast.type === 'success' ? 'check-circle' : 'alert'} size={16} color="currentColor"/>
          {toast.msg}
        </div>
      )}

      {/* Identité */}
      <Card padding={24}>
        <h3 style={{ margin: '0 0 20px', fontSize: 15, fontWeight: 700 }}>Identité</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <Input label="Nom de l'établissement" value={form.structureName ?? ''} onChange={e => set('structureName', e.target.value)} placeholder="Ex: Clinique Pasteur" />
          <Select label="Type d'établissement" value={form.structureType ?? 'clinique'} onChange={e => set('structureType', e.target.value)} options={STRUCTURE_TYPES} />
          <Input label="Numéro d'agrément" value={form.registrationNumber ?? ''} onChange={e => set('registrationNumber', e.target.value)} placeholder="Ex: MS-SN-2019-0042" />
          <Input label="Slogan" value={form.slogan ?? ''} onChange={e => set('slogan', e.target.value)} placeholder="Votre santé, notre priorité" />
        </div>

        {/* Logo */}
        <div style={{ marginTop: 20 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)', marginBottom: 10 }}>Logo</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ width: 72, height: 72, borderRadius: 14, border: '1px solid var(--neutral-200)', background: 'var(--neutral-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
              {form.logo
                ? <img src={form.logo} alt="logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }}/>
                : <Icon name="building" size={28} color="var(--neutral-400)"/>}
            </div>
            <div>
              <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleLogo}/>
              <Button variant="secondary" size="sm" icon="download" onClick={() => fileRef.current?.click()}>
                {form.logo ? 'Changer le logo' : 'Uploader un logo'}
              </Button>
              {form.logo && <Button variant="ghost" size="sm" icon="trash" onClick={() => set('logo', '')} style={{ marginLeft: 8, color: 'var(--danger-600)' }}>Supprimer</Button>}
              <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', marginTop: 6 }}>PNG, SVG ou JPG · max 500 Ko · recommandé 200×200px</div>
            </div>
          </div>
        </div>
      </Card>

      {/* Couleurs */}
      <Card padding={24}>
        <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 700 }}>Couleurs de la marque</h3>
        <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--neutral-500)' }}>Ces couleurs s'appliquent instantanément à toute l'interface.</p>
        <div style={{ display: 'flex', gap: 24 }}>
          {[
            { key: 'primaryColor', label: 'Couleur primaire', hint: 'Navigation, boutons, accents principaux' },
            { key: 'accentColor',  label: 'Couleur d\'accent',  hint: 'CTA, badges actifs, indicateurs positifs'  },
          ].map(c => (
            <div key={c.key} style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)', marginBottom: 8 }}>{c.label}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input type="color" value={(form as Record<string, string>)[c.key] ?? '#1E40AF'}
                  onChange={e => set(c.key, e.target.value)}
                  style={{ width: 48, height: 40, borderRadius: 8, border: '1px solid var(--neutral-200)', cursor: 'pointer', padding: 2 }}
                />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600, fontFamily: 'var(--font-mono)', color: 'var(--neutral-900)' }}>
                    {((form as Record<string, string>)[c.key] ?? '#1E40AF').toUpperCase()}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--neutral-500)' }}>{c.hint}</div>
                </div>
              </div>
              <div style={{ marginTop: 10, height: 6, borderRadius: 4, background: (form as Record<string, string>)[c.key] ?? '#1E40AF' }}/>
            </div>
          ))}
        </div>
      </Card>

      {/* Coordonnées */}
      <Card padding={24}>
        <h3 style={{ margin: '0 0 20px', fontSize: 15, fontWeight: 700 }}>Coordonnées</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Input label="Adresse" value={form.address?.street ?? ''} onChange={e => setAddr('street', e.target.value)} placeholder="Avenue Léopold Sédar Senghor" icon="map-pin"/>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
            <Input label="Ville" value={form.address?.city ?? ''} onChange={e => setAddr('city', e.target.value)} placeholder="Dakar"/>
            <Input label="Région" value={form.address?.region ?? ''} onChange={e => setAddr('region', e.target.value)} placeholder="Dakar"/>
            <Input label="Pays" value={form.address?.country ?? ''} onChange={e => setAddr('country', e.target.value)} placeholder="Sénégal"/>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Input label="Email principal" value={form.email ?? ''} onChange={e => set('email', e.target.value)} type="email" icon="mail" placeholder="contact@medicare.sn"/>
            <Input label="Site web" value={form.website ?? ''} onChange={e => set('website', e.target.value)} icon="globe" placeholder="https://medicare.sn"/>
          </div>
          {/* Téléphones */}
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)', marginBottom: 8 }}>Téléphones</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(form.phones ?? ['']).map((p, i) => (
                <div key={i} style={{ display: 'flex', gap: 8 }}>
                  <Input value={p} onChange={e => { const phones = [...(form.phones ?? [])]; phones[i] = e.target.value; set('phones', phones); }} icon="phone" placeholder="+221 33 000 00 00" style={{ flex: 1 }}/>
                  {(form.phones ?? []).length > 1 && (
                    <button onClick={() => { const phones = (form.phones ?? []).filter((_, j) => j !== i); set('phones', phones); }} style={{ width: 44, height: 44, borderRadius: 12, border: '1px solid var(--neutral-200)', color: 'var(--danger-600)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Icon name="x" size={16}/>
                    </button>
                  )}
                </div>
              ))}
              <Button variant="ghost" size="sm" icon="plus" onClick={() => set('phones', [...(form.phones ?? []), ''])} style={{ alignSelf: 'flex-start', color: 'var(--primary-700)' }}>
                Ajouter un numéro
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Save */}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Button variant="primary" size="md" icon="check" loading={saving} onClick={save}>
          {saving ? 'Enregistrement…' : 'Enregistrer les modifications'}
        </Button>
      </div>
    </div>
  );
}
