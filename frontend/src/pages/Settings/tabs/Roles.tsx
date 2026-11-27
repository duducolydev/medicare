import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Icon from '../../../components/ui/Icon';
import { Input } from '../../../components/ui/Input';
import { confirmDelete, confirmAction } from '../../../lib/confirm';

type Action = 'view' | 'create' | 'edit' | 'delete' | 'export';

interface Permission { module: string; actions: Action[] }
interface Role {
  _id: string; name: string; code: string; color: string;
  isSystem: boolean; description?: string; permissions: Permission[];
}

// `note` : droit qui n'ouvre pas de page à lui seul mais donne accès à un
// module existant. Affiché tel quel pour éviter de promettre un écran absent.
const MODULES: { id: string; label: string; group: string; note?: string }[] = [
  { id: 'dashboard',       label: 'Tableau de bord',    group: 'Clinique'   },
  { id: 'patients',        label: 'Patients (DPE)',      group: 'Clinique'   },
  { id: 'agenda',          label: 'Agenda & RDV',        group: 'Clinique'   },
  { id: 'consultations',   label: 'Consultations',       group: 'Clinique'   },
  { id: 'teleconsultation',label: 'Téléconsultation',    group: 'Clinique'   },
  { id: 'admissions',      label: 'Bureau des entrées',  group: 'Clinique', note: "dossiers d'admission et acomptes" },
  { id: 'hospitalisation', label: 'Hospitalisation',     group: 'Clinique'   },
  { id: 'urgences',        label: 'Urgences',            group: 'Clinique'   },
  { id: 'pharmacie',       label: 'Pharmacie & Stock',   group: 'Paramédical'},
  { id: 'laboratoire',     label: 'Laboratoire',         group: 'Paramédical'},
  { id: 'imagerie',        label: 'Imagerie médicale',   group: 'Paramédical'},
  { id: 'soins',           label: 'Soins infirmiers',    group: 'Paramédical'},
  { id: 'facturation',     label: 'Facturation',         group: 'Administratif'},
  { id: 'paiements',       label: 'Caisse & Paiements',  group: 'Administratif', note: 'encaissements, reçus et clôture de caisse' },
  { id: 'assurances',      label: 'Assurances',          group: 'Administratif', note: 'conventions, tiers payant et bordereaux'  },
  { id: 'approvisionnement', label: 'Approvisionnement', group: 'Administratif'},
  { id: 'bloc',            label: 'Bloc opératoire',     group: 'Hospitalisation'},
  { id: 'maternite',       label: 'Maternité',           group: 'Hospitalisation'},
  { id: 'morgue',          label: 'Morgue',              group: 'Hospitalisation'},
  { id: 'comptabilite',    label: 'Comptabilité',        group: 'Administratif'},
  { id: 'personnel',       label: 'Personnel RH',        group: 'RH'         },
  { id: 'planning',        label: 'Planning & Gardes',   group: 'RH'         },
  { id: 'conges',          label: 'Congés & Absences',   group: 'RH'         },
  { id: 'qualite',         label: 'Qualité & Incidents', group: 'Analytique' },
  { id: 'equipements',     label: 'Équipements',         group: 'Logistique' },
  { id: 'transport',       label: 'Transport',           group: 'Logistique' },
  { id: 'messagerie',      label: 'Messagerie interne',  group: 'Logistique' },
  { id: 'analytique',      label: 'Analytique',          group: 'Analytique' },
  { id: 'rapports',          label: 'Rapports',            group: 'Analytique', note: 'états périodiques archivés' },
  { id: 'settings',        label: 'Paramètres',          group: 'Système'    },
  { id: 'users',           label: 'Utilisateurs',        group: 'Système'    },
];

const ACTIONS: { id: Action; label: string; color: string; short: string }[] = [
  { id: 'view',   label: 'Voir',      color: '#2563EB', short: 'V' },
  { id: 'create', label: 'Créer',     color: '#16A34A', short: 'C' },
  { id: 'edit',   label: 'Modifier',  color: '#D97706', short: 'M' },
  { id: 'delete', label: 'Supprimer', color: '#DC2626', short: 'S' },
  { id: 'export', label: 'Exporter',  color: '#0891B2', short: 'E' },
];

