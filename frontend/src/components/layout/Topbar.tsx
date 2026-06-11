import React from 'react';
import { Icon, Button, Avatar } from '../ui';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';

interface TopbarProps {
  title: string;
  subtitle?: string;
  compact?: boolean;
}

const Topbar: React.FC<TopbarProps> = ({ title, subtitle, compact = false }) => {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <header style={{
      height: 68, padding: '0 32px', background: 'white',
      borderBottom: '1px solid var(--neutral-100)',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      flexShrink: 0, gap: 16,
    }}>
      <div style={{ minWidth: 0, flex: '0 1 auto' }}>
        {subtitle && (
          <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: 2 }}>
            {subtitle}
          </div>
        )}
        <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.01em', color: 'var(--neutral-900)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {title}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
        {!compact ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--neutral-50)', borderRadius: 10, padding: '8px 14px', width: 280 }}>
            <Icon name="search" size={16} color="var(--neutral-500)" />
            <input placeholder="Rechercher patient, RDV…" style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: 13, flex: 1, minWidth: 0 }} />
            <kbd style={{ fontSize: 10, color: 'var(--neutral-500)', background: 'white', padding: '2px 6px', borderRadius: 4, border: '1px solid var(--neutral-200)', fontFamily: 'var(--font-mono)' }}>⌘K</kbd>
          </div>
        ) : (
          <button style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--neutral-50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="search" size={18} color="var(--neutral-700)" />
          </button>
        )}

        <Button variant="secondary" size="sm" icon="plus" onClick={() => navigate('/agenda')}>
          Nouveau RDV
        </Button>

        <button style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--neutral-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
          <Icon name="bell" size={18} color="var(--neutral-700)" />
          <span style={{ position: 'absolute', top: 8, right: 9, width: 7, height: 7, borderRadius: '50%', background: 'var(--danger-500)', border: '2px solid var(--neutral-50)' }} />
        </button>

        {user && <Avatar name={user.fullName} size={40} status="online" />}
      </div>
    </header>
  );
};

export default Topbar;
