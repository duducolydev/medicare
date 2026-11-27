import { Request, Response, NextFunction } from 'express';
import PDFDocument from 'pdfkit';
import { AdmissionRequest } from '../models/admission-request.model';
import { Admission }  from '../models/admission.model';
import { Payment }    from '../models/payment.model';
import { Patient }    from '../models/patient.model';
import { Insurer }    from '../models/insurer.model';
import { Settings }   from '../models/settings.model';
import { AppError }   from '../middlewares/error.middleware';
import { nextSequence, maxExistingSeq } from '../models/counter.model';
import { assignBed, assertBedAvailable } from './room.controller';
import { assertPatientAlive } from '../services/patient-death.service';
import { registerPayment } from '../services/payment.service';
import { pushToRoles } from '../services/notification.service';

const POPULATE = [
  { path: 'patient',    select: 'patientId user insurance', populate: { path: 'user', select: 'firstName lastName phone email avatar' } },
  { path: 'doctor',     select: 'specialty user', populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'department', select: 'name code icon floor' },
  { path: 'insurer',    select: 'name code type defaultCoverage' },
  { path: 'roomRef',    select: 'number floor type status dailyRate' },
  { path: 'admission',  select: 'admissionDate status room bedNumber' },
  { path: 'approvedBy', select: 'firstName lastName' },
  { path: 'createdBy',  select: 'firstName lastName role' },
];

const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const endOfDay   = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

async function nextRequestNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `ADM-${year}-`;
  return nextSequence('admission-request:' + year, prefix, 4,
    () => maxExistingSeq(AdmissionRequest, 'requestNumber', prefix));
}

/** Acompte réellement versé : somme des reçus actifs rattachés au dossier. */
async function depositPaidFor(requestId: string): Promise<number> {
  const agg = await Payment.aggregate([
    { $match: { admissionRequest: new (require('mongoose').Types.ObjectId)(String(requestId)), status: 'completed' } },
    { $group: { _id: null, total: { $sum: { $subtract: ['$amount', { $ifNull: ['$refundedAmount', 0] }] } } } },
  ]);
  return agg[0]?.total ?? 0;
}

/**
 * Réaligne l'acompte versé et la formalité correspondante.
 * `depositSettled` n'est jamais saisi à la main : il découle des reçus, donc un
 * remboursement de l'acompte rouvre automatiquement la formalité.
 */
async function syncDeposit(request: any): Promise<void> {
  request.depositPaid = await depositPaidFor(String(request._id));
  request.formalities.depositSettled = request.depositRequired <= 0
    || request.depositPaid >= request.depositRequired;
  await request.save();
}

// ── Liste et statistiques ─────────────────────────────────────────────────────

// GET /admissions-desk/requests
export const getRequests = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { status, type, department, patient, dateFrom, dateTo, search,
            page = '1', limit = '50' } = req.query;

    const filter: Record<string, unknown> = {};
    if (status)     filter.status     = status;
    if (type)       filter.type       = type;
    if (department) filter.department = department;
    if (patient)    filter.patient    = patient;
    if (dateFrom || dateTo) {
      const range: Record<string, Date> = {};
      if (dateFrom) range.$gte = new Date(dateFrom as string);
      if (dateTo)   range.$lte = endOfDay(new Date(dateTo as string));
      filter.plannedDate = range;
    }
    if (search) {
      const rx = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ requestNumber: rx }, { motif: rx }, { diagnosis: rx }];
    }

    const pageNum  = Math.max(1, Number(page));
    const limitNum = Math.min(200, Math.max(1, Number(limit)));

    const [requests, total] = await Promise.all([
      AdmissionRequest.find(filter).populate(POPULATE as any)
        .sort({ plannedDate: 1, createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum),
      AdmissionRequest.countDocuments(filter),
    ]);

    res.json({ requests, total, page: pageNum, totalPages: Math.ceil(total / limitNum) || 1 });
  } catch (err) { next(err); }
};

