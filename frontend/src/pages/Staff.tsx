import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import {
  adminGetAllDoctors, adminCreateDoctor, adminUpdateDoctor,
  adminDeleteDoctor, adminReactivateDoctor, adminResendDoctorEmail,
  adminGetAllStaff, adminCreateStaff, adminUpdateStaff,
  adminDeleteStaff, adminReactivateStaff, adminResendStaffEmail,
  getAllRoles,
} from '../services/staff';
import { Doctor, User, StaffRole, Department } from '../types';
import { usePermissions } from '../hooks/usePermissions';
import { useCurrencySymbol } from '../context/SettingsContext';

// ── Helpers ───────────────────────────────────────────────────────────────────

function initials(u?: { firstName?: string; lastName?: string }) {
  if (!u) return '?';
  return `${u.firstName?.[0] ?? ''}${u.lastName?.[0] ?? ''}`.toUpperCase();
}

function avatarUrl(avatar?: string) {
  if (!avatar) return null;
  return avatar.startsWith('http') ? avatar : avatar;
}

// ── Avatar circle ─────────────────────────────────────────────────────────────

const Avatar: React.FC<{
  src?: string | null; name?: string; size?: number; color?: string;
}> = ({ src, name = '?', size = 40, color = '#1E40AF' }) => {
  if (src) return (
    <img src={src} alt={name} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
  );
  const bg = color;
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%', background: bg,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      color: 'white', fontWeight: 700, fontSize: size * 0.36, flexShrink: 0,
    }}>
      {(name || '?').slice(0, 2).toUpperCase()}
    </div>
  );
};

// ── Badge rôle ────────────────────────────────────────────────────────────────

const RoleBadge: React.FC<{ role: StaffRole | null; fallback?: string }> = ({ role, fallback }) => {
  const color = role?.color ?? '#64748B';
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 10px',
      borderRadius: 20, background: `${color}18`, border: `1px solid ${color}30`,
      fontSize: 12, fontWeight: 600, color,
    }}>
      <span style={{ width: 7, height: 7, borderRadius: '50%', background: color, flexShrink: 0 }} />
      {role?.name ?? fallback ?? '—'}
    </span>
  );
};

// ── Statut badge ──────────────────────────────────────────────────────────────

const StatusBadge: React.FC<{ active: boolean }> = ({ active }) => (
  <span style={{
    display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 10px',
    borderRadius: 20, background: active ? '#DCFCE7' : '#FEE2E2',
    fontSize: 12, fontWeight: 600, color: active ? '#16A34A' : '#DC2626',
    border: `1px solid ${active ? '#BBF7D0' : '#FECACA'}`,
  }}>
    <span style={{ width: 6, height: 6, borderRadius: '50%', background: active ? '#16A34A' : '#DC2626' }} />
    {active ? 'Actif' : 'Inactif'}
  </span>
);

// ── Modal shell ───────────────────────────────────────────────────────────────

const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }> = ({ title, onClose, children, wide }) => (
  <div style={{
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000,
    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
  }} onClick={e => e.target === e.currentTarget && onClose()}>
    <div style={{
      background: 'white', borderRadius: 16, width: '100%',
      maxWidth: wide ? 760 : 560, maxHeight: '90vh', overflow: 'auto',
      boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
    }}>
      <div style={{ padding: '24px 28px 20px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--neutral-900)' }}>{title}</h2>
        <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 20, color: 'var(--neutral-400)', lineHeight: 1 }}>✕</button>
      </div>
      <div style={{ padding: '24px 28px' }}>{children}</div>
    </div>
  </div>
);

// ── Champ de formulaire ───────────────────────────────────────────────────────

const Field: React.FC<{
  label: string; required?: boolean;
  children: React.ReactNode; hint?: string;
}> = ({ label, required, children, hint }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>
      {label}{required && <span style={{ color: '#DC2626', marginLeft: 2 }}>*</span>}
    </label>
    {children}
    {hint && <p style={{ margin: 0, fontSize: 12, color: 'var(--neutral-500)' }}>{hint}</p>}
  </div>
);

const input: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 8, border: '1px solid var(--neutral-200)',
  fontSize: 14, color: 'var(--neutral-900)', outline: 'none', width: '100%', boxSizing: 'border-box',
  background: 'white',
};

const grid2: React.CSSProperties = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 };

// ── Onglets du formulaire ─────────────────────────────────────────────────────

