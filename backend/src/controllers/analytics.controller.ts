import { Request, Response, NextFunction } from 'express';
import { Invoice }       from '../models/invoice.model';
import { Patient }       from '../models/patient.model';
import { Appointment }   from '../models/appointment.model';
import { MedicalRecord } from '../models/medical-record.model';
import { Emergency }     from '../models/emergency.model';
import { LabRequest }    from '../models/lab-request.model';
import { DoctorRating }  from '../models/doctor-rating.model';

function parsePeriod(p = '30d'): { from: Date; to: Date; prevFrom: Date; prevTo: Date } {
  const days = p === '7d' ? 7 : p === '90d' ? 90 : p === '1y' ? 365 : 30;
  const to       = new Date();
  const from     = new Date(to.getTime() - days * 86_400_000);
  const prevTo   = new Date(from.getTime() - 1);
  const prevFrom = new Date(prevTo.getTime() - days * 86_400_000);
  return { from, to, prevFrom, prevTo };
}

function pct(cur: number, prev: number): number | null {
  return prev === 0 ? null : Math.round(((cur - prev) / prev) * 100);
}

function last12Months(): { label: string; from: Date; to: Date }[] {
  const now = new Date();
  return Array.from({ length: 12 }, (_, i) => {
    const d   = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1);
    const end = new Date(now.getFullYear(), now.getMonth() - (11 - i) + 1, 0, 23, 59, 59, 999);
    return { label: d.toLocaleDateString('fr-FR', { month: 'short' }), from: d, to: end };
  });
}

