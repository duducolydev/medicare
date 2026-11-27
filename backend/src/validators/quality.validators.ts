import {
  z, id, optionalId, text, optionalText,
  dateString, optionalDate, enumOf, optionalEnum, idParam, listQuery,
} from './common';

/**
 * Entrées du module Qualité & Incidents.
 *
 * Une déclaration d'événement indésirable est un document de traçabilité : son
 * auteur, son numéro et son statut initial sont posés par le serveur, jamais
 * par le client. Le schéma les refuse donc explicitement — la création passait
 * jusqu'ici l'intégralité du corps à `Incident.create`, et un appel pouvait
 * s'attribuer `declaredBy`, `closedBy` ou un plan d'actions déjà clos.
 */

const INCIDENT_TYPES = ['ei', 'eig', 'epr', 'near-miss', 'autre'] as const;
const CATEGORIES     = ['chute', 'medicament', 'infection', 'materiel', 'identification', 'communication', 'procedure', 'autre'] as const;
const SEVERITIES     = ['mineure', 'moderee', 'majeure', 'critique', 'sentinelle'] as const;
const STATUSES       = ['declared', 'under-analysis', 'action-plan', 'closed', 'cancelled'] as const;
const ACTION_STATUS  = ['pending', 'in-progress', 'completed'] as const;

export const createIncidentSchema = z.object({
  title:         text('Le titre', 300),
  type:          enumOf('Le type d\'événement', INCIDENT_TYPES),
  category:      enumOf('La catégorie', CATEGORIES),
  categoryOther: optionalText('La précision de catégorie', 200),
  severity:      enumOf('La gravité', SEVERITIES),
  description:   text('La description', 10_000),
  location:      text('Le lieu', 200),
  occurredAt:    dateString('La date de survenue'),
  // Le front envoie `patientId`, le modèle stocke `patient` : les deux sont
  // acceptés et le contrôleur les rapproche.
  patient:       optionalId('Le patient concerné'),
  patientId:     optionalId('Le patient concerné'),
  assignedTo:    optionalId('Le responsable du suivi'),
  isAnonymous:   z.coerce.boolean().optional(),
}).strict().refine(
  v => v.category !== 'autre' || !!v.categoryOther,
  { message: 'Précisez la catégorie lorsque « autre » est choisi.' },
);

export const updateIncidentSchema = z.object({
  status:        optionalEnum('Le statut', STATUSES),
  assignedTo:    optionalId('Le responsable du suivi'),
  analysisNotes: optionalText('L\'analyse des causes'),
  closureNotes:  optionalText('Les conclusions'),
}).strict();

/** Une action correctrice a un responsable nommé et une échéance. */
export const createIncidentActionSchema = z.object({
  description: text('La description de l\'action', 1_000),
  responsible: id('Le responsable'),
  dueDate:     dateString('L\'échéance'),
  status:      optionalEnum('Le statut', ACTION_STATUS),
}).strict();

export const updateIncidentActionSchema = z.object({
  description: optionalText('La description de l\'action', 1_000),
  dueDate:     optionalDate('L\'échéance'),
  status:      optionalEnum('Le statut', ACTION_STATUS),
}).strict();

export const incidentIdParam = idParam('L\'identifiant de l\'incident');

export const incidentActionParams = z.object({
  id:       id('L\'identifiant de l\'incident'),
  actionId: id('L\'identifiant de l\'action'),
});

export const incidentListQuery = listQuery.extend({
  status:   optionalEnum('Le statut', STATUSES),
  category: optionalEnum('La catégorie', CATEGORIES),
  severity: optionalEnum('La gravité', SEVERITIES),
  type:     optionalEnum('Le type d\'événement', INCIDENT_TYPES),
});
