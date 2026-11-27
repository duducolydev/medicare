import React, { useState, useEffect, useCallback } from 'react';
import { Icon, Avatar } from '../ui';
import { useAuth } from '../../context/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useSettings } from '../../context/SettingsContext';
import { api } from '../../services/api';

// ── Types ──────────────────────────────────────────────────────────────────────
interface NavItem {
  id: string;
  label: string;
  icon: string;
  module: string | null;
}

interface NavGroup {
  id: string;
  label: string | null;
  icon?: string;
  items: NavItem[];
}

// ── Structure de navigation ────────────────────────────────────────────────────
const NAV_GROUPS: NavGroup[] = [
  {
    id: 'top',
    label: null,
    items: [
      { id: 'dashboard', label: 'Tableau de bord', icon: 'home', module: null },
    ],
  },
  {
    id: 'clinique',
    label: 'Soins & Clinique',
    icon: 'stethoscope',
    items: [
      { id: 'agenda',          label: 'Agenda & RDV',     icon: 'calendar',        module: 'agenda'          },
      { id: 'patients',        label: 'Patients',          icon: 'users',           module: 'dpe'             },
      { id: 'consultations',   label: 'Consultations',     icon: 'stethoscope',     module: 'consultations'   },
      { id: 'teleconsult',     label: 'Téléconsultation',  icon: 'video',           module: 'teleconsultation'},
      { id: 'urgences',        label: 'Urgences',          icon: 'activity',        module: 'urgences'        },
      { id: 'admissions',      label: 'Bureau des entrées',icon: 'file-text',       module: 'admissions'      },
      { id: 'hospitalisation', label: 'Hospitalisation',   icon: 'building',        module: 'hospitalisation' },
    ],
  },
  {
    id: 'medico',
    label: 'Médico-technique',
    icon: 'flask',
    items: [
      { id: 'pharmacy',   label: 'Pharmacie & stock', icon: 'pill',            module: 'pharmacie'     },
      { id: 'laboratoire',label: 'Laboratoire',        icon: 'flask',           module: 'laboratoire'   },
      { id: 'imagerie',   label: 'Imagerie médicale',  icon: 'camera',          module: 'imagerie'      },
      { id: 'bloc',       label: 'Bloc opératoire',    icon: 'scissors',        module: 'bloc'          },
      { id: 'maternite',  label: 'Maternité',          icon: 'department-gyno', module: 'maternite'     },
      { id: 'soins',      label: 'Soins infirmiers',   icon: 'heart',           module: 'soinsInfirmiers'},
    ],
  },
  {
    id: 'finance',
    label: 'Finance & Gestion',
    icon: 'wallet',
    items: [
      { id: 'billing',           label: 'Facturation',         icon: 'file',      module: 'facturation'       },
      { id: 'caisse',            label: 'Caisse & Paiements',  icon: 'wallet',    module: 'paiements'         },
      { id: 'assurances',        label: 'Assurances',          icon: 'shield',    module: 'assurances'        },
      { id: 'comptabilite',      label: 'Comptabilité',        icon: 'coins',     module: 'comptabilite'      },
      { id: 'approvisionnement', label: 'Approvisionnement',   icon: 'package',   module: 'approvisionnement' },
      { id: 'qualite',           label: 'Qualité & Incidents', icon: 'shield',    module: 'qualite'           },
      { id: 'analytics',         label: 'Analytique',          icon: 'chart-bar', module: 'analytique'        },
      { id: 'rapports',          label: 'Rapports',            icon: 'file-text', module: 'rapports'          },
    ],
  },
  {
    id: 'rh',
    label: 'Ressources humaines',
    icon: 'user',
    items: [
      { id: 'staff',   label: 'Personnel',         icon: 'user',     module: 'personnel' },
      { id: 'planning',label: 'Planning & Gardes',  icon: 'calendar', module: 'planning'  },
      { id: 'conges',  label: 'Congés & Absences',  icon: 'clock',    module: 'conges'    },
    ],
  },
  {
    id: 'logistique',
    label: 'Logistique',
    icon: 'truck',
    items: [
      { id: 'transport',   label: 'Transport',   icon: 'truck',    module: 'transport'   },
      { id: 'equipements', label: 'Équipements', icon: 'settings', module: 'equipements' },
      { id: 'morgue',      label: 'Morgue',      icon: 'file',     module: 'morgue'      },
    ],
  },
  {
    id: 'comm',
    label: null,
    items: [
      { id: 'messagerie', label: 'Messagerie', icon: 'message-circle', module: 'messagerie' },
    ],
  },
];

