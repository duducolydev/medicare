import { Request, Response, NextFunction } from 'express';
import { Emergency } from '../models/emergency.model';
import { Patient }   from '../models/patient.model';
import { User }      from '../models/user.model';
import { Settings }  from '../models/settings.model';
import { AppError }  from '../middlewares/error.middleware';
import { sendWelcomeEmail, generateTempPassword } from '../services/email.service';
import { pushToRoles } from '../services/notification.service';
import { markPatientDeceased } from '../services/patient-death.service';

const POPULATE = [
  { path: 'linkedPatient', populate: { path: 'user', select: 'firstName lastName avatar' } },
  { path: 'assignedDoctor', populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'createdBy',             select: 'firstName lastName role' },
  { path: 'department',            select: 'name code icon floor' },
  { path: 'departmentDestination', select: 'name code icon floor' },
];

const PATIENT_POPULATE = [
  { path: 'user', select: '-password' },
  { path: 'doctors', populate: { path: 'user', select: 'firstName lastName' } },
];

// ── Créer un patient aux urgences ─────────────────────────────────────────────

export const createEmergency = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { patientName, patientAge, patientGender, triageLevel, motif, vitals, notes } = req.body;
    if (!patientName?.trim()) throw new AppError('Le nom du patient est requis.', 400);
    if (!triageLevel)         throw new AppError('Le niveau de triage est requis.', 400);
    if (!motif?.trim())       throw new AppError('Le motif est requis.', 400);

    const emergency = await Emergency.create({
      patientName:  patientName.trim(),
      patientAge:   patientAge   || undefined,
      patientGender: patientGender || undefined,
      triageLevel:  Number(triageLevel),
      motif:        motif.trim(),
      vitals:       vitals        || undefined,
      notes:        notes?.trim() || undefined,
      createdBy:    req.user!.id,
    });

    const populated = await Emergency.findById(emergency._id).populate(POPULATE as any);

    const triageLabel: Record<number, string> = { 1: 'critique', 2: 'urgent', 3: 'semi-urgent', 4: 'non urgent', 5: 'mineur' };
    pushToRoles(
      ['admin', 'staff', 'doctor'],
      'emergency_new',
      `Urgence niveau ${triageLevel} — ${patientName.trim()}`,
      `Motif : ${motif.trim()} · Triage : ${triageLabel[Number(triageLevel)] ?? triageLevel}`,
      '/urgences',
    ).catch(() => {});

    res.status(201).json({ emergency: populated });
  } catch (err) { next(err); }
};

// ── Liste des urgences ────────────────────────────────────────────────────────

export const getEmergencies = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status, triageLevel, dateFrom, dateTo } = req.query;

    const filter: Record<string, unknown> = {};
    if (status)      filter.status      = status;
    if (triageLevel) filter.triageLevel = Number(triageLevel);

    if (dateFrom || dateTo) {
      const range: Record<string, Date> = {};
      if (dateFrom) range.$gte = new Date(String(dateFrom));
      if (dateTo)   { const d = new Date(String(dateTo)); d.setHours(23, 59, 59, 999); range.$lte = d; }
      filter.arrivalTime = range;
    } else {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);
      filter.arrivalTime = { $gte: today, $lt: tomorrow };
    }

    const emergencies = await Emergency.find(filter)
      .populate(POPULATE as any)
      .sort({ triageLevel: 1, arrivalTime: 1 });

    res.json({ emergencies });
  } catch (err) { next(err); }
};

// ── Patients en urgence active (pour badge dans la liste patients) ────────────

export const getActiveLinkedPatients = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const emergencies = await Emergency.find(
      { status: 'in-progress', linkedPatient: { $exists: true, $ne: null } },
      'linkedPatient triageLevel arrivalTime takenInChargeAt'
    );
    const activeEmergencies = emergencies.map(e => ({
      patientId:      String(e.linkedPatient),
      triageLevel:    e.triageLevel,
      arrivalTime:    e.arrivalTime,
      takenInChargeAt: e.takenInChargeAt,
      emergencyId:    String(e._id),
    }));
    res.json({ activeEmergencies });
  } catch (err) { next(err); }
};

// ── Mettre à jour le statut / vitales / orientation ──────────────────────────

