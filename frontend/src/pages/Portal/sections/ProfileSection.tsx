import { useState, useRef } from 'react';
import { Badge, Avatar, Button, Card } from '../../../components/ui';
import Icon from '../../../components/ui/Icon';
import { usePatientAuth } from '../../../context/PatientAuthContext';
import { useAuth } from '../../../context/AuthContext';
import { calcAge } from '../../../services/dashboard';

export default function ProfileSection() {
  const { user, profile, logout } = usePatientAuth();
  const { updateUser }            = useAuth();
  const age  = calcAge(profile?.dateOfBirth);
  const name = user ? `${user.firstName} ${user.lastName}` : '';
  const gLbl = profile?.gender === 'M' ? 'Homme' : profile?.gender === 'F' ? 'Femme' : '—';

  // ── Tabs ──────────────────────────────────────────────────────────────────
  type PTab = 'info' | 'medical' | 'security';
  const [ptab, setPtab] = useState<PTab>('info');

  // ── Édition infos personnelles ────────────────────────────────────────────
  const [editMode, setEditMode]   = useState(false);
  const [saving,   setSaving]     = useState(false);
  const [saveErr,  setSaveErr]    = useState('');
  const [saveOk,   setSaveOk]     = useState(false);
  const [pForm, setPForm] = useState({
    firstName: user?.firstName ?? '',
    lastName:  user?.lastName  ?? '',
    phone:     user?.phone     ?? '',
    addrStreet: profile?.address?.street  ?? '',
    addrCity:   profile?.address?.city    ?? 'Dakar',
    addrRegion: profile?.address?.region  ?? '',
    emergName:  profile?.emergencyContact?.name         ?? '',
    emergPhone: profile?.emergencyContact?.phone        ?? '',
    emergRel:   profile?.emergencyContact?.relationship ?? '',
  });
  const setPF = (k: keyof typeof pForm) => (v: string) => setPForm(f => ({ ...f, [k]: v }));

  // ── Upload avatar ─────────────────────────────────────────────────────────
  const avatarRef   = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { uploadMyAvatar } = await import('../../../services/portal');
      const r = await uploadMyAvatar(file);
      if (user) updateUser({ ...user, avatar: r.avatar });
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    setSaveErr(''); setSaving(true); setSaveOk(false);
    try {
      const { updatePersonalInfo } = await import('../../../services/portal');
      await updatePersonalInfo({
        firstName: pForm.firstName, lastName: pForm.lastName, phone: pForm.phone,
        address: { street: pForm.addrStreet, city: pForm.addrCity, region: pForm.addrRegion, country: profile?.address?.country ?? 'Sénégal' },
        emergencyContact: { name: pForm.emergName, phone: pForm.emergPhone, relationship: pForm.emergRel },
      });
      if (user) updateUser({ ...user, firstName: pForm.firstName, lastName: pForm.lastName, phone: pForm.phone });
      setSaveOk(true); setEditMode(false);
      setTimeout(() => setSaveOk(false), 3000);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setSaveErr(msg || 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  // ── Changement de mot de passe ────────────────────────────────────────────
  const [curPwd,  setCurPwd]  = useState('');
  const [newPwd,  setNewPwd]  = useState('');
  const [cfmPwd,  setCfmPwd]  = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdErr,    setPwdErr]    = useState('');
  const [pwdOk,     setPwdOk]     = useState(false);
  const [showCur,   setShowCur]   = useState(false);
  const [showNew2,  setShowNew2]  = useState(false);

  const handlePwdSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdErr(''); setPwdSaving(true); setPwdOk(false);
    if (newPwd.length < 8) { setPwdErr('Minimum 8 caractères.'); setPwdSaving(false); return; }
    if (!/[A-Z]/.test(newPwd)) { setPwdErr('Au moins une majuscule requise.'); setPwdSaving(false); return; }
    if (!/[0-9]/.test(newPwd)) { setPwdErr('Au moins un chiffre requis.'); setPwdSaving(false); return; }
    if (newPwd !== cfmPwd) { setPwdErr('Les mots de passe ne correspondent pas.'); setPwdSaving(false); return; }
    try {
      const { changeMyPassword } = await import('../../../services/portal');
      const r = await changeMyPassword(newPwd, curPwd);
      localStorage.setItem('mc_token', r.token);
      updateUser(r.user);
      setCurPwd(''); setNewPwd(''); setCfmPwd('');
      setPwdOk(true);
      setTimeout(() => setPwdOk(false), 4000);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setPwdErr(msg || 'Erreur lors du changement de mot de passe.');
    } finally {
      setPwdSaving(false);
    }
  };

  const PROFILE_TABS = [
    { id: 'info',     label: 'Mes informations', icon: 'user'    },
    { id: 'medical',  label: 'Dossier médical',  icon: 'activity'},
    { id: 'security', label: 'Sécurité',         icon: 'shield'  },
  ];

  return (
    <div style={{ padding: '24px 32px 40px', maxWidth: 860 }}>
      {/* Header profil */}
      <Card padding={20} style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <div style={{ position: 'relative' }}>
            <Avatar name={name} src={user?.avatar} size={68}/>
            <button onClick={() => avatarRef.current?.click()}
              style={{ position: 'absolute', bottom: 0, right: -2, width: 22, height: 22, borderRadius: '50%', background: 'var(--primary-600)', border: '2px solid white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {uploading ? <span style={{ fontSize: 8, color: 'white' }}>…</span> : <Icon name="plus" size={10} color="white"/>}
            </button>
            <input ref={avatarRef} type="file" accept="image/*" onChange={handleAvatarUpload} style={{ display: 'none' }}/>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>{name}</h2>
              {profile?.isVip && <Badge tone="primary" size="sm">VIP</Badge>}
            </div>
            <div style={{ fontSize: 13, color: 'var(--neutral-500)' }}>
              {age > 0 ? `${age} ans` : '—'} · {gLbl}
              {profile?.bloodGroup ? ` · Groupe ${profile.bloodGroup}` : ''}
              {profile?.patientId && <span style={{ fontFamily: 'var(--font-mono)', marginLeft: 10, color: 'var(--neutral-400)', fontSize: 11.5 }}>{profile.patientId}</span>}
            </div>
          </div>
          {saveOk && <Badge tone="success" size="sm" icon="check">Sauvegardé</Badge>}
          <button onClick={logout} style={{ padding: '7px 14px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 12.5, color: 'var(--neutral-600)', fontWeight: 600 }}>
            Déconnexion
          </button>
        </div>
      </Card>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20 }}>
        {PROFILE_TABS.map(t => (
          <button key={t.id} onClick={() => setPtab(t.id as PTab)} style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '9px 16px', borderRadius: 9, border: 'none', cursor: 'pointer',
            background: ptab === t.id ? 'var(--primary-600)' : 'white',
            color: ptab === t.id ? 'white' : 'var(--neutral-600)',
            fontWeight: ptab === t.id ? 700 : 500, fontSize: 13.5,
            boxShadow: ptab === t.id ? '0 2px 8px rgba(30,64,175,0.3)' : '0 1px 2px rgba(0,0,0,0.05)',
          }}>
            <Icon name={t.icon} size={14} color={ptab === t.id ? 'white' : 'var(--neutral-500)'}/>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Tab : Mes informations ── */}
      {ptab === 'info' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {saveErr && (
            <div style={{ padding: '10px 14px', background: 'var(--danger-50)', border: '1px solid var(--danger-100)', borderRadius: 10, fontSize: 13, color: 'var(--danger-700)' }}>
              {saveErr}
            </div>
          )}

          <Card padding={20}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em' }}>INFORMATIONS PERSONNELLES</div>
              {!editMode
                ? <Button variant="secondary" size="xs" icon="edit" onClick={() => setEditMode(true)}>Modifier</Button>
                : <div style={{ display: 'flex', gap: 8 }}>
                    <Button variant="secondary" size="xs" onClick={() => setEditMode(false)}>Annuler</Button>
                    <Button variant="primary" size="xs" loading={saving} onClick={handleSave}>Enregistrer</Button>
                  </div>
              }
            </div>

            {!editMode
              ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0 }}>
                  {[
                    { l: 'Prénom',    v: user?.firstName },
                    { l: 'Nom',      v: user?.lastName },
                    { l: 'Email',     v: user?.email },
                    { l: 'Téléphone', v: user?.phone || '—' },
                    { l: 'Ville',     v: profile?.address?.city || '—' },
                    { l: 'Adresse',   v: profile?.address?.street || '—' },
                  ].map(r => (
                    <div key={r.l} style={{ padding: '10px 0', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', paddingRight: 20 }}>
                      <span style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>{r.l}</span>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{r.v}</span>
                    </div>
                  ))}
                </div>
              )
              : (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  {[
                    { l: 'Prénom',    k: 'firstName' as const, ph: 'Prénom' },
                    { l: 'Nom',      k: 'lastName'  as const, ph: 'Nom' },
                    { l: 'Téléphone', k: 'phone'     as const, ph: '+221 77...' },
                    { l: 'Ville',     k: 'addrCity'  as const, ph: 'Dakar' },
                    { l: 'Adresse',   k: 'addrStreet' as const, ph: 'Rue, quartier...' },
                    { l: 'Région',    k: 'addrRegion' as const, ph: 'Région' },
                  ].map(f => (
                    <label key={f.k} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)' }}>{f.l}</span>
                      <input value={pForm[f.k]} onChange={e => setPF(f.k)(e.target.value)} placeholder={f.ph}
                        style={{ border: '1.5px solid var(--neutral-200)', borderRadius: 9, padding: '8px 12px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit' }}
                      />
                    </label>
                  ))}
                </div>
              )
            }
          </Card>

          {/* Contact urgence */}
          <Card padding={20}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em' }}>CONTACT D'URGENCE</div>
            </div>
            {!editMode
              ? (
                <div>
                  {[
                    { l: 'Nom',      v: profile?.emergencyContact?.name || '—' },
                    { l: 'Tél.',     v: profile?.emergencyContact?.phone || '—' },
                    { l: 'Relation', v: profile?.emergencyContact?.relationship || '—' },
                  ].map(r => (
                    <div key={r.l} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--neutral-100)' }}>
                      <span style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>{r.l}</span>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{r.v}</span>
                    </div>
                  ))}
                </div>
              )
              : (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                  {[
                    { l: 'Nom',      k: 'emergName'  as const },
                    { l: 'Tél.',     k: 'emergPhone' as const },
                    { l: 'Relation', k: 'emergRel'   as const },
                  ].map(f => (
                    <label key={f.k} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)' }}>{f.l}</span>
                      <input value={pForm[f.k]} onChange={e => setPF(f.k)(e.target.value)}
                        style={{ border: '1.5px solid var(--neutral-200)', borderRadius: 9, padding: '8px 12px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit' }}
                      />
                    </label>
                  ))}
                </div>
              )
            }
          </Card>
        </div>
      )}

      {/* ── Tab : Dossier médical (lecture seule) ── */}
      {ptab === 'medical' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card padding={20}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 16 }}>INFORMATIONS MÉDICALES</div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
              {profile?.bloodGroup && <Badge tone="danger" size="md" icon="activity">Groupe {profile.bloodGroup}</Badge>}
            </div>
            {profile?.allergies && profile.allergies.length > 0 && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 8 }}>ALLERGIES</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {profile.allergies.map(a => <Badge key={a} tone="danger" size="sm" icon="alert">{a}</Badge>)}
                </div>
              </div>
            )}
            {profile?.chronicConditions && profile.chronicConditions.length > 0 && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 8 }}>CONDITIONS CHRONIQUES</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {profile.chronicConditions.map(c => <Badge key={c} tone="warning" size="sm">{c}</Badge>)}
                </div>
              </div>
            )}
            {(!profile?.allergies?.length && !profile?.chronicConditions?.length && !profile?.bloodGroup) && (
              <div style={{ fontSize: 13, color: 'var(--neutral-400)' }}>Aucune information médicale renseignée</div>
            )}
            <div style={{ marginTop: 12, padding: '10px 14px', background: 'var(--primary-50)', borderRadius: 8, fontSize: 12.5, color: 'var(--primary-700)' }}>
              Pour modifier vos informations médicales, veuillez contacter votre médecin.
            </div>
          </Card>

          <Card padding={20}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 16 }}>ASSURANCE</div>
            {profile?.insurance?.provider
              ? (
                <>
                  {[
                    { l: 'Assureur',    v: profile.insurance.provider },
                    { l: 'N° membre',   v: profile.insurance.memberId || '—' },
                    { l: 'Couverture',  v: `${profile.insurance.coverage}%` },
                  ].map(r => (
                    <div key={r.l} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--neutral-100)' }}>
                      <span style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>{r.l}</span>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{r.v}</span>
                    </div>
                  ))}
                </>
              )
              : <div style={{ fontSize: 13, color: 'var(--neutral-400)' }}>Aucune assurance renseignée</div>
            }
          </Card>
        </div>
      )}

      {/* ── Tab : Sécurité ── */}
      {ptab === 'security' && (
        <Card padding={24}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 20 }}>CHANGER LE MOT DE PASSE</div>

          {pwdOk && (
            <div style={{ padding: '10px 14px', background: 'var(--teal-50)', border: '1px solid var(--teal-200)', borderRadius: 10, marginBottom: 16, fontSize: 13, color: 'var(--teal-700)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Icon name="check" size={14} color="var(--teal-600)"/>
              Mot de passe modifié avec succès.
            </div>
          )}
          {pwdErr && (
            <div style={{ padding: '10px 14px', background: 'var(--danger-50)', border: '1px solid var(--danger-100)', borderRadius: 10, marginBottom: 16, fontSize: 13, color: 'var(--danger-700)' }}>
              {pwdErr}
            </div>
          )}

          <form onSubmit={handlePwdSave} style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 420 }}>
            {[
              { l: 'Mot de passe actuel', v: curPwd, set: setCurPwd, show: showCur, setShow: setShowCur },
              { l: 'Nouveau mot de passe',  v: newPwd, set: setNewPwd, show: showNew2, setShow: setShowNew2 },
            ].map(f => (
              <label key={f.l} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>{f.l}</span>
                <div style={{ display: 'flex', alignItems: 'center', border: '1.5px solid var(--neutral-200)', borderRadius: 11, height: 44, padding: '0 12px', gap: 8 }}>
                  <Icon name="shield" size={15} color="var(--neutral-400)"/>
                  <input type={f.show ? 'text' : 'password'} value={f.v} onChange={e => f.set(e.target.value)} required
                    placeholder="••••••••"
                    style={{ flex: 1, border: 'none', outline: 'none', fontSize: 14, background: 'transparent', fontFamily: 'inherit' }}
                  />
                  <button type="button" onClick={() => f.setShow(s => !s)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-400)', padding: 2 }}>
                    <Icon name={f.show ? 'x' : 'check'} size={14}/>
                  </button>
                </div>
              </label>
            ))}

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>Confirmer le nouveau mot de passe</span>
              <div style={{ display: 'flex', alignItems: 'center', border: `1.5px solid ${cfmPwd && cfmPwd !== newPwd ? 'var(--danger-300)' : 'var(--neutral-200)'}`, borderRadius: 11, height: 44, padding: '0 12px', gap: 8 }}>
                <Icon name="shield" size={15} color="var(--neutral-400)"/>
                <input type="password" value={cfmPwd} onChange={e => setCfmPwd(e.target.value)} required
                  placeholder="••••••••"
                  style={{ flex: 1, border: 'none', outline: 'none', fontSize: 14, background: 'transparent', fontFamily: 'inherit' }}
                />
              </div>
            </label>

            <Button type="submit" variant="primary" size="md" loading={pwdSaving} style={{ marginTop: 4, alignSelf: 'flex-start', minWidth: 200 }}>
              {pwdSaving ? 'Enregistrement…' : 'Changer le mot de passe'}
            </Button>

            <div style={{ fontSize: 12, color: 'var(--neutral-400)', lineHeight: 1.5 }}>
              8+ caractères · majuscule · chiffre · caractère spécial
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}

// ── Section Mes documents ─────────────────────────────────────────────────────

