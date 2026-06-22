import React from 'react';
import Icon from './Icon';

type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'teal' | 'info';
type Size = 'xs' | 'sm' | 'md';

interface BadgeProps {
  children?: React.ReactNode;
  tone?: Tone;
  dot?: boolean;
  size?: Size;
  icon?: string;
  style?: React.CSSProperties;
}

const tones: Record<Tone, { bg: string; fg: string; dot: string }> = {
  neutral: { bg: 'var(--neutral-100)', fg: 'var(--neutral-700)',  dot: 'var(--neutral-500)' },
  primary: { bg: 'var(--primary-50)',  fg: 'var(--primary-700)',  dot: 'var(--primary-500)' },
  success: { bg: 'var(--success-50)',  fg: 'var(--success-700)',  dot: 'var(--success-500)' },
  warning: { bg: 'var(--warning-50)',  fg: 'var(--warning-700)',  dot: 'var(--warning-500)' },
  danger:  { bg: 'var(--danger-50)',   fg: 'var(--danger-700)',   dot: 'var(--danger-500)' },
  teal:    { bg: 'var(--teal-50)',     fg: 'var(--teal-700)',     dot: 'var(--teal-500)' },
  info:    { bg: 'var(--sky-100)',     fg: 'var(--primary-700)',  dot: 'var(--info-500)' },
};
const sizes: Record<Size, React.CSSProperties> = {
  xs: { padding: '2px 8px',  fontSize: 10.5, height: 18, borderRadius: 6 },
  sm: { padding: '3px 10px', fontSize: 11.5, height: 22, borderRadius: 7 },
  md: { padding: '4px 12px', fontSize: 12.5, height: 26, borderRadius: 8 },
};

export const RdvStatus: React.FC<{ status: string }> = ({ status }) => {
  const map: Record<string, { label: string; tone: Tone }> = {
    pending:   { label: 'En attente', tone: 'warning' },
    confirmed: { label: 'Confirmé',   tone: 'success' },
    cancelled: { label: 'Annulé',     tone: 'neutral' },
    completed: { label: 'Terminé',    tone: 'primary' },
    'no-show': { label: 'Absence',    tone: 'danger'  },
  };
  const m = map[status] ?? map['pending'];
  return <Badge tone={m.tone} dot>{m.label}</Badge>;
};

const Badge: React.FC<BadgeProps> = ({ children, tone = 'neutral', dot, size = 'sm', icon, style }) => {
  const t = tones[tone] ?? tones['neutral'];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      background: t.bg, color: t.fg, fontWeight: 600, lineHeight: 1,
      ...sizes[size], ...style,
    }}>
      {dot && <span style={{ width: 6, height: 6, borderRadius: 999, background: t.dot, flexShrink: 0 }} />}
      {icon && <Icon name={icon} size={11} />}
      {children}
    </span>
  );
};

export default Badge;
