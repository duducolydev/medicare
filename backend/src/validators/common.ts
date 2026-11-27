import { z } from 'zod';

/**
 * Briques de validation partagées.
 *
 * Chaque brique prend le libellé du champ en français : le message d'erreur
 * renvoyé au client parle de « Le motif », pas de `reason`, et reste lisible
 * tel quel dans l'interface.
 */

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

/** Identifiant Mongo. Rejeté ici plutôt que de laisser Mongoose lever un CastError. */
export const id = (label: string) =>
  z.string({ required_error: `${label} est requis.`, invalid_type_error: `${label} est invalide.` })
    .regex(OBJECT_ID, `${label} est invalide.`);

const blankToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v);

export const optionalId = (label: string) =>
  z.preprocess(blankToUndefined, id(label).optional());

/** Texte obligatoire, espaces superflus retirés. */
export const text = (label: string, max = 2_000) =>
  z.string({ required_error: `${label} est requis.`, invalid_type_error: `${label} est invalide.` })
    .trim().min(1, `${label} est requis.`).max(max, `${label} est trop long.`);

export const optionalText = (label: string, max = 2_000) =>
  z.preprocess(
    v => (v === null ? undefined : v),
    z.string({ invalid_type_error: `${label} est invalide.` })
      .trim().max(max, `${label} est trop long.`)
      .transform(v => (v === '' ? undefined : v))
      .optional(),
  );

/**
 * Prix de catalogue ou d'achat, décimales admises.
 *
 * Les règlements sont en francs CFA, sans centime, d'où `money` ci-dessous.
 * Mais un prix d'achat peut être libellé dans une autre devise (les paramètres
 * proposent l'euro et le dollar) et les formulaires d'achat lisent leur champ
 * avec `parseFloat` : refuser « 1500,50 » à la saisie d'un tarif serait une
 * gêne sans justification.
 */
export const price = (label: string, { min = 0, max = 1_000_000_000 } = {}) =>
  z.coerce.number({ required_error: `${label} est requis.`, invalid_type_error: `${label} doit être un montant.` })
    .min(min, min > 0 ? `${label} doit être supérieur à zéro.` : `${label} ne peut pas être négatif.`)
    .max(max, `${label} est hors limites.`);

export const optionalPrice = (label: string, opts?: { min?: number; max?: number }) =>
  z.preprocess(blankToUndefined, price(label, opts).optional());

/** Montant en unité monétaire entière (le franc CFA n'a pas de centime). */
export const money = (label: string, { min = 1, max = 1_000_000_000 } = {}) =>
  z.coerce.number({ required_error: `${label} est requis.`, invalid_type_error: `${label} doit être un montant.` })
    .int(`${label} doit être un montant entier.`)
    .min(min, min > 0 ? `${label} doit être supérieur à zéro.` : `${label} ne peut pas être négatif.`)
    .max(max, `${label} est hors limites.`);

export const optionalMoney = (label: string, opts?: { min?: number; max?: number }) =>
  money(label, opts).optional();

/** Entier borné (quantité, nombre de jours, délai…). */
export const count = (label: string, { min = 0, max = 100_000 } = {}) =>
  z.coerce.number({ required_error: `${label} est requis.`, invalid_type_error: `${label} doit être un nombre.` })
    .int(`${label} doit être un nombre entier.`)
    .min(min, `${label} est trop petit.`)
    .max(max, `${label} est trop grand.`);

/** Pourcentage de 0 à 100. */
export const percent = (label: string) =>
  z.coerce.number({ required_error: `${label} est requis.`, invalid_type_error: `${label} doit être un pourcentage.` })
    .min(0, `${label} ne peut pas être négatif.`)
    .max(100, `${label} ne peut pas dépasser 100 %.`);

/** Date acceptée en ISO ou JJ/MM/AAAA côté client, refusée si non analysable. */
export const dateString = (label: string) =>
  z.union([z.string(), z.date()])
    .refine(v => !isNaN(new Date(v as any).getTime()), `${label} est invalide.`);

export const optionalDate = (label: string) =>
  z.preprocess(blankToUndefined, dateString(label).optional());

/** Valeur imposée parmi une liste. */
export const enumOf = <T extends readonly [string, ...string[]]>(label: string, values: T) =>
  z.enum(values, {
    required_error: `${label} est requis.`,
    invalid_type_error: `${label} est invalide.`,
    message: `${label} : valeur non autorisée.`,
  });

export const optionalEnum = <T extends readonly [string, ...string[]]>(label: string, values: T) =>
  z.preprocess(blankToUndefined, enumOf(label, values).optional());

export const email = (label = 'L\'adresse e-mail') =>
  z.string({ required_error: `${label} est requise.` })
    .trim().toLowerCase().email(`${label} est invalide.`);

export const phone = (label = 'Le téléphone') =>
  z.string().trim().min(6, `${label} est trop court.`).max(30, `${label} est trop long.`);

/**
 * Variantes tolérantes au champ laissé vide.
 *
 * Les formulaires du projet gardent leur état en chaînes et envoient `''` pour
 * un champ non rempli : `phone().optional()` le refusait comme « trop court »,
 * et `email().optional()` comme adresse invalide. Un champ facultatif vide doit
 * être lu comme absent, pas comme erroné.
 */
export const optionalPhone = (label = 'Le téléphone') =>
  z.preprocess(blankToUndefined, phone(label).optional());

export const optionalEmail = (label = 'L\'adresse e-mail') =>
  z.preprocess(blankToUndefined, email(label).optional());

export const bool = () => z.coerce.boolean();

/** Mot de passe : la politique détaillée reste appliquée par le service de sécurité. */
export const password = (label = 'Le mot de passe') =>
  z.string({ required_error: `${label} est requis.` })
    .min(8, `${label} doit contenir au moins 8 caractères.`)
    .max(200, `${label} est trop long.`);

// ── Formes réutilisables ──────────────────────────────────────────────────────

/** Un seul `:id` dans le chemin. */
export const idParam = (label = 'L\'identifiant') => z.object({ id: id(label) });

/** Pagination et période, communes aux listes. */
export const listQuery = z.object({
  page:     z.coerce.number().int().min(1).max(10_000).optional(),
  limit:    z.coerce.number().int().min(1).max(500).optional(),
  search:   z.string().max(200).optional(),
  dateFrom: optionalDate('La date de début'),
  dateTo:   optionalDate('La date de fin'),
}).passthrough();   // les filtres propres à chaque module restent permis

/**
 * Période cohérente : rejette `du 31/12 au 01/01`, que les contrôleurs
 * acceptaient silencieusement en renvoyant des agrégats vides.
 */
export const rangeRefine = <T extends z.ZodTypeAny>(schema: T, fromKey = 'from', toKey = 'to') =>
  schema.refine((v: any) => {
    const from = v?.[fromKey], to = v?.[toKey];
    if (!from || !to) return true;
    return new Date(from).getTime() <= new Date(to).getTime();
  }, { message: 'La date de début est postérieure à la date de fin.' });

export { z };
