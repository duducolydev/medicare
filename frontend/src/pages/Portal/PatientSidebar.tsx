import { Avatar } from '../../components/ui';
import Icon from '../../components/ui/Icon';
import { useSettings } from '../../context/SettingsContext';
import { usePatientAuth } from '../../context/PatientAuthContext';
import type { Section } from './shared';

// ── Sidebar patient ───────────────────────────────────────────────────────────

const NAV: { id: Section; label: string; icon: string }[] = [
  { id: 'home',          label: 'Accueil',             icon: 'home'        },
  { id: 'appointments',  label: 'Mes rendez-vous',     icon: 'calendar'    },
  { id: 'consultations', label: 'Mes consultations',   icon: 'stethoscope' },
  { id: 'analyses',      label: 'Mes analyses',        icon: 'flask'       },
  { id: 'imagerie',      label: 'Mon imagerie',        icon: 'camera'      },
  { id: 'traitements',   label: 'Mes traitements',     icon: 'package'     },
  { id: 'factures',      label: 'Mes factures',        icon: 'file-text'   },
  { id: 'documents',     label: 'Mes documents',       icon: 'file'        },
  { id: 'booking',       label: 'Prendre un RDV',      icon: 'plus'        },
  { id: 'teleconsult',   label: 'Téléconsultation',    icon: 'video'       },
  { id: 'profile',       label: 'Mon profil',           icon: 'user'        },
];

export default function PatientSidebar({ active, onNavigate }: { active: Section; onNavigate: (s: Section) => void }) {
  const { settings }                   = useSettings();
  const { user, profile, logout }      = usePatientAuth();
  const name = user ? `${user.firstName} ${user.lastName}` : '';

  return (
    <aside style={{ width: 232, background: 'white', borderRight: '1px solid var(--neutral-100)', display: 'flex', flexDirection: 'column', padding: '20px 14px', flexShrink: 0 }}>
      {/* Logo */}
      <div style={{ padding: '4px 10px 24px', cursor: 'pointer' }} onClick={() => onNavigate('home')}>
        {settings?.logo
          ? <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img src={settings.logo} alt="" style={{ width: 32, height: 32, objectFit: 'contain', borderRadius: 6 }}/>
              <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--primary-700)', letterSpacing: '-0.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{settings.structureName}</div>
            </div>
          : <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <svg width={32} height={32} viewBox="0 0 40 40" fill="none">
                <circle cx="20" cy="20" r="18" stroke="var(--primary-700)" strokeWidth="2.5" fill="white"/>
                <path d="M16 10h8v6h6v8h-6v6h-8v-6h-6v-8h6z" fill="var(--primary-700)"/>
                <circle cx="30" cy="10" r="3.5" fill="var(--accent)"/>
              </svg>
              <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--primary-700)', letterSpacing: '-0.02em' }}>{settings?.structureName ?? 'MediCare'}</div>
            </div>
        }
      </div>

      {/* Badge espace patient */}
      <div style={{ margin: '0 0 20px', padding: '8px 12px', borderRadius: 10, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', gap: 8 }}>
        <Icon name="user" size={16} color="var(--primary-700)"/>
        <div>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--primary-700)' }}>Espace Patient</div>
          <div style={{ fontSize: 10.5, color: 'var(--primary-500)' }}>{settings?.address?.city ?? 'Dakar'}</div>
        </div>
      </div>

      {/* Navigation */}
      <nav style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
        {NAV.map(it => {
          const isActive = active === it.id;
          return (
            <button key={it.id} onClick={() => onNavigate(it.id)} style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 10,
              background: isActive ? 'var(--primary-50)' : 'transparent',
              color: isActive ? 'var(--primary-700)' : 'var(--neutral-700)',
              fontWeight: isActive ? 600 : 500, fontSize: 13.5, textAlign: 'left',
            }}>
              <Icon name={it.icon} size={18} strokeWidth={isActive ? 2 : 1.75} color="currentColor"/>
              <span style={{ flex: 1 }}>{it.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Lien accueil */}
      <a href="/" style={{
        display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 10,
        color: 'var(--neutral-600)', fontSize: 13.5, textDecoration: 'none',
        marginBottom: 4, borderTop: '1px solid var(--neutral-100)', paddingTop: 10,
      }}>
        <Icon name="globe" size={18}/>
        <span>Retour à l'accueil</span>
      </a>

      {/* Carte utilisateur */}
      {user && (
        <div style={{ marginTop: 4, padding: '12px', background: 'var(--neutral-50)', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
          <Avatar name={name} size={34} status="online"/>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.firstName} {user.lastName.charAt(0)}.</div>
            <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{profile?.patientId ?? 'Patient'}</div>
          </div>
          <button onClick={logout} style={{ color: 'var(--neutral-400)', padding: 4 }}>
            <Icon name="logout" size={15}/>
          </button>
        </div>
      )}
    </aside>
  );
}

// ── Topbar patient ────────────────────────────────────────────────────────────