// GET /admissions-desk/stats
export const getRequestStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const today = { $gte: startOfDay(), $lte: endOfDay() };

    const [byStatus, todayPlanned, admittedToday, deposits, overdue] = await Promise.all([
      AdmissionRequest.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      AdmissionRequest.countDocuments({ status: { $in: ['pending', 'approved'] }, plannedDate: today }),
      AdmissionRequest.countDocuments({ status: 'admitted', admittedAt: today }),
      AdmissionRequest.aggregate([
        { $match: { status: { $in: ['pending', 'approved'] } } },
        { $group: {
          _id: null,
          required: { $sum: '$depositRequired' },
          paid:     { $sum: '$depositPaid' },
        } },
      ]),
      // Entrée prévue dépassée et patient toujours pas admis : à relancer
      AdmissionRequest.countDocuments({
        status: { $in: ['pending', 'approved'] },
        plannedDate: { $lt: startOfDay() },
      }),
    ]);

    const m = Object.fromEntries(byStatus.map((s: any) => [s._id, s.count]));
    const required = deposits[0]?.required ?? 0;
    const paid     = deposits[0]?.paid ?? 0;

    res.json({
      pending:   m['pending']   ?? 0,
      approved:  m['approved']  ?? 0,
      admitted:  m['admitted']  ?? 0,
      refused:   m['refused']   ?? 0,
      cancelled: m['cancelled'] ?? 0,
      todayPlanned,
      admittedToday,
      depositRequired: required,
      depositPaid:     paid,
      depositDue:      Math.max(0, required - paid),
      overdue,
    });
  } catch (err) { next(err); }
};

// GET /admissions-desk/requests/:id
export const getRequestById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const request = await AdmissionRequest.findById(req.params.id).populate(POPULATE as any);
    if (!request) throw new AppError('Dossier d\'admission introuvable.', 404);

    const payments = await Payment.find({ admissionRequest: request._id })
      .populate({ path: 'receivedBy', select: 'firstName lastName' })
      .sort({ paidAt: -1 });

    res.json({ request, payments });
  } catch (err) { next(err); }
};

// ── Création et mise à jour ───────────────────────────────────────────────────

// POST /admissions-desk/requests
export const createRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { patient, department, doctor, motif, diagnosis, type, plannedDate,
            expectedDays, origin, originDetail, depositRequired,
            roomRef, bedNumber, accompanyingPerson, notes } = req.body;

    if (!patient)       throw new AppError('Le patient est requis.', 400);
    if (!department)    throw new AppError('Le service est requis.', 400);
    if (!doctor)        throw new AppError('Le médecin référent est requis.', 400);
    if (!motif?.trim()) throw new AppError('Le motif d\'admission est requis.', 400);

    await assertPatientAlive(patient, 'Une admission');

    // Un patient déjà hospitalisé n'a pas à repasser par le bureau des entrées
    const inCare = await Admission.findOne({ patient, status: { $ne: 'discharged' } });
    if (inCare) throw new AppError('Ce patient est déjà hospitalisé.', 409);

    const pending = await AdmissionRequest.findOne({ patient, status: { $in: ['pending', 'approved'] } });
    if (pending) throw new AppError(`Un dossier d'admission est déjà ouvert pour ce patient (${pending.requestNumber}).`, 409);

    // Couverture relevée à l'ouverture du dossier : c'est elle qui sera
    // opposée à l'organisme, même si le contrat du patient change ensuite.
    const patientDoc = await Patient.findById(patient).select('insurance');
    const insurerId  = (patientDoc as any)?.insurance?.insurer;
    const insurer    = insurerId ? await Insurer.findById(insurerId).select('name defaultCoverage isActive') : null;

    const request = await AdmissionRequest.create({
      requestNumber: await nextRequestNumber(),
      patient, department, doctor,
      motif:        motif.trim(),
      diagnosis:    diagnosis?.trim() || undefined,
      type:         type   || 'programmee',
      origin:       origin || 'domicile',
      originDetail: originDetail?.trim() || undefined,
      plannedDate:  plannedDate ? new Date(plannedDate) : new Date(),
      expectedDays: expectedDays != null ? Number(expectedDays) : undefined,
      insurer:      insurer?._id,
      coverageRate: insurer ? insurer.defaultCoverage : (patientDoc as any)?.insurance?.coverage || undefined,
      insuranceNote: insurer && !insurer.isActive ? 'Convention inactive : à vérifier avant l\'entrée.' : undefined,
      depositRequired: depositRequired != null ? Math.max(0, Number(depositRequired)) : 0,
      roomRef:    roomRef || undefined,
      bedNumber:  bedNumber?.trim() || undefined,
      accompanyingPerson,
      notes:      notes?.trim() || undefined,
      formalities: { depositSettled: !depositRequired || Number(depositRequired) <= 0 },
      createdBy:  req.user!.id,
    });

    const populated = await AdmissionRequest.findById(request._id).populate(POPULATE as any);
    const u = (populated!.patient as any)?.user;

    pushToRoles(
      ['admin', 'staff'],
      'admission_request',
      `Dossier d'admission — ${u?.firstName ?? ''} ${u?.lastName ?? ''}`.trim(),
      `${request.requestNumber} · ${request.motif}`,
      '/admissions',
    ).catch(() => {});

    res.status(201).json({ request: populated });
  } catch (err) { next(err); }
};

