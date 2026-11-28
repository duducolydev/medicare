import type React from 'react';
import type { AdmissionStatus, AdmissionSource } from '../../services/hospitalisation';
import type { RoomType, RoomStatus } from '../../services/rooms';

/**
 * Libellés, couleurs, durées de séjour et champs communs au module
 * Hospitalisation. Extraits sans modification.
 */

export const STATUS_CFG: Record<AdmissionStatus, { label: string; color: string; bg: string; border: string; dot: string }> = {
  'admitted':   { label: 'Admis',    color: '#1E40AF', bg: '#EFF6FF', border: '#BFDBFE', dot: '#3B82F6' },
  'in-care':    { label: 'En soins', color: '#059669', bg: '#F0FDF4', border: '#BBF7D0', dot: '#10B981' },
  'discharged': { label: 'Sorti',    color: '#6B7280', bg: '#F9FAFB', border: '#E5E7EB', dot: '#9CA3AF' },
};

export const SOURCE_CFG: Record<AdmissionSource, { label: string; color: string }> = {
  urgences:     { label: 'Urgences',     color: '#DC2626' },
  consultation: { label: 'Consultation', color: '#0D9488' },
  direct:       { label: 'Direct',       color: '#7C3AED' },
};

export const ROOM_TYPE_CFG: Record<RoomType, { label: string; color: string; bg: string }> = {
  standard:    { label: 'Standard',    color: '#1E40AF', bg: '#EFF6FF' },
  private:     { label: 'Privée',      color: '#7C3AED', bg: '#F5F3FF' },
  icu:         { label: 'USI',         color: '#DC2626', bg: '#FEF2F2' },
  maternity:   { label: 'Maternité',   color: '#DB2777', bg: '#FDF2F8' },
  observation: { label: 'Observation', color: '#D97706', bg: '#FFFBEB' },
};

export const ROOM_STATUS_CFG: Record<RoomStatus, { label: string; color: string; bg: string; border: string }> = {
  available:   { label: 'Disponible',  color: '#059669', bg: '#F0FDF4', border: '#BBF7D0' },
  partial:     { label: 'Partielle',   color: '#D97706', bg: '#FFFBEB', border: '#FDE68A' },
  full:        { label: 'Complète',    color: '#DC2626', bg: '#FEF2F2', border: '#FECACA' },
  maintenance: { label: 'Maintenance', color: '#6B7280', bg: '#F9FAFB', border: '#E5E7EB' },
  reserved:    { label: 'Réservée',    color: '#7C3AED', bg: '#F5F3FF', border: '#DDD6FE' },
};

export const BED_STATUS_COLOR: Record<string, string> = {
  available: '#10B981',
  occupied:  '#EF4444',
  reserved:  '#8B5CF6',
};

// ── Helpers ───────────────────────────────────────────────────────────────────

export function stayDuration(from: string, to?: string): string {
  const ms = (to ? new Date(to) : new Date()).getTime() - new Date(from).getTime();
  const d  = Math.floor(ms / 86_400_000);
  const h  = Math.floor((ms % 86_400_000) / 3_600_000);
  if (d === 0) return `${h}h`;
  if (h === 0) return `${d}j`;
  return `${d}j ${h}h`;
}
export function toDatetimeLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const inp: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 8, border: '1px solid var(--neutral-200)',
  fontSize: 14, color: 'var(--neutral-900)', outline: 'none',
  width: '100%', boxSizing: 'border-box', background: 'white',
};

export function deptPrefix(name: string): string {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().substring(0, 3);
}
export function floorDigit(floor: string): string {
  const m = floor.match(/\d/); return m ? m[0] : '1';
}
