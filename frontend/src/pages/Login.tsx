import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { Logo, Button, Icon, Badge } from '../components/ui';

const HERO_PHOTO = 'https://images.unsplash.com/photo-1666214280557-f1b5022eb634?w=900&q=85';

const DEMO_ACCOUNTS = [
  { email: 'awa.sarr@email.sn',    name: 'Awa Sarr',            role: 'Patient', pwd: 'Patient@2026!', detail: 'O+ · Hypertension'  },
  { email: 'i.balde@email.sn',     name: 'Ibrahima Baldé',      role: 'Patient', pwd: 'Patient@2026!', detail: 'B+ · Diabète type 2' },
  { email: 'a.diallo@medicare.sn', name: 'Dr. A. Diallo',       role: 'Médecin', pwd: 'Doctor@2026!',  detail: 'Cardiologue'         },
  { email: 'admin@medicare.sn',    name: 'Admin MediCare',       role: 'Admin',   pwd: 'Admin@2026!',   detail: 'Administrateur'      },
];

export default function Login() {
  const { login, verify2FA, isAuthenticated } = useAuth();
  const navigate     = useNavigate();
  const { settings } = useSettings();

  useEffect(() => {
    if (isAuthenticated) navigate('/dashboard', { replace: true });
  }, [isAuthenticated, navigate]);

  const structureName = settings?.structureName ?? 'MediCare';
  const structureLogo = settings?.logo;
  const slogan        = settings?.slogan ?? 'Votre santé, notre priorité';

  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [showPwd,  setShowPwd]  = useState(false);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');

  // 2FA
  const [needs2FA, setNeeds2FA] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const totpRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (needs2FA) totpRef.current?.focus();
  }, [needs2FA]);

  const handleTotpInput = (val: string) => {
    setTotpCode(val.replace(/\D/g, '').slice(0, 6));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (needs2FA) {
        const role = await verify2FA(totpCode);
        navigate(role === 'patient' ? '/portal' : '/dashboard');
      } else {
        const result = await login(email, password);
        if (result.requiresTwoFactor) {
          setNeeds2FA(true);
        } else {
          navigate(result.role === 'patient' ? '/portal' : '/dashboard');
        }
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || (needs2FA ? 'Code invalide. Vérifiez votre application TOTP.' : 'Email ou mot de passe incorrect.'));
      if (needs2FA) setTotpCode('');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (acc: typeof DEMO_ACCOUNTS[0]) => {
    setEmail(acc.email);
    setPassword(acc.pwd);
    setError('');
    setNeeds2FA(false);
    setTotpCode('');
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'white' }}>

      {/* ── Panel gauche — visuel ──────────────────────────────────────────── */}
      <div style={{
        flex: 1, position: 'relative', overflow: 'hidden',
        background: 'linear-gradient(155deg, var(--primary-900) 0%, var(--primary-700) 100%)',
      }}>
        <div style={{ position: 'absolute', inset: 0, background: `url(${HERO_PHOTO}) center/cover`, opacity: 0.2 }}/>
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.07 }}>
          <defs>
            <pattern id="hex" width="40" height="46" patternUnits="userSpaceOnUse">
              <polygon points="20,2 38,12 38,34 20,44 2,34 2,12" fill="none" stroke="white" strokeWidth="1"/>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#hex)"/>
        </svg>

        <div style={{ position: 'relative', zIndex: 1, padding: '52px 56px', display: 'flex', flexDirection: 'column', height: '100%' }}>
          {structureLogo
            ? <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <img src={structureLogo} alt={structureName} style={{ height: 36, objectFit: 'contain', filter: 'brightness(0) invert(1)' }}/>
                <span style={{ fontWeight: 800, fontSize: 20, color: 'white', letterSpacing: '-0.02em' }}>{structureName}</span>
              </div>
            : <Logo color="white" accent="var(--teal-300)"/>
          }

          <div style={{ marginTop: 'auto', marginBottom: 52 }}>
            <Badge tone="teal" size="md" style={{ marginBottom: 24 }}>Portail Patient</Badge>

            <h2 style={{
              fontSize: 42, fontWeight: 800, color: 'white',
              letterSpacing: '-0.03em', lineHeight: 1.1, marginBottom: 20, maxWidth: 460,
            }}>
              {slogan}
            </h2>

            <p style={{ fontSize: 16, color: 'rgba(255,255,255,0.72)', lineHeight: 1.65, maxWidth: 400, marginBottom: 44 }}>
              Consultez vos rendez-vous, prenez de nouveaux RDV et accédez à votre dossier médical depuis un seul espace.
            </p>

            <div style={{ display: 'flex', gap: 40 }}>
              {[{ v: '60+', l: 'Médecins' }, { v: '24/7', l: 'Urgences' }, { v: '98%', l: 'Satisfaction' }].map(s => (
                <div key={s.l}>
                  <div style={{ fontSize: 30, fontWeight: 800, color: 'white', letterSpacing: '-0.025em', lineHeight: 1 }}>{s.v}</div>
                  <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.6)', marginTop: 4 }}>{s.l}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Panel droit — formulaire ───────────────────────────────────────── */}
      <div style={{
        width: 520, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '48px 44px', overflowY: 'auto',
      }}>
        <div style={{ width: '100%', maxWidth: 400 }}>

          <div style={{ marginBottom: 36 }}>
            {structureLogo
              ? <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <img src={structureLogo} alt={structureName} style={{ height: 36, objectFit: 'contain' }}/>
                  <span style={{ fontWeight: 800, fontSize: 19, color: 'var(--primary-700)', letterSpacing: '-0.02em' }}>{structureName}</span>
                </div>
              : <Logo/>
            }
          </div>

          {/* Étape 1 : titre */}
          {!needs2FA && (
            <>
              <h1 style={{ fontSize: 28, fontWeight: 800, color: 'var(--neutral-900)', letterSpacing: '-0.025em', marginBottom: 8 }}>
                Bienvenue 👋
              </h1>
              <p style={{ color: 'var(--neutral-500)', fontSize: 14, marginBottom: 32, lineHeight: 1.5 }}>
                Connectez-vous pour accéder à votre espace personnel.
              </p>
            </>
          )}

          {/* Étape 2 : titre 2FA */}
          {needs2FA && (
            <div style={{ marginBottom: 32 }}>
              <div style={{
                width: 52, height: 52, borderRadius: 16, marginBottom: 20,
                background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <Icon name="shield" size={24} color="var(--primary-700)"/>
              </div>
              <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--neutral-900)', letterSpacing: '-0.025em', marginBottom: 8 }}>
                Vérification en deux étapes
              </h1>
              <p style={{ color: 'var(--neutral-500)', fontSize: 14, lineHeight: 1.5 }}>
                Entrez le code à 6 chiffres généré par votre application d'authentification (Google Authenticator, Authy…).
              </p>
            </div>
          )}

          {/* Erreur */}
          {error && (
            <div style={{ padding: '12px 16px', background: 'var(--danger-50)', border: '1px solid var(--danger-100)', borderRadius: 10, marginBottom: 20, display: 'flex', alignItems: 'center', gap: 10 }}>
              <Icon name="alert" size={16} color="var(--danger-600)"/>
              <span style={{ fontSize: 13, color: 'var(--danger-700)' }}>{error}</span>
            </div>
          )}

          {/* Formulaire */}
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

            {/* Champs email + mot de passe (étape 1) */}
            {!needs2FA && (
              <>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>Email</span>
                  <div style={{ display: 'flex', alignItems: 'center', background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 12, height: 46, padding: '0 14px', gap: 10, boxShadow: 'var(--shadow-xs)' }}>
                    <Icon name="mail" size={16} color="var(--neutral-400)"/>
                    <input
                      type="email" value={email} onChange={e => setEmail(e.target.value)}
                      placeholder="votre@email.sn" required
                      style={{ flex: 1, border: 'none', outline: 'none', fontSize: 14, background: 'transparent', fontFamily: 'inherit' }}
                    />
                  </div>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>Mot de passe</span>
                    <Link to="/forgot-password" style={{ fontSize: 12, color: 'var(--primary-700)', fontWeight: 600, textDecoration: 'none' }}>Oublié ?</Link>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 12, height: 46, padding: '0 14px', gap: 10, boxShadow: 'var(--shadow-xs)' }}>
                    <Icon name="shield" size={16} color="var(--neutral-400)"/>
                    <input
                      type={showPwd ? 'text' : 'password'} value={password}
                      onChange={e => setPassword(e.target.value)} required placeholder="••••••••"
                      style={{ flex: 1, border: 'none', outline: 'none', fontSize: 14, background: 'transparent', fontFamily: 'inherit' }}
                    />
                    <button type="button" onClick={() => setShowPwd(s => !s)}
                      style={{ color: 'var(--neutral-400)', padding: 4, background: 'none', border: 'none', cursor: 'pointer' }}>
                      <Icon name={showPwd ? 'x' : 'check'} size={16}/>
                    </button>
                  </div>
                </label>
              </>
            )}

            {/* Code TOTP (étape 2) */}
            {needs2FA && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>Code d'authentification</span>
                <input
                  ref={totpRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={totpCode}
                  onChange={e => handleTotpInput(e.target.value)}
                  placeholder="000000"
                  maxLength={6}
                  required
                  style={{
                    height: 60, border: '1.5px solid var(--neutral-200)', borderRadius: 12,
                    fontSize: 34, fontFamily: 'var(--font-mono)', fontWeight: 700,
                    letterSpacing: '0.3em', textAlign: 'center', outline: 'none',
                    background: 'white', boxShadow: 'var(--shadow-xs)', color: 'var(--neutral-900)',
                  }}
                />
                <div style={{ fontSize: 12, color: 'var(--neutral-400)', textAlign: 'center' }}>
                  Code valable 30 secondes
                </div>
              </div>
            )}

            <Button
              type="submit" variant="primary" size="lg" fullWidth
              loading={loading} iconRight="arrow-right"
              disabled={needs2FA && totpCode.length < 6}
              style={{ marginTop: 4 }}
            >
              {loading ? (needs2FA ? 'Vérification…' : 'Connexion…') : (needs2FA ? 'Vérifier le code' : 'Se connecter')}
            </Button>

            {needs2FA && (
              <button
                type="button"
                onClick={() => { setNeeds2FA(false); setTotpCode(''); setError(''); }}
                style={{ fontSize: 13, color: 'var(--neutral-500)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline', textAlign: 'center' }}
              >
                ← Retour à la connexion
              </button>
            )}
          </form>

          {/* Comptes de démo */}
          {!needs2FA && (
            <div style={{ marginTop: 28, padding: '16px', background: 'var(--sky-50)', borderRadius: 14, border: '1px solid var(--sky-200)' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary-700)', marginBottom: 10 }}>
                Comptes de démo
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {DEMO_ACCOUNTS.map(d => (
                  <button key={d.email} onClick={() => fillDemo(d)}
                    style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '8px 12px', borderRadius: 10,
                      border: '1px solid var(--sky-200)', background: 'white',
                      cursor: 'pointer', textAlign: 'left',
                    }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-900)' }}>{d.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 1 }}>{d.email}</div>
                    </div>
                    <Badge
                      tone={d.role === 'Admin' ? 'danger' : d.role === 'Médecin' ? 'primary' : 'success'}
                      size="xs"
                    >
                      {d.detail}
                    </Badge>
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--neutral-400)', marginTop: 8, textAlign: 'center' }}>
                Cliquez sur un compte pour le pré-remplir
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
