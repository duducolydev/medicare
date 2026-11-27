import { Settings } from '../models/settings.model';
import { AppError } from '../middlewares/error.middleware';

/**
 * Application des réglages de Paramètres → Sécurité.
 *
 * Ces réglages existaient dans l'écran mais n'étaient lus nulle part : la
 * politique de mot de passe, la durée de session et le verrouillage après
 * plusieurs échecs n'avaient aucun effet réel.
 */

export interface SecurityPolicy {
  sessionDuration:     number;  // minutes
  passwordMinLength:   number;
  requireUppercase:    boolean;
  requireNumbers:      boolean;
  requireSpecialChars: boolean;
  maxLoginAttempts:    number;
  lockoutDuration:     number;  // minutes
}

const DEFAULTS: SecurityPolicy = {
  sessionDuration:     480,
  passwordMinLength:   8,
  requireUppercase:    true,
  requireNumbers:      true,
  requireSpecialChars: false,
  maxLoginAttempts:    5,
  lockoutDuration:     15,
};

// Cache court : la politique est lue à chaque connexion
const TTL_MS = 30_000;
let cache: { at: number; policy: SecurityPolicy } | null = null;

/** À appeler après modification des paramètres de sécurité. */
export function invalidateSecurityPolicy(): void {
  cache = null;
}

export async function getSecurityPolicy(): Promise<SecurityPolicy> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.policy;
  const settings = await Settings.findOne().select('security').lean();
  const s = (settings as any)?.security ?? {};
  const policy: SecurityPolicy = {
    sessionDuration:     Number(s.sessionDuration)   > 0 ? Number(s.sessionDuration)   : DEFAULTS.sessionDuration,
    passwordMinLength:   Number(s.passwordMinLength) > 0 ? Number(s.passwordMinLength) : DEFAULTS.passwordMinLength,
    requireUppercase:    s.requireUppercase    ?? DEFAULTS.requireUppercase,
    requireNumbers:      s.requireNumbers      ?? DEFAULTS.requireNumbers,
    requireSpecialChars: s.requireSpecialChars ?? DEFAULTS.requireSpecialChars,
    maxLoginAttempts:    Number(s.maxLoginAttempts) > 0 ? Number(s.maxLoginAttempts) : DEFAULTS.maxLoginAttempts,
    lockoutDuration:     Number(s.lockoutDuration)  > 0 ? Number(s.lockoutDuration)  : DEFAULTS.lockoutDuration,
  };
  cache = { at: Date.now(), policy };
  return policy;
}

/**
 * Vérifie un mot de passe contre la politique configurée.
 * Lève une AppError 400 détaillant ce qui manque.
 */
export async function assertPasswordPolicy(password: string): Promise<void> {
  const p = await getSecurityPolicy();
  const missing: string[] = [];

  if (!password || password.length < p.passwordMinLength) missing.push(`${p.passwordMinLength} caractères minimum`);
  if (p.requireUppercase    && !/[A-Z]/.test(password))               missing.push('une majuscule');
  if (p.requireNumbers      && !/[0-9]/.test(password))               missing.push('un chiffre');
  if (p.requireSpecialChars && !/[^A-Za-z0-9]/.test(password))        missing.push('un caractère spécial');

  if (missing.length > 0) {
    throw new AppError(`Le mot de passe doit contenir ${missing.join(', ')}.`, 400);
  }
}

/** Durée de validité du jeton de session, au format attendu par jsonwebtoken. */
export async function getSessionExpiry(): Promise<string> {
  const { sessionDuration } = await getSecurityPolicy();
  return `${sessionDuration}m`;
}