const Steps: React.FC<{ steps: string[]; current: number; onChange: (i: number) => void }> = ({ steps, current, onChange }) => (
  <div style={{ display: 'flex', gap: 0, marginBottom: 24, borderBottom: '2px solid var(--neutral-100)' }}>
    {steps.map((s, i) => (
      <button key={i} onClick={() => onChange(i)} style={{
        padding: '10px 18px', background: 'none', border: 'none', cursor: 'pointer',
        fontSize: 13.5, fontWeight: i === current ? 700 : 500,
        color: i === current ? '#1E40AF' : 'var(--neutral-500)',
        borderBottom: `2px solid ${i === current ? '#1E40AF' : 'transparent'}`,
        marginBottom: -2, transition: 'all .15s',
      }}>
        <span style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 20, height: 20, borderRadius: '50%', marginRight: 7, fontSize: 11, fontWeight: 700,
          background: i === current ? '#1E40AF' : i < current ? '#0D9488' : 'var(--neutral-200)',
          color: i <= current ? 'white' : 'var(--neutral-500)',
        }}>{i < current ? '✓' : i + 1}</span>
        {s}
      </button>
    ))}
  </div>
);

// ── Formulaire création médecin ───────────────────────────────────────────────

interface DoctorFormData {
  firstName: string; lastName: string; email: string; phone: string;
  specialty: string; department: string; licenseNumber: string;
  consultationFee: string; teleconsultationFee: string;
  experience: string; bio: string;
}