const LOWER_ITEMS = [
  { id: 'profile',  label: 'Mon profil',  icon: 'user-circle', adminOnly: false },
  { id: 'settings', label: 'Paramètres', icon: 'settings',     adminOnly: true  },
];

// ── Props ──────────────────────────────────────────────────────────────────────
interface SidebarProps {
  active: string;
  onNavigate: (id: string) => void;
  collapsed?: boolean;
  onToggle?: () => void;
}

// ── Composant ──────────────────────────────────────────────────────────────────
const Sidebar: React.FC<SidebarProps> = ({ active, onNavigate, collapsed = false, onToggle }) => {
  const { user, logout } = useAuth();
  const { settings }     = useSettings();
  const modules          = settings?.modules as unknown as Record<string, boolean> | undefined;
  const { canView }      = usePermissions();

  const [stockAlertCount, setStockAlertCount] = useState(0);
  const [msgUnreadCount,  setMsgUnreadCount]  = useState(0);

  // Groupe contenant l'élément actif
  const findActiveGroup = (id: string) =>
    NAV_GROUPS.find(g => g.label !== null && g.items.some(i => i.id === id))?.id;

  const [openGroups, setOpenGroups] = useState<Set<string>>(() => {
    const ag = findActiveGroup(active);
    // Ouvre le groupe actif + clinique par défaut
    return new Set([ag ?? 'clinique'].filter(Boolean));
  });

  // Si on navigue vers un item dans un groupe fermé, ouvre-le
  useEffect(() => {
    const ag = findActiveGroup(active);
    if (ag) setOpenGroups(prev => prev.has(ag) ? prev : new Set([...prev, ag]));
  }, [active]);

  const toggleGroup = (id: string) =>
    setOpenGroups(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });

  // Alertes
  const fetchAlerts = useCallback(async () => {
    try { const r = await api.get<{ alertCount: number }>('/pharmacy/alerts'); setStockAlertCount(r.data.alertCount ?? 0); } catch {}
  }, []);

  const fetchMsgUnread = useCallback(async () => {
    try { const r = await api.get<{ unreadCount: number }>('/messages/unread-count'); setMsgUnreadCount(r.data.unreadCount ?? 0); } catch {}
  }, []);

  useEffect(() => {
    fetchAlerts(); fetchMsgUnread();
    const i1 = setInterval(fetchAlerts,    60_000);
    const i2 = setInterval(fetchMsgUnread, 30_000);
    return () => { clearInterval(i1); clearInterval(i2); };
  }, [fetchAlerts, fetchMsgUnread]);

  const getBadge = (itemId: string) => {
    if (itemId === 'pharmacy')   return stockAlertCount > 0 ? stockAlertCount : null;
    if (itemId === 'messagerie') return msgUnreadCount  > 0 ? msgUnreadCount  : null;
    return null;
  };

  // Un module coupé dans les paramètres disparaît pour tout le monde ; un module
  // actif mais hors des droits du rôle disparaît pour cet utilisateur, au lieu
  // de mener à un écran « Accès refusé ».
  const isVisible = (item: NavItem) => {
    if (item.module === null) return true;
    if (modules && modules[item.module] === false) return false;
    return canView(item.module);
  };

  // ── Rendu d'un item (mode étendu) ─────────────────────────────────────────
  const renderItem = (item: NavItem) => {
    if (!isVisible(item)) return null;
    const isActive = active === item.id;
    const badge    = getBadge(item.id);

    return (
      <button
        key={item.id}
        onClick={() => onNavigate(item.id)}
        style={{
          display: 'flex', alignItems: 'center', gap: 9,
          padding: '7px 10px 7px 12px', borderRadius: 8,
          width: '100%', textAlign: 'left', cursor: 'pointer', border: 'none',
          background: isActive ? 'var(--primary-50)' : 'transparent',
          color: isActive ? 'var(--primary-600)' : 'var(--neutral-600)',
          fontWeight: isActive ? 600 : 400, fontSize: 13.5,
        }}
      >
        <Icon name={item.icon} size={15} strokeWidth={isActive ? 2.2 : 1.75} color="currentColor" style={{ flexShrink: 0 } as React.CSSProperties}/>
        <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>
        {badge !== null && (
          <span style={{ background: 'var(--danger-500)', color: 'white', fontSize: 10, fontWeight: 700, padding: '1px 5px', borderRadius: 8, flexShrink: 0 }}>
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </button>
    );
  };

  // ── Rendu d'un item (mode réduit = icône seule) ───────────────────────────
  const renderIconItem = (item: NavItem) => {
    if (!isVisible(item)) return null;
    const isActive = active === item.id;
    const badge    = getBadge(item.id);
    return (
      <button
        key={item.id}
        onClick={() => onNavigate(item.id)}
        title={item.label}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          width: 40, height: 40, borderRadius: 10, cursor: 'pointer', border: 'none',
          background: isActive ? 'var(--primary-50)' : 'transparent',
          color: isActive ? 'var(--primary-600)' : 'var(--neutral-500)',
          position: 'relative', flexShrink: 0,
        }}
      >
        <Icon name={item.icon} size={18} strokeWidth={isActive ? 2.2 : 1.75} color="currentColor"/>
        {badge !== null && (
          <span style={{ position: 'absolute', top: 4, right: 4, width: 8, height: 8, borderRadius: '50%', background: 'var(--danger-500)', border: '1.5px solid white' }}/>
        )}
      </button>
    );
  };

  // ── Mode réduit ───────────────────────────────────────────────────────────
  if (collapsed) {
    return (
      <aside style={{
        width: 60, background: 'white', borderRight: '1px solid var(--neutral-100)',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        padding: '14px 0', flexShrink: 0, transition: 'width 0.22s ease',
        overflow: 'hidden',
      }}>
        {/* Logo */}
        <div style={{ marginBottom: 16, cursor: 'pointer' }} onClick={() => onNavigate('dashboard')}>
          {settings?.logo
            ? <img src={settings.logo} alt="" style={{ width: 30, height: 30, objectFit: 'contain', borderRadius: 6 }}/>
            : (
              <svg width={28} height={28} viewBox="0 0 40 40" fill="none">
                <circle cx="20" cy="20" r="18" stroke="var(--primary-700)" strokeWidth="2.5" fill="white"/>
                <path d="M16 10h8v6h6v8h-6v6h-8v-6h-6v-8h6z" fill="var(--primary-700)"/>
                <circle cx="30" cy="10" r="3.5" fill="var(--accent)"/>
              </svg>
            )
          }
        </div>

        {/* Items avec séparateurs entre groupes */}
        <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, width: '100%', padding: '0 10px' }}>
          {NAV_GROUPS.map((group, gi) => {
            const visibleItems = group.items.filter(isVisible);
            if (visibleItems.length === 0) return null;
            return (
              <React.Fragment key={group.id}>
                {gi > 0 && group.label !== null && (
                  <div style={{ width: 28, height: 1, background: 'var(--neutral-100)', margin: '4px 0', flexShrink: 0 }}/>
                )}
                {visibleItems.map(renderIconItem)}
              </React.Fragment>
            );
          })}
        </div>

        {/* Bas */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, paddingTop: 10, borderTop: '1px solid var(--neutral-100)', width: '100%', padding: '10px 10px 0' }}>
          {LOWER_ITEMS.filter(it => !it.adminOnly || user?.role === 'admin').map(it => (
            <button key={it.id} onClick={() => onNavigate(it.id)} title={it.label} style={{
              width: 40, height: 40, borderRadius: 10, border: 'none',
              background: active === it.id ? 'var(--primary-50)' : 'transparent',
              color: active === it.id ? 'var(--primary-600)' : 'var(--neutral-400)',
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Icon name={it.icon} size={17}/>
            </button>
          ))}
          {user?.avatar
            ? <img src={user.avatar} alt="" title={user.fullName} style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', margin: '2px 0', cursor: 'pointer' }}/>
            : <div title={user?.fullName}><Avatar name={user?.fullName ?? '?'} size={32} status="online"/></div>
          }
          <button onClick={logout} title="Déconnexion" style={{
            width: 40, height: 40, borderRadius: 10, border: 'none', background: 'transparent',
            color: 'var(--neutral-400)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Icon name="logout" size={16}/>
          </button>
          {/* Bouton déployer */}
          <button onClick={onToggle} title="Déployer la navigation" style={{
            width: 40, height: 34, borderRadius: 9, border: '1px solid var(--neutral-200)',
            background: 'var(--neutral-50)', color: 'var(--neutral-400)', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 2,
          }}>
            <Icon name="chevron-right" size={14}/>
          </button>
        </div>
      </aside>
    );
  }

  // ── Mode étendu ───────────────────────────────────────────────────────────
  return (
    <aside style={{
      width: 256, background: 'white', borderRight: '1px solid var(--neutral-100)',
      display: 'flex', flexDirection: 'column', padding: '14px 10px',
      flexShrink: 0, transition: 'width 0.22s ease', overflow: 'hidden',
    }}>
      {/* ── Logo + bouton réduire ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 4px 18px', marginBottom: 0 }}>
        <div style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }} onClick={() => onNavigate('dashboard')}>
          {settings?.logo
            ? <img src={settings.logo} alt="" style={{ width: 28, height: 28, objectFit: 'contain', borderRadius: 6, flexShrink: 0 }}/>
            : (
              <svg width={26} height={26} viewBox="0 0 40 40" fill="none" style={{ flexShrink: 0 }}>
                <circle cx="20" cy="20" r="18" stroke="var(--primary-700)" strokeWidth="2.5" fill="white"/>
                <path d="M16 10h8v6h6v8h-6v6h-8v-6h-6v-8h6z" fill="var(--primary-700)"/>
                <circle cx="30" cy="10" r="3.5" fill="var(--accent)"/>
              </svg>
            )
          }
          <span style={{ fontWeight: 800, fontSize: 15, color: 'var(--primary-700)', letterSpacing: '-0.02em', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
            {settings?.structureName ?? 'MediCare'}
          </span>
        </div>
        {/* Bouton réduire */}
        <button onClick={onToggle} title="Réduire la navigation" style={{
          width: 26, height: 26, borderRadius: 7, border: '1px solid var(--neutral-200)',
          background: 'var(--neutral-50)', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          <Icon name="chevron-left" size={13} color="var(--neutral-500)"/>
        </button>
      </div>

      {/* ── Navigation principale ── */}
      <nav style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', display: 'flex', flexDirection: 'column', gap: 1 }}>
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(isVisible);
          if (visibleItems.length === 0) return null;

          // Groupe sans libellé (dashboard, messagerie)
          if (group.label === null) {
            return (
              <div key={group.id}>
                {visibleItems.map(item => renderItem(item))}
              </div>
            );
          }

          // Groupe avec en-tête collapsible
          const isOpen        = openGroups.has(group.id);
          const hasActiveItem = visibleItems.some(i => i.id === active);

          return (
            <div key={group.id} style={{ marginBottom: 2 }}>
              {/* En-tête groupe */}
              <button
                onClick={() => toggleGroup(group.id)}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', gap: 7,
                  padding: '6px 10px', borderRadius: 8, cursor: 'pointer', border: 'none',
                  background: 'transparent', textAlign: 'left',
                  color: hasActiveItem ? 'var(--primary-600)' : 'var(--neutral-400)',
                  marginTop: 6,
                }}
              >
                <Icon name={group.icon!} size={13} color="currentColor" style={{ flexShrink: 0 } as React.CSSProperties}/>
                <span style={{ flex: 1, fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', whiteSpace: 'nowrap' }}>
                  {group.label}
                </span>
                <Icon name={isOpen ? 'chevron-down' : 'chevron-right'} size={12} color="currentColor"/>
              </button>

              {/* Items du groupe */}
              {isOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 1, paddingLeft: 6 }}>
                  {visibleItems.map(item => renderItem(item))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* ── Section basse ── */}
      <div style={{ marginTop: 8, paddingTop: 10, borderTop: '1px solid var(--neutral-100)', display: 'flex', flexDirection: 'column', gap: 1 }}>
        <button onClick={() => window.location.href = '/'} style={{
          display: 'flex', alignItems: 'center', gap: 9, padding: '7px 10px', borderRadius: 8,
          border: 'none', background: 'transparent', color: 'var(--neutral-500)', fontSize: 13, cursor: 'pointer', textAlign: 'left',
        }}>
          <Icon name="globe" size={15}/> Page d'accueil
        </button>

        {LOWER_ITEMS.filter(it => !it.adminOnly || user?.role === 'admin').map(it => (
          <button key={it.id} onClick={() => onNavigate(it.id)} style={{
            display: 'flex', alignItems: 'center', gap: 9, padding: '7px 10px', borderRadius: 8,
            border: 'none', cursor: 'pointer', textAlign: 'left', fontSize: 13,
            background: active === it.id ? 'var(--primary-50)' : 'transparent',
            color: active === it.id ? 'var(--primary-600)' : 'var(--neutral-500)',
          }}>
            <Icon name={it.icon} size={15}/> {it.label}
          </button>
        ))}

        {/* Carte utilisateur */}
        <div style={{ marginTop: 6, padding: '10px', background: 'var(--neutral-50)', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
          {user?.avatar
            ? <img src={user.avatar} alt="" style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}/>
            : <Avatar name={user?.fullName ?? '?'} size={32} status="online"/>
          }
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--neutral-900)' }}>
              {user?.firstName} {user?.lastName?.charAt(0)}.
            </div>
            <div style={{ fontSize: 11, color: 'var(--neutral-400)', textTransform: 'capitalize' }}>{user?.role}</div>
          </div>
          <button onClick={logout} style={{ border: 'none', background: 'none', color: 'var(--neutral-400)', cursor: 'pointer', padding: 4, display: 'flex' }}>
            <Icon name="logout" size={15}/>
          </button>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
