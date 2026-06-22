import { Request, Response } from 'express';
import { Admission }    from '../models/admission.model';
import { VitalSign }    from '../models/vital-sign.model';
import { CareTask }     from '../models/care-task.model';
import { Transmission } from '../models/transmission.model';
import { Doctor }       from '../models/doctor.model';
import { pushToRoles }  from '../services/notification.service';

const ADMISSION_POPULATE = [
  { path: 'patient', populate: { path: 'user', select: 'firstName lastName avatar' } },
  { path: 'doctor',  populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'department', select: 'name code icon floor' },
];

// Un médecin ne peut planifier/modifier des soins que pour ses propres patients hospitalisés.
async function isOwnAdmission(user: any, admissionDoctorId: any): Promise<boolean> {
  if (user.role !== 'doctor') return true;
  const doctor = await Doctor.findOne({ user: user.id });
  return !!doctor && !!admissionDoctorId && admissionDoctorId.toString() === doctor._id.toString();
}

// ── Tableau de bord ───────────────────────────────────────────────────────────

export const getNursingStats = async (req: Request, res: Response) => {
  try {
    const now = new Date();
    const todayStart = new Date(now); todayStart.setHours(0, 0, 0, 0);
    const todayEnd   = new Date(now); todayEnd.setHours(23, 59, 59, 999);
    const dayAgo = new Date(now.getTime() - 24 * 3600 * 1000);

    const [activePatients, tasksToday, tasksOverdue, transmissionsUrgent] = await Promise.all([
      Admission.countDocuments({ status: { $in: ['admitted', 'in-care'] } }),
      CareTask.countDocuments({ status: 'planifie', scheduledAt: { $gte: todayStart, $lte: todayEnd } }),
      CareTask.countDocuments({ status: 'planifie', scheduledAt: { $lt: now } }),
      Transmission.countDocuments({ priority: 'urgente', createdAt: { $gte: dayAgo } }),
    ]);

    res.json({ activePatients, tasksToday, tasksOverdue, transmissionsUrgent });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

// ── Patients hospitalisés (fiche de soins) ────────────────────────────────────

export const getActiveAdmissionsForNursing = async (req: Request, res: Response) => {
  try {
    const { search } = req.query;
    const filter = { status: { $in: ['admitted', 'in-care'] } };

    const admissions = await Admission.find(filter).populate(ADMISSION_POPULATE as any).sort({ admissionDate: -1 });
    const now = new Date();

    let list = await Promise.all(admissions.map(async (a) => {
      const [lastVitals, pendingTasks, overdueTasks] = await Promise.all([
        VitalSign.findOne({ admission: a._id }).sort({ recordedAt: -1 }),
        CareTask.countDocuments({ admission: a._id, status: 'planifie' }),
        CareTask.countDocuments({ admission: a._id, status: 'planifie', scheduledAt: { $lt: now } }),
      ]);
      return { admission: a, lastVitals, pendingTasks, overdueTasks };
    }));

    if (search) {
      const q = String(search).toLowerCase();
      list = list.filter(({ admission: a }) => {
        const p = a.patient as any;
        const name = `${p?.user?.firstName ?? ''} ${p?.user?.lastName ?? ''}`.toLowerCase();
        return name.includes(q) || (a.room ?? '').toLowerCase().includes(q);
      });
    }

    res.json({ patients: list });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

// ── Constantes ────────────────────────────────────────────────────────────────

export const getVitalSigns = async (req: Request, res: Response) => {
  try {
    const vitals = await VitalSign.find({ admission: req.params.admissionId })
      .populate('recordedBy', 'firstName lastName role')
      .sort({ recordedAt: -1 });
    res.json({ vitals });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const createVitalSign = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const admission = await Admission.findById(req.params.admissionId);
    if (!admission) return res.status(404).json({ message: 'Hospitalisation introuvable' });
    if (admission.status === 'discharged') return res.status(400).json({ message: 'Ce patient est déjà sorti.' });
    if (!(await isOwnAdmission(user, admission.doctor))) return res.status(403).json({ message: 'Vous ne pouvez gérer que les soins de vos propres patients.' });

    const { bloodPressure, heartRate, temperature, oxygenSaturation, respiratoryRate, bloodGlucose, painLevel, notes, recordedAt } = req.body;
    const vital = await VitalSign.create({
      admission: admission._id,
      bloodPressure, heartRate, temperature, oxygenSaturation, respiratoryRate, bloodGlucose, painLevel,
      notes, recordedAt: recordedAt || undefined, recordedBy: user.id,
    });

    const populated = await VitalSign.findById(vital._id).populate('recordedBy', 'firstName lastName role');
    res.status(201).json({ vital: populated });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

// ── Soins / tâches ────────────────────────────────────────────────────────────

const TASK_POPULATE = [
  { path: 'admission', populate: [
    { path: 'patient', populate: { path: 'user', select: 'firstName lastName avatar' } },
    { path: 'department', select: 'name code icon' },
  ] },
  { path: 'completedBy', select: 'firstName lastName role' },
  { path: 'createdBy',   select: 'firstName lastName role' },
];

export const getCareTasks = async (req: Request, res: Response) => {
  try {
    const { status, dateFrom, dateTo, department } = req.query;
    const admissionId = req.params.admissionId || req.query.admission;

    const filter: any = {};
    if (admissionId) filter.admission = admissionId;
    if (status && status !== 'all') filter.status = status;
    if (dateFrom || dateTo) {
      filter.scheduledAt = {};
      if (dateFrom) filter.scheduledAt.$gte = new Date(String(dateFrom));
      if (dateTo)   { const d = new Date(String(dateTo)); d.setHours(23, 59, 59, 999); filter.scheduledAt.$lte = d; }
    }

    let tasks = await CareTask.find(filter).populate(TASK_POPULATE as any).sort({ scheduledAt: 1 });

    if (department) {
      tasks = tasks.filter(t => (t.admission as any)?.department?._id?.toString() === String(department));
    }

    res.json({ tasks });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const createCareTask = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const admission = await Admission.findById(req.params.admissionId);
    if (!admission) return res.status(404).json({ message: 'Hospitalisation introuvable' });
    if (admission.status === 'discharged') return res.status(400).json({ message: 'Ce patient est déjà sorti.' });
    if (!(await isOwnAdmission(user, admission.doctor))) return res.status(403).json({ message: 'Vous ne pouvez gérer que les soins de vos propres patients.' });

    const { type, label, scheduledAt, notes } = req.body;
    if (!type)  return res.status(400).json({ message: 'Le type de soin est requis.' });
    if (!label?.trim()) return res.status(400).json({ message: 'La description du soin est requise.' });
    if (!scheduledAt)   return res.status(400).json({ message: 'La date/heure planifiée est requise.' });

    const task = await CareTask.create({
      admission: admission._id, type, label: label.trim(), scheduledAt: new Date(scheduledAt),
      notes: notes?.trim() || undefined, createdBy: user.id,
    });

    const populated = await CareTask.findById(task._id).populate(TASK_POPULATE as any);
    res.status(201).json({ task: populated });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const updateCareTask = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const task = await CareTask.findById(req.params.id).populate('admission', 'doctor');
    if (!task) return res.status(404).json({ message: 'Soin introuvable' });
    if (!(await isOwnAdmission(user, (task.admission as any)?.doctor))) return res.status(403).json({ message: 'Vous ne pouvez gérer que les soins de vos propres patients.' });

    const { status, label, scheduledAt, notes, type } = req.body;
    if (type  !== undefined) task.type  = type;
    if (label !== undefined) task.label = label.trim();
    if (scheduledAt !== undefined) task.scheduledAt = new Date(scheduledAt);
    if (notes !== undefined) task.notes = notes?.trim() || undefined;

    if (status !== undefined && status !== task.status) {
      task.status = status;
      if (status === 'fait') { task.completedAt = new Date(); task.completedBy = user.id; }
      else { task.completedAt = undefined; task.completedBy = undefined; }
    }

    await task.save();
    const populated = await CareTask.findById(task._id).populate(TASK_POPULATE as any);
    res.json({ task: populated });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const deleteCareTask = async (req: Request, res: Response) => {
  try {
    const task = await CareTask.findByIdAndDelete(req.params.id);
    if (!task) return res.status(404).json({ message: 'Soin introuvable' });
    res.json({ message: 'Soin supprimé.' });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

// ── Transmissions inter-équipes ───────────────────────────────────────────────

const TRANSMISSION_POPULATE = [
  { path: 'department', select: 'name code icon' },
  { path: 'admission', populate: { path: 'patient', populate: { path: 'user', select: 'firstName lastName avatar' } } },
  { path: 'author', select: 'firstName lastName role' },
];

export const getTransmissions = async (req: Request, res: Response) => {
  try {
    const { department, admission, priority, dateFrom, dateTo, page = 1, limit = 30 } = req.query;
    const filter: any = {};
    if (department) filter.department = department;
    if (admission)  filter.admission  = admission;
    if (priority && priority !== 'all') filter.priority = priority;
    if (dateFrom || dateTo) {
      filter.createdAt = {};
      if (dateFrom) filter.createdAt.$gte = new Date(String(dateFrom));
      if (dateTo)   filter.createdAt.$lte = new Date(String(dateTo));
    }

    const total = await Transmission.countDocuments(filter);
    const transmissions = await Transmission.find(filter)
      .populate(TRANSMISSION_POPULATE as any)
      .sort({ createdAt: -1 })
      .skip((+page - 1) * +limit)
      .limit(+limit);

    res.json({ transmissions, total, page: +page, totalPages: Math.ceil(total / +limit) });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const createTransmission = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { department, admission, content, priority } = req.body;
    if (!department) return res.status(400).json({ message: 'Le service est requis.' });
    if (!content?.trim()) return res.status(400).json({ message: 'Le contenu de la transmission est requis.' });

    if (user.role === 'doctor') {
      if (!admission) return res.status(400).json({ message: 'Sélectionnez un patient pour cette transmission.' });
      const targetAdmission = await Admission.findById(admission);
      if (!targetAdmission) return res.status(404).json({ message: 'Hospitalisation introuvable' });
      if (!(await isOwnAdmission(user, targetAdmission.doctor))) return res.status(403).json({ message: 'Vous ne pouvez gérer que les soins de vos propres patients.' });
    }

    const transmission = await Transmission.create({
      department, admission: admission || undefined, content: content.trim(),
      priority: priority === 'urgente' ? 'urgente' : 'normale', author: user.id,
    });

    const populated = await Transmission.findById(transmission._id).populate(TRANSMISSION_POPULATE as any);

    if (transmission.priority === 'urgente') {
      const dept = (populated!.department as any)?.name ?? '';
      pushToRoles(
        ['admin', 'doctor', 'staff'],
        'transmission_urgent' as any,
        'Transmission urgente',
        `${dept ? `[${dept}] ` : ''}${content.trim().slice(0, 120)}`,
        '/soins',
      ).catch(() => {});
    }

    res.status(201).json({ transmission: populated });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};

export const deleteTransmission = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const transmission = await Transmission.findById(req.params.id);
    if (!transmission) return res.status(404).json({ message: 'Transmission introuvable' });
    if (user.role !== 'admin' && transmission.author.toString() !== user.id) {
      return res.status(403).json({ message: 'Vous ne pouvez supprimer que vos propres transmissions.' });
    }
    await transmission.deleteOne();
    res.json({ message: 'Transmission supprimée.' });
  } catch (e) { res.status(500).json({ message: 'Erreur serveur' }); }
};
