import { Request, Response, NextFunction } from 'express';
import { nextSequence, maxExistingSeq } from '../models/counter.model';
import { MorgueBody } from '../models/morgue.model';
import { Emergency }  from '../models/emergency.model';
import { AppError }  from '../middlewares/error.middleware';
import { markPatientDeceased } from '../services/patient-death.service';

const POPULATE = [
  { path: 'admittedBy',      select: 'firstName lastName role' },
  { path: 'doctorDeclarant', select: 'firstName lastName' },
  { path: 'releasedBy',      select: 'firstName lastName' },
  { path: 'patient',         select: 'patientId user deceased', populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'emergency',       select: 'motif arrivalTime diagnosisRetenu triageLevel' },
];

async function nextNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `MRG-${year}-`;
  return nextSequence('morgue:' + year, prefix, 4, () => maxExistingSeq(MorgueBody, 'bodyNumber', prefix));
}

// GET /morgue
export const getBodies = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status, search, page = 1, limit = 50 } = req.query;
    const filter: Record<string, unknown> = {};

    if (status)  filter.status = status;
    if (search) {
      const q = new RegExp(String(search), 'i');
      filter.$or = [{ firstName: q }, { lastName: q }, { bodyNumber: q }, { slot: q }];
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [bodies, total] = await Promise.all([
      MorgueBody.find(filter).populate(POPULATE as never).sort({ admittedAt: -1 }).skip(skip).limit(Number(limit)),
      MorgueBody.countDocuments(filter),
    ]);

    res.json({ bodies, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err) { next(err); }
};

// POST /morgue
export const admitBody = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const {
      lastName, firstName, gender, dateOfBirth, dateOfDeath,
      circumstance, causeOfDeath, slot, notes, deathCertificateNumber,
      // Le front envoie des identifiants suffixés ; le schéma attend les références.
      patientId, patient, doctorDeclarantId, doctorDeclarant, emergencyId, emergency,
    } = req.body;

    if (!lastName?.trim())  throw new AppError('Le nom est obligatoire.', 400);
    if (!firstName?.trim()) throw new AppError('Le prénom est obligatoire.', 400);
    if (!dateOfDeath)       throw new AppError('La date de décès est obligatoire.', 400);
    if (!slot?.trim())      throw new AppError("L'emplacement (case) est obligatoire.", 400);

    const dod = new Date(dateOfDeath);
    if (Number.isNaN(dod.getTime())) throw new AppError('La date de décès est invalide.', 400);
    if (dod.getTime() > Date.now() + 60_000) throw new AppError('La date de décès ne peut pas être dans le futur.', 400);

    // Une case ne peut accueillir qu'un corps à la fois.
    const occupied = await MorgueBody.findOne({ slot: slot.trim(), status: 'admitted' }).select('bodyNumber');
    if (occupied) throw new AppError(`La case ${slot.trim()} est déjà occupée par le corps ${occupied.bodyNumber}.`, 409);

    // Un décès déclaré aux urgences ne s'enregistre qu'une fois.
    const emergencyRef = emergencyId ?? emergency;
    if (emergencyRef) {
      const already = await MorgueBody.findOne({ emergency: emergencyRef }).select('bodyNumber');
      if (already) throw new AppError(`Ce décès est déjà enregistré sous le numéro ${already.bodyNumber}.`, 409);
    }

    const patientRef = patientId ?? patient;
    const bodyNumber = await nextNumber();
    const created = await MorgueBody.create({
      bodyNumber,
      lastName:  lastName.trim(),
      firstName: firstName.trim(),
      gender:    gender || 'unknown',
      dateOfBirth: dateOfBirth || undefined,
      dateOfDeath: dod,
      circumstance: circumstance || 'natural',
      causeOfDeath: causeOfDeath?.trim() || undefined,
      slot: slot.trim(),
      notes: notes?.trim() || undefined,
      deathCertificateNumber: deathCertificateNumber?.trim() || undefined,
      patient:         patientRef || undefined,
      doctorDeclarant: (doctorDeclarantId ?? doctorDeclarant) || undefined,
      emergency:       emergencyRef || undefined,
      admittedBy: req.user!.id,
      admittedAt: new Date(),
      status: 'admitted',
    });

    // Le dossier patient suit : plus de RDV, plus de rappel automatique.
    const death = await markPatientDeceased(patientRef, {
      date:       dod,
      cause:      causeOfDeath,
      source:     'morgue',
      recordedBy: req.user!.id,
    });

    const populated = await MorgueBody.findById(created._id).populate(POPULATE as never);
    res.status(201).json({ body: populated, cancelledAppointments: death.cancelledAppointments });
  } catch (err) { next(err); }
};

// GET /morgue/:id
export const getBody = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const body = await MorgueBody.findById(req.params.id).populate(POPULATE as never);
    if (!body) throw new AppError('Corps introuvable.', 404);
    res.json({ body });
  } catch (err) { next(err); }
};

