import React, { useState, useEffect } from 'react';
import { useSettings } from '../../../context/SettingsContext';
import { api } from '../../../services/api';
import Toggle from '../../../components/ui/Toggle';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Icon from '../../../components/ui/Icon';

type Toast = { type: 'success' | 'error'; msg: string } | null;

export default function TabSecurity() {
  const { settings, refresh } = useSettings();
  const [form, setForm] = useState({ sessionDuration: 480, passwordMinLength: 8, requireUppercase: true, requireNumbers: true, requireSpecialChars: false, twoFactorEnabled: false, maxLoginAttempts: 5, lockoutDuration: 30 });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<Toast>(null);

  useEffect(() => { if (settings?.security) setForm({ ...settings.security }); }, [settings]);

  const save = async () => {
    setSaving(true);
    try {
      await api.patch('/settings', { security: form });
      await refresh();
      setToast({ type: 'success', msg: 'Paramètres de sécurité enregistrés.' });
    } catch {
      setToast({ type: 'error', msg: 'Erreur lors de la sauvegarde.' });
    } finally { setSaving(false); setTimeout(() => setToast(null), 3000); }
  };

  const Stepper: React.FC<{ label: string; hint: string; value: number; min: number; max: number; step?: number; unit: string; onChange: (v: number) => void }> = ({ label, hint, value, min, max, step = 1, unit, onChange }) => (
    <div>
      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)', marginBottom: 4 }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button onClick={() => onChange(Math.max(min, value - step))} style={{ width: 34, height: 34, borderRadius: 8, border: '1px solid var(--neutral-200)', fontSize: 18, color: 'var(--neutral-700)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>−</button>
        <div style={{ minWidth: 80, textAlign: 'center' }}>
          <span style={{ fontSize: 22, fontWeight: 800, fontFamily: 'var(--font-mono)' }}>{value}</span>
          <span style={{ fontSize: 12, color: 'var(--neutral-500)', marginLeft: 4 }}>{unit}</span>
        </div>
        <button onClick={() => onChange(Math.min(max, value + step))} style={{ width: 34, height: 34, borderRadius: 8, border: '1px solid var(--neutral-200)', fontSize: 18, color: 'var(--neutral-700)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
        <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} style={{ flex: 1, accentColor: 'var(--primary-700)' }}/>
      </div>
      <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 4 }}>{hint}</div>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {toast && (
        <div style={{ padding: '12px 16px', borderRadius: 12, background: toast.type === 'success' ? 'var(--success-50)' : 'var(--danger-50)', border: `1px solid ${toast.type === 'success' ? 'var(--success-200)' : 'var(--danger-200)'}`, fontSize: 13.5, color: toast.type === 'success' ? 'var(--success-700)' : 'var(--danger-700)', display: 'flex', gap: 8 }}>
          <Icon name={toast.type === 'success' ? 'check-circle' : 'alert'} size={16} color="currentColor"/>{toast.msg}
        </div>
      )}

      <Card padding={24}>
        <h3 style={{ margin: '0 0 20px', fontSize: 15, fontWeight: 700 }}>Sessions</h3>
        <Stepper label="Durée de session" hint="Déconnexion automatique après inactivité" value={form.sessionDuration} min={30} max={1440} step={30} unit="min" onChange={v => setForm(f => ({ ...f, sessionDuration: v }))}/>
      </Card>

      <Card padding={24}>
        <h3 style={{ margin: '0 0 20px', fontSize: 15, fontWeight: 700 }}>Politique de mot de passe</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <Stepper label="Longueur minimale" hint="Nombre minimum de caractères requis" value={form.passwordMinLength} min={6} max={24} step={1} unit="car." onChange={v => setForm(f => ({ ...f, passwordMinLength: v }))}/>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[
              { key: 'requireUppercase',    label: 'Exiger au moins une majuscule',          desc: 'ex: A, B, C…' },
              { key: 'requireNumbers',      label: 'Exiger au moins un chiffre',             desc: 'ex: 1, 2, 3…' },
              { key: 'requireSpecialChars', label: 'Exiger un caractère spécial',            desc: 'ex: @, #, !…' },
            ].map(r => (
              <div key={r.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px', background: 'var(--neutral-50)', borderRadius: 12 }}>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--neutral-800)' }}>{r.label}</div>
                  <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{r.desc}</div>
                </div>
                <Toggle checked={(form as Record<string, boolean>)[r.key]} onChange={v => setForm(f => ({ ...f, [r.key]: v }))}/>
              </div>
            ))}
          </div>

          {/* Aperçu */}
          <div style={{ padding: '12px 16px', background: 'var(--primary-50)', borderRadius: 12, fontSize: 12.5, color: 'var(--primary-800)', lineHeight: 1.6 }}>
            <strong>Politique actuelle :</strong> minimum {form.passwordMinLength} caractères
            {form.requireUppercase && ', au moins 1 majuscule'}
            {form.requireNumbers   && ', au moins 1 chiffre'}
            {form.requireSpecialChars && ', au moins 1 caractère spécial'}.
          </div>
        </div>
      </Card>

      <Card padding={24}>
        <h3 style={{ margin: '0 0 20px', fontSize: 15, fontWeight: 700 }}>Protection contre les intrusions</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <Stepper label="Tentatives max avant blocage" hint="Nombre d'échecs de connexion avant verrouillage du compte" value={form.maxLoginAttempts} min={3} max={10} unit="essais" onChange={v => setForm(f => ({ ...f, maxLoginAttempts: v }))}/>
          <Stepper label="Durée de verrouillage" hint="Durée pendant laquelle le compte reste bloqué" value={form.lockoutDuration} min={5} max={120} step={5} unit="min" onChange={v => setForm(f => ({ ...f, lockoutDuration: v }))}/>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px', background: 'var(--neutral-50)', borderRadius: 12 }}>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--neutral-800)' }}>Authentification à deux facteurs (2FA)</div>
              <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>Double vérification par email ou application TOTP</div>
            </div>
            <Toggle checked={form.twoFactorEnabled} onChange={v => setForm(f => ({ ...f, twoFactorEnabled: v }))}/>
          </div>
        </div>
      </Card>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Button variant="primary" size="md" icon="check" loading={saving} onClick={save}>Enregistrer la sécurité</Button>
      </div>
    </div>
  );
}