const inputStyle: React.CSSProperties = {
  padding: '8px 11px', borderRadius: 8, border: '1px solid var(--neutral-200)',
  fontSize: 13.5, color: 'var(--neutral-900)', outline: 'none', width: '100%', boxSizing: 'border-box',
};

// ── Compteur résumé des permissions d'un rôle ────────────────────────────────

function permSummary(perms: Permission[]) {
  const count = perms.reduce((acc, p) => acc + p.actions.length, 0);
  const modules = perms.filter(p => p.actions.length > 0).length;
  return { count, modules };
}

// ── Composant principal ───────────────────────────────────────────────────────

export default function TabRoles() {
  const [roles, setRoles]       = useState<Role[]>([]);
  const [selected, setSelected] = useState<Role | null>(null);
  const [perms, setPerms]       = useState<Permission[]>([]);
  const [saving, setSaving]     = useState(false);
  const [resetting, setResetting] = useState(false);
  const [saved, setSaved]       = useState(false);
  const [creating, setCreating] = useState(false);

  // Métadonnées rôle custom en cours d'édition
  const [editName, setEditName]         = useState('');
  const [editDesc, setEditDesc]         = useState('');
  const [editColor, setEditColor]       = useState('#1E40AF');

  // Nouveau rôle
  const [newName, setNewName]   = useState('');
  const [newColor, setNewColor] = useState('#1E40AF');
  const [newDesc, setNewDesc]   = useState('');

  useEffect(() => { load(); }, []);

  const load = async () => {
    const { data } = await api.get('/roles');
    setRoles(data.roles);
  };

  const selectRole = (r: Role) => {
    setSelected(r);
    setPerms(r.permissions ?? []);
    setEditName(r.name);
    setEditDesc(r.description ?? '');
    setEditColor(r.color);
    setSaved(false);
  };

  // ── Helpers permissions ──────────────────────────────────────────────────────

  const hasAction = (moduleId: string, action: Action) =>
    perms.find(p => p.module === moduleId)?.actions.includes(action) ?? false;

  const toggleAction = (moduleId: string, action: Action) => {
    setPerms(prev => {
      const existing = prev.find(p => p.module === moduleId);
      if (existing) {
        const actions = existing.actions.includes(action)
          ? existing.actions.filter(a => a !== action)
          : [...existing.actions, action];
        return prev.map(p => p.module === moduleId ? { ...p, actions } : p);
      }
      return [...prev, { module: moduleId, actions: [action] }];
    });
    setSaved(false);
  };

  const toggleModule = (moduleId: string) => {
    const allOn = ACTIONS.every(a => hasAction(moduleId, a.id));
    setPerms(prev => {
      const filtered = prev.filter(p => p.module !== moduleId);
      return allOn ? filtered : [...filtered, { module: moduleId, actions: ACTIONS.map(a => a.id) }];
    });
    setSaved(false);
  };

  // Activer/désactiver toute une colonne action
  const toggleActionColumn = (action: Action) => {
    const allOn = MODULES.every(m => hasAction(m.id, action));
    setPerms(prev => {
      return MODULES.map(m => {
        const existing = prev.find(p => p.module === m.id) ?? { module: m.id, actions: [] as Action[] };
        const actions = allOn
          ? existing.actions.filter(a => a !== action)
          : existing.actions.includes(action) ? existing.actions : [...existing.actions, action];
        return { ...existing, actions };
      });
    });
    setSaved(false);
  };

  // Tout sélectionner / tout désélectionner
  const selectAll = () => {
    setPerms(MODULES.map(m => ({ module: m.id, actions: ACTIONS.map(a => a.id) })));
    setSaved(false);
  };

  const clearAll = () => {
    setPerms([]);
    setSaved(false);
  };

  // ── Sauvegarde ───────────────────────────────────────────────────────────────

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const payload: Partial<Role> = { permissions: perms };
      if (!selected.isSystem) {
        payload.name        = editName;
        payload.description = editDesc;
        payload.color       = editColor;
      } else {
        // Pour les rôles système on peut modifier description et couleur
        payload.description = editDesc;
        payload.color       = editColor;
      }
      const { data } = await api.patch(`/roles/${selected._id}`, payload);
      setRoles(prev => prev.map(r => r._id === selected._id ? data.role : r));
      setSelected(data.role);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } finally { setSaving(false); }
  };

  // ── Réinitialiser rôle système ───────────────────────────────────────────────

  const resetToDefault = async () => {
    if (!selected?.isSystem) return;
    if (!await confirmAction({ title: `Réinitialiser "${selected.name}" ?`, text: 'Les permissions seront remises aux valeurs par défaut.', confirmLabel: 'Réinitialiser', danger: false })) return;
    setResetting(true);
    try {
      const { data } = await api.post(`/roles/${selected._id}/reset`);
      setRoles(prev => prev.map(r => r._id === selected._id ? data.role : r));
      setSelected(data.role);
      setPerms(data.role.permissions);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } finally { setResetting(false); }
  };

  // ── Créer un rôle ────────────────────────────────────────────────────────────

  const createRole = async () => {
    if (!newName.trim()) return;
    const code = newName.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
    const { data } = await api.post('/roles', { name: newName, code, color: newColor, description: newDesc, permissions: [], isSystem: false });
    setNewName(''); setNewColor('#1E40AF'); setNewDesc(''); setCreating(false);
    const updated = [...roles, data.role];
    setRoles(updated);
    selectRole(data.role);
  };

  // ── Supprimer un rôle ────────────────────────────────────────────────────────

  const deleteRole = async (r: Role) => {
    if (!await confirmDelete(`Supprimer le rôle "${r.name}" ?`, 'Les utilisateurs avec ce rôle n\'auront plus de permissions.')) return;
    await api.delete(`/roles/${r._id}`);
    const next = roles.filter(x => x._id !== r._id);
    setRoles(next);
    if (selected?._id === r._id) {
      setSelected(next[0] ?? null);
      setPerms(next[0]?.permissions ?? []);
    }
  };

  // ── Groupes de modules ───────────────────────────────────────────────────────

  const groups = [...new Set(MODULES.map(m => m.group))];

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div style={{ display: 'flex', gap: 20, height: 'calc(100vh - 200px)', minHeight: 500 }}>

      {/* ── Colonne gauche : liste des rôles ── */}
      <div style={{ width: 250, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Card padding={0} style={{ overflow: 'hidden', flex: 1, display: 'flex', flexDirection: 'column' }}>

          <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--neutral-900)' }}>Rôles ({roles.length})</span>
            <button onClick={() => setCreating(c => !c)} title="Créer un rôle" style={{
              width: 28, height: 28, borderRadius: 8, background: creating ? 'var(--primary-100)' : 'var(--primary-50)',
              color: 'var(--primary-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', cursor: 'pointer',
            }}>
              <Icon name={creating ? 'x' : 'plus'} size={14} />
            </button>
          </div>

          {/* Formulaire nouveau rôle */}
          {creating && (
            <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--neutral-100)', background: 'var(--neutral-50)', flexShrink: 0 }}>
              <Input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Nom du rôle *" inputSize="sm" style={{ marginBottom: 8 }} />
              <Input value={newDesc} onChange={e => setNewDesc(e.target.value)} placeholder="Description" inputSize="sm" style={{ marginBottom: 8 }} />
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
                <input type="color" value={newColor} onChange={e => setNewColor(e.target.value)}
                  style={{ width: 32, height: 32, borderRadius: 6, border: '1px solid var(--neutral-200)', padding: 2, cursor: 'pointer' }} />
                <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>Couleur d'identification</span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <Button variant="primary" size="xs" onClick={createRole} fullWidth>Créer</Button>
                <Button variant="ghost" size="xs" onClick={() => setCreating(false)} fullWidth>Annuler</Button>
              </div>
            </div>
          )}

          {/* Liste des rôles */}
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {/* Rôles système en premier */}
            {[true, false].map(isSystem => {
              const group = roles.filter(r => r.isSystem === isSystem);
              if (group.length === 0) return null;
              return (
                <div key={String(isSystem)}>
                  <div style={{ padding: '8px 14px 4px', fontSize: 10, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                    {isSystem ? 'Rôles système' : 'Rôles personnalisés'}
                  </div>
                  {group.map(r => {
                    const { count } = permSummary(r.permissions);
                    const isActive = selected?._id === r._id;
                    return (
                      <button key={r._id} onClick={() => selectRole(r)} style={{
                        width: '100%', padding: '10px 14px', textAlign: 'left',
                        display: 'flex', alignItems: 'center', gap: 10,
                        background: isActive ? 'var(--primary-50)' : 'white',
                        borderBottom: '1px solid var(--neutral-50)',
                        border: 'none', cursor: 'pointer',
                        borderLeft: isActive ? `3px solid ${r.color}` : '3px solid transparent',
                        transition: 'all .12s',
                      }}>
                        <span style={{ width: 9, height: 9, borderRadius: '50%', background: r.color, flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 600, color: isActive ? 'var(--primary-700)' : 'var(--neutral-900)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {r.name}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 1 }}>
                            {count} permission{count !== 1 ? 's' : ''}
                          </div>
                        </div>
                        {!r.isSystem && (
                          <button onClick={e => { e.stopPropagation(); deleteRole(r); }} title="Supprimer" style={{
                            width: 22, height: 22, borderRadius: 5, background: 'none', border: 'none',
                            cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: 'var(--neutral-400)',
                          }}>
                            <Icon name="trash" size={12} />
                          </button>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* ── Colonne droite : éditeur de permissions ── */}
      {selected ? (
        <Card padding={0} style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

          {/* Header */}
          <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0, flexWrap: 'wrap', rowGap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 200 }}>
              <span style={{ width: 12, height: 12, borderRadius: '50%', background: editColor, flexShrink: 0 }} />
              <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--neutral-900)' }}>{editName}</span>
              {selected.isSystem && (
                <span style={{ padding: '2px 8px', borderRadius: 20, background: 'var(--neutral-100)', color: 'var(--neutral-600)', fontSize: 11, fontWeight: 600 }}>
                  Système
                </span>
              )}
              {saved && (
                <span style={{ padding: '2px 10px', borderRadius: 20, background: '#DCFCE7', color: '#16A34A', fontSize: 12, fontWeight: 600 }}>
                  ✓ Enregistré
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {selected.isSystem && (
                <Button variant="ghost" size="sm" icon="refresh-cw" loading={resetting} onClick={resetToDefault}>
                  Restaurer par défaut
                </Button>
              )}
              <Button variant="primary" size="sm" icon="check" loading={saving} onClick={save}>
                Enregistrer
              </Button>
            </div>
          </div>

          {/* Métadonnées du rôle */}
          <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--neutral-100)', background: 'var(--neutral-50)', flexShrink: 0 }}>
            <div style={{ display: 'grid', gridTemplateColumns: selected.isSystem ? '1fr 1fr auto' : '1fr 1fr 1fr auto', gap: 12, alignItems: 'end' }}>
              {!selected.isSystem && (
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 5, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Nom du rôle</label>
                  <input style={inputStyle} value={editName} onChange={e => { setEditName(e.target.value); setSaved(false); }} placeholder="Nom du rôle" />
                </div>
              )}
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 5, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Description</label>
                <input style={inputStyle} value={editDesc} onChange={e => { setEditDesc(e.target.value); setSaved(false); }} placeholder="Description du rôle…" />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 5, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Couleur</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input type="color" value={editColor} onChange={e => { setEditColor(e.target.value); setSaved(false); }}
                    style={{ width: 36, height: 36, borderRadius: 8, border: '1px solid var(--neutral-200)', padding: 2, cursor: 'pointer' }} />
                  <span style={{ fontSize: 12, color: 'var(--neutral-500)', fontFamily: 'monospace' }}>{editColor}</span>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <button onClick={selectAll} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 11, fontWeight: 600, color: '#16A34A', whiteSpace: 'nowrap' }}>
                  ✓ Tout activer
                </button>
                <button onClick={clearAll} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 11, fontWeight: 600, color: '#DC2626', whiteSpace: 'nowrap' }}>
                  ✕ Tout effacer
                </button>
              </div>
            </div>
          </div>

          {/* Matrice des permissions */}
          <div style={{ flex: 1, overflow: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                <tr style={{ background: '#F8FAFC' }}>
                  <th style={{ padding: '10px 18px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', textTransform: 'uppercase', borderBottom: '2px solid var(--neutral-100)', minWidth: 190 }}>
                    Module
                  </th>
                  {ACTIONS.map(a => (
                    <th key={a.id} style={{ padding: '10px 8px', textAlign: 'center', borderBottom: '2px solid var(--neutral-100)', minWidth: 72 }}>
                      <button onClick={() => toggleActionColumn(a.id)} title={`Basculer toute la colonne "${a.label}"`} style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px', borderRadius: 6,
                        transition: 'background .1s',
                      }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--neutral-100)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'none'}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: a.color, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{a.label}</span>
                        <span style={{ fontSize: 9, color: 'var(--neutral-400)', fontWeight: 500 }}>clic = tout</span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map(group => {
                  const groupModules = MODULES.filter(m => m.group === group);
                  return (
                    <React.Fragment key={group}>
                      <tr>
                        <td colSpan={6} style={{ padding: '10px 18px 4px', fontSize: 10, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.08em', textTransform: 'uppercase', background: 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-100)', borderTop: '1px solid var(--neutral-100)' }}>
                          {group}
                        </td>
                      </tr>
                      {groupModules.map((mod, idx) => {
                        const allChecked = ACTIONS.every(a => hasAction(mod.id, a.id));
                        const anyChecked = ACTIONS.some(a => hasAction(mod.id, a.id));
                        return (
                          <tr key={mod.id} style={{ background: idx % 2 === 0 ? 'white' : '#FAFAFA', transition: 'background .08s' }}
                            onMouseEnter={e => e.currentTarget.style.background = '#F0F7FF'}
                            onMouseLeave={e => e.currentTarget.style.background = idx % 2 === 0 ? 'white' : '#FAFAFA'}>
                            <td style={{ padding: '9px 18px', fontSize: 13.5, fontWeight: 500, color: 'var(--neutral-800)', borderBottom: '1px solid var(--neutral-50)' }}>
                              <label style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer' }}>
                                <input
                                  type="checkbox"
                                  checked={allChecked}
                                  ref={el => { if (el) el.indeterminate = !allChecked && anyChecked; }}
                                  onChange={() => toggleModule(mod.id)}
                                  style={{ width: 15, height: 15, cursor: 'pointer', accentColor: '#1E40AF' }}
                                />
                                {mod.label}
                                {mod.note && (
                                  <span style={{ fontSize: 11.5, fontWeight: 400, color: 'var(--neutral-400)' }}>
                                    · {mod.note}
                                  </span>
                                )}
                              </label>
                            </td>
                            {ACTIONS.map(a => (
                              <td key={a.id} style={{ padding: '9px 8px', textAlign: 'center', borderBottom: '1px solid var(--neutral-50)' }}>
                                <input
                                  type="checkbox"
                                  checked={hasAction(mod.id, a.id)}
                                  onChange={() => toggleAction(mod.id, a.id)}
                                  style={{ width: 16, height: 16, cursor: 'pointer', accentColor: a.color }}
                                />
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

        </Card>
      ) : (
        <Card style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ textAlign: 'center', color: 'var(--neutral-400)' }}>
            <Icon name="shield" size={40} color="var(--neutral-200)" />
            <p style={{ marginTop: 12, fontSize: 14 }}>Sélectionnez un rôle pour modifier ses permissions.</p>
          </div>
        </Card>
      )}
    </div>
  );
}
