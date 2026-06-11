import React from 'react';
import { Icon, Avatar } from '../ui';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';

interface SidebarProps {
  active: string;
  onNavigate: (id: string) => void;
  collapsed?: boolean;
  onToggle?: () => void;
}

const ALL_NAV_ITEMS = [
  { id: 'dashboard',   label: 'Tableau de bord',   icon: 'home',        module: null           },
  { id: 'agenda',      label: 'Agenda & RDV',       icon: 'calendar',    module: 'agenda',   badge: 12 },
  { id: 'patients',    label: 'Patients',            icon: 'users',       module: 'dpe'          },
  { id: 'consultations',label:'Consultations',       icon: 'stethoscope', module: 'consultations'},
  { id: 'teleconsult', label: 'Téléconsultation',    icon: 'video',       module: 'teleconsultation'},
  { id: 'hospitalisation',label:'Hospitalisation',   icon: 'building',    module: 'hospitalisation'},
  { id: 'urgences',    label: 'Urgences',            icon: 'activity',    module: 'urgences'     },
  { id: 'pharmacy',    label: 'Pharmacie & stock',   icon: 'pill',        module: 'pharmacie'    },
  { id: 'laboratoire', label: 'Laboratoire',         icon: 'flask',       module: 'laboratoire'  },
  { id: 'billing',     label: 'Facturation',         icon: 'wallet',      module: 'facturation'  },
  { id: 'staff',       label: 'Personnel',           icon: 'user',        module: 'personnel'    },
  { id: 'analytics',   label: 'Analytique',          icon: 'chart-bar',   module: 'analytique'   },
] as const;

const LOWER_ITEMS = [
  { id: 'profile',  label: 'Mon profil',  icon: 'user-circle', adminOnly: false },
  { id: 'settings', label: 'Paramètres', icon: 'settings',     adminOnly: true  },
  { id: 'help',     label: 'Aide',       icon: 'info',         adminOnly: false },
];

const Sidebar: React.FC<SidebarProps> = ({ active, onNavigate, collapsed = false }) => {
  const { user, logout } = useAuth();
  const { settings }     = useSettings();
  const modules = settings?.modules;

  const visibleItems = ALL_NAV_ITEMS.filter(it =>
    it.module === null || !modules || (modules as Record<string, boolean>)[it.module] !== false
  );

  return (
    <aside style={{
      width: collapsed ? 64 : 248,
      background: 'white', borderRight: '1px solid var(--neutral-100)',
      display: 'flex', flexDirection: 'column', padding: '20px 14px',
      flexShrink: 0, transition: 'width 0.2s ease', overflow: 'hidden',
    }}>
      {/* Logo / Nom structure */}
      <div style={{ padding: '4px 10px 24px', overflow: 'hidden', cursor: 'pointer' }} onClick={() => onNavigate('dashboard')}>
        {settings?.logo ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src={settings.logo} alt="logo" style={{ width: 32, height: 32, objectFit: 'contain', borderRadius: 6 }}/>
            {!collapsed && <div style={{ fontWeight: 800, fontSize: 18, color: 'var(--primary-700)', letterSpacing: '-0.02em', lineHeight: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{settings.structureName}</div>}
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <svg width={32} height={32} viewBox="0 0 40 40" fill="none">
              <circle cx="20" cy="20" r="18" stroke="var(--primary-700)" strokeWidth="2.5" fill="white"/>
              <path d="M16 10h8v6h6v8h-6v6h-8v-6h-6v-8h6z" fill="var(--primary-700)"/>
              <circle cx="30" cy="10" r="3.5" fill="var(--accent)"/>
            </svg>
            {!collapsed && (
              <div style={{ fontWeight: 800, fontSize: 17, color: 'var(--primary-700)', letterSpacing: '-0.02em', lineHeight: 1, whiteSpace: 'nowrap' }}>
                {settings?.structureName ?? 'MediCare'}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Établissement */}
      {!collapsed && (
        <div style={{ margin: '0 0 20px', padding: '12px', borderRadius: 10, background: 'var(--neutral-50)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 36, height: 36, borderRadius: 8, background: 'var(--primary-700)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon name="building" size={18}/>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--neutral-900)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {settings?.structureName ?? 'MediCare'}
            </div>
            <div style={{ fontSize: 11, color: 'var(--neutral-500)', textTransform: 'capitalize' }}>
              {settings?.address?.city ?? 'Dakar'} · {settings?.structureType ?? 'clinique'}
            </div>
          </div>
          <Icon name="chevron-down" size={14} color="var(--neutral-400)"/>
        </div>
      )}

      {/* Navigation principale */}
      <nav style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, overflow: 'auto' }}>
        {visibleItems.map((it) => {
          const isActive = active === it.id;
          const badge = 'badge' in it ? it.badge : undefined;
          return (
            <button key={it.id} onClick={() => onNavigate(it.id)} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: collapsed ? '10px' : '10px 12px', borderRadius: 10,
              background: isActive ? 'var(--primary-50)' : 'transparent',
              color: isActive ? 'var(--primary-700)' : 'var(--neutral-700)',
              fontWeight: isActive ? 600 : 500, fontSize: 13.5,
              textAlign: 'left', justifyContent: collapsed ? 'center' : 'flex-start',
            }}>
              <Icon name={it.icon} size={18} strokeWidth={isActive ? 2 : 1.75} color="currentColor"/>
              {!collapsed && <span style={{ flex: 1 }}>{it.label}</span>}
              {!collapsed && badge && (
                <span style={{ background: 'var(--accent)', color: 'white', fontSize: 10.5, fontWeight: 700, padding: '2px 6px', borderRadius: 10 }}>{badge}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 8 }}>
        {LOWER_ITEMS.filter(it => !it.adminOnly || user?.role === 'admin').map(it => (
          <button key={it.id} onClick={() => onNavigate(it.id)} style={{
            display: 'flex', alignItems: 'center', gap: 12,
            padding: collapsed ? '10px' : '10px 12px', borderRadius: 10,
            color: active === it.id ? 'var(--primary-700)' : 'var(--neutral-600)', fontSize: 13.5, textAlign: 'left',
            background: active === it.id ? 'var(--primary-50)' : 'transparent',
            justifyContent: collapsed ? 'center' : 'flex-start',
          }}>
            <Icon name={it.icon} size={18}/>
            {!collapsed && it.label}
          </button>
        ))}

        {/* User card */}
        {!collapsed && user && (
          <div style={{ marginTop: 8, padding: '12px', background: 'var(--neutral-50)', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
            {user.avatar ? (
              <img src={user.avatar} alt="" style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
            ) : (
              <Avatar name={user.fullName} size={34} status="online"/>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user.firstName} {user.lastName.charAt(0)}.
              </div>
              <div style={{ fontSize: 11, color: 'var(--neutral-500)', textTransform: 'capitalize' }}>{user.role}</div>
            </div>
            <button onClick={logout} style={{ color: 'var(--neutral-400)', padding: 4 }}>
              <Icon name="logout" size={16}/>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;
