import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { Request } from 'express';

/**
 * Clé de comptage : IP + email visé.
 * Dans une clinique, tout le personnel partage la même IP publique : compter par
 * IP seule bloquerait toute l'équipe dès qu'une personne se trompe plusieurs fois.
 * On protège donc chaque compte individuellement, tout en gardant l'IP dans la clé
 * pour ne pas permettre de bloquer le compte d'autrui à distance.
 */
const byIpAndEmail = (req: Request): string => {
  const email = String((req.body as { email?: string })?.email ?? '').trim().toLowerCase();
  return `${ipKeyGenerator(req.ip ?? '')}:${email}`;
};

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,                        // 10 tentatives ratées par compte et par IP
  keyGenerator: byIpAndEmail,
  skipSuccessfulRequests: true,   // une connexion réussie ne consomme pas le quota
  message: { message: 'Trop de tentatives. Réessayez dans 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

export const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  keyGenerator: byIpAndEmail,
  message: { message: 'Trop de demandes de réinitialisation. Réessayez dans 1 heure.' },
  standardHeaders: true,
  legacyHeaders: false,
});
