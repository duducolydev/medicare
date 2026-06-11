import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import { User } from '../../../types';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Badge from '../../../components/ui/Badge';
import { Avatar } from '../../../components/ui/Avatar';
import Icon from '../../../components/ui/Icon';
import { Input, Select } from '../../../components/ui/Input';

type StaffRole = { _id: string; name: string; code: string; color: string };

const ROLE_MAP: Record<string, string> = {
  admin: 'Administrateur', doctor: 'Médecin', staff: 'Personnel', patient: 'Patient',
};

const roleTone = (role: string): 'primary' | 'success' | 'teal' | 'warning' | 'neutral' => {
  const map: Record<string, 'primary' | 'success' | 'teal' | 'warning' | 'neutral'> = {
    admin: 'primary', doctor: 'success', staff: 'teal', patient: 'warning',
  };
  return map[role] ?? 'neutral';
};

const inputSt: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 8, border: '1px solid var(--neutral-200)',
  fontSize: 14, color: 'var(--neutral-900)', outline: 'none', width: '100%', boxSizing: 'border-box',
};

// ── Modal édition utilisateur ─────────────────────────────────────────────────

interface EditModalProps {
  user: User;
  roles: StaffRole[];
  onClose: () => void;
  onSaved: (updated: User) => void;
}

