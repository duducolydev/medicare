import React from 'react';
import type { Orientation, TriageLevel } from '../../services/emergency';
import { TRIAGE, ORIENTATIONS } from './shared';

/** Pastilles de triage et d'orientation, partagées par la liste et les modales. */

export const TriageBadge: React.FC<{ level: TriageLevel; size?: 'sm' | 'md' }> = ({ level, size = 'md' }) => {
  const t = TRIAGE[level];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: size === 'sm' ? 4 : 6,
      padding: size === 'sm' ? '2px 8px' : '4px 10px',
      borderRadius: 20, background: t.bg, border: `1px solid ${t.border}`,
      fontSize: size === 'sm' ? 11 : 12, fontWeight: 700, color: t.color,
      whiteSpace: 'nowrap',
    }}>
      <span style={{ width: size === 'sm' ? 6 : 8, height: size === 'sm' ? 6 : 8, borderRadius: '50%', background: t.color, flexShrink: 0 }} />
      N{level} · {t.label}
    </span>
  );
};

// ── OrientationBadge ──────────────────────────────────────────────────────────

export const OrientBadge: React.FC<{ o: Orientation }> = ({ o }) => {
  const item = ORIENTATIONS.find(x => x.value === o);
  if (!item) return null;
  const colors: Record<Orientation, [string, string]> = {
    hospitalisation: ['#1E40AF', '#EFF6FF'],
    consultation:    ['#0D9488', '#F0FDFA'],
    sortie:          ['#16A34A', '#F0FDF4'],
    transfert:       ['#7C3AED', '#F5F3FF'],
    deces:           ['#6B7280', '#F3F4F6'],
  };
  const [color, bg] = colors[o];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 10px',
      borderRadius: 20, background: bg, fontSize: 11, fontWeight: 600, color,
    }}>
      {item.icon} {item.label}
    </span>
  );
};
