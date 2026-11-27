import React, { useState, useEffect } from 'react';
import { useSettings } from '../../../context/SettingsContext';
import { useAuth } from '../../../context/AuthContext';
import { api } from '../../../services/api';
import Toggle from '../../../components/ui/Toggle';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Icon from '../../../components/ui/Icon';

type Toast = { type: 'success' | 'error'; msg: string } | null;

// ── Section 2FA personnelle ────────────────────────────────────────────────────
type TwoFAStep = 'idle' | 'setup' | 'verify-enable' | 'verify-disable';

function Personal2FA() {
  const { user, updateUser } = useAuth();
  const [step,      setStep]      = useState<TwoFAStep>('idle');
  const [qrUrl,     setQrUrl]     = useState('');
  const [secret,    setSecret]    = useState('');
  const [code,      setCode]      = useState('');
  const [loading,   setLoading]   = useState(false);
  const [toast,     setToast]     = useState<Toast>(null);

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const handleSetup = async () => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/2fa/setup');
      setQrUrl(data.qrDataUrl);
      setSecret(data.base32);
      setStep('setup');
    } catch {
      showToast('error', 'Erreur lors de la configuration 2FA.');
    } finally {
      setLoading(false);
    }
  };

  const handleEnable = async () => {
    if (code.length < 6) return;
    setLoading(true);
    try {
      const { data } = await api.post('/auth/2fa/enable', { code });
      updateUser({ ...user!, twoFactorEnabled: true });
      showToast('success', data.message || '2FA activé avec succès.');
      setStep('idle');
      setCode('');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast('error', msg || 'Code invalide. Réessayez.');
      setCode('');
    } finally {
      setLoading(false);
    }
  };

  const handleDisable = async () => {
    if (code.length < 6) return;
    setLoading(true);
    try {
      const { data } = await api.post('/auth/2fa/disable', { code });
      updateUser({ ...user!, twoFactorEnabled: false });
      showToast('success', data.message || '2FA désactivé.');
      setStep('idle');
      setCode('');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      showToast('error', msg || 'Code invalide. Réessayez.');
      setCode('');
    } finally {
      setLoading(false);
    }
  };

  const enabled = user?.twoFactorEnabled ?? false;

  return (
    <Card padding={24}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
        <div>
          <h3 style={{ margin: '0 0 4px', fontSize: 15, fontWeight: 700 }}>Mon authentification 2FA</h3>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--neutral-500)' }}>Double vérification par application TOTP pour votre compte.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: enabled ? 'var(--success-500)' : 'var(--neutral-300)' }}/>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: enabled ? 'var(--success-700)' : 'var(--neutral-500)' }}>
            {enabled ? 'Activé' : 'Désactivé'}
          </span>
        </div>
      </div>

      {toast && (
        <div style={{ padding: '10px 14px', borderRadius: 10, marginBottom: 16, background: toast.type === 'success' ? 'var(--success-50)' : 'var(--danger-50)', border: `1px solid ${toast.type === 'success' ? 'var(--success-200)' : 'var(--danger-200)'}`, fontSize: 13, color: toast.type === 'success' ? 'var(--success-700)' : 'var(--danger-700)', display: 'flex', gap: 8, alignItems: 'center' }}>
          <Icon name={toast.type === 'success' ? 'check-circle' : 'alert'} size={15} color="currentColor"/>
          {toast.msg}
        </div>
      )}

      {/* Idle — boutons principaux */}
      {step === 'idle' && (
        <div style={{ display: 'flex', gap: 12 }}>
          {!enabled && (
            <Button variant="primary" size="sm" icon="shield" loading={loading} onClick={handleSetup}>
              Configurer la 2FA
            </Button>
          )}
          {enabled && (
            <Button variant="danger" size="sm" icon="x" onClick={() => setStep('verify-disable')}>
              Désactiver la 2FA
            </Button>
          )}
        </div>
      )}

      {/* Étape setup : QR code + saisie du code */}
      {step === 'setup' && (
        <div>
          <div style={{ padding: '16px', background: 'var(--primary-50)', borderRadius: 12, marginBottom: 20, fontSize: 13, color: 'var(--primary-800)', lineHeight: 1.6 }}>
            <strong>Instructions :</strong> Scannez ce QR code avec Google Authenticator, Authy ou toute application TOTP compatible, puis entrez le code généré pour valider la configuration.
          </div>

          <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            {/* QR Code */}
            <div style={{ textAlign: 'center' }}>
              {qrUrl && <img src={qrUrl} alt="QR Code 2FA" style={{ width: 160, height: 160, borderRadius: 12, border: '2px solid var(--neutral-200)' }}/>}
              <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', marginTop: 8 }}>Scannez avec votre app</div>
            </div>

            <div style={{ flex: 1, minWidth: 200 }}>
              {/* Clé manuelle */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)', marginBottom: 6 }}>Ou entrez la clé manuellement :</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, letterSpacing: '0.1em', background: 'var(--neutral-100)', padding: '8px 12px', borderRadius: 8, color: 'var(--neutral-800)', userSelect: 'all', wordBreak: 'break-all' }}>
                  {secret}
                </div>
              </div>

              {/* Code de vérification */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>Code de vérification</span>
                <input
                  type="text" inputMode="numeric" value={code} maxLength={6}
                  onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  style={{ height: 44, border: '1.5px solid var(--neutral-200)', borderRadius: 10, fontSize: 24, fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.2em', textAlign: 'center', outline: 'none', background: 'white' }}
                />
              </div>

              <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
                <Button variant="primary" size="sm" icon="check" loading={loading} disabled={code.length < 6} onClick={handleEnable}>
                  Activer la 2FA
                </Button>
                <Button variant="ghost" size="sm" onClick={() => { setStep('idle'); setCode(''); }}>
                  Annuler
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Désactivation — saisie du code */}
      {step === 'verify-disable' && (
        <div>
          <div style={{ padding: '14px 16px', background: 'var(--warning-50)', border: '1px solid var(--warning-200)', borderRadius: 12, marginBottom: 20, fontSize: 13, color: 'var(--warning-800)', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <Icon name="alert" size={15} color="var(--warning-600)" style={{ flexShrink: 0, marginTop: 1 }}/>
            <span>Entrez votre code TOTP actuel pour confirmer la désactivation. Sans 2FA, seul votre mot de passe protègera votre compte.</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 220 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>Code d'authentification</span>
            <input
              type="text" inputMode="numeric" value={code} maxLength={6}
              onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              autoFocus
              style={{ height: 48, border: '1.5px solid var(--neutral-200)', borderRadius: 10, fontSize: 28, fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.25em', textAlign: 'center', outline: 'none', background: 'white' }}
            />
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
            <Button variant="danger" size="sm" loading={loading} disabled={code.length < 6} onClick={handleDisable}>
              Confirmer la désactivation
            </Button>
            <Button variant="ghost" size="sm" onClick={() => { setStep('idle'); setCode(''); }}>
              Annuler
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

// ── Onglet principal ───────────────────────────────────────────────────────────
export default function TabSecurity() {
  const { settings, refresh } = useSettings();
  const { user } = useAuth();
  const [form, setForm] = useState({ sessionDuration: 480, passwordMinLength: 8, requireUppercase: true, requireNumbers: true, requireSpecialChars: false, twoFactorEnabled: false, maxLoginAttempts: 5, lockoutDuration: 30 });
  const [saving, setSaving] = useState(false);
  const [toast, setToast]   = useState<Toast>(null);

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

  const canManage2FA = user?.role === 'admin' || user?.role === 'doctor';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {toast && (
        <div style={{ padding: '12px 16px', borderRadius: 12, background: toast.type === 'success' ? 'var(--success-50)' : 'var(--danger-50)', border: `1px solid ${toast.type === 'success' ? 'var(--success-200)' : 'var(--danger-200)'}`, fontSize: 13.5, color: toast.type === 'success' ? 'var(--success-700)' : 'var(--danger-700)', display: 'flex', gap: 8 }}>
          <Icon name={toast.type === 'success' ? 'check-circle' : 'alert'} size={16} color="currentColor"/>{toast.msg}
        </div>
      )}

      {/* 2FA personnel — affiché uniquement pour admin et médecins */}
      {canManage2FA && <Personal2FA />}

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
                <Toggle checked={(form as unknown as Record<string, boolean>)[r.key]} onChange={v => setForm(f => ({ ...f, [r.key]: v }))}/>
              </div>
            ))}
          </div>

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
              <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--neutral-800)' }}>2FA obligatoire pour tous les utilisateurs</div>
              <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>Tous les comptes devront configurer la 2FA lors de leur prochaine connexion</div>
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
