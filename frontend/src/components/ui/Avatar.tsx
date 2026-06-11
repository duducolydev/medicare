import React from 'react';

type Status = 'online' | 'busy' | 'offline';

interface AvatarProps {
  name?: string;
  src?: string;
  size?: number;
  status?: Status;
  color?: string;
}
interface AvatarGroupProps {
  people: { name: string; src?: string }[];
  max?: number;
  size?: number;
}

const PALETTE = ['#1E40AF', '#0D9488', '#7C3AED', '#DB2777', '#DC2626', '#D97706', '#65A30D', '#0891B2'];
const initials = (name: string) => name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();

export const Avatar: React.FC<AvatarProps> = ({ name = 'AB', src, size = 36, status, color }) => {
  const bg = color || PALETTE[(name.charCodeAt(0) || 0) % PALETTE.length];
  const statusColors: Record<Status, string> = { online: 'var(--success-500)', busy: 'var(--warning-500)', offline: 'var(--neutral-400)' };
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <div style={{
        width: size, height: size, borderRadius: '50%',
        background: src ? `url(${src}) center/cover` : `linear-gradient(135deg, ${bg}, ${bg}cc)`,
        color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontWeight: 700, fontSize: size * 0.38, letterSpacing: '-0.02em',
        boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,0.2)',
      }}>
        {!src && initials(name)}
      </div>
      {status && (
        <span style={{
          position: 'absolute', bottom: 0, right: 0,
          width: size * 0.3, height: size * 0.3, borderRadius: '50%',
          background: statusColors[status], border: '2px solid white',
        }} />
      )}
    </div>
  );
};

export const AvatarGroup: React.FC<AvatarGroupProps> = ({ people, max = 4, size = 28 }) => {
  const visible = people.slice(0, max);
  const overflow = people.length - max;
  return (
    <div style={{ display: 'flex' }}>
      {visible.map((p, i) => (
        <div key={i} style={{ marginLeft: i === 0 ? 0 : -size * 0.3, border: '2px solid white', borderRadius: '50%' }}>
          <Avatar {...p} size={size} />
        </div>
      ))}
      {overflow > 0 && (
        <div style={{
          marginLeft: -size * 0.3, width: size, height: size, borderRadius: '50%',
          background: 'var(--neutral-100)', border: '2px solid white',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: size * 0.34, fontWeight: 700, color: 'var(--neutral-700)',
        }}>+{overflow}</div>
      )}
    </div>
  );
};

export default Avatar;