function EditModal({ user, roles, onClose, onSaved }: EditModalProps) {
  const [form, setForm] = useState({
    firstName: user.firstName,
    lastName:  user.lastName,
    phone:     user.phone ?? '',
    role:      user.role,
    roleRef:   (user.roleRef as any)?._id ?? '',
    isActive:  user.isActive,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState('');

  const set = (k: keyof typeof form, v: unknown) => setForm(f => ({ ...f, [k]: v }));

  // Filtrer les rôles proposés selon le type d'utilisateur
  const filteredRoles = roles.filter(r => {
    if (form.role === 'admin')  return r.code === 'admin';
    if (form.role === 'doctor') return r.code === 'doctor';
    return r.code !== 'admin' && r.code !== 'doctor';
  });

  const handleSave = async () => {
    setSaving(true); setError('');
    try {
      const payload: Record<string, unknown> = {
        firstName: form.firstName,
        lastName:  form.lastName,
        phone:     form.phone || undefined,
        role:      form.role,
        isActive:  form.isActive,
      };
      if (form.roleRef) payload.roleRef = form.roleRef;

      const { data } = await api.patch(`/auth/users/${user._id}`, payload);
      onSaved(data.user);
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Erreur lors de la sauvegarde.');
    } finally { setSaving(false); }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
    }} onClick={e => e.target === e.currentTarget && onClose()}>
      <div style={{
        background: 'white', borderRadius: 16, width: '100%', maxWidth: 500,
        boxShadow: '0 20px 60px rgba(0,0,0,0.18)',
      }}>
        {/* Header */}
        <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', gap: 12 }}>
          <Avatar name={`${user.firstName} ${user.lastName}`} size={40} />
          <div style={{ flex: 1 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{user.firstName} {user.lastName}</h3>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--neutral-500)' }}>{user.email}</p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: 'var(--neutral-400)', lineHeight: 1, padding: 4 }}>✕</button>
        </div>

        {/* Corps */}
        <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)', marginBottom: 5 }}>Prénom</label>
              <input style={inputSt} value={form.firstName} onChange={e => set('firstName', e.target.value)} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)', marginBottom: 5 }}>Nom</label>
              <input style={inputSt} value={form.lastName} onChange={e => set('lastName', e.target.value)} />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)', marginBottom: 5 }}>Téléphone</label>
            <input style={inputSt} value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+221 77 000 00 00" />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)', marginBottom: 5 }}>Type de compte</label>
            <select style={inputSt} value={form.role} onChange={e => { set('role', e.target.value); set('roleRef', ''); }}>
              <option value="admin">Administrateur</option>
              <option value="doctor">Médecin</option>
              <option value="staff">Personnel</option>
            </select>
          </div>

          {form.role !== 'admin' && filteredRoles.length > 0 && (
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)', marginBottom: 5 }}>
                Rôle détaillé <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(définit les permissions modules)</span>
              </label>
              <select style={inputSt} value={form.roleRef} onChange={e => set('roleRef', e.target.value)}>
                <option value="">— Non assigné —</option>
                {filteredRoles.map(r => (
                  <option key={r._id} value={r._id}>{r.name}</option>
                ))}
              </select>
              {form.roleRef && (
                <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: filteredRoles.find(r => r._id === form.roleRef)?.color ?? '#64748B', display: 'inline-block' }} />
                  <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>
                    Permissions définies par le rôle "{filteredRoles.find(r => r._id === form.roleRef)?.name}"
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Statut compte */}
          <div style={{ padding: '12px 14px', borderRadius: 10, background: form.isActive ? '#F0FDF4' : '#FEF2F2', border: `1px solid ${form.isActive ? '#BBF7D0' : '#FECACA'}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: form.isActive ? '#166534' : '#991B1B' }}>
                Compte {form.isActive ? 'actif' : 'désactivé'}
              </div>
              <div style={{ fontSize: 12, color: form.isActive ? '#16A34A' : '#DC2626', marginTop: 2 }}>
                {form.isActive ? 'L\'utilisateur peut se connecter.' : 'L\'accès est suspendu.'}
              </div>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <span style={{ fontSize: 13, color: 'var(--neutral-600)', fontWeight: 500 }}>{form.isActive ? 'Désactiver' : 'Réactiver'}</span>
              <div onClick={() => set('isActive', !form.isActive)} style={{
                width: 44, height: 24, borderRadius: 12, position: 'relative', cursor: 'pointer',
                background: form.isActive ? '#16A34A' : '#D1D5DB', transition: 'background .2s',
              }}>
                <div style={{
                  position: 'absolute', top: 2, left: form.isActive ? 22 : 2,
                  width: 20, height: 20, borderRadius: '50%', background: 'white',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.2)', transition: 'left .2s',
                }} />
              </div>
            </label>
          </div>

          {error && (
            <div style={{ padding: '10px 14px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: 13 }}>
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: '14px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button onClick={onClose} style={{ padding: '9px 18px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 600, fontSize: 13.5 }}>
            Annuler
          </button>
          <Button variant="primary" size="md" icon="check" loading={saving} onClick={handleSave}>
            Enregistrer
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Composant principal ───────────────────────────────────────────────────────

export default function TabUsers() {
  const [users, setUsers]       = useState<User[]>([]);
  const [roles, setRoles]       = useState<StaffRole[]>([]);
  const [search, setSearch]     = useState('');
  const [filter, setFilter]     = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [form, setForm]         = useState({ firstName: '', lastName: '', email: '', phone: '', role: 'staff', password: '' });
  const [saving, setSaving]     = useState(false);
  const [error, setError]       = useState('');

  useEffect(() => { loadUsers(); loadRoles(); }, []);

  const loadUsers = async () => {
    const { data } = await api.get('/auth/users');
    setUsers(data.users ?? []);
  };

  const loadRoles = async () => {
    const { data } = await api.get('/roles');
    setRoles(data.roles);
  };

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      await api.post('/auth/register', form);
      await loadUsers();
      setShowForm(false);
      setForm({ firstName: '', lastName: '', email: '', phone: '', role: 'staff', password: '' });
    } catch (err: unknown) {
      setError((err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setSaving(false); }
  };

  const toggleActive = async (u: User) => {
    await api.patch(`/auth/users/${u._id}`, { isActive: !u.isActive });
    await loadUsers();
  };

  const handleEditSaved = (updated: User) => {
    setUsers(prev => prev.map(u => u._id === updated._id ? updated : u));
    setEditUser(null);
  };

  const filtered = users.filter(u => {
    const q = search.toLowerCase();
    const match = !q || (u.fullName ?? '').toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    const roleMatch = filter === 'all' || u.role === filter;
    return match && roleMatch;
  });

  const ROLE_OPTIONS = [
    { value: 'all',     label: 'Tous les rôles' },
    { value: 'admin',   label: 'Administrateurs' },
    { value: 'doctor',  label: 'Médecins'        },
    { value: 'staff',   label: 'Personnel'       },
    { value: 'patient', label: 'Patients'        },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Barre d'outils */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <div style={{ flex: 1 }}>
          <Input value={search} onChange={e => setSearch(e.target.value)} icon="search" placeholder="Rechercher par nom ou email…" />
        </div>
        <Select value={filter} onChange={e => setFilter(e.target.value)} options={ROLE_OPTIONS} style={{ width: 180 }} />
        <Button variant="primary" size="md" icon="plus" onClick={() => setShowForm(f => !f)}>Nouvel utilisateur</Button>
      </div>

      {/* Formulaire création */}
      {showForm && (
        <Card padding={20} style={{ background: 'var(--primary-50)', border: '1px solid var(--primary-200)' }}>
          <h4 style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 700, color: 'var(--primary-900)' }}>Nouvel utilisateur</h4>
          {error && <div style={{ padding: '8px 12px', background: 'var(--danger-50)', borderRadius: 8, fontSize: 12.5, color: 'var(--danger-700)', marginBottom: 12 }}>{error}</div>}
          <form onSubmit={createUser}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 12 }}>
              <Input label="Prénom" value={form.firstName} onChange={e => setForm(f => ({ ...f, firstName: e.target.value }))} required />
              <Input label="Nom" value={form.lastName} onChange={e => setForm(f => ({ ...f, lastName: e.target.value }))} required />
              <Input label="Téléphone" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} icon="phone" />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 16 }}>
              <Input label="Email" type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} icon="mail" required />
              <Input label="Mot de passe" type="password" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} icon="shield" required />
              <Select label="Rôle" value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
                options={[{ value: 'admin', label: 'Admin' }, { value: 'doctor', label: 'Médecin' }, { value: 'staff', label: 'Personnel' }]} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button type="submit" variant="primary" size="sm" loading={saving}>Créer l'utilisateur</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowForm(false)}>Annuler</Button>
            </div>
          </form>
        </Card>
      )}

      {/* Table utilisateurs */}
      <Card padding={0} style={{ overflow: 'hidden' }}>
        <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--neutral-500)' }}>
          <span><strong style={{ color: 'var(--neutral-900)' }}>{filtered.length}</strong> utilisateurs</span>
          <span>{users.filter(u => u.isActive).length} actifs</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '2fr 2fr 1fr 1fr 80px', padding: '10px 20px', fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', letterSpacing: '0.04em', textTransform: 'uppercase', borderBottom: '1px solid var(--neutral-100)' }}>
          <div>Utilisateur</div><div>Email</div><div>Rôle</div><div>Statut</div><div />
        </div>

        {filtered.length === 0 && (
          <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--neutral-400)' }}>
            <Icon name="users" size={32} color="var(--neutral-300)" /><br />
            <div style={{ marginTop: 12, fontSize: 13 }}>Aucun utilisateur trouvé</div>
          </div>
        )}

        {filtered.map((u, i) => (
          <div key={u._id} style={{
            display: 'grid', gridTemplateColumns: '2fr 2fr 1fr 1fr 80px',
            padding: '14px 20px', alignItems: 'center', fontSize: 13,
            borderBottom: i < filtered.length - 1 ? '1px solid var(--neutral-100)' : 'none',
            opacity: u.isActive ? 1 : 0.55,
            transition: 'background .1s',
          }}
            onMouseEnter={e => e.currentTarget.style.background = 'var(--neutral-50)'}
            onMouseLeave={e => e.currentTarget.style.background = 'white'}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Avatar name={u.fullName ?? `${u.firstName} ${u.lastName}`} size={34} status={u.isActive ? 'online' : 'offline'} />
              <div>
                <div style={{ fontWeight: 600, color: 'var(--neutral-900)' }}>{u.firstName} {u.lastName}</div>
                {u.phone && <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{u.phone}</div>}
              </div>
            </div>
            <div style={{ fontSize: 13, color: 'var(--neutral-600)' }}>{u.email}</div>
            <div><Badge tone={roleTone(u.role)} size="xs">{ROLE_MAP[u.role] ?? u.role}</Badge></div>
            <div><Badge tone={u.isActive ? 'success' : 'neutral'} dot size="xs">{u.isActive ? 'Actif' : 'Inactif'}</Badge></div>
            <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
              <button
                onClick={() => toggleActive(u)}
                title={u.isActive ? 'Désactiver' : 'Réactiver'}
                style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--neutral-50)', border: '1px solid var(--neutral-200)', color: u.isActive ? 'var(--danger-500)' : 'var(--success-500)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <Icon name={u.isActive ? 'x' : 'check'} size={14} />
              </button>
              <button
                onClick={() => setEditUser(u)}
                title="Modifier l'utilisateur"
                style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--neutral-50)', border: '1px solid var(--neutral-200)', color: 'var(--primary-600)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <Icon name="edit" size={14} />
              </button>
            </div>
          </div>
        ))}
      </Card>

      {/* Modal édition */}
      {editUser && (
        <EditModal
          user={editUser}
          roles={roles}
          onClose={() => setEditUser(null)}
          onSaved={handleEditSaved}
        />
      )}
    </div>
  );
}