// GET /analytics?period=7d|30d|90d|1y
export const getAnalytics = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { from, to, prevFrom, prevTo } = parsePeriod(String(req.query.period ?? '30d'));
    const months = last12Months();

    // ── KPIs (current vs previous period) ────────────────────────────────
    const [
      revCurAgg, revPrevAgg,
      patCur,    patPrev,
      apptCur,   apptPrev,
      consultCur,consultPrev,
    ] = await Promise.all([
      Invoice.aggregate([
        { $match: { status: 'paid', paidAt: { $gte: from, $lte: to } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } },
      ]),
      Invoice.aggregate([
        { $match: { status: 'paid', paidAt: { $gte: prevFrom, $lte: prevTo } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } },
      ]),
      Patient.countDocuments({ createdAt: { $gte: from,     $lte: to   } }),
      Patient.countDocuments({ createdAt: { $gte: prevFrom, $lte: prevTo } }),
      Appointment.countDocuments({ createdAt: { $gte: from,     $lte: to   } }),
      Appointment.countDocuments({ createdAt: { $gte: prevFrom, $lte: prevTo } }),
      MedicalRecord.countDocuments({ createdAt: { $gte: from,     $lte: to   } }),
      MedicalRecord.countDocuments({ createdAt: { $gte: prevFrom, $lte: prevTo } }),
    ]);

    const revCur  = revCurAgg[0]?.total  ?? 0;
    const revPrev = revPrevAgg[0]?.total ?? 0;

    // ── 12-month charts ───────────────────────────────────────────────────
    const [revenueByMonth, activityByMonth] = await Promise.all([
      Promise.all(months.map(async m => {
        const r = await Invoice.aggregate([
          { $match: { status: 'paid', paidAt: { $gte: m.from, $lte: m.to } } },
          { $group: { _id: null, total: { $sum: '$totalAmount' } } },
        ]);
        return { month: m.label, amount: r[0]?.total ?? 0 };
      })),
      Promise.all(months.map(async m => {
        const [a, c] = await Promise.all([
          Appointment.countDocuments({ createdAt:  { $gte: m.from, $lte: m.to } }),
          MedicalRecord.countDocuments({ createdAt: { $gte: m.from, $lte: m.to } }),
        ]);
        return { month: m.label, appointments: a, consultations: c };
      })),
    ]);

    // ── Breakdowns ────────────────────────────────────────────────────────
    const [
      paymentMethods,
      consultTypes,
      patientsByGender,
      emergencyByTriage,
      labByStatus,
      invoiceStatuses,
      topDoctors,
      newPatientsRaw,
    ] = await Promise.all([
      Invoice.aggregate([
        { $match: { status: 'paid' } },
        { $group: { _id: '$paymentMethod', count: { $sum: 1 }, amount: { $sum: '$totalAmount' } } },
        { $sort: { amount: -1 } },
      ]),
      MedicalRecord.aggregate([
        { $group: { _id: '$type', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Patient.aggregate([
        { $group: { _id: '$gender', count: { $sum: 1 } } },
      ]),
      Emergency.aggregate([
        { $group: { _id: '$triageLevel', count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      LabRequest.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Invoice.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      MedicalRecord.aggregate([
        { $group: { _id: '$doctor', consultations: { $sum: 1 } } },
        { $sort: { consultations: -1 } },
        { $limit: 5 },
        { $lookup: { from: 'doctors', localField: '_id', foreignField: '_id', as: 'doc' } },
        { $unwind: '$doc' },
        { $lookup: { from: 'users', localField: 'doc.user', foreignField: '_id', as: 'user' } },
        { $unwind: '$user' },
        { $project: {
          name:          { $concat: ['$user.firstName', ' ', '$user.lastName'] },
          specialty:     '$doc.specialty',
          consultations: 1,
          doctorId:      '$_id',
        }},
      ]),
      // New patients per month (last 6)
      Patient.aggregate([
        { $match: { createdAt: { $gte: months[6].from } } },
        { $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          count: { $sum: 1 },
        }},
        { $sort: { _id: 1 } },
      ]),
    ]);

    // ── Avg ratings per top doctor ────────────────────────────────────────
    const doctorIds = topDoctors.map((d: any) => d.doctorId).filter(Boolean);
    const ratingsAgg = doctorIds.length
      ? await DoctorRating.aggregate([
          { $match: { doctor: { $in: doctorIds } } },
          { $group: { _id: '$doctor', avg: { $avg: '$score' }, count: { $sum: 1 } } },
        ])
      : [];
    const ratingMap = Object.fromEntries(ratingsAgg.map((r: any) => [r._id.toString(), { avg: Math.round(r.avg * 10) / 10, count: r.count }]));
    const topDoctorsWithRatings = topDoctors.map((d: any) => ({
      ...d,
      rating: ratingMap[d.doctorId?.toString()] ?? null,
    }));

    // ── Totaux globaux ────────────────────────────────────────────────────
    const [totalPatients, totalRevenue, pendingInvoices] = await Promise.all([
      Patient.countDocuments(),
      Invoice.aggregate([{ $match: { status: 'paid' } }, { $group: { _id: null, total: { $sum: '$totalAmount' } } }]),
      Invoice.countDocuments({ status: { $in: ['draft', 'sent'] } }),
    ]);

    res.json({
      kpis: {
        revenue:       { current: revCur,     previous: revPrev,   delta: pct(revCur, revPrev) },
        patients:      { current: patCur,     previous: patPrev,   delta: pct(patCur, patPrev) },
        appointments:  { current: apptCur,    previous: apptPrev,  delta: pct(apptCur, apptPrev) },
        consultations: { current: consultCur, previous: consultPrev, delta: pct(consultCur, consultPrev) },
      },
      totals: {
        patients: totalPatients,
        revenue:  totalRevenue[0]?.total ?? 0,
        pendingInvoices,
      },
      revenueByMonth,
      activityByMonth,
      paymentMethods,
      consultTypes,
      patientsByGender,
      emergencyByTriage,
      labByStatus,
      invoiceStatuses,
      topDoctors: topDoctorsWithRatings,
      newPatientsRaw,
    });
  } catch (err) { next(err); }
};