// PATCH /admissions-desk/requests/:id
export const updateRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const request = await AdmissionRequest.findById(req.params.id);
    if (!request) throw new AppError('Dossier d\'admission introuvable.', 404);
    if (request.status === 'admitted') throw new AppError('Le patient est déjà admis : le dossier n\'est plus modifiable.', 400);
    if (request.status === 'refused' || request.status === 'cancelled') {
      throw new AppError('Ce dossier est clos.', 400);
    }

    const b = req.body;
    if (b.motif !== undefined)        request.motif        = String(b.motif).trim();
    if (b.diagnosis !== undefined)    request.diagnosis    = b.diagnosis?.trim() || undefined;
    if (b.type !== undefined)         request.type         = b.type;
    if (b.origin !== undefined)       request.origin       = b.origin;
    if (b.originDetail !== undefined) request.originDetail = b.originDetail?.trim() || undefined;
    if (b.plannedDate !== undefined)  request.plannedDate  = new Date(b.plannedDate);
    if (b.expectedDays !== undefined) request.expectedDays = b.expectedDays != null ? Number(b.expectedDays) : undefined;
    if (b.department !== undefined)   request.department   = b.department;
    if (b.doctor !== undefined)       request.doctor       = b.doctor;
    if (b.roomRef !== undefined)      request.roomRef      = b.roomRef || undefined;
    if (b.bedNumber !== undefined)    request.bedNumber    = b.bedNumber?.trim() || undefined;
    if (b.notes !== undefined)        request.notes        = b.notes?.trim() || undefined;
    if (b.insuranceNote !== undefined) request.insuranceNote = b.insuranceNote?.trim() || undefined;
    if (b.coverageRate !== undefined) request.coverageRate = b.coverageRate != null ? Number(b.coverageRate) : undefined;
    if (b.accompanyingPerson !== undefined) request.accompanyingPerson = b.accompanyingPerson;
    if (b.depositRequired !== undefined)    request.depositRequired    = Math.max(0, Number(b.depositRequired));

    // Les formalités déclaratives se cochent à la main ; l'acompte, non.
    if (b.formalities) {
      const f = b.formalities;
      if (f.identityVerified !== undefined)  request.formalities.identityVerified  = !!f.identityVerified;
      if (f.consentSigned !== undefined)     request.formalities.consentSigned     = !!f.consentSigned;
      if (f.insuranceVerified !== undefined) request.formalities.insuranceVerified = !!f.insuranceVerified;
    }

    await syncDeposit(request);
    res.json({ request: await AdmissionRequest.findById(request._id).populate(POPULATE as any) });
  } catch (err) { next(err); }
};

// POST /admissions-desk/requests/:id/approve
export const approveRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const request = await AdmissionRequest.findById(req.params.id);
    if (!request) throw new AppError('Dossier d\'admission introuvable.', 404);
    if (request.status !== 'pending') throw new AppError('Seul un dossier en attente peut être validé.', 400);

    request.status     = 'approved';
    request.approvedBy = req.user!.id as any;
    request.approvedAt = new Date();
    await request.save();

    res.json({ request: await AdmissionRequest.findById(request._id).populate(POPULATE as any) });
  } catch (err) { next(err); }
};

// POST /admissions-desk/requests/:id/refuse
export const refuseRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { reason } = req.body;
    if (!reason?.trim()) throw new AppError('Le motif du refus est requis.', 400);

    const request = await AdmissionRequest.findById(req.params.id);
    if (!request) throw new AppError('Dossier d\'admission introuvable.', 404);
    if (request.status === 'admitted') throw new AppError('Le patient est déjà admis.', 400);

    request.status        = 'refused';
    request.refusalReason = reason.trim();
    await request.save();

    res.json({ request: await AdmissionRequest.findById(request._id).populate(POPULATE as any) });
  } catch (err) { next(err); }
};

