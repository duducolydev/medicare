import { z, id, text, email, phone, password, optionalText, optionalDate, enumOf, optionalEnum, bool, idParam } from './common';

/**
 * Entrées de l'authentification.
 *
 * C'est la surface exposée sans jeton : tout y passe par un schéma, y compris
 * les champs que le contrôleur filtrait déjà, pour que les types arrivent
 * propres jusqu'au modèle.
 */

const ROLES = ['admin', 'doctor', 'staff', 'patient'] as const;

export const registerSchema = z.object({
  email:       email(),
  password:    password(),
  firstName:   text('Le prénom', 80),
  lastName:    text('Le nom', 80),
  phone:       phone().optional(),
  // Le contrôleur refuse déjà la création d'un compte privilégié sans droits
  role:        optionalEnum('Le rôle', ROLES),
  dateOfBirth: optionalDate('La date de naissance'),
  gender:      optionalEnum('Le sexe', ['M', 'F', 'other'] as const),
}).strict()
  // Un compte patient entraîne la création d'un dossier : sans ces deux champs,
  // le dossier était refusé par le modèle après la création du compte.
  .refine(v => !(!v.role || v.role === 'patient') || (v.dateOfBirth && v.gender), {
    message: 'La date de naissance et le sexe sont requis pour un compte patient.',
  });

export const loginSchema = z.object({
  email:    email(),
  password: z.string({ required_error: 'Le mot de passe est requis.' }).min(1, 'Le mot de passe est requis.'),
}).strict();

export const forgotPasswordSchema = z.object({
  email: email(),
}).strict();

export const resetPasswordSchema = z.object({
  token:       text('Le jeton de réinitialisation', 300),
  newPassword: password('Le nouveau mot de passe'),
}).strict();

export const changePasswordSchema = z.object({
  currentPassword: z.string({ required_error: 'Le mot de passe actuel est requis.' }).min(1, 'Le mot de passe actuel est requis.'),
  newPassword:     password('Le nouveau mot de passe'),
}).strict();

export const updateMeSchema = z.object({
  firstName: optionalText('Le prénom', 80),
  lastName:  optionalText('Le nom', 80),
  phone:     phone().optional(),
}).strict();

export const updateUserSchema = z.object({
  firstName: optionalText('Le prénom', 80),
  lastName:  optionalText('Le nom', 80),
  phone:     phone().optional(),
  isActive:  bool().optional(),
  role:      optionalEnum('Le rôle', ROLES),
  roleRef:   z.preprocess(v => (v === '' || v === null ? undefined : v), id('Le rôle détaillé').optional()),
}).strict();

/** Code à 6 chiffres d'une application d'authentification. */
export const totpSchema = z.object({
  code: z.string({ required_error: 'Le code de vérification est requis.' })
    .trim().regex(/^\d{6}$/, 'Le code de vérification doit comporter 6 chiffres.'),
}).strict();

export const userIdParam = idParam('L\'identifiant de l\'utilisateur');
