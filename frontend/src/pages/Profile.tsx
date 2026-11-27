import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { updateMyProfile, uploadMyAvatar, getMyDoctorProfile, updateMyDoctorProfile } from '../services/staff';
import { api } from '../services/api';
import { Doctor, Department, DoctorAvailability } from '../types';
import Icon from '../components/ui/Icon';

// ── Helpers ───────────────────────────────────────────────────────────────────

const input: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 8, border: '1px solid var(--neutral-200)',
  fontSize: 14, color: 'var(--neutral-900)', outline: 'none', width: '100%',
  boxSizing: 'border-box', background: 'white',
};

const grid2: React.CSSProperties = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 };

const Field: React.FC<{ label: string; required?: boolean; hint?: string; children: React.ReactNode }> = ({ label, required, hint, children }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>
      {label}{required && <span style={{ color: '#DC2626', marginLeft: 2 }}>*</span>}
    </label>
    {children}
    {hint && <p style={{ margin: 0, fontSize: 12, color: 'var(--neutral-500)' }}>{hint}</p>}
  </div>
);

const DAYS_FR: Record<string, string> = {
  monday: 'Lun', tuesday: 'Mar', wednesday: 'Mer', thursday: 'Jeu',
  friday: 'Ven', saturday: 'Sam', sunday: 'Dim',
};
const DAYS_ORDER = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

function initials(firstName?: string, lastName?: string) {
  return `${firstName?.[0] ?? ''}${lastName?.[0] ?? ''}`.toUpperCase() || '?';
}

// ── Disponibilités ────────────────────────────────────────────────────────────

const AvailabilityEditor: React.FC<{
  value: DoctorAvailability[];
  onChange: (v: DoctorAvailability[]) => void;
}> = ({ value, onChange }) => {
  const set = (i: number, patch: Partial<DoctorAvailability>) =>
    onChange(value.map((d, idx) => idx === i ? { ...d, ...patch } : d));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {value.map((d, i) => (
        <div key={d.day} style={{
          display: 'grid', gridTemplateColumns: '80px 1fr 1fr 1fr auto', gap: 8, alignItems: 'center',
          padding: '10px 14px', borderRadius: 8,
          background: d.isAvailable ? '#F0FDF4' : 'var(--neutral-50)',
          border: `1px solid ${d.isAvailable ? '#BBF7D0' : 'var(--neutral-200)'}`,
        }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>
            <input type="checkbox" checked={d.isAvailable} onChange={e => set(i, { isAvailable: e.target.checked })}
              style={{ width: 14, height: 14, cursor: 'pointer' }} />
            {DAYS_FR[d.day]}
          </label>
          {(['startTime', 'endTime'] as const).map(k => (
            <div key={k}>
              <label style={{ fontSize: 11, color: 'var(--neutral-500)', display: 'block', marginBottom: 2 }}>
                {k === 'startTime' ? 'Début' : 'Fin'}
              </label>
              <input type="time" value={d[k]} disabled={!d.isAvailable}
                onChange={e => set(i, { [k]: e.target.value })}
                style={{ ...input, padding: '6px 8px', fontSize: 13, opacity: d.isAvailable ? 1 : 0.4 }} />
            </div>
          ))}
          <div>
            <label style={{ fontSize: 11, color: 'var(--neutral-500)', display: 'block', marginBottom: 2 }}>Créneaux</label>
            <select value={d.slotDuration} disabled={!d.isAvailable}
              onChange={e => set(i, { slotDuration: Number(e.target.value) })}
              style={{ ...input, padding: '6px 8px', fontSize: 13, opacity: d.isAvailable ? 1 : 0.4 }}>
              {[15, 20, 30, 45, 60].map(v => <option key={v} value={v}>{v < 60 ? `${v} min` : '1 h'}</option>)}
            </select>
          </div>
          <span style={{ fontSize: 11, fontWeight: 600, color: d.isAvailable ? '#16A34A' : 'var(--neutral-400)' }}>
            {d.isAvailable ? 'Ouvert' : 'Fermé'}
          </span>
        </div>
      ))}
    </div>
  );
};

// ── Toast ─────────────────────────────────────────────────────────────────────

const Toast: React.FC<{ msg: string; success?: boolean }> = ({ msg, success = true }) => (
  <div style={{
    position: 'fixed', bottom: 24, right: 24, zIndex: 2000,
    padding: '12px 20px', borderRadius: 10,
    background: success ? '#0F172A' : '#DC2626',
    color: 'white', fontSize: 14, fontWeight: 600,
    boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
  }}>{msg}</div>
);

// ── Page principale ───────────────────────────────────────────────────────────

type Tab = 'info' | 'pro' | 'security';

