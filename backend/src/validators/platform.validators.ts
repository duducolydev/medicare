import {
  z, id, optionalId, text, optionalText, count,
  optionalDate, enumOf, optionalEnum, optionalEmail, idParam, listQuery,
} from './common';
import { PERMISSION_MODULES } from '../models/role.model';

/**
 * Entrées des modules transverses : messagerie interne, documents patients,
 * rôles & permissions, paramètres de la structure, vitrine publique.
 *
 * Deux de ces modules commandent les droits de toute l'application (rôles,
 * paramètres) : un module inconnu ou une action inventée dans une matrice de
 * permissions doit être refusé au seuil, pas rangé en base où il resterait
 * sans effet visible.
 */

// ══ Messagerie interne ═══════════════════════════════════════════════════════

export const directConversationSchema = z.object({
  targetUserId: id('Le destinataire'),
}).strict();

export const groupConversationSchema = z.object({
  name:           text('Le nom du groupe', 120),
  participantIds: z.array(id('Un participant')).min(1, 'Indiquez au moins un participant.').max(100),
}).strict();

export const conversationIdParam = idParam('L\'identifiant de la conversation');

// ══ Documents patients ═══════════════════════════════════════════════════════

const DOC_TYPES = ['ordonnance', 'analyse', 'prescription', 'imagerie', 'rapport', 'certificat', 'compte-rendu', 'autre'] as const;

/**
 * Dépôt de fichier : le corps arrive en multipart, donc en chaînes. Le fichier
 * lui-même est contrôlé par le middleware de téléversement (type MIME, taille).
 */
export const uploadDocumentSchema = z.object({
  type:        optionalEnum('Le type de document', DOC_TYPES),
  title:       text('Le titre', 200),
  description: optionalText('La description', 1_000),
}).strict();

const prescriptionLine = z.object({
  medication:   optionalText('Le médicament', 200),
  name:         optionalText('Le médicament', 200),
  dosage:       optionalText('La posologie', 120),
  frequency:    optionalText('La fréquence', 120),
  duration:     optionalText('La durée', 120),
  instructions: optionalText('Les instructions', 300),
}).strip();

const analysisLine = z.object({
  name:     optionalText('L\'analyse', 200),
  code:     optionalText('Le code', 60),
  category: optionalText('La catégorie', 120),
}).strip();

/**
 * Génération d'un PDF (ordonnance ou demande d'analyses). Le contrôleur
 * n'accepte que ces deux types ; le reste du contenu dépend du type, d'où un
 * bloc `data` décrit pour chacun plutôt qu'un objet libre.
 */
export const generateDocumentSchema = z.object({
  patientId: id('Le patient'),
  type:      enumOf('Le type de document', ['ordonnance', 'analyse'] as const),
  title:     text('Le titre', 200),
  data: z.object({
    medications:    z.array(prescriptionLine).max(50).optional(),
    tests:          z.array(analysisLine).max(60).optional(),
    clinicalReason: optionalText('Le motif clinique', 1_000),
    urgency:        optionalEnum('L\'urgence', ['normal', 'urgent', 'stat'] as const),
    notes:          optionalText('Les notes'),
    consultationId: optionalId('La consultation'),
  }).strip(),
}).strict();

export const documentIdParam = z.object({ docId: id('L\'identifiant du document') });
export const documentPatientParam = z.object({ patientId: id('L\'identifiant du patient') });

// ══ Rôles & permissions ══════════════════════════════════════════════════════

const MODULE_IDS = PERMISSION_MODULES.map(m => m.id) as unknown as [string, ...string[]];
const ACTIONS    = ['view', 'create', 'edit', 'delete', 'export'] as const;

/**
 * La matrice est la source de vérité des droits : un identifiant de module hors
 * liste serait enregistré sans jamais être consulté, et donnerait l'illusion
 * d'un droit accordé.
 *
 * `strip` et non `strict` : les permissions sont un tableau de sous-documents,
 * donc chacune porte un `_id` que l'écran des rôles relit du serveur et renvoie
 * tel quel à l'enregistrement.
 */
