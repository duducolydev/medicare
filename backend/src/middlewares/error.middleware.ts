import { Request, Response, NextFunction } from 'express';

export class AppError extends Error {
  constructor(public message: string, public statusCode: number) {
    super(message);
    this.statusCode = statusCode;
    Error.captureStackTrace(this, this.constructor);
  }
}

/** Message en français pour une erreur de champ Mongoose (affiché à l'utilisateur). */
function describeFieldError(e: any): string {
  const field = e?.path ?? 'champ';
  switch (e?.kind) {
    case 'required':  return `Le champ « ${field} » est obligatoire.`;
    case 'enum':      return `Valeur non autorisée pour « ${field} ».`;
    case 'min':       return `La valeur de « ${field} » est trop petite.`;
    case 'max':       return `La valeur de « ${field} » est trop grande.`;
    case 'minlength': return `Le champ « ${field} » est trop court.`;
    case 'maxlength': return `Le champ « ${field} » est trop long.`;
    case 'unique':    return `Cette valeur de « ${field} » existe déjà.`;
    default:
      // Erreur de type (texte attendu, date invalide…)
      if (e?.name === 'CastError') return `Valeur invalide pour « ${field} ».`;
      return `Valeur invalide pour « ${field} ».`;
  }
}

/** Erreur Mongoose/MongoDB traduite en réponse HTTP parlante. */
function translate(err: any): { status: number; message: string } | null {
  // Champ obligatoire manquant / valeur hors énumération
  if (err?.name === 'ValidationError') {
    const details = Object.values(err.errors ?? {})
      .map((e: any) => describeFieldError(e))
      .filter(Boolean)
      .join(' · ');
    return { status: 400, message: details || 'Données invalides.' };
  }
  // Identifiant mal formé (ex. /patients/abc)
  if (err?.name === 'CastError') {
    return { status: 400, message: `Identifiant invalide pour « ${err.path} ».` };
  }
  // Contrainte d'unicité (numéro de facture, code de rôle…)
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern ?? err.keyValue ?? {})[0];
    return { status: 409, message: field ? `Cette valeur de « ${field} » existe déjà.` : 'Cet enregistrement existe déjà.' };
  }
  // Transaction annulée faute de replica set (MongoDB en instance simple)
  if (typeof err?.message === 'string' && /Transaction numbers are only allowed|replica set/i.test(err.message)) {
    return { status: 503, message: 'Opération indisponible : la base de données doit être configurée en replica set.' };
  }
  // JSON malformé envoyé par le client
  if (err?.type === 'entity.parse.failed') {
    return { status: 400, message: 'Corps de requête JSON invalide.' };
  }
  // Fichier téléversé trop volumineux
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return { status: 413, message: 'Fichier trop volumineux.' };
  }
  return null;
}

/**
 * Réponse d'erreur pour les contrôleurs écrits sans `next` (signature `(req, res)`).
 * Même traduction et même journalisation que le middleware global.
 */
export const sendError = (req: Request, res: Response, err: unknown): void => {
  if (res.headersSent) return;
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ status: 'error', message: err.message });
    return;
  }
  const known = translate(err);
  if (known) {
    console.warn(`[${known.status}] ${req.method} ${req.originalUrl} — ${known.message}`);
    res.status(known.status).json({ status: 'error', message: known.message });
    return;
  }
  console.error(`[500] ${req.method} ${req.originalUrl} —`, err);
  res.status(500).json({ status: 'error', message: 'Une erreur interne est survenue.' });
};

export const errorMiddleware = (
  err: AppError | Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ status: 'error', message: err.message });
    return;
  }

  const known = translate(err);
  if (known) {
    // Tracé en une ligne : utile pour le support, sans bruit de pile
    console.warn(`[${known.status}] ${req.method} ${req.originalUrl} — ${known.message}`);
    res.status(known.status).json({ status: 'error', message: known.message });
    return;
  }

  // Erreur inattendue : toujours journalisée, y compris en production
  console.error(`[500] ${req.method} ${req.originalUrl} —`, err);
  res.status(500).json({ status: 'error', message: 'Une erreur interne est survenue.' });
};
