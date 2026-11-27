import {
  z, id, optionalId, text, optionalText, price, count,
  optionalDate, enumOf, optionalEnum, idParam, listQuery,
} from './common';

/**
 * Entrées du module Imagerie médicale.
 *
 * Le compte rendu et les images s'attachent à un examen précis d'une demande :
 * les deux identifiants du chemin sont donc vérifiés, et l'indice d'image doit
 * être un entier — un `:imageIndex` non numérique faisait jusqu'ici disparaître
 * la dernière image du tableau.
 */

const CATEGORIES = ['radiologie', 'scanner', 'irm', 'echographie', 'mammographie', 'scintigraphie', 'autre'] as const;
const URGENCIES  = ['routine', 'urgent', 'stat'] as const;
const STATUSES   = ['requested', 'scheduled', 'in-progress', 'completed', 'cancelled'] as const;

// ── Catalogue des examens ─────────────────────────────────────────────────────

export const createExamTypeSchema = z.object({
  name:            text('Le nom de l\'examen', 160),
  code:            text('Le code', 30),
  category:        enumOf('La catégorie', CATEGORIES),
  description:     optionalText('La description', 500),
  bodyPart:        optionalText('La région anatomique', 120),
  price:           price('Le tarif'),
  turnaroundHours: count('Le délai de rendu', { min: 1, max: 2_160 }).optional(),
  preparation:     optionalText('La préparation', 1_000),
  isActive:        z.coerce.boolean().optional(),
}).strict();

export const updateExamTypeSchema = createExamTypeSchema.partial();

// ── Demandes d'examen ─────────────────────────────────────────────────────────

export const createImagingRequestSchema = z.object({
  patientId:      id('Le patient'),
  doctorId:       id('Le médecin'),
  consultationId: optionalId('La consultation'),
  emergencyId:    optionalId('Le passage aux urgences'),
  urgency:        optionalEnum('L\'urgence', URGENCIES),
  clinicalInfo:   optionalText('Les informations cliniques'),
  examTypeIds:    z.array(id('Un examen')).min(1, 'Indiquez au moins un examen.').max(30),
  notes:          optionalText('Les notes'),
}).strict();

export const imagingStatusSchema = z.object({
  status:      enumOf('Le statut', STATUSES),
  scheduledAt: optionalDate('La date de programmation'),
}).strict();

/** Le compte rendu engage le radiologue : un texte vide n'en est pas un. */
export const imagingReportSchema = z.object({
  text:       text('Le compte rendu', 20_000),
  impression: optionalText('La conclusion', 2_000),
}).strict();

// ── Paramètres de chemin ──────────────────────────────────────────────────────

export const imagingRequestIdParam = idParam('L\'identifiant de la demande');

export const examParams = z.object({
  id:     id('L\'identifiant de la demande'),
  examId: id('L\'identifiant de l\'examen'),
});

export const imageParams = examParams.extend({
  imageIndex: z.string().regex(/^\d+$/, 'L\'indice de l\'image est invalide.'),
});

export const imagingListQuery = listQuery.extend({
  status:  optionalEnum('Le statut', STATUSES),
  urgency: optionalEnum('L\'urgence', URGENCIES),
  patient: optionalId('Le patient'),
  doctor:  optionalId('Le médecin'),
});

export const examTypeIdParam = idParam('L\'identifiant du type d\'examen');
