import type React from 'react';
import type { DrugCategory, MovementType } from '../../services/pharmacy';

/** Libellés et tons communs à l'écran Pharmacie. Extrait sans modification. */

export type View = 'stock' | 'dispensations' | 'mouvements';

export const CATEGORY_LABEL: Record<DrugCategory, string> = {
  antibiotique:      'Antibiotique',
  antalgique:        'Antalgique / AINS',
  antihypertenseur:  'Antihypertenseur',
  antidiabétique:    'Antidiabétique',
  antipaludéen:      'Antipaludéen',
  cardiovasculaire:  'Cardiovasculaire',
  neurologie:        'Neurologie',
  gynécologie:       'Gynécologie',
  gastroenterologie: 'Gastro-entérologie',
  respiratoire:      'Respiratoire',
  autre:             'Autre',
};

export const CATEGORY_TONE: Record<DrugCategory, 'warning'|'neutral'|'danger'|'primary'|'teal'|'info'|'success'> = {
  antibiotique:      'warning',
  antalgique:        'neutral',
  antihypertenseur:  'danger',
  antidiabétique:    'primary',
  antipaludéen:      'teal',
  cardiovasculaire:  'danger',
  neurologie:        'info',
  gynécologie:       'teal',
  gastroenterologie: 'neutral',
  respiratoire:      'primary',
  autre:             'neutral',
};

export const CATEGORIES = Object.keys(CATEGORY_LABEL) as DrugCategory[];

export const STOCK_STATUS_TONE: Record<string, 'success'|'warning'|'danger'> = {
  ok:  'success',
  low: 'warning',
  out: 'danger',
};
export const STOCK_STATUS_LABEL: Record<string, string> = {
  ok:  'OK',
  low: 'Stock bas',
  out: 'Rupture',
};

export const MOVEMENT_TONE: Record<MovementType, 'success'|'primary'|'neutral'|'warning'> = {
  entry:       'success',
  dispensing:  'primary',
  adjustment:  'neutral',
  expiry:      'warning',
};
export const MOVEMENT_LABEL: Record<MovementType, string> = {
  entry:       'Entrée',
  dispensing:  'Dispensation',
  adjustment:  'Ajustement',
  expiry:      'Péremption',
};

export function daysUntil(d: string) {
  const diff = Math.ceil((new Date(d).getTime() - Date.now()) / 86400_000);
  return diff;
}

export const inputSt: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)',
  fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box',
  fontFamily: 'inherit', color: 'var(--neutral-900)', background: 'white',
};