const permissionEntry = z.object({
  module:  enumOf('Le module', MODULE_IDS),
  actions: z.array(enumOf('L\'action', ACTIONS)).max(ACTIONS.length),
}).strip();

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export const createRoleSchema = z.object({
  name:        text('Le nom du rôle', 80),
  code:        z.string({ required_error: 'Le code du rôle est requis.' })
    .trim().min(2, 'Le code du rôle est trop court.').max(40, 'Le code du rôle est trop long.')
    .regex(/^[a-z0-9_-]+$/, 'Le code du rôle ne peut contenir que des minuscules, chiffres, tirets et soulignés.'),
  description: optionalText('La description', 300),
  color:       z.string().regex(HEX_COLOR, 'La couleur doit être au format #RRGGBB.').optional(),
  permissions: z.array(permissionEntry).max(PERMISSION_MODULES.length).optional(),
  // L'écran envoie `isSystem: false` ; le contrôleur l'impose de toute façon,
  // un rôle créé depuis l'interface n'étant jamais un rôle système.
  isSystem:    z.literal(false).optional(),
}).strict();

export const updateRoleSchema = z.object({
  name:        optionalText('Le nom du rôle', 80),
  code:        z.string().trim().min(2).max(40).regex(/^[a-z0-9_-]+$/, 'Le code du rôle est invalide.').optional(),
  description: optionalText('La description', 300),
  color:       z.string().regex(HEX_COLOR, 'La couleur doit être au format #RRGGBB.').optional(),
  permissions: z.array(permissionEntry).max(PERMISSION_MODULES.length).optional(),
}).strict();

export const roleIdParam = idParam('L\'identifiant du rôle');

// ══ Paramètres de la structure ═══════════════════════════════════════════════

const STRUCTURE_TYPES = ['cabinet', 'clinique', 'hopital', 'centre-sante', 'dispensaire', 'polyclinique', 'laboratoire', 'pharmacie'] as const;
const LANGUAGES       = ['fr', 'en', 'wo'] as const;
const CURRENCIES      = ['XOF', 'EUR', 'USD', 'GNF', 'XAF', 'MRO'] as const;
const DATE_FORMATS    = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] as const;
const TIME_FORMATS    = ['12h', '24h'] as const;
const HHMM            = /^([01]\d|2[0-3]):[0-5]\d$/;

const openingDay = z.object({
  day:      optionalText('Le jour', 20),
  open:     z.string().regex(HHMM, 'L\'heure d\'ouverture doit être au format HH:MM.').optional(),
  close:    z.string().regex(HHMM, 'L\'heure de fermeture doit être au format HH:MM.').optional(),
  isClosed: z.coerce.boolean().optional(),
}).strip();

/**
 * Politique de sécurité : ces valeurs sont lues à chaque connexion. Une durée
 * de session de 0 minute ou un nombre d'essais négatif enfermait tout le monde
 * dehors sans message.
 */
const securityBlock = z.object({
  sessionDuration:     count('La durée de session', { min: 5, max: 10_080 }).optional(),
  passwordMinLength:   count('La longueur minimale du mot de passe', { min: 6, max: 128 }).optional(),
  requireUppercase:    z.coerce.boolean().optional(),
  requireNumbers:      z.coerce.boolean().optional(),
  requireSpecialChars: z.coerce.boolean().optional(),
  twoFactorEnabled:    z.coerce.boolean().optional(),
  maxLoginAttempts:    count('Le nombre d\'essais autorisés', { min: 1, max: 100 }).optional(),
  lockoutDuration:     count('La durée de blocage', { min: 1, max: 1_440 }).optional(),
}).strip();

const notificationsBlock = z.object({
  smsEnabled:          z.coerce.boolean().optional(),
  emailEnabled:        z.coerce.boolean().optional(),
  pushEnabled:         z.coerce.boolean().optional(),
  reminderHoursBefore: count('Le délai de rappel', { min: 1, max: 336 }).optional(),
  smsProvider:         optionalText('Le fournisseur SMS', 80),
  emailProvider:       optionalText('Le fournisseur e-mail', 80),
}).strip();

/** Contenu éditorial de la vitrine publique, édité depuis l'onglet Vitrine. */
const landingBlock = z.object({
  heroDescription: optionalText('La description d\'accueil', 1_000),
  heroStats: z.array(z.object({
    value: optionalText('La valeur', 20),
    label: optionalText('Le libellé', 60),
  }).strip()).max(8).optional(),
  aboutTitle:      optionalText('Le titre « À propos »', 200),
  aboutText:       optionalText('Le texte « À propos »', 5_000),
  ctaSubtitle:     optionalText('Le sous-titre d\'appel à l\'action', 300),
  footerTagline:   optionalText('La signature de pied de page', 300),
  featuredDoctors: z.array(id('Un médecin')).max(20).optional(),
}).strip();

/**
 * `strip`, pas `strict` : l'onglet Général garde l'objet `settings` complet
 * dans son état de formulaire et le renvoie tel quel, `_id`, `modules` et
 * horodatages compris. Le tri est fait par le contrôleur, qui n'applique que
 * sa liste blanche ; le rôle du schéma est de valider les champs connus.
 */
