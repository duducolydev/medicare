import React, { useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useSettings } from '../context/SettingsContext';
import { Logo, Button, Icon } from '../components/ui';
import { api } from '../services/api';

function PasswordStrength({ password }: { password: string }) {
  const checks = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ];
  const score = checks.filter(Boolean).length;
  const colors = ['var(--danger-400)', 'var(--warning-400)', 'var(--warning-300)', 'var(--success-400)', 'var(--success-600)'];
  const labels = ['', 'Faible', 'Moyen', 'Bien', 'Fort'];

  if (!password) return null;

  return (
    <div style={{ marginTop: 6 }}>
      <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
        {[0,1,2,3].map(i => (
          <div key={i} style={{ flex: 1, height: 3, borderRadius: 99, background: i < score ? colors[score] : 'var(--neutral-200)', transition: 'background 0.2s' }}/>
        ))}
      </div>
      <div style={{ fontSize: 11, color: colors[score] }}>{labels[score]}</div>
    </div>
  );
}

export default function ResetPassword() {
  const { token }     = useParams<{ token: string }>();
  const navigate      = useNavigate();
  const { settings }  = useSettings();
  const structureName = settings?.structureName ?? 'MediCare';
  const structureLogo = settings?.logo;

  const [password,  setPassword]  = useState('');
  const [confirm,   setConfirm]   = useState('');
  const [showPwd,   setShowPwd]   = useState(false);
  const [loading,   setLoading]   = useState(false);
  const [done,      setDone]      = useState(false);
  const [error,     setError]     = useState('');

  const mismatch = confirm.length > 0 && password !== confirm;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) { setError('Les mots de passe ne correspondent pas.'); return; }
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token, newPassword: password });
      setDone(true);
      setTimeout(() => navigate('/login'), 3000);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Lien invalide ou expiré. Demandez un nouveau lien.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--neutral-50)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 20px' }}>
      <div style={{ width: '100%', maxWidth: 440 }}>

        {/* Logo */}
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 40 }}>
          {structureLogo
            ? <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <img src={structureLogo} alt={structureName} style={{ height: 36, objectFit: 'contain' }}/>
                <span style={{ fontWeight: 800, fontSize: 19, color: 'var(--primary-700)', letterSpacing: '-0.02em' }}>{structureName}</span>
              </div>
            : <Logo/>
          }
        </div>

        <div style={{ background: 'white', borderRadius: 20, border: '1px solid var(--neutral-200)', padding: '40px 36px', boxShadow: 'var(--shadow-md)' }}>

          {done ? (
            /* ── Succès ── */
            <div style={{ textAlign: 'center' }}>
              <div style={{ width: 64, height: 64, borderRadius: 20, background: 'var(--success-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
                <Icon name="check-circle" size={32} color="var(--success-600)"/>
              </div>
              <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--neutral-900)', marginBottom: 12, letterSpacing: '-0.02em' }}>
                Mot de passe réinitialisé !
              </h1>
              <p style={{ fontSize: 14, color: 'var(--neutral-500)', lineHeight: 1.65, marginBottom: 24 }}>
                Votre mot de passe a été modifié avec succès. Vous allez être redirigé vers la page de connexion…
              </p>
              <Link to="/login" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--primary-700)', textDecoration: 'none' }}>
                <Icon name="arrow-left" size={14} color="var(--primary-700)"/>
                Aller à la connexion
              </Link>
            </div>
          ) : (
            /* ── Formulaire ── */
            <>
              <div style={{ marginBottom: 28 }}>
                <div style={{ width: 52, height: 52, borderRadius: 16, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
                  <Icon name="shield" size={24} color="var(--primary-700)"/>
                </div>
                <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--neutral-900)', marginBottom: 8, letterSpacing: '-0.02em' }}>
                  Nouveau mot de passe
                </h1>
                <p style={{ fontSize: 14, color: 'var(--neutral-500)', lineHeight: 1.6 }}>
                  Choisissez un mot de passe sécurisé d'au moins 8 caractères.
                </p>
              </div>

              {error && (
                <div style={{ padding: '12px 16px', background: 'var(--danger-50)', border: '1px solid var(--danger-100)', borderRadius: 10, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Icon name="alert" size={16} color="var(--danger-600)"/>
                  <span style={{ fontSize: 13, color: 'var(--danger-700)' }}>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>Nouveau mot de passe</span>
                  <div style={{ display: 'flex', alignItems: 'center', background: 'white', border: `1.5px solid var(--neutral-200)`, borderRadius: 12, height: 46, padding: '0 14px', gap: 10, boxShadow: 'var(--shadow-xs)' }}>
                    <Icon name="shield" size={16} color="var(--neutral-400)"/>
                    <input
                      type={showPwd ? 'text' : 'password'} value={password}
                      onChange={e => setPassword(e.target.value)} required minLength={8}
                      placeholder="••••••••"
                      style={{ flex: 1, border: 'none', outline: 'none', fontSize: 14, background: 'transparent', fontFamily: 'inherit' }}
                    />
                    <button type="button" onClick={() => setShowPwd(s => !s)}
                      style={{ color: 'var(--neutral-400)', padding: 4, background: 'none', border: 'none', cursor: 'pointer' }}>
                      <Icon name={showPwd ? 'x' : 'check'} size={16}/>
                    </button>
                  </div>
                  <PasswordStrength password={password}/>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>Confirmer le mot de passe</span>
                  <div style={{ display: 'flex', alignItems: 'center', background: 'white', border: `1.5px solid ${mismatch ? 'var(--danger-400)' : 'var(--neutral-200)'}`, borderRadius: 12, height: 46, padding: '0 14px', gap: 10, boxShadow: 'var(--shadow-xs)' }}>
                    <Icon name="shield" size={16} color={mismatch ? 'var(--danger-400)' : 'var(--neutral-400)'}/>
                    <input
                      type={showPwd ? 'text' : 'password'} value={confirm}
                      onChange={e => setConfirm(e.target.value)} required
                      placeholder="••••••••"
                      style={{ flex: 1, border: 'none', outline: 'none', fontSize: 14, background: 'transparent', fontFamily: 'inherit' }}
                    />
                  </div>
                  {mismatch && <div style={{ fontSize: 12, color: 'var(--danger-600)' }}>Les mots de passe ne correspondent pas.</div>}
                </div>

                <Button
                  type="submit" variant="primary" size="lg" fullWidth
                  loading={loading} iconRight="check"
                  disabled={mismatch || password.length < 8}
                  style={{ marginTop: 4 }}
                >
                  {loading ? 'Réinitialisation…' : 'Réinitialiser le mot de passe'}
                </Button>
              </form>

              <div style={{ marginTop: 24, textAlign: 'center' }}>
                <Link to="/forgot-password" style={{ fontSize: 13, color: 'var(--neutral-500)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Icon name="arrow-left" size={13} color="var(--neutral-400)"/>
                  Demander un nouveau lien
                </Link>
              </div>
            </>
          )}

        </div>
      </div>
    </div>
  );
}
