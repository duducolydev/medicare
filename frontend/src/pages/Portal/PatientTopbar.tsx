import { Avatar } from '../../components/ui';
import Icon from '../../components/ui/Icon';
import { usePatientAuth } from '../../context/PatientAuthContext';
import { calcAge } from '../../services/dashboard';
import { type Section, SECTION_LABELS } from './shared';

export default function PatientTopbar({ section }: { section: Section }) {
  const { user, profile } = usePatientAuth();
  const name = user ? `${user.firstName} ${user.lastName}` : '';
  const age  = calcAge(profile?.dateOfBirth);

  return (
    <header style={{ height: 68, padding: '0 32px', background: 'white', borderBottom: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, gap: 16 }}>
      <div>
        <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: 2 }}>
          Portail patient
        </div>
        <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.01em', color: 'var(--neutral-900)' }}>
          {SECTION_LABELS[section]}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--neutral-50)', borderRadius: 10, padding: '8px 14px', width: 260 }}>
          <Icon name="search" size={15} color="var(--neutral-400)"/>
          <input placeholder="Rechercher médecin, spécialité…" style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: 13, flex: 1 }}/>
        </div>
        <button style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--neutral-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
          <Icon name="bell" size={18} color="var(--neutral-700)"/>
          <span style={{ position: 'absolute', top: 8, right: 9, width: 7, height: 7, borderRadius: '50%', background: 'var(--danger-500)', border: '2px solid var(--neutral-50)' }}/>
        </button>
        {user && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 12px', background: 'var(--neutral-50)', borderRadius: 10 }}>
            <Avatar name={name} size={32} status="online"/>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.2 }}>{name}</div>
              {age > 0 && <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{age} ans{profile?.bloodGroup ? ` · ${profile.bloodGroup}` : ''}</div>}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

// ── Section Accueil ───────────────────────────────────────────────────────────
