import { Request, Response, NextFunction } from 'express';
import { Department } from '../models/department.model';
import { AppError } from '../middlewares/error.middleware';

export const getAllDepartments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const departments = await Department.find({ isActive: true }).populate('headDoctor');
    res.json({ departments });
  } catch (err) { next(err); }
};

export const getDepartmentById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const department = await Department.findById(req.params.id).populate('headDoctor');
    if (!department) throw new AppError('Département introuvable.', 404);
    res.json({ department });
  } catch (err) { next(err); }
};

export const createDepartment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const department = await Department.create(req.body);
    res.status(201).json({ department });
  } catch (err) { next(err); }
};

export const updateDepartment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const department = await Department.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!department) throw new AppError('Département introuvable.', 404);
    res.json({ department });
  } catch (err) { next(err); }
};