export const updateSettingsSchema = z.object({
  structureName:      optionalText('Le nom de la structure', 160),
  structureType:      optionalEnum('Le type de structure', STRUCTURE_TYPES),
  logo:               optionalText('Le logo', 500_000),
  slogan:             optionalText('Le slogan', 300),
  registrationNumber: optionalText('Le numéro d\'enregistrement', 80),
  primaryColor:       z.string().regex(HEX_COLOR, 'La couleur principale doit être au format #RRGGBB.').optional(),
  accentColor:        z.string().regex(HEX_COLOR, 'La couleur d\'accent doit être au format #RRGGBB.').optional(),
  address: z.object({
    street:     optionalText('La rue', 200),
    city:       optionalText('La ville', 100),
    region:     optionalText('La région', 100),
    country:    optionalText('Le pays', 100),
    postalCode: optionalText('Le code postal', 20),
  }).strip().optional(),
  phones:        z.array(z.string().trim().max(30)).max(10).optional(),
  email:         optionalEmail(),
  website:       optionalText('Le site web', 300),
  language:      optionalEnum('La langue', LANGUAGES),
  currency:      optionalEnum('La devise', CURRENCIES),
  timezone:      optionalText('Le fuseau horaire', 60),
  dateFormat:    optionalEnum('Le format de date', DATE_FORMATS),
  timeFormat:    optionalEnum('Le format d\'heure', TIME_FORMATS),
  openingHours:  z.array(openingDay).max(14).optional(),
  notifications: notificationsBlock.optional(),
  security:      securityBlock.optional(),
  landing:       landingBlock.optional(),
}).strip();

/** Activation des modules : une clé par module, un booléen par clé. */
const MODULE_KEYS = [
  'dpe', 'admissions', 'hospitalisation', 'urgences', 'agenda', 'consultations', 'teleconsultation',
  'bloc', 'maternite', 'laboratoire', 'imagerie', 'pharmacie', 'soinsInfirmiers', 'facturation',
  'paiements', 'assurances', 'comptabilite', 'approvisionnement', 'personnel', 'planning', 'conges',
  'analytique', 'rapports', 'qualite', 'notifications', 'messagerie', 'portailPatient', 'equipements',
  'transport', 'morgue',
] as const;

export const updateModulesSchema = z.object(
  Object.fromEntries(MODULE_KEYS.map(k => [k, z.boolean({ invalid_type_error: `Le module « ${k} » attend vrai ou faux.` }).optional()])),
).strict();

// ══ Vitrine : articles et témoignages ════════════════════════════════════════

export const createBlogPostSchema = z.object({
  title:       text('Le titre', 300),
  slug:        z.string({ required_error: 'Le lien (slug) est requis.' })
    .trim().min(3, 'Le lien (slug) est trop court.').max(200, 'Le lien (slug) est trop long.')
    .regex(/^[a-z0-9-]+$/, 'Le lien (slug) ne peut contenir que des minuscules, chiffres et tirets.'),
  excerpt:     text('Le chapeau', 1_000),
  content:     optionalText('Le contenu', 200_000),
  category:    text('La catégorie', 80),
  coverImage:  optionalText('L\'image de couverture', 500_000),
  author:      text('L\'auteur', 120),
  isPublished: z.coerce.boolean().optional(),
  publishedAt: optionalDate('La date de publication'),
  readTime:    count('Le temps de lecture', { min: 1, max: 240 }).optional(),
}).strict();

export const updateBlogPostSchema = createBlogPostSchema.partial();

export const createTestimonialSchema = z.object({
  name:     text('Le nom', 120),
  initials: text('Les initiales', 4),
  age:      count('L\'âge', { min: 0, max: 130 }).optional(),
  location: optionalText('La localité', 120),
  since:    optionalText('Patient depuis', 40),
  content:  text('Le témoignage', 2_000),
  rating:   count('La note', { min: 1, max: 5 }).optional(),
  bgColor:  optionalText('La couleur de fond', 60),
  isActive: z.coerce.boolean().optional(),
  order:    count('L\'ordre d\'affichage', { min: 0, max: 1_000 }).optional(),
}).strict();

export const updateTestimonialSchema = createTestimonialSchema.partial();

export const blogPostIdParam    = idParam('L\'identifiant de l\'article');
export const testimonialIdParam = idParam('L\'identifiant du témoignage');

export const blogListQuery = listQuery.extend({
  category:  optionalText('La catégorie', 80),
  published: z.enum(['true', 'false']).optional(),
});
