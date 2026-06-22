import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSettings } from '../context/SettingsContext';
import { Logo, Button, Icon } from '../components/ui';
import { api } from '../services/api';

export default function ForgotPassword() {
  const { settings } = useSettings();
  const structureName = settings?.structureName ?? 'MediCare';
  const structureLogo = settings?.logo;

  const [email,   setEmail]   = useState('');
  const [loading, setLoading] = useState(false);
  const [sent,    setSent]    = useState(false);
  const [error,   setError]   = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email });
      setSent(true);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Une erreur est survenue. Réessayez.');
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

          {sent ? (
            /* ── État succès ── */
            <div style={{ textAlign: 'center' }}>
              <div style={{ width: 64, height: 64, borderRadius: 20, background: 'var(--success-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
                <Icon name="check-circle" size={32} color="var(--success-600)"/>
              </div>
              <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--neutral-900)', marginBottom: 12, letterSpacing: '-0.02em' }}>
                Email envoyé !
              </h1>
              <p style={{ fontSize: 14, color: 'var(--neutral-500)', lineHeight: 1.65, marginBottom: 28 }}>
                Si un compte existe pour <strong style={{ color: 'var(--neutral-700)' }}>{email}</strong>, vous recevrez un lien de réinitialisation valable 30 minutes.
              </p>
              <p style={{ fontSize: 12.5, color: 'var(--neutral-400)', marginBottom: 28 }}>
                Pensez à vérifier vos courriers indésirables (spam).
              </p>
              <Link to="/login" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--primary-700)', textDecoration: 'none' }}>
                <Icon name="arrow-left" size={14} color="var(--primary-700)"/>
                Retour à la connexion
              </Link>
            </div>
          ) : (
            /* ── Formulaire ── */
            <>
              <div style={{ marginBottom: 28 }}>
                <div style={{ width: 52, height: 52, borderRadius: 16, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
                  <Icon name="mail" size={24} color="var(--primary-700)"/>
                </div>
                <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--neutral-900)', marginBottom: 8, letterSpacing: '-0.02em' }}>
                  Mot de passe oublié ?
                </h1>
                <p style={{ fontSize: 14, color: 'var(--neutral-500)', lineHeight: 1.6 }}>
                  Entrez votre adresse email et nous vous enverrons un lien pour réinitialiser votre mot de passe.
                </p>
              </div>

              {error && (
                <div style={{ padding: '12px 16px', background: 'var(--danger-50)', border: '1px solid var(--danger-100)', borderRadius: 10, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Icon name="alert" size={16} color="var(--danger-600)"/>
                  <span style={{ fontSize: 13, color: 'var(--danger-700)' }}>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>Adresse email</span>
                  <div style={{ display: 'flex', alignItems: 'center', background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 12, height: 46, padding: '0 14px', gap: 10, boxShadow: 'var(--shadow-xs)' }}>
                    <Icon name="mail" size={16} color="var(--neutral-400)"/>
                    <input
                      type="email" value={email} onChange={e => setEmail(e.target.value)}
                      placeholder="votre@email.sn" required
                      style={{ flex: 1, border: 'none', outline: 'none', fontSize: 14, background: 'transparent', fontFamily: 'inherit' }}
                    />
                  </div>
                </label>

                <Button type="submit" variant="primary" size="lg" fullWidth loading={loading} iconRight="arrow-right" style={{ marginTop: 4 }}>
                  {loading ? 'Envoi en cours…' : 'Envoyer le lien'}
                </Button>
              </form>

              <div style={{ marginTop: 24, textAlign: 'center' }}>
                <Link to="/login" style={{ fontSize: 13, color: 'var(--neutral-500)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Icon name="arrow-left" size={13} color="var(--neutral-400)"/>
                  Retour à la connexion
                </Link>
              </div>
            </>
          )}

        </div>
      </div>
    </div>
  );
}
