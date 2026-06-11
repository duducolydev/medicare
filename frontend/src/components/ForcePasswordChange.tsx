import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import Icon from './ui/Icon';
import { Button } from './ui';

function StrengthBar({ password }: { password: string }) {
  const checks = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ];
  const score = checks.filter(Boolean).length;
  const color = score <= 1 ? 'var(--danger-500)' : score === 2 ? 'var(--warning-500)' : score === 3 ? 'var(--primary-400)' : 'var(--teal-500)';
  const label = ['', 'Faible', 'Moyen', 'Bien', 'Fort'][score];

  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
        {[0, 1, 2, 3].map(i => (
          <div key={i} style={{
            flex: 1, height: 3, borderRadius: 2,
            background: i < score ? color : 'var(--neutral-200)',
            transition: 'background 0.2s',
          }}/>
        ))}
      </div>
      {password && <div style={{ fontSize: 11, color, fontWeight: 600 }}>{label}</div>}
    </div>
  );
}

export default function ForcePasswordChange() {
  const { user, updateUser } = useAuth();
  const [newPwd,     setNewPwd]     = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showNew,    setShowNew]    = useState(false);
  const [showCfm,    setShowCfm]    = useState(false);
  const [loading,    setLoading]    = useState(false);
  const [error,      setError]      = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (newPwd.length < 8) {
      setError('Le mot de passe doit comporter au moins 8 caractères.'); return;
    }
    if (!/[A-Z]/.test(newPwd)) {
      setError('Au moins une lettre majuscule est requise.'); return;
    }
    if (!/[0-9]/.test(newPwd)) {
      setError('Au moins un chiffre est requis.'); return;
    }
    if (!/[^A-Za-z0-9]/.test(newPwd)) {
      setError('Au moins un caractère spécial est requis (!@#$...).'); return;
    }
    if (newPwd !== confirmPwd) {
      setError('Les mots de passe ne correspondent pas.'); return;
    }

    setLoading(true);
    try {
      const { data } = await api.patch('/auth/change-password', { newPassword: newPwd });
      // Mettre à jour le token + user (mustChangePassword = false)
      localStorage.setItem('mc_token', data.token);
      updateUser(data.user);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Une erreur est survenue. Veuillez réessayer.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      background: 'rgba(15,23,42,0.7)', backdropFilter: 'blur(6px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: 20,
    }}>
      <div style={{
        background: 'white', borderRadius: 20, padding: '40px 44px',
        width: '100%', maxWidth: 480,
        boxShadow: '0 24px 80px rgba(0,0,0,0.2)',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 28 }}>
          <div style={{
            width: 48, height: 48, borderRadius: 14,
            background: 'var(--warning-50)', border: '1px solid var(--warning-200)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <Icon name="shield" size={22} color="var(--warning-600)"/>
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: 'var(--neutral-900)', letterSpacing: '-0.02em' }}>
              Changement de mot de passe
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>
              Bonjour {user?.firstName} — action obligatoire avant de continuer
            </p>
          </div>
        </div>

        {/* Notice */}
        <div style={{
          padding: '12px 16px', background: 'var(--warning-50)',
          border: '1px solid var(--warning-200)', borderRadius: 10, marginBottom: 24,
          display: 'flex', gap: 10, alignItems: 'flex-start',
        }}>
          <Icon name="alert" size={16} color="var(--warning-600)" style={{ marginTop: 1, flexShrink: 0 }}/>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--warning-800)', lineHeight: 1.5 }}>
            Pour des raisons de sécurité, vous devez définir un nouveau mot de passe.
            Ce mot de passe temporaire ne peut pas être conservé.
          </p>
        </div>

        {/* Erreur */}
        {error && (
          <div style={{
            padding: '10px 14px', background: 'var(--danger-50)',
            border: '1px solid var(--danger-100)', borderRadius: 10, marginBottom: 20,
            display: 'flex', gap: 8, alignItems: 'center',
          }}>
            <Icon name="alert" size={14} color="var(--danger-600)"/>
            <span style={{ fontSize: 13, color: 'var(--danger-700)' }}>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

          {/* Nouveau mot de passe */}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>Nouveau mot de passe</span>
            <div style={{
              display: 'flex', alignItems: 'center',
              background: 'white', border: '1.5px solid var(--neutral-200)',
              borderRadius: 12, height: 46, padding: '0 14px', gap: 10,
              boxShadow: 'var(--shadow-xs)',
            }}>
              <Icon name="shield" size={16} color="var(--neutral-400)"/>
              <input
                type={showNew ? 'text' : 'password'} value={newPwd}
                onChange={e => setNewPwd(e.target.value)} required
                placeholder="Minimum 8 caractères"
                style={{ flex: 1, border: 'none', outline: 'none', fontSize: 14, background: 'transparent', fontFamily: 'inherit' }}
              />
              <button type="button" onClick={() => setShowNew(s => !s)}
                style={{ color: 'var(--neutral-400)', padding: 4, background: 'none', border: 'none', cursor: 'pointer' }}>
                <Icon name={showNew ? 'x' : 'check'} size={15}/>
              </button>
            </div>
            <StrengthBar password={newPwd}/>
            <div style={{ fontSize: 11.5, color: 'var(--neutral-400)', marginTop: 2 }}>
              8+ caractères · majuscule · chiffre · caractère spécial
            </div>
          </label>

          {/* Confirmation */}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>Confirmer le mot de passe</span>
            <div style={{
              display: 'flex', alignItems: 'center',
              background: 'white', border: `1.5px solid ${confirmPwd && confirmPwd !== newPwd ? 'var(--danger-300)' : 'var(--neutral-200)'}`,
              borderRadius: 12, height: 46, padding: '0 14px', gap: 10,
              boxShadow: 'var(--shadow-xs)',
            }}>
              <Icon name="shield" size={16} color="var(--neutral-400)"/>
              <input
                type={showCfm ? 'text' : 'password'} value={confirmPwd}
                onChange={e => setConfirmPwd(e.target.value)} required
                placeholder="Répétez le mot de passe"
                style={{ flex: 1, border: 'none', outline: 'none', fontSize: 14, background: 'transparent', fontFamily: 'inherit' }}
              />
              <button type="button" onClick={() => setShowCfm(s => !s)}
                style={{ color: 'var(--neutral-400)', padding: 4, background: 'none', border: 'none', cursor: 'pointer' }}>
                <Icon name={showCfm ? 'x' : 'check'} size={15}/>
              </button>
            </div>
            {confirmPwd && confirmPwd === newPwd && (
              <div style={{ fontSize: 11.5, color: 'var(--teal-600)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Icon name="check" size={12} color="var(--teal-600)"/> Les mots de passe correspondent
              </div>
            )}
          </label>

          <Button type="submit" variant="primary" size="lg" fullWidth loading={loading} style={{ marginTop: 4 }}>
            {loading ? 'Enregistrement…' : 'Enregistrer mon mot de passe'}
          </Button>
        </form>
      </div>
    </div>
  );
}
