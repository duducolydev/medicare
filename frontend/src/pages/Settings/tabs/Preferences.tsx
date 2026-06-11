import React, { useState, useEffect } from 'react';
import { useSettings } from '../../../context/SettingsContext';
import { api } from '../../../services/api';
import { Select } from '../../../components/ui/Input';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Icon from '../../../components/ui/Icon';

const LANGUAGES = [{ value: 'fr', label: '🇫🇷 Français' }, { value: 'en', label: '🇬🇧 English' }, { value: 'wo', label: '🇸🇳 Wolof' }];
const CURRENCIES = [
  { value: 'XOF', label: 'FCFA — Franc CFA UEMOA (XOF)'   },
  { value: 'XAF', label: 'FCFA — Franc CFA CEMAC (XAF)'   },
  { value: 'EUR', label: 'EUR — Euro (€)'                  },
  { value: 'USD', label: 'USD — Dollar américain ($)'      },
  { value: 'GNF', label: 'GNF — Franc guinéen'             },
  { value: 'MRO', label: 'MRU — Ouguiya mauritanien'       },
];
const TIMEZONES = [
  { value: 'Africa/Dakar',    label: 'Africa/Dakar (GMT+0)' },
  { value: 'Africa/Abidjan',  label: 'Africa/Abidjan (GMT+0)' },
  { value: 'Africa/Lagos',    label: 'Africa/Lagos (GMT+1)'    },
  { value: 'Africa/Conakry',  label: 'Africa/Conakry (GMT+0)'  },
  { value: 'Africa/Bamako',   label: 'Africa/Bamako (GMT+0)'   },
  { value: 'Africa/Niamey',   label: 'Africa/Niamey (GMT+1)'   },
  { value: 'Africa/Lome',     label: 'Africa/Lomé (GMT+0)'     },
  { value: 'Africa/Cotonou',  label: 'Africa/Cotonou (GMT+1)'  },
  { value: 'Africa/Nairobi',  label: 'Africa/Nairobi (GMT+3)'  },
  { value: 'Europe/Paris',    label: 'Europe/Paris (GMT+1/2)'  },
];
const DATE_FORMATS = [
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY — ex: 05/06/2026' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY — ex: 06/05/2026' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD — ex: 2026-06-05' },
];

type Toast = { type: 'success' | 'error'; msg: string } | null;

export default function TabPreferences() {
  const { settings, refresh } = useSettings();
  const [form, setForm] = useState({ language: 'fr', currency: 'XOF', timezone: 'Africa/Dakar', dateFormat: 'DD/MM/YYYY', timeFormat: '24h' });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<Toast>(null);

  useEffect(() => {
    if (settings) setForm({ language: settings.language, currency: settings.currency, timezone: settings.timezone, dateFormat: settings.dateFormat, timeFormat: settings.timeFormat });
  }, [settings]);

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      await api.patch('/settings', form);
      await refresh();
      setToast({ type: 'success', msg: 'Préférences enregistrées.' });
    } catch {
      setToast({ type: 'error', msg: 'Erreur lors de la sauvegarde.' });
    } finally {
      setSaving(false);
      setTimeout(() => setToast(null), 3000);
    }
  };

  const currencySymbol = { XOF: 'FCFA', XAF: 'FCFA', EUR: '€', USD: '$', GNF: 'GNF', MRO: 'MRU' }[form.currency] ?? 'FCFA';
  const datePreview = form.dateFormat.replace('DD', '05').replace('MM', '06').replace('YYYY', '2026');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {toast && (
        <div style={{ padding: '12px 16px', borderRadius: 12, background: toast.type === 'success' ? 'var(--success-50)' : 'var(--danger-50)', border: `1px solid ${toast.type === 'success' ? 'var(--success-200)' : 'var(--danger-200)'}`, fontSize: 13.5, color: toast.type === 'success' ? 'var(--success-700)' : 'var(--danger-700)', display: 'flex', gap: 8 }}>
          <Icon name={toast.type === 'success' ? 'check-circle' : 'alert'} size={16} color="currentColor"/>{toast.msg}
        </div>
      )}

      <Card padding={24}>
        <h3 style={{ margin: '0 0 20px', fontSize: 15, fontWeight: 700 }}>Langue & Région</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <Select label="Langue de l'interface" value={form.language} onChange={e => set('language', e.target.value)} options={LANGUAGES} hint="Affecte tous les menus et messages de l'application"/>
          <Select label="Devise" value={form.currency} onChange={e => set('currency', e.target.value)} options={CURRENCIES} hint={`Symbole affiché : ${currencySymbol}`}/>
          <Select label="Fuseau horaire" value={form.timezone} onChange={e => set('timezone', e.target.value)} options={TIMEZONES}/>
        </div>
      </Card>

      <Card padding={24}>
        <h3 style={{ margin: '0 0 20px', fontSize: 15, fontWeight: 700 }}>Formats d'affichage</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <Select label="Format de date" value={form.dateFormat} onChange={e => set('dateFormat', e.target.value)} options={DATE_FORMATS} hint={`Aperçu : ${datePreview}`}/>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)', marginBottom: 8 }}>Format d'heure</div>
            <div style={{ display: 'flex', gap: 10 }}>
              {[{ v: '24h', l: '24h — ex: 14:30' }, { v: '12h', l: '12h — ex: 2:30 PM' }].map(o => (
                <button key={o.v} onClick={() => set('timeFormat', o.v)} style={{ flex: 1, padding: '11px 14px', borderRadius: 12, border: `2px solid ${form.timeFormat === o.v ? 'var(--primary-700)' : 'var(--neutral-200)'}`, background: form.timeFormat === o.v ? 'var(--primary-50)' : 'white', fontSize: 13.5, fontWeight: form.timeFormat === o.v ? 700 : 500, color: form.timeFormat === o.v ? 'var(--primary-700)' : 'var(--neutral-700)' }}>
                  {o.l}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Aperçu */}
        <div style={{ marginTop: 20, padding: 16, background: 'var(--neutral-50)', borderRadius: 12, display: 'flex', gap: 24 }}>
          <div>
            <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600, marginBottom: 4 }}>APERÇU DATE</div>
            <div style={{ fontSize: 18, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{datePreview}</div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600, marginBottom: 4 }}>APERÇU HEURE</div>
            <div style={{ fontSize: 18, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{form.timeFormat === '24h' ? '14:30' : '2:30 PM'}</div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600, marginBottom: 4 }}>APERÇU MONTANT</div>
            <div style={{ fontSize: 18, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>25 000 {currencySymbol}</div>
          </div>
        </div>
      </Card>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Button variant="primary" size="md" icon="check" loading={saving} onClick={save}>Enregistrer les préférences</Button>
      </div>
    </div>
  );
}
