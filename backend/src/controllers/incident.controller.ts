import { Request, Response, NextFunction } from 'express';
import { nextSequence, maxExistingSeq } from '../models/counter.model';
import { Incident } from '../models/incident.model';
import { AppError } from '../middlewares/error.middleware';
import { pushNotif, pushToRoles } from '../services/notification.service';

// ── Populate ──────────────────────────────────────────────────────────────────

const POPULATE = [
  { path: 'declaredBy',  select: 'firstName lastName role' },
  { path: 'assignedTo',  select: 'firstName lastName role' },
  { path: 'closedBy',    select: 'firstName lastName' },
  { path: 'patient',     select: 'patientId user', populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'actions.responsible', select: 'firstName lastName' },
];

// ── Numéro auto ───────────────────────────────────────────────────────────────

async function nextNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `INC-${year}-`;
  return nextSequence('incident:' + year, prefix, 4, () => maxExistingSeq(Incident, 'incidentNumber', prefix));
}

// GET /quality/incidents

export const getIncidents = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status, category, severity, type, dateFrom, dateTo, page = 1, limit = 30 } = req.query;
    const filter: Record<string, unknown> = {};

    if (req.user!.role === 'staff' || req.user!.role === 'doctor') {
      filter.declaredBy = req.user!.id;
    }

    if (status)   filter.status   = status;
    if (category) filter.category = category;
    if (severity) filter.severity = severity;
    if (type)     filter.type     = type;

    if (dateFrom || dateTo) {
      const range: Record<string, Date> = {};
      if (dateFrom) range.$gte = new Date(String(dateFrom));
      if (dateTo)   { const d = new Date(String(dateTo)); d.setHours(23,59,59,999); range.$lte = d; }
      filter.occurredAt = range;
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [incidents, total] = await Promise.all([
      Incident.find(filter).populate(POPULATE as never).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)),
      Incident.countDocuments(filter),
    ]);

    res.json({ incidents, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err) { next(err); }
};

// POST /quality/incidents

export const createIncident = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const incidentNumber = await nextNumber();

    // Le front nomme ce champ `patientId`, le schéma attend `patient` : sans ce
    // rapprochement, Mongoose écartait la clé inconnue et le patient concerné
    // n'était jamais rattaché à la déclaration.
    const { patientId, ...body } = req.body as Record<string, unknown>;

    const created = await Incident.create({
      ...body,
      ...(patientId ? { patient: patientId } : {}),
      incidentNumber,
      declaredBy: req.user!.id,
      status: 'declared',
    });

    await pushToRoles(
      ['admin'],
      'incident_new',
      'Nouvel incident déclaré',
      `${incidentNumber} — ${req.body.title} (${req.body.severity})`,
      '/qualite',
    );

    const populated = await Incident.findById(created._id).populate(POPULATE as never);
    res.status(201).json({ incident: populated });
  } catch (err) { next(err); }
};

// GET /quality/incidents/:id

export const getIncident = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const incident = await Incident.findById(req.params.id).populate(POPULATE as never);
    if (!incident) throw new AppError('Incident introuvable.', 404);
    res.json({ incident });
  } catch (err) { next(err); }
};

// PATCH /quality/incidents/:id

export const updateIncident = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status, assignedTo, analysisNotes, closureNotes } = req.body;
    const update: Record<string, unknown> = {};

    if (assignedTo)    update.assignedTo    = assignedTo;
    if (analysisNotes) update.analysisNotes = analysisNotes;

    if (status) {
      update.status = status;
      if (status === 'closed') {
        update.closedAt    = new Date();
        update.closedBy    = req.user!.id;
        if (closureNotes) update.closureNotes = closureNotes;
      }
    }

    const incident = await Incident.findByIdAndUpdate(
      req.params.id, update, { new: true, runValidators: true }
    ).populate(POPULATE as never);
    if (!incident) throw new AppError('Incident introuvable.', 404);

    if (status === 'closed') {
      await pushNotif(
        incident.declaredBy.toString(),
        'incident_closed',
        'Incident clôturé',
        `L'incident ${incident.incidentNumber} a été clôturé.`,
        '/qualite',
      );
    }

    res.json({ incident });
  } catch (err) { next(err); }
};

// POST /quality/incidents/:id/actions

export const addAction = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const incident = await Incident.findById(req.params.id);
    if (!incident) throw new AppError('Incident introuvable.', 404);

    incident.actions.push(req.body);
    if (incident.status === 'under-analysis') incident.status = 'action-plan';
    await incident.save();

    const populated = await Incident.findById(incident._id).populate(POPULATE as never);
    res.status(201).json({ incident: populated });
  } catch (err) { next(err); }
};

// PATCH /quality/incidents/:id/actions/:actionId

export const updateAction = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const incident = await Incident.findById(req.params.id);
    if (!incident) throw new AppError('Incident introuvable.', 404);

    const action = incident.actions.find(
      a => a._id?.toString() === req.params.actionId
    ) as (typeof incident.actions[0] & { description: string; dueDate: Date }) | undefined;
    if (!action) throw new AppError('Action introuvable.', 404);

    if (req.body.status) {
      action.status = req.body.status;
      if (req.body.status === 'completed') action.completedAt = new Date();
    }
    if (req.body.description) action.description = req.body.description;
    if (req.body.dueDate)     action.dueDate = new Date(req.body.dueDate);

    await incident.save();
    const populated = await Incident.findById(incident._id).populate(POPULATE as never);
    res.json({ incident: populated });
  } catch (err) { next(err); }
};

// DELETE /quality/incidents/:id/actions/:actionId

export const deleteAction = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const incident = await Incident.findById(req.params.id);
    if (!incident) throw new AppError('Incident introuvable.', 404);

    incident.actions = incident.actions.filter(
      a => a._id?.toString() !== req.params.actionId
    ) as typeof incident.actions;
    await incident.save();

    const populated = await Incident.findById(incident._id).populate(POPULATE as never);
    res.json({ incident: populated });
  } catch (err) { next(err); }
};

// GET /quality/stats  (admin only)

export const getStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const [
      total, declared, underAnalysis, actionPlan, closed, cancelled,
      bySeverity, byCategory, byType, last30,
    ] = await Promise.all([
      Incident.countDocuments(),
      Incident.countDocuments({ status: 'declared' }),
      Incident.countDocuments({ status: 'under-analysis' }),
      Incident.countDocuments({ status: 'action-plan' }),
      Incident.countDocuments({ status: 'closed' }),
      Incident.countDocuments({ status: 'cancelled' }),
      Incident.aggregate([{ $group: { _id: '$severity', count: { $sum: 1 } } }]),
      Incident.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
      Incident.aggregate([{ $group: { _id: '$type',     count: { $sum: 1 } } }]),
      Incident.countDocuments({ createdAt: { $gte: new Date(Date.now() - 30 * 86400000) } }),
    ]);

    res.json({
      total, declared, underAnalysis, actionPlan, closed, cancelled, last30,
      bySeverity:  Object.fromEntries(bySeverity.map(x => [x._id, x.count])),
      byCategory:  Object.fromEntries(byCategory.map(x => [x._id, x.count])),
      byType:      Object.fromEntries(byType.map(x => [x._id, x.count])),
    });
  } catch (err) { next(err); }
};