const Profile: React.FC = () => {
  const { user, updateUser } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<Tab>('info');
  const [toast, setToast]       = useState<{ msg: string; success: boolean } | null>(null);
  const [saving, setSaving]     = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarFile, setAvatarFile]       = useState<File | null>(null);

  // Infos perso
  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName,  setLastName]  = useState(user?.lastName  ?? '');
  const [phone,     setPhone]     = useState(user?.phone     ?? '');

  // Profil médecin
  const [doctor,      setDoctor]   = useState<Doctor | null>(null);
  const [departments, setDepts]    = useState<Department[]>([]);
  const [specialty,   setSpecialty] = useState('');
  const [bio,         setBio]       = useState('');
  const [experience,  setExperience] = useState('');
  const [consultFee,  setConsultFee] = useState('');
  const [teleconsFee, setTeleconsFee] = useState('');
  const [department,  setDepartment] = useState('');
  const [availability, setAvailability] = useState<DoctorAvailability[]>([]);

  // Sécurité
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd,     setNewPwd]     = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd,     setShowNewPwd]     = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);

  const showToast = (msg: string, success = true) => {
    setToast({ msg, success });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (user?.role !== 'doctor') return;
    Promise.all([
      getMyDoctorProfile(),
      api.get('/departments').then(r => r.data),
    ]).then(([docRes, deptRes]) => {
      const doc: Doctor = docRes.doctor;
      setDoctor(doc);
      setSpecialty(doc.specialty ?? '');
      setBio(doc.bio ?? '');
      setExperience(doc.experience?.toString() ?? '');
      setConsultFee(doc.consultationFee?.toString() ?? '');
      setTeleconsFee(doc.teleconsultationFee?.toString() ?? '');
      setDepartment((doc.department as any)?._id ?? (doc.department as unknown as string) ?? '');
      setAvailability(doc.availability ?? []);
      setDepts(deptRes.departments ?? []);
    }).catch(console.error);
  }, [user?.role]);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFile(file);
    const reader = new FileReader();
    reader.onload = ev => setAvatarPreview(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleSaveInfo = async () => {
    setSaving(true);
    try {
      if (avatarFile) {
        const { avatar } = await uploadMyAvatar(avatarFile);
        updateUser({ ...user!, avatar });
        setAvatarFile(null);
      }
      const { user: updated } = await updateMyProfile({ firstName, lastName, phone });
      updateUser(updated);
      showToast('Informations mises à jour.');
    } catch (e: any) {
      showToast(e.response?.data?.message ?? 'Erreur lors de la sauvegarde.', false);
    } finally { setSaving(false); }
  };

  const handleSavePro = async () => {
    if (!doctor) return;
    setSaving(true);
    try {
      const { doctor: updated } = await updateMyDoctorProfile(doctor._id, {
        specialty, bio,
        experience: experience ? Number(experience) : 0,
        consultationFee: consultFee ? Number(consultFee) : undefined,
        teleconsultationFee: teleconsFee ? Number(teleconsFee) : undefined,
        department,
        availability,
      });
      setDoctor(updated);
      showToast('Profil médecin mis à jour.');
    } catch (e: any) {
      showToast(e.response?.data?.message ?? 'Erreur lors de la sauvegarde.', false);
    } finally { setSaving(false); }
  };

  const handleSaveSecurity = async () => {
    if (newPwd !== confirmPwd) { showToast('Les mots de passe ne correspondent pas.', false); return; }
    if (newPwd.length < 8) { showToast('Le mot de passe doit comporter au moins 8 caractères.', false); return; }
    setSaving(true);
    try {
      await api.patch('/auth/change-password', { currentPassword: currentPwd, newPassword: newPwd });
      setCurrentPwd(''); setNewPwd(''); setConfirmPwd('');
      showToast('Mot de passe modifié avec succès.');
    } catch (e: any) {
      showToast(e.response?.data?.message ?? 'Erreur lors du changement.', false);
    } finally { setSaving(false); }
  };

  if (!user) return null;

  const tabs: { id: Tab; label: string }[] = [
    { id: 'info', label: 'Mes informations' },
    ...(user.role === 'doctor' ? [{ id: 'pro' as Tab, label: 'Profil médecin' }] : []),
    { id: 'security', label: 'Sécurité' },
  ];

  const avatarSrc = avatarPreview ?? user.avatar ?? null;
  const userInitials = initials(user.firstName, user.lastName);

  const roleLabel: Record<string, string> = {
    admin: 'Administrateur', doctor: 'Médecin', staff: 'Personnel',
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'auto', background: 'var(--neutral-50)' }}>

      {/* Header */}
      <div style={{ padding: '24px 28px 0', background: 'white', borderBottom: '1px solid var(--neutral-100)' }}>
        <h1 style={{ margin: '0 0 4px', fontSize: 22, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--neutral-900)' }}>
          Mon profil
        </h1>
        <p style={{ margin: '0 0 20px', fontSize: 14, color: 'var(--neutral-500)' }}>
          Gérez vos informations personnelles et vos préférences
        </p>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 0 }}>
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              padding: '10px 20px', background: 'none', border: 'none', cursor: 'pointer',
              fontSize: 14, fontWeight: tab === t.id ? 700 : 500,
              color: tab === t.id ? 'var(--primary-700)' : 'var(--neutral-500)',
              borderBottom: `2px solid ${tab === t.id ? 'var(--primary-700)' : 'transparent'}`,
              transition: 'all .15s',
            }}>{t.label}</button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div style={{ padding: 28, maxWidth: 760 }}>

        {/* ── Tab : Mes informations ── */}
        {tab === 'info' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

            {/* Avatar card */}
            <div style={{ background: 'white', borderRadius: 12, border: '1px solid var(--neutral-100)', padding: 24, display: 'flex', alignItems: 'center', gap: 24 }}>
              <div style={{ position: 'relative', flexShrink: 0 }}>
                {avatarSrc ? (
                  <img src={avatarSrc} alt="avatar" style={{ width: 84, height: 84, borderRadius: '50%', objectFit: 'cover', border: '3px solid var(--neutral-100)' }} />
                ) : (
                  <div style={{
                    width: 84, height: 84, borderRadius: '50%', background: 'var(--primary-700)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: 'white', fontWeight: 800, fontSize: 28, border: '3px solid var(--neutral-100)',
                  }}>{userInitials}</div>
                )}
                <button onClick={() => fileRef.current?.click()} style={{
                  position: 'absolute', bottom: 0, right: 0, width: 28, height: 28,
                  borderRadius: '50%', background: 'var(--primary-700)', border: '2px solid white',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 13, color: 'white',
                }} title="Changer la photo">✏️</button>
                <input ref={fileRef} type="file" accept="image/jpg,image/jpeg,image/png,image/webp"
                  style={{ display: 'none' }} onChange={handleAvatarChange} />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 18, color: 'var(--neutral-900)' }}>{user.firstName} {user.lastName}</div>
                <div style={{ fontSize: 14, color: 'var(--neutral-500)', marginTop: 2 }}>{user.email}</div>
                <div style={{ marginTop: 8, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 10px', borderRadius: 20, background: 'var(--primary-50)', border: '1px solid var(--primary-100)' }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--primary-700)' }}>{roleLabel[user.role] ?? user.role}</span>
                </div>
                {avatarFile && (
                  <div style={{ marginTop: 6, fontSize: 12, color: '#0D9488', fontWeight: 600 }}>
                    Nouvelle photo prête — cliquez sur "Enregistrer" pour appliquer
                  </div>
                )}
                <div style={{ marginTop: 4, fontSize: 11, color: 'var(--neutral-400)' }}>JPG, PNG, WebP — 4 Mo max</div>
              </div>
            </div>

            {/* Formulaire perso */}
            <div style={{ background: 'white', borderRadius: 12, border: '1px solid var(--neutral-100)', padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--neutral-900)' }}>Informations personnelles</h2>
              <div style={grid2}>
                <Field label="Prénom" required>
                  <input style={input} value={firstName} onChange={e => setFirstName(e.target.value)} placeholder="Amadou" />
                </Field>
                <Field label="Nom" required>
                  <input style={input} value={lastName} onChange={e => setLastName(e.target.value)} placeholder="Diallo" />
                </Field>
              </div>
              <Field label="Téléphone">
                <input style={input} value={phone} onChange={e => setPhone(e.target.value)} placeholder="+221 77 000 00 00" />
              </Field>
              <Field label="Email">
                <input style={{ ...input, background: 'var(--neutral-50)', color: 'var(--neutral-500)' }}
                  value={user.email} readOnly />
              </Field>

              <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
                <button onClick={handleSaveInfo} disabled={saving} style={{
                  padding: '10px 24px', borderRadius: 10, background: 'var(--primary-700)',
                  color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 14,
                  opacity: saving ? 0.7 : 1,
                }}>
                  {saving ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── Tab : Profil médecin ── */}
        {tab === 'pro' && user.role === 'doctor' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

            <div style={{ background: 'white', borderRadius: 12, border: '1px solid var(--neutral-100)', padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--neutral-900)' }}>Informations médicales</h2>
              <div style={grid2}>
                <Field label="Spécialité" required>
                  <input style={input} value={specialty} onChange={e => setSpecialty(e.target.value)} placeholder="Cardiologie" />
                </Field>
                <Field label="Département">
                  <select style={input} value={department} onChange={e => setDepartment(e.target.value)}>
                    <option value="">— Sélectionner —</option>
                    {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
                  </select>
                </Field>
              </div>
              <div style={grid2}>
                <Field label="Tarif consultation (FCFA)">
                  <input style={input} type="number" value={consultFee} onChange={e => setConsultFee(e.target.value)} placeholder="15000" />
                </Field>
                <Field label="Tarif téléconsultation (FCFA)">
                  <input style={input} type="number" value={teleconsFee} onChange={e => setTeleconsFee(e.target.value)} placeholder="10000" />
                </Field>
              </div>
              <Field label="Années d'expérience">
                <input style={{ ...input, maxWidth: 200 }} type="number" value={experience}
                  onChange={e => setExperience(e.target.value)} placeholder="5" />
              </Field>
              <Field label="Biographie">
                <textarea style={{ ...input, height: 90, resize: 'vertical' }} value={bio}
                  onChange={e => setBio(e.target.value)} placeholder="Présentation courte..." />
              </Field>
            </div>

            <div style={{ background: 'white', borderRadius: 12, border: '1px solid var(--neutral-100)', padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--neutral-900)' }}>Disponibilités</h2>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--neutral-500)' }}>Configurez vos horaires de consultation par jour de la semaine.</p>
              {availability.length > 0 ? (
                <AvailabilityEditor
                  value={DAYS_ORDER.map(day => availability.find(a => a.day === day) ?? { day, startTime: '08:00', endTime: '17:00', slotDuration: 30, isAvailable: false })}
                  onChange={setAvailability}
                />
              ) : (
                <div style={{ color: 'var(--neutral-400)', fontSize: 13 }}>Chargement…</div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={handleSavePro} disabled={saving} style={{
                padding: '10px 24px', borderRadius: 10, background: 'var(--primary-700)',
                color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 14,
                opacity: saving ? 0.7 : 1,
              }}>
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </div>
        )}

        {/* ── Tab : Sécurité ── */}
        {tab === 'security' && (
          <div style={{ background: 'white', borderRadius: 12, border: '1px solid var(--neutral-100)', padding: 24, display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 480 }}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--neutral-900)' }}>Changer le mot de passe</h2>

            <Field label="Mot de passe actuel">
              <div style={{ position: 'relative' }}>
                <input style={{ ...input, paddingRight: 40 }} type={showCurrentPwd ? 'text' : 'password'}
                  value={currentPwd} onChange={e => setCurrentPwd(e.target.value)}
                  placeholder="••••••••" autoComplete="current-password" />
                <button type="button" onClick={() => setShowCurrentPwd(v => !v)} style={{
                  position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-400)', padding: 2, lineHeight: 0,
                }}>
                  <Icon name={showCurrentPwd ? 'eye-off' : 'eye'} size={17} />
                </button>
              </div>
            </Field>

            <Field label="Nouveau mot de passe" hint="Au moins 8 caractères">
              <div style={{ position: 'relative' }}>
                <input style={{ ...input, paddingRight: 40 }} type={showNewPwd ? 'text' : 'password'}
                  value={newPwd} onChange={e => setNewPwd(e.target.value)}
                  placeholder="••••••••" autoComplete="new-password" />
                <button type="button" onClick={() => setShowNewPwd(v => !v)} style={{
                  position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-400)', padding: 2, lineHeight: 0,
                }}>
                  <Icon name={showNewPwd ? 'eye-off' : 'eye'} size={17} />
                </button>
              </div>
            </Field>

            <Field label="Confirmer le mot de passe">
              <div style={{ position: 'relative' }}>
                <input style={{
                  ...input, paddingRight: 40,
                  borderColor: confirmPwd && confirmPwd !== newPwd ? '#DC2626' : 'var(--neutral-200)',
                }} type={showConfirmPwd ? 'text' : 'password'}
                  value={confirmPwd} onChange={e => setConfirmPwd(e.target.value)}
                  placeholder="••••••••" autoComplete="new-password" />
                <button type="button" onClick={() => setShowConfirmPwd(v => !v)} style={{
                  position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-400)', padding: 2, lineHeight: 0,
                }}>
                  <Icon name={showConfirmPwd ? 'eye-off' : 'eye'} size={17} />
                </button>
              </div>
              {confirmPwd && confirmPwd !== newPwd && (
                <span style={{ fontSize: 12, color: '#DC2626' }}>Les mots de passe ne correspondent pas</span>
              )}
            </Field>

            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
              <button onClick={handleSaveSecurity} disabled={saving || !newPwd} style={{
                padding: '10px 24px', borderRadius: 10, background: 'var(--primary-700)',
                color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 14,
                opacity: saving || !newPwd ? 0.6 : 1,
              }}>
                {saving ? 'Modification…' : 'Modifier le mot de passe'}
              </button>
            </div>
          </div>
        )}
      </div>

      {toast && <Toast msg={toast.msg} success={toast.success} />}
    </div>
  );
};

export default Profile;
