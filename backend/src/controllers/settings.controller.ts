import { Request, Response, NextFunction } from 'express';
import { Settings } from '../models/settings.model';
import { AppError } from '../middlewares/error.middleware';

export const getSettings = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    let settings = await Settings.findOne();
    if (!settings) settings = await Settings.create({});
    res.json({ settings });
  } catch (err) { next(err); }
};

export const updateSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create({ ...req.body, isConfigured: true });
    } else {
      Object.assign(settings, req.body);
      settings.isConfigured = true;
      await settings.save();
    }
    res.json({ settings });
  } catch (err) { next(err); }
};

export const updateModules = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const settings = await Settings.findOne();
    if (!settings) throw new AppError('Paramètres introuvables.', 404);
    settings.modules = { ...settings.modules, ...req.body };
    await settings.save();
    res.json({ settings });
  } catch (err) { next(err); }
};
