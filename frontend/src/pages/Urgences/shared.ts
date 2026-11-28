import type React from 'react';
import type { Orientation } from '../../services/emergency';
import type { DeathCircumstance } from '../../services/morgue';
import type { RoomType } from '../../services/rooms';

/**
 * Barème de triage, orientations et aides de temps du module Urgences.
 *
 * Extraits sans modification. Le barème porte les délais de prise en charge
 * attendus par niveau : c'est lui qui fait la priorité à l'écran.
 */

export const TRIAGE: Record<number, { label: string; color: string; bg: string; border: string; delay: string }> = {
  1: { label: 'Critique',    color: '#DC2626', bg: '#FEF2F2', border: '#FECACA', delay: 'Immédiat'  },
  2: { label: 'Très urgent', color: '#EA580C', bg: '#FFF7ED', border: '#FED7AA', delay: '< 20 min' },
  3: { label: 'Urgent',      color: '#CA8A04', bg: '#FEFCE8', border: '#FDE68A', delay: '< 60 min' },
  4: { label: 'Peu urgent',  color: '#16A34A', bg: '#F0FDF4', border: '#BBF7D0', delay: '< 2 h'    },
  5: { label: 'Non urgent',  color: '#2563EB', bg: '#EFF6FF', border: '#BFDBFE', delay: '< 4 h'    },
};

export const ORIENTATIONS: { value: Orientation; label: string; icon: string }[] = [
  { value: 'hospitalisation', label: 'Hospitalisation', icon: '🏥' },
  { value: 'consultation',    label: 'Consultation',    icon: '🩺' },
  { value: 'sortie',          label: 'Sortie',          icon: '🚶' },
  { value: 'transfert',       label: 'Transfert',       icon: '🚑' },
  { value: 'deces',           label: 'Décès',           icon: '✝️'  },
];

export const CIRCUMSTANCES: { value: DeathCircumstance; label: string }[] = [
  { value: 'natural',      label: 'Cause naturelle'     },
  { value: 'accidental',   label: 'Accident'            },
  { value: 'undetermined', label: 'Indéterminée'        },
  { value: 'judicial',     label: 'Judiciaire / légale' },
];

export const ROOM_TYPE_CFG: Record<RoomType, { label: string; color: string; bg: string }> = {
  standard:    { label: 'Standard',    color: '#1E40AF', bg: '#EFF6FF' },
  private:     { label: 'Privée',      color: '#7C3AED', bg: '#F5F3FF' },
  icu:         { label: 'USI',         color: '#DC2626', bg: '#FEF2F2' },
  maternity:   { label: 'Maternité',   color: '#DB2777', bg: '#FDF2F8' },
  observation: { label: 'Observation', color: '#D97706', bg: '#FFFBEB' },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

export function timeAgo(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (diff < 1)  return 'À l\'instant';
  if (diff < 60) return `${diff} min`;
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  return m > 0 ? `${h}h${m.toString().padStart(2, '0')}` : `${h}h`;
}

export function toDatetimeLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDuration(fromIso: string, toLocal: string): string {
  const diff = Math.max(0, Math.floor((new Date(toLocal).getTime() - new Date(fromIso).getTime()) / 60000));
  if (diff < 60) return `${diff} min`;
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  return m > 0 ? `${h}h${m.toString().padStart(2, '0')}` : `${h}h`;
}

export const inp: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 8, border: '1px solid var(--neutral-200)',
  fontSize: 14, color: 'var(--neutral-900)', outline: 'none',
  width: '100%', boxSizing: 'border-box', background: 'white',
};
