import { Request, Response, NextFunction } from 'express';
import { Settings } from '../models/settings.model';
import { AppError } from '../middlewares/error.middleware';
import { invalidateAccessCache } from '../middlewares/access.middleware';
import { invalidateSecurityPolicy } from '../services/security-policy.service';

export const getSettings = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    let settings = await Settings.findOne();
    if (!settings) settings = await Settings.create({});
    res.json({ settings });
  } catch (err) { next(err); }
};

const SETTINGS_ALLOWED_FIELDS = [
  'structureName', 'structureType', 'logo', 'slogan', 'registrationNumber',
  'primaryColor', 'accentColor',
  'address', 'phones', 'email', 'website',
  'language', 'currency', 'timezone', 'dateFormat', 'timeFormat',
  'openingHours', 'notifications', 'security',
  // Contenu de la vitrine publique, édité depuis l'onglet « Vitrine » : absent
  // de cette liste, il était accepté puis jeté, et la page annonçait
  // « enregistré » sans que rien ne soit conservé.
  'landing',
] as const;

export const updateSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const safe = Object.fromEntries(
      SETTINGS_ALLOWED_FIELDS.filter(k => k in req.body).map(k => [k, req.body[k]])
    );
    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create({ ...safe, isConfigured: true });
    } else {
      Object.assign(settings, safe);
      settings.isConfigured = true;
      await settings.save();
    }
    // La politique de sécurité est mise en cache : la recharger immédiatement
    if ('security' in safe) invalidateSecurityPolicy();
    res.json({ settings });
  } catch (err) { next(err); }
};

const MODULE_KEYS = new Set([
  'dpe','admissions','hospitalisation','urgences','agenda','consultations','teleconsultation',
  'bloc','maternite','laboratoire','imagerie','pharmacie','soinsInfirmiers','facturation',
  'paiements','assurances','comptabilite','approvisionnement','personnel','planning','conges',
  'analytique','rapports','qualite','notifications','messagerie','portailPatient','equipements',
  'transport','morgue',
]);

export const updateModules = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const settings = await Settings.findOne();
    if (!settings) throw new AppError('Paramètres introuvables.', 404);
    const safeModules = Object.fromEntries(
      Object.entries(req.body as Record<string, unknown>)
        .filter(([k, v]) => MODULE_KEYS.has(k) && typeof v === 'boolean')
    );
    settings.modules = { ...settings.modules, ...safeModules };
    await settings.save();
    invalidateAccessCache();   // les modules désactivés doivent s'appliquer tout de suite
    res.json({ settings });
  } catch (err) { next(err); }
};