const CreateDoctorModal: React.FC<{
  departments: Department[];
  onClose: () => void;
  onSave: () => void;
  initial?: Doctor | null;
}> = ({ departments, onClose, onSave, initial }) => {
  const cur = useCurrencySymbol();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const isEdit = !!initial;

  const [form, setForm] = useState<DoctorFormData>({
    firstName:          initial?.user.firstName ?? '',
    lastName:           initial?.user.lastName  ?? '',
    email:              initial?.user.email      ?? '',
    phone:              initial?.user.phone      ?? '',
    specialty:          initial?.specialty        ?? '',
    department:         (initial?.department as any)?._id ?? (initial?.department as unknown as string) ?? '',
    licenseNumber:      initial?.licenseNumber    ?? '',
    consultationFee:    initial?.consultationFee?.toString()    ?? '',
    teleconsultationFee:initial?.teleconsultationFee?.toString() ?? '',
    experience:         initial?.experience?.toString()         ?? '',
    bio:                initial?.bio              ?? '',
  });

  const set = (k: keyof DoctorFormData, v: unknown) =>
    setForm(f => ({ ...f, [k]: v }));

  const handleSave = async () => {
    if (!form.firstName || !form.lastName || !form.email || !form.specialty || !form.department || !form.licenseNumber || !form.consultationFee) {
      setError('Veuillez remplir tous les champs obligatoires.');
      return;
    }
    setSaving(true); setError('');
    try {
      const payload = {
        email: form.email, firstName: form.firstName, lastName: form.lastName, phone: form.phone,
        specialty: form.specialty, department: form.department, licenseNumber: form.licenseNumber,
        consultationFee: Number(form.consultationFee),
        teleconsultationFee: form.teleconsultationFee ? Number(form.teleconsultationFee) : undefined,
        experience: form.experience ? Number(form.experience) : 0,
        bio: form.bio,
      };
      if (isEdit && initial) {
        await adminUpdateDoctor(initial._id, payload);
      } else {
        await adminCreateDoctor(payload);
      }
      onSave();
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Erreur lors de la sauvegarde.');
    } finally { setSaving(false); }
  };

  const steps = ['Identité', 'Profil médecin'];

  return (
    <Modal title={isEdit ? 'Modifier le médecin' : 'Ajouter un médecin'} onClose={onClose} wide>
      <Steps steps={steps} current={step} onChange={setStep} />

      {step === 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={grid2}>
            <Field label="Prénom" required>
              <input style={input} value={form.firstName} onChange={e => set('firstName', e.target.value)} placeholder="Amadou" />
            </Field>
            <Field label="Nom" required>
              <input style={input} value={form.lastName} onChange={e => set('lastName', e.target.value)} placeholder="Diallo" />
            </Field>
          </div>
          <Field label="Email professionnel" required>
            <input style={input} type="email" value={form.email} onChange={e => set('email', e.target.value)}
              placeholder="a.diallo@clinique.sn" disabled={isEdit} />
          </Field>
          <Field label="Téléphone">
            <input style={input} value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+221 77 000 00 00" />
          </Field>
        </div>
      )}

      {step === 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={grid2}>
            <Field label="Spécialité" required>
              <input style={input} value={form.specialty} onChange={e => set('specialty', e.target.value)} placeholder="Cardiologie" />
            </Field>
            <Field label="Département" required>
              <select style={input} value={form.department} onChange={e => set('department', e.target.value)}>
                <option value="">— Sélectionner —</option>
                {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
              </select>
            </Field>
          </div>
          <Field label="N° de licence médicale" required>
            <input style={input} value={form.licenseNumber} onChange={e => set('licenseNumber', e.target.value)} placeholder="MED-SN-2024-0001" />
          </Field>
          <div style={grid2}>
            <Field label={`Tarif consultation (${cur})`} required>
              <input style={input} type="number" value={form.consultationFee} onChange={e => set('consultationFee', e.target.value)} placeholder="15000" />
            </Field>
            <Field label={`Tarif téléconsult. (${cur})`}>
              <input style={input} type="number" value={form.teleconsultationFee} onChange={e => set('teleconsultationFee', e.target.value)} placeholder="10000" />
            </Field>
          </div>
          <div style={grid2}>
            <Field label="Années d'expérience">
              <input style={input} type="number" value={form.experience} onChange={e => set('experience', e.target.value)} placeholder="5" />
            </Field>
          </div>
          <Field label="Biographie courte">
            <textarea style={{ ...input, height: 80, resize: 'vertical' }} value={form.bio}
              onChange={e => set('bio', e.target.value)} placeholder="Présentation du médecin..." />
          </Field>
        </div>
      )}

      {error && (
        <div style={{ marginTop: 16, padding: '10px 14px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: 13 }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 24, gap: 10 }}>
        <button onClick={onClose} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>
          Annuler
        </button>
        <div style={{ display: 'flex', gap: 10 }}>
          {step > 0 && (
            <button onClick={() => setStep(s => s - 1)} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>
              Précédent
            </button>
          )}
          {step < 1 ? (
            <button onClick={() => setStep(s => s + 1)} style={{ padding: '10px 20px', borderRadius: 8, background: '#1E40AF', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>
              Suivant →
            </button>
          ) : (
            <button onClick={handleSave} disabled={saving} style={{ padding: '10px 24px', borderRadius: 8, background: '#1E40AF', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: 14, opacity: saving ? 0.7 : 1 }}>
              {saving ? 'Enregistrement…' : isEdit ? 'Enregistrer' : 'Créer le médecin'}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
};

// ── Constantes poste & permis ─────────────────────────────────────────────────

const STAFF_POSITIONS = [
  'Infirmier(ère)', 'Aide-soignant(e)', 'Secrétaire médical(e)',
  'Technicien(ne) de laboratoire', "Technicien(ne) d'imagerie",
  'Sage-femme', 'Préparateur(trice) en pharmacie',
  "Ambulancier(ère)", 'Chauffeur',
  'Agent de sécurité', "Agent d'entretien", 'Administratif(ve)', 'Autre',
];
const DRIVER_POSITIONS = ['Chauffeur', "Ambulancier(ère)"];

// ── Formulaire création personnel ─────────────────────────────────────────────

interface StaffFormData {
  firstName: string; lastName: string; email: string; phone: string;
  roleId: string; position: string;
  dlNumber: string; dlCategory: string; dlExpiry: string;
}

const CreateStaffModal: React.FC<{
  roles: StaffRole[];
  onClose: () => void;
  onSave: () => void;
  initial?: User | null;
}> = ({ roles, onClose, onSave, initial }) => {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const isEdit = !!initial;

  const [form, setForm] = useState<StaffFormData>({
    firstName: initial?.firstName ?? '',
    lastName:  initial?.lastName  ?? '',
    email:     initial?.email     ?? '',
    phone:     initial?.phone     ?? '',
    roleId:    (initial?.roleRef as any)?._id ?? '',
    position:  initial?.position  ?? '',
    dlNumber:  initial?.driverLicense?.number   ?? '',
    dlCategory:initial?.driverLicense?.category ?? '',
    dlExpiry:  initial?.driverLicense?.expiryDate ? new Date(initial.driverLicense.expiryDate).toISOString().slice(0,10) : '',
  });

  const set = (k: keyof StaffFormData, v: string) => setForm(f => ({ ...f, [k]: v }));
  const isDriver = DRIVER_POSITIONS.includes(form.position);

  const handleSave = async () => {
    if (!form.firstName || !form.lastName || !form.email || !form.roleId) {
      setError('Veuillez remplir tous les champs obligatoires.'); return;
    }
    setSaving(true); setError('');
    try {
      const driverLicense = isDriver && form.dlNumber
        ? { number: form.dlNumber, category: form.dlCategory, expiryDate: form.dlExpiry }
        : undefined;
      const commonPayload = {
        firstName: form.firstName, lastName: form.lastName, phone: form.phone,
        roleId: form.roleId, position: form.position || undefined, driverLicense,
      };
      if (isEdit && initial) {
        await adminUpdateStaff(initial._id, commonPayload);
      } else {
        await adminCreateStaff({ email: form.email, ...commonPayload });
      }
      onSave();
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Erreur lors de la sauvegarde.');
    } finally { setSaving(false); }
  };

  const nonDoctorRoles = roles.filter(r => r.code !== 'admin' && r.code !== 'doctor');

  return (
    <Modal title={isEdit ? 'Modifier le personnel' : 'Ajouter un membre du personnel'} onClose={onClose} wide>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={grid2}>
          <Field label="Prénom" required>
            <input style={input} value={form.firstName} onChange={e => set('firstName', e.target.value)} placeholder="Awa" />
          </Field>
          <Field label="Nom" required>
            <input style={input} value={form.lastName} onChange={e => set('lastName', e.target.value)} placeholder="Sarr" />
          </Field>
        </div>
        <Field label="Email professionnel" required>
          <input style={input} type="email" value={form.email} onChange={e => set('email', e.target.value)}
            placeholder="a.sarr@clinique.sn" disabled={isEdit} />
        </Field>
        <div style={grid2}>
          <Field label="Téléphone">
            <input style={input} value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+221 77 000 00 00" />
          </Field>
          <Field label="Poste / Fonction">
            <select style={input} value={form.position} onChange={e => set('position', e.target.value)}>
              <option value="">— Sélectionner —</option>
              {STAFF_POSITIONS.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </Field>
        </div>

        {/* Section permis de conduire — visible uniquement si poste chauffeur */}
        {isDriver && (
          <div style={{ border: '1.5px solid #bfdbfe', borderRadius: 12, padding: '14px 16px', background: '#eff6ff' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#1e40af', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              🚗 Permis de conduire
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
              <Field label="N° de permis">
                <input style={input} value={form.dlNumber} onChange={e => set('dlNumber', e.target.value)} placeholder="DKR-B-2020-000000" />
              </Field>
              <Field label="Catégorie">
                <select style={input} value={form.dlCategory} onChange={e => set('dlCategory', e.target.value)}>
                  <option value="">—</option>
                  {['A','B','C','D','E','BC','BD','BE','CE'].map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
              <Field label="Date d'expiration">
                <input type="date" style={input} value={form.dlExpiry} onChange={e => set('dlExpiry', e.target.value)} />
              </Field>
            </div>
          </div>
        )}

        <Field label="Rôle / Fonction" required hint="Détermine les permissions d'accès aux modules.">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {nonDoctorRoles.map(r => (
              <label key={r._id} style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 10, cursor: 'pointer',
                border: `2px solid ${form.roleId === r._id ? r.color : 'var(--neutral-200)'}`,
                background: form.roleId === r._id ? `${r.color}12` : 'white',
                transition: 'all .15s',
              }}>
                <input type="radio" name="role" value={r._id} checked={form.roleId === r._id}
                  onChange={() => set('roleId', r._id)} style={{ display: 'none' }} />
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: r.color, flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: form.roleId === r._id ? r.color : 'var(--neutral-800)' }}>{r.name}</div>
                  {r.description && <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 1 }}>{r.description}</div>}
                </div>
              </label>
            ))}
          </div>
        </Field>
      </div>

      {error && (
        <div style={{ marginTop: 16, padding: '10px 14px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: 13 }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 24, gap: 10 }}>
        <button onClick={onClose} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>
          Annuler
        </button>
        <button onClick={handleSave} disabled={saving} style={{ padding: '10px 24px', borderRadius: 8, background: '#1E40AF', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: 14, opacity: saving ? 0.7 : 1 }}>
          {saving ? 'Enregistrement…' : isEdit ? 'Enregistrer' : 'Créer le membre'}
        </button>
      </div>
    </Modal>
  );
};

// ── Modal confirmation action ─────────────────────────────────────────────────

const ConfirmModal: React.FC<{
  message: string; danger?: boolean;
  onConfirm: () => void; onClose: () => void;
}> = ({ message, danger, onConfirm, onClose }) => (
  <Modal title={danger ? 'Confirmer la désactivation' : 'Confirmer'} onClose={onClose}>
    <p style={{ margin: '0 0 24px', fontSize: 15, color: 'var(--neutral-700)', lineHeight: 1.5 }}>{message}</p>
    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
      <button onClick={onClose} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>
        Annuler
      </button>
      <button onClick={onConfirm} style={{ padding: '10px 24px', borderRadius: 8, background: danger ? '#DC2626' : '#1E40AF', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>
        Confirmer
      </button>
    </div>
  </Modal>
);

// ── Modal sélection type d'ajout ──────────────────────────────────────────────

const AddTypeModal: React.FC<{ onSelect: (t: 'doctor' | 'staff') => void; onClose: () => void }> = ({ onSelect, onClose }) => (
  <Modal title="Ajouter un membre" onClose={onClose}>
    <p style={{ margin: '0 0 20px', fontSize: 14, color: 'var(--neutral-600)' }}>Quel type de profil souhaitez-vous créer ?</p>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
      {[
        { type: 'doctor' as const, icon: '🩺', title: 'Médecin', desc: 'Profil clinique complet avec spécialité, disponibilités et tarifs' },
        { type: 'staff' as const, icon: '👥', title: 'Personnel', desc: 'Infirmier, secrétaire, caissier, pharmacien, laborantin…' },
      ].map(({ type, icon, title, desc }) => (
        <button key={type} onClick={() => onSelect(type)} style={{
          padding: '20px 16px', borderRadius: 12, border: '2px solid var(--neutral-200)',
          background: 'white', cursor: 'pointer', textAlign: 'left', transition: 'all .15s',
        }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = '#1E40AF'; e.currentTarget.style.background = '#EFF6FF'; }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--neutral-200)'; e.currentTarget.style.background = 'white'; }}>
          <div style={{ fontSize: 28, marginBottom: 8 }}>{icon}</div>
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4, color: 'var(--neutral-900)' }}>{title}</div>
          <div style={{ fontSize: 12, color: 'var(--neutral-500)', lineHeight: 1.4 }}>{desc}</div>
        </button>
      ))}
    </div>
  </Modal>
);

// ── Page principale ───────────────────────────────────────────────────────────

type Tab = 'all' | 'doctors' | 'staff';

const Staff: React.FC = () => {
  const { isAdmin } = usePermissions();
  const cur = useCurrencySymbol();
  const canManage = isAdmin;

  const [tab, setTab] = useState<Tab>('all');
  const [search, setSearch] = useState('');
  const [doctors, setDoctors]       = useState<Doctor[]>([]);
  const [staff, setStaff]           = useState<User[]>([]);
  const [departments, setDepts]     = useState<Department[]>([]);
  const [roles, setRoles]           = useState<StaffRole[]>([]);
  const [loading, setLoading]       = useState(true);

  // Modals
  const [addTypeModal, setAddTypeModal]     = useState(false);
  const [createDoctorModal, setCreateDoc]   = useState(false);
  const [createStaffModal, setCreateStaff]  = useState(false);
  const [editDoctor, setEditDoctor]         = useState<Doctor | null>(null);
  const [editStaff, setEditStaff]           = useState<User | null>(null);
  const [confirmModal, setConfirm]          = useState<{ msg: string; action: () => void } | null>(null);
  const [toast, setToast]                   = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [docRes, staffRes, deptRes, roleRes] = await Promise.all([
        adminGetAllDoctors(),
        adminGetAllStaff(),
        api.get('/departments').then(r => r.data),
        getAllRoles(),
      ]);
      setDoctors(docRes.doctors ?? []);
      setStaff(staffRes.staff ?? []);
      setDepts(deptRes.departments ?? []);
      setRoles(roleRes.roles ?? []);
    } catch (e) {
      console.error('Erreur chargement personnel:', e);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Filtrage
  const q = search.toLowerCase();

  const filteredDoctors = doctors.filter(d =>
    !q || `${d.user.firstName} ${d.user.lastName} ${d.specialty}`.toLowerCase().includes(q)
  );

  const filteredStaff = staff.filter(s =>
    !q || `${s.firstName} ${s.lastName} ${s.email}`.toLowerCase().includes(q)
  );

  // Stats
  const activeDocCount   = doctors.filter(d => d.user.isActive).length;
  const activeStaffCount = staff.filter(s => s.isActive).length;

  // Actions médecins
  const handleDeleteDoctor = (d: Doctor) => {
    setConfirm({
      msg: `Désactiver Dr. ${d.user.firstName} ${d.user.lastName} ? Le compte sera suspendu.`,
      action: async () => {
        await adminDeleteDoctor(d._id);
        setConfirm(null);
        showToast('Médecin désactivé.');
        load();
      },
    });
  };

  const handleReactivateDoctor = async (d: Doctor) => {
    await adminReactivateDoctor(d._id);
    showToast('Médecin réactivé.');
    load();
  };

  const handleResendDocEmail = async (d: Doctor) => {
    await adminResendDoctorEmail(d._id);
    showToast('Email renvoyé à ' + d.user.email);
  };

  // Actions personnel
  const handleDeleteStaff = (s: User) => {
    setConfirm({
      msg: `Désactiver ${s.firstName} ${s.lastName} ? Le compte sera suspendu.`,
      action: async () => {
        await adminDeleteStaff(s._id);
        setConfirm(null);
        showToast('Personnel désactivé.');
        load();
      },
    });
  };

  const handleReactivateStaff = async (s: User) => {
    await adminReactivateStaff(s._id);
    showToast('Personnel réactivé.');
    load();
  };

  const handleResendStaffEmail = async (s: User) => {
    await adminResendStaffEmail(s._id);
    showToast('Email renvoyé à ' + s.email);
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'auto', background: 'var(--neutral-50)' }}>

      {/* Header */}
      <div style={{ padding: '24px 28px 0', background: 'white', borderBottom: '1px solid var(--neutral-100)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--neutral-900)' }}>
              {canManage ? 'Personnel & Équipe médicale' : 'Annuaire du personnel'}
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--neutral-500)' }}>
              {canManage ? 'Gérez les médecins et le personnel de votre structure' : 'Consultez la liste des médecins et du personnel'}
            </p>
          </div>
          {isAdmin && (
            <button onClick={() => setAddTypeModal(true)} style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px',
              borderRadius: 10, background: '#1E40AF', color: 'white', border: 'none',
              cursor: 'pointer', fontWeight: 700, fontSize: 14, letterSpacing: '-0.01em',
            }}>
              + Ajouter un membre
            </button>
          )}
        </div>

        {/* Stats */}
        <div style={{ display: 'flex', gap: 24, marginBottom: 20 }}>
          {[
            { label: 'Total équipe',  value: doctors.length + staff.length, color: '#1E40AF' },
            { label: 'Médecins',      value: doctors.length,                color: '#0D9488' },
            { label: 'Personnel',     value: staff.length,                  color: '#7C3AED' },
            { label: 'Actifs',        value: activeDocCount + activeStaffCount, color: '#16A34A' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 22, fontWeight: 800, color }}>{value}</span>
              <span style={{ fontSize: 13, color: 'var(--neutral-500)', lineHeight: 1.2 }}>{label}</span>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 0 }}>
          {([
            { key: 'all',     label: `Tous (${doctors.length + staff.length})` },
            { key: 'doctors', label: `Médecins (${doctors.length})` },
            { key: 'staff',   label: `Personnel (${staff.length})` },
          ] as { key: Tab; label: string }[]).map(({ key, label }) => (
            <button key={key} onClick={() => setTab(key)} style={{
              padding: '10px 20px', background: 'none', border: 'none', cursor: 'pointer',
              fontSize: 14, fontWeight: tab === key ? 700 : 500,
              color: tab === key ? '#1E40AF' : 'var(--neutral-500)',
              borderBottom: `2px solid ${tab === key ? '#1E40AF' : 'transparent'}`,
              transition: 'all .15s',
            }}>{label}</button>
          ))}
        </div>
      </div>

      {/* Barre de recherche */}
      <div style={{ padding: '16px 28px' }}>
        <input
          value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Rechercher par nom, email, spécialité…"
          style={{ ...input, maxWidth: 380, background: 'white', border: '1px solid var(--neutral-200)' }}
        />
      </div>

      {/* Contenu */}
      <div style={{ flex: 1, padding: '0 28px 28px', display: 'flex', flexDirection: 'column', gap: 32 }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: 60, color: 'var(--neutral-400)' }}>Chargement…</div>
        ) : (
          <>
            {/* Section Médecins */}
            {(tab === 'all' || tab === 'doctors') && (
              <section>
                {tab === 'all' && <h2 style={{ margin: '0 0 14px', fontSize: 15, fontWeight: 700, color: 'var(--neutral-700)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#0D9488', display: 'inline-block' }} />
                  Médecins
                </h2>}
                {filteredDoctors.length === 0 ? (
                  <div style={{ padding: '32px', textAlign: 'center', color: 'var(--neutral-400)', background: 'white', borderRadius: 12, border: '1px solid var(--neutral-100)' }}>
                    Aucun médecin trouvé.
                  </div>
                ) : (
                  <div style={{ background: 'white', borderRadius: 12, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--neutral-100)', background: 'var(--neutral-50)' }}>
                          {['Médecin', 'Spécialité', 'Département', 'Tarif', 'Statut', ...(canManage ? [''] : [])].map(h => (
                            <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--neutral-500)', whiteSpace: 'nowrap' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {filteredDoctors.map((d, i) => (
                          <tr key={d._id} style={{ borderBottom: i < filteredDoctors.length - 1 ? '1px solid var(--neutral-50)' : 'none', transition: 'background .1s' }}
                            onMouseEnter={e => e.currentTarget.style.background = 'var(--neutral-50)'}
                            onMouseLeave={e => e.currentTarget.style.background = 'white'}>
                            <td style={{ padding: '12px 16px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <Avatar src={avatarUrl(d.user.avatar)} name={initials(d.user)} size={36} color="#0D9488" />
                                <div>
                                  <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--neutral-900)' }}>Dr. {d.user.firstName} {d.user.lastName}</div>
                                  <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{d.user.email}</div>
                                </div>
                              </div>
                            </td>
                            <td style={{ padding: '12px 16px', fontSize: 13, color: 'var(--neutral-700)' }}>{d.specialty}</td>
                            <td style={{ padding: '12px 16px', fontSize: 13, color: 'var(--neutral-600)' }}>
                              {typeof d.department === 'object' ? d.department.name : '—'}
                            </td>
                            <td style={{ padding: '12px 16px', fontSize: 13, fontWeight: 600, color: 'var(--neutral-900)', whiteSpace: 'nowrap' }}>
                              {d.consultationFee?.toLocaleString('fr-FR')} {cur}
                            </td>
                            <td style={{ padding: '12px 16px' }}>
                              <StatusBadge active={d.user.isActive} />
                            </td>
                            {canManage && (
                              <td style={{ padding: '12px 16px' }}>
                                <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                                  <ActionBtn icon="✏️" label="Modifier" onClick={() => setEditDoctor(d)} />
                                  <ActionBtn icon="📧" label="Renvoyer email" onClick={() => handleResendDocEmail(d)} />
                                  {d.user.isActive
                                    ? <ActionBtn icon="🚫" label="Désactiver" danger onClick={() => handleDeleteDoctor(d)} />
                                    : <ActionBtn icon="✅" label="Réactiver" onClick={() => handleReactivateDoctor(d)} />
                                  }
                                </div>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* Section Personnel non-médecin */}
            {(tab === 'all' || tab === 'staff') && (
              <section>
                {tab === 'all' && <h2 style={{ margin: '0 0 14px', fontSize: 15, fontWeight: 700, color: 'var(--neutral-700)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#7C3AED', display: 'inline-block' }} />
                  Personnel
                </h2>}
                {filteredStaff.length === 0 ? (
                  <div style={{ padding: '32px', textAlign: 'center', color: 'var(--neutral-400)', background: 'white', borderRadius: 12, border: '1px solid var(--neutral-100)' }}>
                    Aucun membre du personnel trouvé.
                  </div>
                ) : (
                  <div style={{ background: 'white', borderRadius: 12, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--neutral-100)', background: 'var(--neutral-50)' }}>
                          {['Membre', 'Poste', 'Rôle / Fonction', 'Statut', ...(canManage ? [''] : [])].map(h => (
                            <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: 12, fontWeight: 600, color: 'var(--neutral-500)', whiteSpace: 'nowrap' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {filteredStaff.map((s, i) => {
                          const roleRef = s.roleRef as StaffRole | undefined;
                          const isDriver = s.position && DRIVER_POSITIONS.includes(s.position);
                          const dlExpiry = s.driverLicense?.expiryDate;
                          const dlDaysLeft = dlExpiry ? Math.ceil((new Date(dlExpiry).getTime() - Date.now()) / 86_400_000) : null;
                          const dlExpired  = dlDaysLeft !== null && dlDaysLeft <= 0;
                          const dlExpiring = dlDaysLeft !== null && dlDaysLeft > 0 && dlDaysLeft <= 30;
                          return (
                            <tr key={s._id} style={{ borderBottom: i < filteredStaff.length - 1 ? '1px solid var(--neutral-50)' : 'none', transition: 'background .1s', background: dlExpired ? '#fff5f5' : undefined }}
                              onMouseEnter={e => e.currentTarget.style.background = dlExpired ? '#fee2e2' : 'var(--neutral-50)'}
                              onMouseLeave={e => e.currentTarget.style.background = dlExpired ? '#fff5f5' : 'white'}>
                              <td style={{ padding: '12px 16px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                  <Avatar src={avatarUrl(s.avatar)} name={initials(s)} size={36} color={roleRef?.color ?? '#7C3AED'} />
                                  <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                      <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--neutral-900)' }}>{s.firstName} {s.lastName}</span>
                                      {isDriver && (
                                        <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 10, background: dlExpired ? '#fecaca' : '#bfdbfe', color: dlExpired ? '#dc2626' : '#1e40af' }}>
                                          🚗 {dlExpired ? 'Permis expiré !' : dlExpiring ? `J-${dlDaysLeft}` : 'Chauffeur'}
                                        </span>
                                      )}
                                    </div>
                                    <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{s.phone ?? '—'}</div>
                                  </div>
                                </div>
                              </td>
                              <td style={{ padding: '12px 16px', fontSize: 13, color: 'var(--neutral-600)' }}>
                                {s.position ?? <span style={{ color: 'var(--neutral-300)' }}>—</span>}
                              </td>
                              <td style={{ padding: '12px 16px' }}>
                                <RoleBadge role={roleRef ?? null} fallback="Non assigné" />
                              </td>
                              <td style={{ padding: '12px 16px' }}>
                                <StatusBadge active={s.isActive} />
                              </td>
                              {canManage && (
                                <td style={{ padding: '12px 16px' }}>
                                  <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                                    <ActionBtn icon="✏️" label="Modifier" onClick={() => setEditStaff(s)} />
                                    <ActionBtn icon="📧" label="Renvoyer email" onClick={() => handleResendStaffEmail(s)} />
                                    {s.isActive
                                      ? <ActionBtn icon="🚫" label="Désactiver" danger onClick={() => handleDeleteStaff(s)} />
                                      : <ActionBtn icon="✅" label="Réactiver" onClick={() => handleReactivateStaff(s)} />
                                    }
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {/* ── Modals ── */}
      {addTypeModal && (
        <AddTypeModal
          onClose={() => setAddTypeModal(false)}
          onSelect={t => {
            setAddTypeModal(false);
            t === 'doctor' ? setCreateDoc(true) : setCreateStaff(true);
          }}
        />
      )}

      {(createDoctorModal || editDoctor) && (
        <CreateDoctorModal
          departments={departments}
          initial={editDoctor}
          onClose={() => { setCreateDoc(false); setEditDoctor(null); }}
          onSave={() => {
            setCreateDoc(false); setEditDoctor(null);
            showToast(editDoctor ? 'Médecin mis à jour.' : 'Médecin créé — email envoyé !');
            load();
          }}
        />
      )}

      {(createStaffModal || editStaff) && (
        <CreateStaffModal
          roles={roles}
          initial={editStaff}
          onClose={() => { setCreateStaff(false); setEditStaff(null); }}
          onSave={() => {
            setCreateStaff(false); setEditStaff(null);
            showToast(editStaff ? 'Personnel mis à jour.' : 'Membre créé — email envoyé !');
            load();
          }}
        />
      )}

      {confirmModal && (
        <ConfirmModal
          message={confirmModal.msg} danger
          onConfirm={confirmModal.action}
          onClose={() => setConfirm(null)}
        />
      )}

      {/* Toast */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 2000,
          padding: '12px 20px', borderRadius: 10, background: '#0F172A', color: 'white',
          fontSize: 14, fontWeight: 600, boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
          animation: 'fadeIn .2s ease',
        }}>{toast}</div>
      )}
    </div>
  );
};

// ── Bouton d'action compact ───────────────────────────────────────────────────

const ActionBtn: React.FC<{
  icon: string; label: string; onClick: () => void; danger?: boolean;
}> = ({ icon, label, onClick, danger }) => (
  <button title={label} onClick={onClick} style={{
    padding: '5px 8px', borderRadius: 6, border: `1px solid ${danger ? '#FECACA' : 'var(--neutral-200)'}`,
    background: danger ? '#FEF2F2' : 'white', cursor: 'pointer', fontSize: 14, lineHeight: 1,
    transition: 'all .1s',
  }}
    onMouseEnter={e => e.currentTarget.style.opacity = '0.7'}
    onMouseLeave={e => e.currentTarget.style.opacity = '1'}
  >{icon}</button>
);

export default Staff;
