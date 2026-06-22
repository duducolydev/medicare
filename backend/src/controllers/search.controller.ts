import { Request, Response, NextFunction } from 'express';
import { Patient }     from '../models/patient.model';
import { Doctor }      from '../models/doctor.model';
import { Appointment } from '../models/appointment.model';
import { Drug }        from '../models/drug.model';
import { Invoice }     from '../models/invoice.model';

// GET /search?q=...&limit=5
export const globalSearch = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const q     = String(req.query.q ?? '').trim();
    const limit = Math.min(Number(req.query.limit) || 5, 10);

    if (!q || q.length < 2) {
      res.json({ patients: [], doctors: [], appointments: [], drugs: [], invoices: [] });
      return;
    }

    const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rgx = { $regex: esc, $options: 'i' };

    const [patients, doctors, appointments, drugs, invoices] = await Promise.all([
      // ── Patients ────────────────────────────────────────────────────────────
      Patient.aggregate([
        { $lookup: { from: 'users', localField: 'user', foreignField: '_id', as: 'user' } },
        { $unwind: '$user' },
        { $match: { $or: [
          { 'user.firstName': rgx },
          { 'user.lastName':  rgx },
          { 'user.email':     rgx },
          { 'user.phone':     rgx },
        ]}},
        { $project: {
          firstName:  '$user.firstName',
          lastName:   '$user.lastName',
          email:      '$user.email',
          phone:      '$user.phone',
          gender:     1,
          bloodGroup: 1,
          isVip:      1,
        }},
        { $limit: limit },
      ]),

      // ── Médecins ────────────────────────────────────────────────────────────
      Doctor.aggregate([
        { $lookup: { from: 'users',       localField: 'user',       foreignField: '_id', as: 'user' } },
        { $unwind: '$user' },
        { $lookup: { from: 'departments', localField: 'department', foreignField: '_id', as: 'dept' } },
        { $unwind: { path: '$dept', preserveNullAndEmptyArrays: true } },
        { $match: { $or: [
          { 'user.firstName': rgx },
          { 'user.lastName':  rgx },
          { specialty:        rgx },
          { 'dept.name':      rgx },
        ]}},
        { $project: {
          firstName:  '$user.firstName',
          lastName:   '$user.lastName',
          specialty:  1,
          department: '$dept.name',
          isAvailableNow: 1,
        }},
        { $limit: limit },
      ]),

      // ── Rendez-vous ─────────────────────────────────────────────────────────
      Appointment.aggregate([
        { $match: { motif: rgx } },
        { $sort: { date: -1 } },
        { $lookup: { from: 'patients', localField: 'patient', foreignField: '_id', as: 'pat' } },
        { $unwind: { path: '$pat', preserveNullAndEmptyArrays: true } },
        { $lookup: { from: 'users', localField: 'pat.user', foreignField: '_id', as: 'patUser' } },
        { $unwind: { path: '$patUser', preserveNullAndEmptyArrays: true } },
        { $project: {
          date: 1, startTime: 1, type: 1, status: 1, motif: 1,
          patientName: { $concat: [
            { $ifNull: ['$patUser.firstName', ''] }, ' ',
            { $ifNull: ['$patUser.lastName',  ''] },
          ]},
        }},
        { $limit: limit },
      ]),

      // ── Médicaments ─────────────────────────────────────────────────────────
      Drug.find({ $or: [{ name: rgx }, { brandName: rgx }] })
        .select('name brandName form dosage category')
        .limit(limit)
        .lean(),

      // ── Factures ────────────────────────────────────────────────────────────
      Invoice.aggregate([
        { $match: { invoiceNumber: rgx } },
        { $lookup: { from: 'patients', localField: 'patient', foreignField: '_id', as: 'pat' } },
        { $unwind: { path: '$pat', preserveNullAndEmptyArrays: true } },
        { $lookup: { from: 'users', localField: 'pat.user', foreignField: '_id', as: 'patUser' } },
        { $unwind: { path: '$patUser', preserveNullAndEmptyArrays: true } },
        { $project: {
          invoiceNumber: 1, totalAmount: 1, status: 1,
          patientName: { $concat: [
            { $ifNull: ['$patUser.firstName', ''] }, ' ',
            { $ifNull: ['$patUser.lastName',  ''] },
          ]},
        }},
        { $limit: limit },
      ]),
    ]);

    res.json({ patients, doctors, appointments, drugs, invoices });
  } catch (err) { next(err); }
};