export const updateEmergency = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const emergency = await Emergency.findById(req.params.id);
    if (!emergency) throw new AppError('Urgence introuvable.', 404);

    let justDeclaredDeath = false;

    const {
      status, vitals, assignedDoctor, department, orientation,
      departmentDestination, diagnosisRetenu, ordonnanceSortie,
      notes, triageLevel, linkedPatient,
      takenInChargeAt: takenOverride,
      dischargedAt:    dischargedOverride,
    } = req.body;

    if (triageLevel     !== undefined) emergency.triageLevel     = Number(triageLevel) as any;
    if (notes           !== undefined) emergency.notes           = notes?.trim()           || undefined;
    if (vitals          !== undefined) emergency.vitals          = vitals;
    if (diagnosisRetenu  !== undefined) emergency.diagnosisRetenu  = diagnosisRetenu?.trim()  || undefined;
    if (ordonnanceSortie !== undefined) emergency.ordonnanceSortie = ordonnanceSortie?.trim() || undefined;
    if (linkedPatient   !== undefined) emergency.linkedPatient   = linkedPatient || undefined;

    if (assignedDoctor && status === undefined) emergency.assignedDoctor = assignedDoctor;
    if (department     && status === undefined) emergency.department     = department;

    // Transition → En cours
    if (status === 'in-progress' && emergency.status === 'waiting') {
      if (!assignedDoctor) throw new AppError('Le médecin assigné est requis pour la prise en charge.', 400);
      if (!department)     throw new AppError('Le service prenant en charge est requis.', 400);

      emergency.status          = 'in-progress';
      emergency.takenInChargeAt = takenOverride ? new Date(takenOverride) : new Date();
      emergency.assignedDoctor  = assignedDoctor;
      emergency.department      = department;
      if (linkedPatient) emergency.linkedPatient = linkedPatient;
    }

    // Transition → Orienté
    if (status === 'discharged' && emergency.status !== 'discharged') {
      if (!orientation)            throw new AppError('L\'orientation est requise.', 400);
      if (!diagnosisRetenu?.trim()) throw new AppError('Le diagnostic retenu est requis.', 400);
      if (['hospitalisation', 'transfert'].includes(orientation) && !departmentDestination)
        throw new AppError('Le service de destination est requis pour une hospitalisation ou un transfert.', 400);

      emergency.status       = 'discharged';
      emergency.dischargedAt = dischargedOverride ? new Date(dischargedOverride) : new Date();
      emergency.orientation  = orientation;
      emergency.diagnosisRetenu      = diagnosisRetenu.trim();
      if (departmentDestination) emergency.departmentDestination = departmentDestination;
      if (ordonnanceSortie?.trim())  emergency.ordonnanceSortie  = ordonnanceSortie.trim();

      justDeclaredDeath = orientation === 'deces';
    }

    await emergency.save();

    // ── Décès prononcé aux urgences ──────────────────────────────────────────
    // Le dossier patient est marqué décédé (RDV à venir annulés, rappels
    // coupés) et la morgue est prévenue qu'un corps est à prendre en charge.
    if (justDeclaredDeath) {
      const death = await markPatientDeceased(emergency.linkedPatient, {
        date:       emergency.dischargedAt ?? new Date(),
        cause:      emergency.diagnosisRetenu,
        source:     'urgences',
        recordedBy: req.user!.id,
      });

      const dossier = emergency.linkedPatient ? '' : ' · aucun dossier patient lié';
      const annules = death.cancelledAppointments > 0
        ? ` · ${death.cancelledAppointments} RDV annulé(s)`
        : '';
      pushToRoles(
        ['admin', 'staff'],
        'death_declared',
        `Décès déclaré aux urgences — ${emergency.patientName}`,
        `Cause retenue : ${emergency.diagnosisRetenu ?? '—'}${dossier}${annules}. Corps à enregistrer à la morgue.`,
        '/morgue',
      ).catch(() => {});
    }

    const populated = await Emergency.findById(emergency._id).populate(POPULATE as any);
    res.json({ emergency: populated });
  } catch (err) { next(err); }
};

// ── Créer un dossier patient depuis une urgence ───────────────────────────────

export const promoteToPatient = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const emergency = await Emergency.findById(req.params.id);
    if (!emergency) throw new AppError('Urgence introuvable.', 404);
    if (emergency.linkedPatient) throw new AppError('Un dossier patient est déjà lié à cette urgence.', 400);

    const { email, skipEmail = false } = req.body;
    if (!email?.trim()) throw new AppError('L\'email est requis pour créer le dossier.', 400);
    if (await User.findOne({ email: email.trim() })) throw new AppError('Cet email est déjà utilisé.', 409);

    // Décomposition du nom
    const nameParts = emergency.patientName.trim().split(/\s+/);
    const firstName = nameParts[0];
    const lastName  = nameParts.slice(1).join(' ') || nameParts[0];

    // Date de naissance approximative depuis l'âge
    const birthYear = emergency.patientAge
      ? new Date().getFullYear() - emergency.patientAge
      : new Date().getFullYear() - 30;
    const dateOfBirth = new Date(`${birthYear}-01-01`);

    const gender = emergency.patientGender === 'M' ? 'M'
      : emergency.patientGender === 'F' ? 'F' : 'other';

    const settings   = await Settings.findOne();
    const clinicName = settings?.structureName ?? 'MediCare 360';
    const tempPassword = generateTempPassword();

    const user = await User.create({
      email: email.trim(), firstName, lastName,
      role: 'patient', password: tempPassword, mustChangePassword: true,
    });

    const patient = await Patient.create({
      user:     user._id,
      dateOfBirth, gender,
      doctors:  emergency.assignedDoctor ? [emergency.assignedDoctor] : [],
      notes:    `Admis(e) aux urgences le ${new Date(emergency.arrivalTime).toLocaleDateString('fr-FR')}. Motif : ${emergency.motif}`,
      allergies: [], chronicConditions: [],
    });

    emergency.linkedPatient = patient._id as any;
    await emergency.save();

    // Dossier ouvert après coup pour un décès déjà prononcé : le marquer aussitôt.
    if (emergency.orientation === 'deces') {
      await markPatientDeceased(patient._id as any, {
        date:       emergency.dischargedAt ?? new Date(),
        cause:      emergency.diagnosisRetenu,
        source:     'urgences',
        recordedBy: req.user!.id,
      });
    }

    if (!skipEmail) {
      sendWelcomeEmail({ to: email.trim(), firstName, lastName, password: tempPassword, clinicName })
        .catch(err => console.error('Erreur envoi email bienvenue:', err));
    }

    const populatedPatient    = await Patient.findById(patient._id).populate(PATIENT_POPULATE as any);
    const populatedEmergency  = await Emergency.findById(emergency._id).populate(POPULATE as any);

    res.status(201).json({ patient: populatedPatient, emergency: populatedEmergency, tempPassword });
  } catch (err) { next(err); }
};

// ── Supprimer (admin uniquement) ──────────────────────────────────────────────

export const deleteEmergency = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const emergency = await Emergency.findByIdAndDelete(req.params.id);
    if (!emergency) throw new AppError('Urgence introuvable.', 404);
    res.json({ message: 'Entrée supprimée.' });
  } catch (err) { next(err); }
};
