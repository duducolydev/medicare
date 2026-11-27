import { Request, Response, NextFunction } from 'express';
import { ZodError, ZodTypeAny } from 'zod';
import { AppError } from './error.middleware';

/**
 * Validation des entrées, au niveau de la route.
 *
 * Les contrôleurs vérifiaient eux-mêmes la présence des champs, chacun à sa
 * façon : un module oubliait un contrôle, un autre acceptait `amount: "abc"`
 * et laissait Mongoose échouer avec un message technique. La forme des données
 * est désormais décrite une fois par route, en amont du contrôleur.
 *
 * Partage des responsabilités :
 *  - ici, la **forme** : champ requis, type, énumération, bornes, format d'id ;
 *  - dans le contrôleur, les **règles métier** qui dépendent de la base
 *    (solde restant dû, lit disponible, facture déjà soldée…).
 *
 * `body` est remplacé par la valeur analysée : les nombres arrivent en nombre
 * et les champs inconnus sont écartés. `params` et `query` sont seulement
 * vérifiés, les contrôleurs les lisant déjà comme des chaînes.
 */

export interface RouteSchemas {
  body?:   ZodTypeAny;
  params?: ZodTypeAny;
  query?:  ZodTypeAny;
}

/** Message utilisateur à partir des problèmes signalés par Zod. */
function describe(error: ZodError): string {
  const messages = error.issues.slice(0, 3).map(issue => {
    // Un champ hors schéma : Zod n'en parle qu'en anglais, on le reformule.
    if (issue.code === 'unrecognized_keys') {
      const keys = (issue as { keys?: string[] }).keys ?? [];
      return `Champ non autorisé : ${keys.join(', ')}.`;
    }
    // Les schémas portent déjà un message en français ; sinon on nomme le champ
    if (issue.message && !/^(Required|Expected|Invalid)/i.test(issue.message)) return issue.message;
    const field = issue.path.filter(p => typeof p !== 'number').join('.') || 'champ';
    if (issue.code === 'invalid_type' && issue.received === 'undefined') {
      return `Le champ « ${field} » est obligatoire.`;
    }
    return `Valeur invalide pour « ${field} ».`;
  });

  const unique = [...new Set(messages)];
  const extra  = error.issues.length > unique.length ? ` (+${error.issues.length - unique.length} autre(s))` : '';
  return unique.join(' · ') + extra;
}

export const validate = (schemas: RouteSchemas) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) schemas.params.parse(req.params);
      if (schemas.query)  schemas.query.parse(req.query ?? {});
      if (schemas.body)   req.body = schemas.body.parse(req.body ?? {});
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        next(new AppError(describe(err), 400));
        return;
      }
      next(err);
    }
  };
