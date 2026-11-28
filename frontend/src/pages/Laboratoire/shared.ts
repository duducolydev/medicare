import type { LabCategory, LabRequestStatus, LabUrgency } from '../../services/laboratory';

/**
 * Libellés, couleurs et étapes communs au module Laboratoire.
 *
 * Extraits sans modification du fichier d'origine : ce sont les mêmes valeurs,
 * désormais partagées au lieu d'être visibles par simple voisinage.
 */

export const CATEGORY_LABEL: Record<LabCategory, string> = {
  hematologie:   'Hématologie',
  biochimie:     'Biochimie',
  microbiologie: 'Microbiologie',
  immunologie:   'Immunologie',
  hormonologie:  'Hormonologie',
  coagulation:   'Coagulation',
  urologie:      'Urologie',
  parasitologie: 'Parasitologie',
  autre:         'Autre',
};

export const CATEGORY_ICON: Record<LabCategory, string> = {
  hematologie:   'activity',
  biochimie:     'flask',
  microbiologie: 'zap',
  immunologie:   'shield',
  hormonologie:  'trending-up',
  coagulation:   'droplet',
  urologie:      'filter',
  parasitologie: 'search',
  autre:         'more',
};

export const CATEGORY_COLOR: Record<LabCategory, string> = {
  hematologie:   'danger',
  biochimie:     'primary',
  microbiologie: 'warning',
  immunologie:   'teal',
  hormonologie:  'info',
  coagulation:   'info',
  urologie:      'success',
  parasitologie: 'neutral',
  autre:         'neutral',
};

export const STATUS_LABEL: Record<LabRequestStatus, string> = {
  'requested':        'Reçue',
  'sample-collected': 'Collecte faite',
  'in-progress':      'En cours',
  'completed':        'Terminée',
  'cancelled':        'Annulée',
};

export const STATUS_TONE: Record<LabRequestStatus, string> = {
  'requested':        'info',
  'sample-collected': 'warning',
  'in-progress':      'primary',
  'completed':        'success',
  'cancelled':        'danger',
};

export const URGENCY_LABEL: Record<LabUrgency, string> = {
  routine: 'Routine',
  urgent:  'Urgent',
  stat:    'STAT',
};

export const URGENCY_TONE: Record<LabUrgency, string> = {
  routine: 'neutral',
  urgent:  'warning',
  stat:    'danger',
};

export const STATUS_STEPS: LabRequestStatus[] = ['requested', 'sample-collected', 'in-progress', 'completed'];

export const FLAG_COLOR: Record<string, string> = {
  H: 'var(--danger-600)', HH: 'var(--danger-700)',
  L: 'var(--info-600)',   LL: 'var(--info-700)',
  POS: 'var(--danger-600)', NEG: 'var(--success-600)',
};
