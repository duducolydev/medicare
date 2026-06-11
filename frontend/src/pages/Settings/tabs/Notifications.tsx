import React, { useState, useEffect } from 'react';
import { useSettings } from '../../../context/SettingsContext';
import { api } from '../../../services/api';
import Toggle from '../../../components/ui/Toggle';
import { Input } from '../../../components/ui/Input';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Icon from '../../../components/ui/Icon';

type Toast = { type: 'success' | 'error'; msg: string } | null;

export default function TabNotifications() {
  const { settings, refresh } = useSettings();
  const [form, setForm] = useState({ smsEnabled: false, emailEnabled: true, pushEnabled: true, reminderHoursBefore: 24, smsProvider: '', emailProvider: '' });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<Toast>(null);

  useEffect(() => { if (settings?.notifications) setForm({ ...settings.notifications, smsProvider: settings.notifications.smsProvider ?? '', emailProvider: settings.notifications.emailProvider ?? '' }); }, [settings]);

  const save = async () => {
    setSaving(true);
    try {
      await api.patch('/settings', { notifications: form });
      await refresh();
      setToast({ type: 'success', msg: 'Paramètres de notifications enregistrés.' });
    } catch {
      setToast({ type: 'error', msg: 'Erreur lors de la sauvegarde.' });
    } finally { setSaving(false); setTimeout(() => setToast(null), 3000); }
  };

  const CHANNELS = [
    { key: 'emailEnabled', icon: 'mail',    label: 'Notifications email',  desc: 'Rappels RDV, résultats, alertes admin',     color: 'var(--primary-700)' },
    { key: 'smsEnabled',   icon: 'phone',   label: 'Notifications SMS',    desc: 'Rappels RDV et confirmations par SMS',       color: 'var(--success-600)' },
    { key: 'pushEnabled',  icon: 'bell',    label: 'Notifications push',   desc: 'Alertes instantanées dans l\'application',   color: 'var(--accent)'      },
  ] as const;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {toast && (
        <div style={{ padding: '12px 16px', borderRadius: 12, background: toast.type === 'success' ? 'var(--success-50)' : 'var(--danger-50)', border: `1px solid ${toast.type === 'success' ? 'var(--success-200)' : 'var(--danger-200)'}`, fontSize: 13.5, color: toast.type === 'success' ? 'var(--success-700)' : 'var(--danger-700)', display: 'flex', gap: 8 }}>
          <Icon name={toast.type === 'success' ? 'check-circle' : 'alert'} size={16} color="currentColor"/>{toast.msg}
        </div>
      )}

      <Card padding={24}>
        <h3 style={{ margin: '0 0 20px', fontSize: 15, fontWeight: 700 }}>Canaux de notification</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {CHANNELS.map(c => (
            <div key={c.key} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 20px', borderRadius: 14, background: form[c.key] ? `${c.color}08` : 'var(--neutral-50)', border: `1px solid ${form[c.key] ? c.color + '25' : 'var(--neutral-200)'}`, transition: 'all 0.2s' }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: form[c.key] ? `${c.color}15` : 'var(--neutral-100)', color: form[c.key] ? c.color : 'var(--neutral-400)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'all 0.2s' }}>
                <Icon name={c.icon} size={20}/>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--neutral-900)' }}>{c.label}</div>
                <div style={{ fontSize: 12.5, color: 'var(--neutral-500)', marginTop: 2 }}>{c.desc}</div>
              </div>
              <Toggle checked={form[c.key]} onChange={v => setForm(f => ({ ...f, [c.key]: v }))}/>
            </div>
          ))}
        </div>
      </Card>

      <Card padding={24}>
        <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 700 }}>Rappels de rendez-vous</h3>
        <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--neutral-500)' }}>Délai avant le RDV pour envoyer le rappel automatique.</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {[1, 2, 6, 12, 24, 48].map(h => (
            <button key={h} onClick={() => setForm(f => ({ ...f, reminderHoursBefore: h }))} style={{ padding: '10px 20px', borderRadius: 10, border: `2px solid ${form.reminderHoursBefore === h ? 'var(--primary-700)' : 'var(--neutral-200)'}`, background: form.reminderHoursBefore === h ? 'var(--primary-50)' : 'white', fontSize: 13.5, fontWeight: form.reminderHoursBefore === h ? 700 : 500, color: form.reminderHoursBefore === h ? 'var(--primary-700)' : 'var(--neutral-700)' }}>
              {h < 24 ? `${h}h` : `${h / 24}j`} avant
            </button>
          ))}
        </div>
      </Card>

      {(form.smsEnabled || form.emailEnabled) && (
        <Card padding={24}>
          <h3 style={{ margin: '0 0 20px', fontSize: 15, fontWeight: 700 }}>Configuration des fournisseurs</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {form.emailEnabled && <Input label="Fournisseur email (SMTP / SendGrid / Mailgun…)" value={form.emailProvider} onChange={e => setForm(f => ({ ...f, emailProvider: e.target.value }))} placeholder="smtp.gmail.com ou API key" icon="mail"/>}
            {form.smsEnabled   && <Input label="Fournisseur SMS (Twilio / Orange API…)"         value={form.smsProvider}  onChange={e => setForm(f => ({ ...f, smsProvider:  e.target.value }))} placeholder="SID ou clé API" icon="phone"/>}
          </div>
        </Card>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Button variant="primary" size="md" icon="check" loading={saving} onClick={save}>Enregistrer les notifications</Button>
      </div>
    </div>
  );
}