// DELETE /admissions-desk/requests/:id — annulation (le dossier reste tracé)
export const cancelRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const request = await AdmissionRequest.findById(req.params.id);
    if (!request) throw new AppError('Dossier d\'admission introuvable.', 404);
    if (request.status === 'admitted') throw new AppError('Le patient est déjà admis : annulez l\'hospitalisation à la place.', 400);
    if (request.depositPaid > 0) {
      throw new AppError('Un acompte a été encaissé : remboursez le reçu en Caisse avant d\'annuler le dossier.', 400);
    }

    request.status        = 'cancelled';
    request.refusalReason = req.body?.reason?.trim() || undefined;
    await request.save();

    res.json({ request: await AdmissionRequest.findById(request._id).populate(POPULATE as any) });
  } catch (err) { next(err); }
};

// ── Acompte ───────────────────────────────────────────────────────────────────

// POST /admissions-desk/requests/:id/deposit
export const registerDeposit = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const request = await AdmissionRequest.findById(req.params.id);
    if (!request) throw new AppError('Dossier d\'admission introuvable.', 404);
    if (request.status === 'refused' || request.status === 'cancelled') {
      throw new AppError('Ce dossier est clos.', 400);
    }

    const { amount, method, reference, notes } = req.body;
    const value = Math.round(Number(amount));
    if (!Number.isFinite(value) || value <= 0) throw new AppError('Le montant doit être supérieur à zéro.', 400);

    const due = Math.max(0, request.depositRequired - (await depositPaidFor(String(request._id))));
    if (request.depositRequired > 0 && value > due) {
      throw new AppError(`L'acompte restant dû est de ${due}.`, 400);
    }

    // L'acompte passe par la Caisse : reçu numéroté, session de caisse pour les
    // espèces et écriture comptable, comme tout autre encaissement.
    const payment = await registerPayment({
      patientId: String(request.patient),
      admissionRequestId: String(request._id),
      amount: value,
      method,
      reference,
      notes: notes?.trim() || `Acompte admission ${request.requestNumber}`,
    }, req.user!.id);

    await syncDeposit(request);

    res.status(201).json({
      payment,
      request: await AdmissionRequest.findById(request._id).populate(POPULATE as any),
    });
  } catch (err) { next(err); }
};

// ── Admission effective ───────────────────────────────────────────────────────

// POST /admissions-desk/requests/:id/admit
export const admitRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const request = await AdmissionRequest.findById(req.params.id);
    if (!request) throw new AppError('Dossier d\'admission introuvable.', 404);
    if (request.status === 'admitted') throw new AppError('Ce patient a déjà été admis.', 400);
    if (request.status === 'refused' || request.status === 'cancelled') {
      throw new AppError('Ce dossier est clos : ouvrez un nouveau dossier.', 400);
    }

    await syncDeposit(request);

    // Formalités : identité et consentement sont opposables, l'acompte est une
    // règle de gestion qu'un administrateur peut lever explicitement.
    const missing: string[] = [];
    if (!request.formalities.identityVerified) missing.push('identité non vérifiée');
    if (!request.formalities.consentSigned)    missing.push('consentement non signé');
    if (missing.length) throw new AppError(`Formalités incomplètes : ${missing.join(', ')}.`, 400);

    const depositDue = Math.max(0, request.depositRequired - request.depositPaid);
    if (depositDue > 0 && !(req.body.waiveDeposit && req.user!.role === 'admin')) {
      throw new AppError(`Acompte incomplet : ${depositDue} restant dû. Un administrateur peut lever cette exigence.`, 400);
    }

    await assertPatientAlive(String(request.patient), 'Une admission');

    const inCare = await Admission.findOne({ patient: request.patient, status: { $ne: 'discharged' } });
    if (inCare) throw new AppError('Ce patient est déjà hospitalisé.', 409);

    const roomRef   = req.body.roomRef   ?? request.roomRef;
    const bedNumber = req.body.bedNumber ?? request.bedNumber;
    // Disponibilité contrôlée avant création, pour ne pas laisser
    // d'hospitalisation orpheline si le lit vient d'être pris.
    if (roomRef) await assertBedAvailable(roomRef, bedNumber);

    // Correspondance entre l'origine du dossier et la source d'hospitalisation
    const SOURCE: Record<string, 'urgences' | 'consultation' | 'direct'> = {
      urgences: 'urgences', consultation: 'consultation',
      domicile: 'direct', 'autre-structure': 'direct', 'transfert-interne': 'direct',
    };

    const admission = await Admission.create({
      patient:         request.patient,
      doctor:          request.doctor,
      department:      request.department,
      motif:           request.motif,
      diagnosis:       request.diagnosis,
      admissionSource: SOURCE[request.origin] ?? 'direct',
      admissionDate:   new Date(),
      roomRef:         roomRef || undefined,
      notes:           `Dossier d'admission ${request.requestNumber}`,
      createdBy:       req.user!.id,
    });

    if (roomRef) {
      try {
        const { bedNumber: assignedBed, room } = await assignBed(roomRef, admission._id, bedNumber);
        admission.bedNumber = assignedBed;
        admission.room      = `${room.number} — Lit ${assignedBed}`;
        await admission.save();
      } catch (err) {
        await admission.deleteOne();
        throw err;
      }
    }

    request.status     = 'admitted';
    request.admission  = admission._id as any;
    request.admittedAt = new Date();
    request.roomRef    = roomRef || undefined;
    request.bedNumber  = admission.bedNumber;
    await request.save();

    res.json({
      request: await AdmissionRequest.findById(request._id).populate(POPULATE as any),
      admission,
    });
  } catch (err) { next(err); }
};

