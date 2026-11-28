import type React from 'react';
import type { Consultation } from '../../services/consultations';
import type { LabRequest } from '../../services/laboratory';
import type { Dispensing } from '../../services/pharmacy';
import type { Admission } from '../../services/hospitalisation';
import type { BlocIntervention } from '../../services/bloc';
import type { ImagingRequest } from '../../services/imaging';
import type { Delivery } from '../../services/maternite';

/**
 * Libellés, barème des nuits et champs communs au module Facturation.
 *
 * Extraits sans modification : `nights` et `admissionAmount` reprennent la
 * règle du backend (minuits franchis, minimum une nuit), et doivent continuer
 * de la suivre — un écart ici facture le patient à côté.
 */

export const STATUS_LABEL: Record<string, string> = {
  draft: 'Brouillon', sent: 'Envoyée', partial: 'Partiellement réglée', paid: 'Payée', cancelled: 'Annulée',
};
export const STATUS_TONE: Record<string, 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'teal' | 'info'> = {
  draft: 'neutral', sent: 'info', partial: 'warning', paid: 'success', cancelled: 'danger',
};
export const PAYMENT_LABEL: Record<string, string> = {
  cash: 'Espèces', mobile_money: 'Mobile Money', insurance: 'Assurance', card: 'Carte bancaire', autre: 'Autre',
};
export const DELIVERY_TYPE_LABEL: Record<string, string> = {
  vaginal: 'Voie basse', cesarean: 'Césarienne', forceps: 'Forceps', vacuum: 'Ventouse',
};
export const LINE_TYPE_COLOR: Record<string, string> = {
  consultation: 'var(--primary-600)', lab: 'var(--teal-600)',
  pharmacy: 'var(--success-600)',
  hospitalisation: '#7C3AED', bloc: '#DB2777', imagerie: '#0891B2', maternite: '#D97706',
  other: 'var(--neutral-500)',
};
export const LINE_TYPE_LABEL: Record<string, string> = {
  consultation: 'Consultation', lab: 'Labo', pharmacy: 'Pharma',
  hospitalisation: 'Séjour', bloc: 'Bloc', imagerie: 'Imagerie', maternite: 'Maternité',
  other: 'Autre',
};

/** Sources facturables disponibles pour un patient. */
export interface BillingSources {
  consultations:   Consultation[];
  labRequests:     LabRequest[];
  dispensings:     Dispensing[];
  admissions:      Admission[];
  interventions:   BlocIntervention[];
  imagingRequests: ImagingRequest[];
  deliveries:      Delivery[];
}

/** Nuits facturables d'un séjour — même règle que le backend : minuits franchis, minimum 1. */
export function nights(a: Admission): number {
  const start = new Date(a.admissionDate); start.setHours(0, 0, 0, 0);
  const end   = a.dischargeDate ? new Date(a.dischargeDate) : new Date();
  end.setHours(0, 0, 0, 0);
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000));
}

export function admissionAmount(a: Admission): number {
  return nights(a) * ((a.roomRef as any)?.dailyRate ?? 0);
}

export function imagingAmount(r: ImagingRequest): number {
  return (r.exams ?? []).reduce((s, e) => s + ((e.examType as any)?.price ?? 0), 0);
}
export const TABS: { id: string; label: string }[] = [
  { id: 'all', label: 'Toutes' },
  { id: 'draft', label: 'Brouillons' },
  { id: 'sent',  label: 'Envoyées' },
  { id: 'partial', label: 'Partielles' },
  { id: 'paid',  label: 'Payées' },
  { id: 'cancelled', label: 'Annulées' },
];

export const inputSt: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)',
  fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box',
  fontFamily: 'inherit', color: 'var(--neutral-900)', background: 'white',
};