// PATCH /morgue/:id
export const updateBody = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const allowed = ['lastName','firstName','gender','dateOfBirth','dateOfDeath','circumstance','causeOfDeath','slot','doctorDeclarant','deathCertificateNumber','patient','notes'];
    const update: Record<string, unknown> = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) update[k] = req.body[k]; });
    // Tolère les identifiants suffixés envoyés par le front.
    if (req.body.patientId         !== undefined) update.patient         = req.body.patientId || undefined;
    if (req.body.doctorDeclarantId !== undefined) update.doctorDeclarant = req.body.doctorDeclarantId || undefined;

    // Changement de case : vérifier qu'elle est libre.
    if (typeof update.slot === 'string' && update.slot.trim()) {
      const slot = update.slot.trim();
      update.slot = slot;
      const occupied = await MorgueBody.findOne({ slot, status: 'admitted', _id: { $ne: req.params.id } }).select('bodyNumber');
      if (occupied) throw new AppError(`La case ${slot} est déjà occupée par le corps ${occupied.bodyNumber}.`, 409);
    }

    const body = await MorgueBody.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true }).populate(POPULATE as never);
    if (!body) throw new AppError('Corps introuvable.', 404);

    // Un dossier patient rattaché après coup doit aussi être marqué décédé.
    if (update.patient) {
      await markPatientDeceased(update.patient as string, {
        date:       body.dateOfDeath,
        cause:      body.causeOfDeath,
        source:     'morgue',
        recordedBy: req.user!.id,
      });
    }

    res.json({ body });
  } catch (err) { next(err); }
};

// POST /morgue/:id/release
export const releaseBody = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { releasedTo } = req.body;
    if (!releasedTo) throw new AppError('Le nom du réceptionnaire est requis.', 400);

    const body = await MorgueBody.findByIdAndUpdate(
      req.params.id,
      { status: 'released', releasedAt: new Date(), releasedTo, releasedBy: req.user!.id },
      { new: true }
    ).populate(POPULATE as never);
    if (!body) throw new AppError('Corps introuvable.', 404);
    res.json({ body });
  } catch (err) { next(err); }
};

// POST /morgue/:id/transfer
export const transferBody = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { transferredTo } = req.body;
    if (!transferredTo) throw new AppError('La destination du transfert est requise.', 400);

    const body = await MorgueBody.findByIdAndUpdate(
      req.params.id,
      { status: 'transferred', releasedAt: new Date(), transferredTo, releasedBy: req.user!.id },
      { new: true }
    ).populate(POPULATE as never);
    if (!body) throw new AppError('Corps introuvable.', 404);
    res.json({ body });
  } catch (err) { next(err); }
};

// GET /morgue/pending-deaths
// Décès prononcés aux urgences et pas encore enregistrés à la morgue.
export const getPendingDeaths = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const days  = Math.min(Math.max(Number(req.query.days) || 30, 1), 365);
    const since = new Date(Date.now() - days * 86_400_000);

    const deaths = await Emergency.find({
      orientation:  'deces',
      status:       'discharged',
      dischargedAt: { $gte: since },
    })
      .select('patientName patientAge patientGender motif arrivalTime dischargedAt diagnosisRetenu linkedPatient assignedDoctor')
      .populate({ path: 'linkedPatient', select: 'patientId dateOfBirth gender user', populate: { path: 'user', select: 'firstName lastName' } })
      .populate({ path: 'assignedDoctor', select: 'user', populate: { path: 'user', select: 'firstName lastName' } })
      .sort({ dischargedAt: -1 })
      .lean();

    if (deaths.length === 0) { res.json({ pendingDeaths: [] }); return; }

    // Exclure ceux déjà enregistrés (quel que soit leur statut actuel).
    const registered = await MorgueBody.find({ emergency: { $in: deaths.map(d => d._id) } })
      .select('emergency').lean();
    const done = new Set(registered.map(b => String(b.emergency)));

    res.json({ pendingDeaths: deaths.filter(d => !done.has(String(d._id))) });
  } catch (err) { next(err); }
};

// GET /morgue/stats
export const getStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const now  = new Date();
    const som  = new Date(now.getFullYear(), now.getMonth(), 1);

    const [total, admitted, released, transferred, thisMonth, byCircumstance] = await Promise.all([
      MorgueBody.countDocuments(),
      MorgueBody.countDocuments({ status: 'admitted' }),
      MorgueBody.countDocuments({ status: 'released' }),
      MorgueBody.countDocuments({ status: 'transferred' }),
      MorgueBody.countDocuments({ admittedAt: { $gte: som } }),
      MorgueBody.aggregate([{ $group: { _id: '$circumstance', count: { $sum: 1 } } }]),
    ]);

    res.json({
      total, admitted, released, transferred, thisMonth,
      byCircumstance: Object.fromEntries(byCircumstance.map(x => [x._id, x.count])),
    });
  } catch (err) { next(err); }
};