// ── Bulletin d'admission ──────────────────────────────────────────────────────

const TYPE_LABEL: Record<string, string> = {
  programmee: 'Programmee', urgence: 'Urgence', transfert: 'Transfert', consultation: 'Suite de consultation',
};
const ORIGIN_LABEL: Record<string, string> = {
  domicile: 'Domicile', urgences: 'Urgences', consultation: 'Consultation',
  'autre-structure': 'Autre structure', 'transfert-interne': 'Transfert interne',
};

function buildTicketPdf(request: any, settings: any): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const currency = settings?.currency ?? 'XOF';
    const symbol   = currency === 'XOF' || currency === 'XAF' ? 'FCFA' : currency;
    const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(Math.round(n ?? 0)) + ' ' + symbol;
    const fmtDate  = (d?: Date | string) => d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
    const fmtDT    = (d?: Date | string) => d ? new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

    const doc    = new PDFDocument({ size: 'A5', margin: 34, autoFirstPage: true });
    const chunks: Buffer[] = [];
    doc.on('data',  c => chunks.push(c));
    doc.on('end',   () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const L = 34, R = 385, W = R - L;
    const pat  = request.patient ?? {};
    const user = pat.user ?? {};
    const dept = request.department ?? {};
    const doc_ = request.doctor ?? {};

    let nameX = L;
    if (settings?.logo) {
      try {
        const b64 = String(settings.logo).includes(',') ? String(settings.logo).split(',')[1] : settings.logo;
        doc.image(Buffer.from(b64, 'base64'), L, 32, { height: 34 });
        nameX = L + 42;
      } catch { /* logo invalide : ignoré */ }
    }
    doc.fillColor('#1e3a5f').fontSize(12).font('Helvetica-Bold')
      .text((settings?.structureName ?? 'MediCare 360').toUpperCase(), nameX, 34, { width: 200, lineBreak: false });
    if (settings?.address?.city) {
      doc.fillColor('#6b7280').fontSize(7.5).font('Helvetica').text(settings.address.city, nameX, 49, { width: 200, lineBreak: false });
    }

    doc.fillColor('#7C3AED').fontSize(13).font('Helvetica-Bold')
      .text('BULLETIN D\'ADMISSION', L, 34, { width: W, align: 'right', lineBreak: false });
    doc.fillColor('#374151').fontSize(10).font('Helvetica-Bold')
      .text(request.requestNumber, L, 51, { width: W, align: 'right', lineBreak: false });

    doc.moveTo(L, 70).lineTo(R, 70).strokeColor('#e5e7eb').lineWidth(1).stroke();

    // Patient
    doc.fillColor('#9ca3af').fontSize(7).font('Helvetica-Bold').text('PATIENT', L, 82, { lineBreak: false });
    doc.fillColor('#111827').fontSize(12).font('Helvetica-Bold')
      .text(`${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || '—', L, 93, { width: 210, lineBreak: false });

    let y = 110;
    const row = (label: string, value: string, color = '#1f2937') => {
      doc.fillColor('#6b7280').fontSize(8.5).font('Helvetica').text(label, L, y, { width: 130, lineBreak: false });
      doc.fillColor(color).fontSize(8.5).font('Helvetica-Bold').text(value, L + 130, y, { width: W - 130, align: 'right', lineBreak: false });
      y += 14;
    };

    if (pat.patientId) row('N° patient', pat.patientId);
    if (user.phone)    row('Téléphone', user.phone);
    row('Type d\'admission', TYPE_LABEL[request.type] ?? request.type);
    row('Provenance', ORIGIN_LABEL[request.origin] ?? request.origin);
    row('Service', dept.name ?? '—');
    row('Médecin référent', doc_.user ? `Dr ${doc_.user.firstName} ${doc_.user.lastName}` : '—');
    row('Motif', String(request.motif).slice(0, 40));
    row('Entrée prévue', fmtDate(request.plannedDate));
    if (request.expectedDays) row('Durée estimée', `${request.expectedDays} nuit(s)`);
    if (request.admittedAt)   row('Entrée effective', fmtDT(request.admittedAt), '#16a34a');
    if (request.bedNumber || request.roomRef) {
      row('Chambre / lit', `${request.roomRef?.number ?? '—'}${request.bedNumber ? ` — Lit ${request.bedNumber}` : ''}`);
    }

    y += 4;
    doc.moveTo(L, y).lineTo(R, y).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
    y += 10;

    // Prise en charge
    doc.fillColor('#9ca3af').fontSize(7).font('Helvetica-Bold').text('PRISE EN CHARGE', L, y, { lineBreak: false });
    y += 12;
    if (request.insurer) {
      row('Organisme', request.insurer.name ?? '—');
      if (pat.insurance?.memberId) row('N° adhérent', pat.insurance.memberId);
      if (request.coverageRate)    row('Taux', `${request.coverageRate} %`);
    } else {
      row('Organisme', 'Patient payant');
    }
    if (request.depositRequired > 0) {
      row('Acompte demandé', fmtPrice(request.depositRequired));
      row('Acompte versé', fmtPrice(request.depositPaid), request.depositPaid >= request.depositRequired ? '#16a34a' : '#d97706');
      const due = Math.max(0, request.depositRequired - request.depositPaid);
      if (due > 0) row('Reste à verser', fmtPrice(due), '#dc2626');
    }

    y += 6;
    doc.moveTo(L, y).lineTo(R, y).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
    y += 10;

    // Formalités
    doc.fillColor('#9ca3af').fontSize(7).font('Helvetica-Bold').text('FORMALITES', L, y, { lineBreak: false });
    y += 12;
    const checks: [string, boolean][] = [
      ['Identité vérifiée',   request.formalities?.identityVerified],
      ['Consentement signé',  request.formalities?.consentSigned],
      ['Couverture vérifiée', request.formalities?.insuranceVerified],
      ['Acompte réglé',       request.formalities?.depositSettled],
    ];
    for (const [label, done] of checks) {
      doc.fillColor(done ? '#16a34a' : '#9ca3af').fontSize(9).font('Helvetica-Bold')
        .text(done ? 'X' : 'O', L, y, { width: 12, lineBreak: false });
      doc.fillColor('#374151').fontSize(8.5).font('Helvetica').text(label, L + 14, y, { width: 200, lineBreak: false });
      y += 13;
    }

    if (request.accompanyingPerson?.name) {
      y += 4;
      doc.fillColor('#9ca3af').fontSize(7).font('Helvetica-Bold').text('PERSONNE ACCOMPAGNANTE', L, y, { lineBreak: false });
      doc.fillColor('#374151').fontSize(8.5).font('Helvetica').text(
        [request.accompanyingPerson.name, request.accompanyingPerson.relationship, request.accompanyingPerson.phone]
          .filter(Boolean).join(' · '),
        L, y + 11, { width: W, lineBreak: false },
      );
      y += 26;
    }

    doc.fillColor('#9ca3af').fontSize(7.5).font('Helvetica')
      .text('Signature du patient ou de son représentant', L, 530, { width: 200, lineBreak: false });
    doc.fillColor('#9ca3af').fontSize(7.5)
      .text('Cachet de l\'établissement', L, 530, { width: W, align: 'right', lineBreak: false });

    doc.end();
  });
}

// GET /admissions-desk/requests/:id/ticket
export const downloadTicket = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const request = await AdmissionRequest.findById(req.params.id).populate(POPULATE as any);
    if (!request) throw new AppError('Dossier d\'admission introuvable.', 404);

    const settings = await Settings.findOne();
    const pdf      = await buildTicketPdf(request, settings);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${request.requestNumber}.pdf"`);
    res.send(pdf);
  } catch (err) { next(err); }
};
