import { Request, Response, NextFunction } from 'express';
import PDFDocument               from 'pdfkit';
import { Invoice }               from '../models/invoice.model';
import { nextSequence, maxExistingSeq } from '../models/counter.model';
import { MedicalRecord }         from '../models/medical-record.model';
import { LabRequest }            from '../models/lab-request.model';
import { Dispensing }            from '../models/dispensing.model';
import { Admission }             from '../models/admission.model';
import { BlocIntervention }      from '../models/bloc.model';
import { ImagingRequest }        from '../models/imaging-request.model';
import { Delivery }              from '../models/delivery.model';
import { Patient }               from '../models/patient.model';
import { Doctor }                from '../models/doctor.model';
import { User }                  from '../models/user.model';
import { Settings }              from '../models/settings.model';
import { AppError }              from '../middlewares/error.middleware';
import type { IInvoiceLine, InvoiceLineType } from '../models/invoice.model';
import { sendInvoiceEmail } from '../services/email.service';
import { reverseInvoicePayment } from '../services/accounting.service';
import { registerPayment, paidAmountFor } from '../services/payment.service';
import { Insurer }        from '../models/insurer.model';
import { computeCoverage } from '../services/insurance.service';

// ── Populate ──────────────────────────────────────────────────────────────────

const INVOICE_POPULATE = [
  { path: 'patient',  select: 'patientId user', populate: { path: 'user', select: 'firstName lastName email phone' } },
  { path: 'createdBy', select: 'firstName lastName role' },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

async function nextInvoiceNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `FAC-${year}-`;
  // Compteur atomique : deux facturations simultanées ne peuvent pas obtenir le même numéro
  return nextSequence('invoice:' + year, prefix, 4, () => maxExistingSeq(Invoice, 'invoiceNumber', prefix));
}

/**
 * Nombre de nuits facturables d'un séjour : les minuits franchis entre
 * l'admission et la sortie (entré lundi 10h, sorti jeudi 10h = 3 nuits),
 * avec un minimum de 1 pour une hospitalisation de moins de 24 h.
 * Compter en heures arrondies au supérieur facturerait une nuit de trop.
 */
function nightsBetween(from: Date, to: Date): number {
  const a = new Date(from); a.setHours(0, 0, 0, 0);
  const b = new Date(to);   b.setHours(0, 0, 0, 0);
  return Math.max(1, Math.round((b.getTime() - a.getTime()) / 86_400_000));
}

const DELIVERY_LABEL: Record<string, string> = {
  vaginal: 'voie basse', cesarean: 'césarienne', forceps: 'forceps', vacuum: 'ventouse',
};

interface BuildLinesInput {
  consultationId?:   string;
  labRequestIds?:    string[];
  dispensingIds?:    string[];
  admissionIds?:     string[];
  interventionIds?:  string[];
  imagingRequestIds?: string[];
  deliveryIds?:      string[];
  extraLines?:       Partial<IInvoiceLine>[];
}

async function buildLines(input: BuildLinesInput): Promise<IInvoiceLine[]> {
  const {
    consultationId,
    labRequestIds = [], dispensingIds = [],
    admissionIds = [], interventionIds = [], imagingRequestIds = [], deliveryIds = [],
    extraLines = [],
  } = input;
  const lines: IInvoiceLine[] = [];

  if (consultationId) {
    const record = await MedicalRecord.findById(consultationId).populate<{
      doctor: { consultationFee: number; specialty: string; user: { firstName: string; lastName: string } };
    }>({ path: 'doctor', select: 'consultationFee specialty user', populate: { path: 'user', select: 'firstName lastName' } });
    if (record?.doctor) {
      const fee = (record.doctor as any).consultationFee ?? 0;
      const dr  = (record.doctor as any).user;
      lines.push({
        description: `Consultation ${(record.doctor as any).specialty}${dr ? ` — Dr ${dr.firstName} ${dr.lastName}` : ''}`,
        quantity:  1, unitPrice: fee, totalPrice: fee,
        type:      'consultation' as InvoiceLineType,
        reference: consultationId,
      });
    }
  }

  if (labRequestIds.length > 0) {
    const reqs = await LabRequest.find({ _id: { $in: labRequestIds } })
      .populate({ path: 'tests.test', select: 'name code price' });
    for (const req of reqs) {
      for (const item of req.tests) {
        const t = item.test as any;
        if (!t?.name) continue;
        lines.push({
          description: `Analyse : ${t.name} (${t.code})`,
          quantity: 1, unitPrice: t.price ?? 0, totalPrice: t.price ?? 0,
          type: 'lab' as InvoiceLineType,
          reference: (req._id as any).toString(),
        });
      }
    }
  }

  if (dispensingIds.length > 0) {
    const disps = await Dispensing.find({ _id: { $in: dispensingIds } })
      .populate({ path: 'items.drug', select: 'name dosage form' });
    for (const disp of disps) {
      for (const item of disp.items) {
        const drug = item.drug as any;
        if (!drug?.name) continue;
        const desc = drug.dosage ? `${drug.name} ${drug.dosage}` : drug.name;
        lines.push({
          description: desc,
          quantity:   item.quantity, unitPrice: item.unitPrice, totalPrice: item.totalPrice,
          type:       'pharmacy' as InvoiceLineType,
          reference:  (disp._id as any).toString(),
        });
      }
    }
  }

  // ── Hospitalisation : nuits × tarif journalier de la chambre ────────────────
  if (admissionIds.length > 0) {
    const admissions = await Admission.find({ _id: { $in: admissionIds } })
      .populate({ path: 'roomRef', select: 'number type dailyRate' });
    for (const adm of admissions) {
      const room = adm.roomRef as any;
      const rate = room?.dailyRate ?? 0;
      if (!room || rate <= 0) continue;   // chambre sans tarif : non facturable
      const end    = adm.dischargeDate ? new Date(adm.dischargeDate) : new Date();
      const nights = nightsBetween(new Date(adm.admissionDate), end);
      lines.push({
        description: `Hospitalisation — Chambre ${room.number} (${nights} nuit${nights > 1 ? 's' : ''})`,
        quantity: nights, unitPrice: rate, totalPrice: nights * rate,
        type: 'hospitalisation' as InvoiceLineType,
        reference: (adm._id as any).toString(),
      });
    }
  }

  // ── Bloc opératoire : honoraires de l'acte ──────────────────────────────────
  if (interventionIds.length > 0) {
    const interventions = await BlocIntervention.find({ _id: { $in: interventionIds } });
    for (const iv of interventions) {
      if (!iv.fee || iv.fee <= 0) continue;
      lines.push({
        description: `Intervention — ${iv.interventionType} (${iv.interventionNumber})`,
        quantity: 1, unitPrice: iv.fee, totalPrice: iv.fee,
        type: 'bloc' as InvoiceLineType,
        reference: (iv._id as any).toString(),
      });
    }
  }

  // ── Imagerie : une ligne par examen, au tarif du type d'examen ──────────────
  if (imagingRequestIds.length > 0) {
    const requests = await ImagingRequest.find({ _id: { $in: imagingRequestIds } })
      .populate({ path: 'exams.examType', select: 'name code price' });
    for (const req of requests) {
      for (const exam of req.exams as any[]) {
        const t = exam.examType;
        if (!t?.name || !t.price) continue;
        lines.push({
          description: `Imagerie : ${t.name}${t.code ? ` (${t.code})` : ''}`,
          quantity: 1, unitPrice: t.price, totalPrice: t.price,
          type: 'imagerie' as InvoiceLineType,
          reference: (req._id as any).toString(),
        });
      }
    }
  }

  // ── Maternité : honoraires de l'accouchement ────────────────────────────────
  if (deliveryIds.length > 0) {
    const deliveries = await Delivery.find({ _id: { $in: deliveryIds } });
    for (const d of deliveries) {
      if (!d.fee || d.fee <= 0) continue;
      lines.push({
        description: `Accouchement — ${DELIVERY_LABEL[d.deliveryType] ?? d.deliveryType} (${d.deliveryNumber})`,
        quantity: 1, unitPrice: d.fee, totalPrice: d.fee,
        type: 'maternite' as InvoiceLineType,
        reference: (d._id as any).toString(),
      });
    }
  }

  for (const l of extraLines) {
    if (!l.description?.trim()) continue;
    const qty   = l.quantity  ?? 1;
    const price = l.unitPrice ?? 0;
    lines.push({
      description: l.description.trim(),
      quantity:    qty, unitPrice: price, totalPrice: l.totalPrice ?? qty * price,
      type:        (l.type ?? 'other') as InvoiceLineType,
      reference:   l.reference,
    });
  }

  return lines;
}

// ── Handlers ──────────────────────────────────────────────────────────────────

// GET /billing/invoices
export const getInvoices = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { patient, status, dateFrom, dateTo, search, page = 1, limit = 20 } = req.query;
    const filter: Record<string, unknown> = {};

    if (patient) filter.patient = patient;
    if (status && status !== 'all') filter.status = status;
    if (search) {
      const s = String(search);
      const matchingUsers = await User.find({
        $or: [
          { firstName: new RegExp(s, 'i') },
          { lastName:  new RegExp(s, 'i') },
        ],
      }).select('_id');
      const matchingPatients = await Patient.find({ user: { $in: matchingUsers.map(u => u._id) } }).select('_id');
      filter.$or = [
        { invoiceNumber: new RegExp(s, 'i') },
        { patient: { $in: matchingPatients.map(p => p._id) } },
      ];
    }
    if (dateFrom || dateTo) {
      const range: Record<string, Date> = {};
      if (dateFrom) range.$gte = new Date(String(dateFrom));
      if (dateTo)   { const d = new Date(String(dateTo)); d.setHours(23,59,59,999); range.$lte = d; }
      filter.createdAt = range;
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [invoices, total] = await Promise.all([
      Invoice.find(filter).populate(INVOICE_POPULATE as any).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)),
      Invoice.countDocuments(filter),
    ]);
    res.json({ invoices, total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) });
  } catch (err) { next(err); }
};

// GET /billing/invoices/stats
export const getInvoiceStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const [counts, paidMonth] = await Promise.all([
      Invoice.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Invoice.aggregate([
        { $match: { status: 'paid', paidAt: { $gte: startOfMonth } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } },
      ]),
    ]);
    const m = Object.fromEntries(counts.map((c: any) => [c._id, c.count]));
    res.json({
      draft: m['draft'] ?? 0, sent: m['sent'] ?? 0, partial: m['partial'] ?? 0,
      paid:  m['paid']  ?? 0, cancelled: m['cancelled'] ?? 0,
      paidThisMonth: paidMonth[0]?.total ?? 0,
    });
  } catch (err) { next(err); }
};

// GET /billing/invoices/:id
export const getInvoiceById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const invoice = await Invoice.findById(req.params.id).populate(INVOICE_POPULATE as any);
    if (!invoice) throw new AppError('Facture introuvable.', 404);
    res.json({ invoice });
  } catch (err) { next(err); }
};

// POST /billing/invoices
export const createInvoice = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { patientId, consultationId, labRequestIds = [], dispensingIds = [],
            admissionIds = [], interventionIds = [], imagingRequestIds = [], deliveryIds = [],
            extraLines = [], discount = 0, notes, insuranceProvider, insuranceCoverage,
            insurerId } = req.body;
    if (!patientId) throw new AppError('Le patient est requis.', 400);

    const patient = await Patient.findById(patientId);
    if (!patient) throw new AppError('Patient introuvable.', 404);

    const lines = await buildLines({
      consultationId, labRequestIds, dispensingIds,
      admissionIds, interventionIds, imagingRequestIds, deliveryIds, extraLines,
    });
    const subtotal = lines.reduce((s, l) => s + l.totalPrice, 0);

    // Prise en charge : les règles de l'organisme (taux par acte, plafonds)
    // priment sur le taux global du contrat, qui ne sert plus que de repli.
    const patientInsurer = (patient as any).insurance?.insurer;
    const insurer = insurerId
      ? await Insurer.findById(insurerId)
      : (insuranceCoverage && patientInsurer ? await Insurer.findById(patientInsurer) : null);

    let effectiveDiscount: number;
    let coverageRate: number | undefined;
    let insurerAmount: number | undefined;
    let providerName: string | undefined;

    if (insurer) {
      const cov = computeCoverage(insurer, lines, (patient as any).insurance?.coverage);
      effectiveDiscount = cov.insurerAmount;
      insurerAmount     = cov.insurerAmount;
      coverageRate      = cov.effectiveRate;
      providerName      = insurer.name;
    } else if (insuranceCoverage) {
      effectiveDiscount = Math.round(subtotal * Number(insuranceCoverage) / 100);
      insurerAmount     = effectiveDiscount;
      coverageRate      = Number(insuranceCoverage);
      providerName      = insuranceProvider?.trim() || undefined;
    } else {
      effectiveDiscount = Number(discount);
    }

    const totalAmount    = Math.max(0, subtotal - effectiveDiscount);
    const invoiceNumber  = await nextInvoiceNumber();

    const created = await Invoice.create({
      invoiceNumber, patient: patientId,
      consultation: consultationId || undefined,
      labRequests:  labRequestIds,
      dispensings:  dispensingIds,
      admissions:      admissionIds,
      interventions:   interventionIds,
      imagingRequests: imagingRequestIds,
      deliveries:      deliveryIds,
      lines, subtotal, discount: effectiveDiscount, totalAmount,
      notes:             notes?.trim() || undefined,
      insuranceProvider: providerName,
      insuranceCoverage: coverageRate,
      insurer:           insurer?._id,
      insurerAmount,
      // La part assureur reste à réclamer jusqu'à son inscription sur un bordereau
      insuranceStatus:   insurerAmount && insurerAmount > 0 ? 'pending' : undefined,
      createdBy: req.user!.id,
    });

    const populated = await Invoice.findById(created._id).populate(INVOICE_POPULATE as any);
    res.status(201).json({ invoice: populated });
  } catch (err) { next(err); }
};

// PATCH /billing/invoices/:id  (draft only)
export const updateInvoice = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw new AppError('Facture introuvable.', 404);
    if (inv.status !== 'draft') throw new AppError('Seule une facture en brouillon peut être modifiée.', 400);

    const { lines, discount, notes, insuranceProvider, insuranceCoverage, clearInsurance } = req.body;
    if (lines !== undefined) {
      inv.lines = (lines as any[]).filter(l => l.description?.trim()).map(l => ({
        description: l.description.trim(),
        quantity:    l.quantity  ?? 1,
        unitPrice:   l.unitPrice ?? 0,
        totalPrice:  l.totalPrice ?? (l.quantity ?? 1) * (l.unitPrice ?? 0),
        type:        l.type ?? 'other',
        reference:   l.reference,
      })) as any;
    }
    if (notes !== undefined) inv.notes = notes?.trim() || undefined;

    inv.subtotal = inv.lines.reduce((s, l) => s + l.totalPrice, 0);

    if (clearInsurance) {
      (inv as any).insuranceProvider = undefined;
      (inv as any).insuranceCoverage = undefined;
      inv.insurer         = undefined;
      inv.insurerAmount   = undefined;
      inv.insuranceStatus = undefined;
      inv.discount    = discount !== undefined ? Number(discount) : 0;
    } else {
      const insurerId = req.body.insurerId ?? inv.insurer;
      const insurer   = insurerId ? await Insurer.findById(insurerId) : null;

      if (insurer) {
        const pat = await Patient.findById(inv.patient).select('insurance');
        const cov = computeCoverage(insurer, inv.lines, (pat as any)?.insurance?.coverage);
        (inv as any).insuranceProvider = insurer.name;
        (inv as any).insuranceCoverage = cov.effectiveRate;
        inv.insurer         = insurer._id as any;
        inv.insurerAmount   = cov.insurerAmount;
        inv.insuranceStatus = cov.insurerAmount > 0 ? 'pending' : undefined;
        inv.discount        = cov.insurerAmount;
      } else if (insuranceCoverage !== undefined) {
        (inv as any).insuranceProvider = insuranceProvider?.trim() || undefined;
        (inv as any).insuranceCoverage = Number(insuranceCoverage);
        inv.discount        = Math.round(inv.subtotal * Number(insuranceCoverage) / 100);
        inv.insurerAmount   = inv.discount;
        inv.insuranceStatus = inv.discount > 0 ? 'pending' : undefined;
      } else {
        inv.discount = discount !== undefined ? Number(discount) : inv.discount;
      }
    }

    inv.totalAmount = Math.max(0, inv.subtotal - inv.discount);
    await inv.save();

    const populated = await Invoice.findById(inv._id).populate(INVOICE_POPULATE as any);
    res.json({ invoice: populated });
  } catch (err) { next(err); }
};

// POST /billing/invoices/:id/send
export const sendInvoice = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw new AppError('Facture introuvable.', 404);
    if (inv.status !== 'draft') throw new AppError('Seule une facture en brouillon peut être envoyée.', 400);
    inv.status = 'sent'; inv.sentAt = new Date();
    await inv.save();

    const populated = await Invoice.findById(inv._id).populate(INVOICE_POPULATE as any);
    res.json({ invoice: populated });

    // Email asynchrone avec PDF en pièce jointe
    setImmediate(async () => {
      try {
        const patUser = (populated?.patient as any)?.user;
        if (!patUser?.email) return;
        const settings  = await Settings.findOne();
        const pdfBuffer = await buildInvoicePdfBuffer(populated, settings);
        await sendInvoiceEmail({
          to:            patUser.email,
          firstName:     patUser.firstName,
          invoiceNumber: inv.invoiceNumber,
          totalAmount:   inv.totalAmount,
          currency:      settings?.currency ?? 'XOF',
          clinicName:    settings?.structureName ?? 'MediCare 360',
          pdfBuffer,
        });
      } catch (e) {
        console.error('[Email] Erreur envoi facture:', e);
      }
    });
  } catch (err) { next(err); }
};

// POST /billing/invoices/:id/pay
/**
 * Solde la facture en une fois.
 *
 * Le règlement passe par la Caisse : un reçu numéroté est émis, la session de
 * caisse du guichetier est créditée pour les espèces et l'écriture comptable
 * est générée depuis le reçu. Pour un règlement partiel ou en plusieurs
 * moyens, utiliser directement POST /payments.
 */
export const markAsPaid = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { paymentMethod, reference, payerName } = req.body;
    if (!paymentMethod) throw new AppError('Le mode de paiement est requis.', 400);
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw new AppError('Facture introuvable.', 404);
    if (inv.status === 'paid')      throw new AppError('Cette facture est déjà payée.', 400);
    if (inv.status === 'cancelled') throw new AppError('Une facture annulée ne peut pas être payée.', 400);

    const already = await paidAmountFor(String(inv._id));
    const balance = inv.totalAmount - already;
    if (balance <= 0) throw new AppError('Cette facture est déjà soldée.', 400);

    // Les moyens de la facture sont un sous-ensemble de ceux de la caisse ;
    // « autre » n'existe que côté facture.
    const method = paymentMethod === 'autre' ? 'other' : paymentMethod;
    await registerPayment(
      { invoiceId: String(inv._id), amount: balance, method, reference, payerName },
      req.user!.id,
    );

    res.json({ invoice: await Invoice.findById(inv._id).populate(INVOICE_POPULATE as any) });
  } catch (err) { next(err); }
};

// DELETE /billing/invoices/:id  (cancel)
export const cancelInvoice = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const inv = await Invoice.findById(req.params.id);
    if (!inv) throw new AppError('Facture introuvable.', 404);
    if (inv.status === 'paid')      throw new AppError('Une facture payée ne peut pas être annulée.', 400);
    if (inv.status === 'cancelled') throw new AppError('Cette facture est déjà annulée.', 400);
    // Un encaissement a déjà eu lieu : il faut d'abord le rembourser en Caisse,
    // sinon la recette resterait comptabilisée sans facture en face.
    if ((inv.amountPaid ?? 0) > 0) {
      throw new AppError('Cette facture a déjà reçu un règlement : remboursez le reçu depuis la Caisse avant de l\'annuler.', 400);
    }
    inv.status = 'cancelled';
    await inv.save();
    // Annule l'éventuelle écriture de recette liée à cette facture
    await reverseInvoicePayment(inv.invoiceNumber, req.user!.id);
    res.json({ invoice: await Invoice.findById(inv._id).populate(INVOICE_POPULATE as any) });
  } catch (err) { next(err); }
};

// GET /billing/patient/:patientId
export const getPatientInvoices = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { patientId } = req.params;
    if (req.user!.role === 'patient') {
      const pat = await Patient.findOne({ user: req.user!.id });
      if (!pat || (pat._id as any).toString() !== patientId) throw new AppError('Accès refusé.', 403);
    }
    const invoices = await Invoice.find({ patient: patientId })
      .populate(INVOICE_POPULATE as any).sort({ createdAt: -1 });
    res.json({ invoices });
  } catch (err) { next(err); }
};

// ── PDF builder (shared by download + email) ──────────────────────────────────

async function buildInvoicePdfBuffer(invoice: any, settings: any): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const clinicName    = settings?.structureName ?? 'MediCare 360';
    const clinicLogo    = settings?.logo;
    const clinicType    = settings?.structureType;
    const clinicAgr     = settings?.registrationNumber;
    const clinicSlogan  = settings?.slogan;
    const clinicAddress = [settings?.address?.street, settings?.address?.city, settings?.address?.country].filter(Boolean).join(', ');
    const clinicContact = [...(settings?.phones ?? []), settings?.email].filter(Boolean).join('  |  ');

    const CURRENCY_MAP: Record<string, string> = { XOF: 'FCFA', EUR: '€', USD: '$', GNF: 'GNF', XAF: 'FCFA', MRO: 'MRU' };
    const curSymbol = CURRENCY_MAP[settings?.currency ?? 'XOF'] ?? 'FCFA';
    const fmtPrice = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ' + curSymbol;
    const fmtDate  = (d?: any)   => d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

    const STATUS_LABEL: Record<string, string> = { draft: 'BROUILLON', sent: 'ENVOYÉE', partial: 'PARTIELLEMENT RÉGLÉE', paid: 'PAYÉE', cancelled: 'ANNULÉE' };
    const STATUS_COLOR: Record<string, string> = { draft: '#d97706', sent: '#2563eb', partial: '#ea580c', paid: '#16a34a', cancelled: '#dc2626' };
    const TYPE_LABEL:   Record<string, string> = {
      consultation: 'Consultation', lab: 'Analyse', pharmacy: 'Pharmacie',
      hospitalisation: 'Sejour', bloc: 'Bloc op.', imagerie: 'Imagerie', maternite: 'Maternite',
      other: 'Autre',
    };
    const TYPE_COLOR:   Record<string, string> = {
      consultation: '#2563eb', lab: '#0d9488', pharmacy: '#16a34a',
      hospitalisation: '#7c3aed', bloc: '#db2777', imagerie: '#0891b2', maternite: '#d97706',
      other: '#6b7280',
    };
    const PAY_LABEL:    Record<string, string> = { cash: 'Espèces', mobile_money: 'Mobile Money', insurance: 'Assurance', card: 'Carte bancaire', autre: 'Autre' };
    const STRUCT_LABEL: Record<string, string> = {
      cabinet: 'Cabinet médical', clinique: 'Clinique', hopital: 'Hôpital',
      'centre-sante': 'Centre de santé', dispensaire: 'Dispensaire',
      polyclinique: 'Polyclinique', laboratoire: 'Laboratoire', pharmacie: 'Pharmacie',
    };

    const doc    = new PDFDocument({ size: 'A4', margin: 50, autoFirstPage: true });
    const chunks: Buffer[] = [];
    doc.on('data',  c => chunks.push(c));
    doc.on('end',   () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const L = 50, R = 545.28, W = R - L;
    const pat     = invoice.patient as any;
    const patName = `${pat.user.firstName} ${pat.user.lastName}`;
    const cb      = invoice.createdBy as any;

    // Header
    let nameX = L;
    if (clinicLogo) {
      try {
        const b64 = clinicLogo.includes(',') ? clinicLogo.split(',')[1] : clinicLogo;
        doc.image(Buffer.from(b64, 'base64'), L, 46, { height: 50 });
        nameX = L + 60;
      } catch { /* logo invalide : ignoré */ }
    }
    const rightReserved = 130;
    const leftW = R - nameX - rightReserved;
    doc.fillColor('#1e3a5f').fontSize(17).font('Helvetica-Bold')
      .text(clinicName.toUpperCase(), nameX, 48, { width: leftW, lineBreak: false });
    let infoY = 68;
    const metaLine = [clinicType ? (STRUCT_LABEL[clinicType] ?? clinicType) : '', clinicAgr ? `Agr. ${clinicAgr}` : ''].filter(Boolean).join('  ·  ');
    if (metaLine)    { doc.fillColor('#6b7280').fontSize(8).font('Helvetica').text(metaLine, nameX, infoY, { width: leftW, lineBreak: false }); infoY += 12; }
    if (clinicSlogan){ doc.fillColor('#6b7280').fontSize(8).font('Helvetica').text(clinicSlogan, nameX, infoY, { width: leftW, lineBreak: false }); infoY += 12; }
    if (clinicAddress){ doc.fillColor('#9ca3af').fontSize(7.5).font('Helvetica').text(clinicAddress, nameX, infoY, { width: leftW, lineBreak: false }); infoY += 11; }
    if (clinicContact){ doc.fillColor('#9ca3af').fontSize(7.5).font('Helvetica').text(clinicContact, nameX, infoY, { width: leftW, lineBreak: false }); }
    doc.fillColor('#1d4ed8').fontSize(20).font('Helvetica-Bold').text('FACTURE', L, 50, { width: W, align: 'right', lineBreak: false });
    doc.fillColor('#374151').fontSize(11).font('Helvetica-Bold').text(invoice.invoiceNumber, L, 74, { width: W, align: 'right', lineBreak: false });
    doc.fillColor('#9ca3af').fontSize(9).font('Helvetica').text(`Emise le ${fmtDate(invoice.createdAt)}`, L, 88, { width: W, align: 'right', lineBreak: false });
    doc.moveTo(L, 108).lineTo(R, 108).strokeColor('#e5e7eb').lineWidth(1).stroke();

    // Patient + statut
    doc.fillColor('#9ca3af').fontSize(7.5).font('Helvetica-Bold').text('PATIENT', L, 120, { lineBreak: false });
    doc.fillColor('#111827').fontSize(14).font('Helvetica-Bold').text(patName, L, 132, { lineBreak: false });
    let patY = 150;
    if (pat.patientId)  { doc.fillColor('#6b7280').fontSize(9).font('Helvetica').text(`N° patient : ${pat.patientId}`, L, patY, { lineBreak: false }); patY += 14; }
    if (pat.user.phone) { doc.fillColor('#9ca3af').fontSize(9).text(pat.user.phone, L, patY, { lineBreak: false }); patY += 14; }
    if (pat.user.email) { doc.fillColor('#9ca3af').fontSize(9).text(pat.user.email, L, patY, { lineBreak: false }); }
    const sX = 360;
    doc.fillColor('#9ca3af').fontSize(7.5).font('Helvetica-Bold').text('STATUT', sX, 120, { lineBreak: false });
    doc.fillColor(STATUS_COLOR[invoice.status] ?? '#374151').fontSize(13).font('Helvetica-Bold').text(STATUS_LABEL[invoice.status] ?? invoice.status, sX, 132, { lineBreak: false });
    if (cb)              { doc.fillColor('#6b7280').fontSize(9).font('Helvetica').text(`Etablie par : ${cb.firstName} ${cb.lastName}`, sX, 150, { lineBreak: false }); }
    if (invoice.paidAt)  { doc.fillColor('#16a34a').fontSize(9).text(`Payee le : ${fmtDate(invoice.paidAt)}`, sX, 164, { lineBreak: false }); }
    else if (invoice.sentAt){ doc.fillColor('#2563eb').fontSize(9).text(`Envoyee le : ${fmtDate(invoice.sentAt)}`, sX, 164, { lineBreak: false }); }
    doc.moveTo(L, 195).lineTo(R, 195).strokeColor('#e5e7eb').lineWidth(1).stroke();

    // Lignes
    const C  = { desc: L + 4, qty: 292, unit: 332, total: 414, type: 484 };
    const CW = { desc: 228, qty: 34, unit: 76, total: 64, type: 58 };
    doc.rect(L, 202, W, 22).fillColor('#f3f4f6').fill();
    doc.fillColor('#6b7280').fontSize(8).font('Helvetica-Bold');
    doc.text('DESCRIPTION', C.desc, 210, { width: CW.desc,  lineBreak: false });
    doc.text('QTE',         C.qty,  210, { width: CW.qty,   align: 'center', lineBreak: false });
    doc.text('P.U.',        C.unit, 210, { width: CW.unit,  align: 'right',  lineBreak: false });
    doc.text('TOTAL',       C.total, 210, { width: CW.total, align: 'right', lineBreak: false });
    doc.text('TYPE',        C.type, 210, { width: CW.type,  lineBreak: false });
    let y = 224;
    for (let i = 0; i < invoice.lines.length; i++) {
      const line = invoice.lines[i];
      if (y > 700) { doc.addPage(); y = 50; }
      if (i % 2 === 1) { doc.rect(L, y, W, 24).fillColor('#f9fafb').fill(); }
      const desc = line.description.length > 46 ? line.description.slice(0, 43) + '...' : line.description;
      doc.fillColor('#1f2937').fontSize(9.5).font('Helvetica').text(desc, C.desc, y + 7, { width: CW.desc, lineBreak: false });
      doc.fillColor('#6b7280').fontSize(9).text(String(line.quantity), C.qty, y + 7, { width: CW.qty, align: 'center', lineBreak: false });
      doc.fillColor('#374151').fontSize(9).text(fmtPrice(line.unitPrice), C.unit, y + 7, { width: CW.unit, align: 'right', lineBreak: false });
      doc.fillColor('#111827').fontSize(9).font('Helvetica-Bold').text(fmtPrice(line.totalPrice), C.total, y + 7, { width: CW.total, align: 'right', lineBreak: false });
      doc.fillColor(TYPE_COLOR[line.type] ?? '#6b7280').fontSize(8.5).font('Helvetica').text(TYPE_LABEL[line.type] ?? line.type, C.type, y + 7, { width: CW.type, lineBreak: false });
      y += 24;
      doc.moveTo(L, y).lineTo(R, y).strokeColor('#f3f4f6').lineWidth(0.5).stroke();
    }

    // Totaux
    y += 12;
    doc.moveTo(L, y).lineTo(R, y).strokeColor('#e5e7eb').lineWidth(1).stroke();
    y += 10;
    const tLabelX = 340, tValX = R - 115, tLabelW = 110, tValW = 115;
    if (invoice.discount > 0) {
      doc.fillColor('#6b7280').fontSize(10).font('Helvetica').text('Sous-total :', tLabelX, y, { width: tLabelW, lineBreak: false });
      doc.fillColor('#1f2937').fontSize(10).text(fmtPrice(invoice.subtotal), tValX, y, { width: tValW, align: 'right', lineBreak: false });
      y += 18;
      const discountLabel = (invoice as any).insuranceCoverage ? 'Prise en charge :' : 'Remise :';
      doc.fillColor('#16a34a').fontSize(10).font('Helvetica').text(discountLabel, tLabelX, y, { width: tLabelW, lineBreak: false });
      doc.fillColor('#16a34a').fontSize(10).text(`-${fmtPrice(invoice.discount)}`, tValX, y, { width: tValW, align: 'right', lineBreak: false });
      y += 12;
      doc.moveTo(tLabelX, y + 2).lineTo(R, y + 2).strokeColor('#d1d5db').lineWidth(0.5).stroke();
      y += 8;
    }
    doc.fillColor('#111827').fontSize(12).font('Helvetica-Bold').text('TOTAL TTC :', tLabelX, y, { width: tLabelW, lineBreak: false });
    doc.fillColor('#1d4ed8').fontSize(13).font('Helvetica-Bold').text(fmtPrice(invoice.totalAmount), tValX, y, { width: tValW, align: 'right', lineBreak: false });
    y += 24;

    // Etat du reglement : visible seulement si la facture a deja encaisse
    const amountPaid = (invoice as any).amountPaid ?? 0;
    if (amountPaid > 0 && invoice.status !== 'paid') {
      doc.fillColor('#16a34a').fontSize(10).font('Helvetica').text('Deja regle :', tLabelX, y, { width: tLabelW, lineBreak: false });
      doc.fillColor('#16a34a').fontSize(10).text(fmtPrice(amountPaid), tValX, y, { width: tValW, align: 'right', lineBreak: false });
      y += 16;
      doc.fillColor('#d97706').fontSize(11).font('Helvetica-Bold').text('Reste a payer :', tLabelX, y, { width: tLabelW, lineBreak: false });
      doc.fillColor('#d97706').fontSize(11).font('Helvetica-Bold').text(fmtPrice(invoice.totalAmount - amountPaid), tValX, y, { width: tValW, align: 'right', lineBreak: false });
      y += 18;
    }
    y += 8;

    // Assurance + paiement + notes
    if (invoice.paymentMethod || (invoice as any).insuranceProvider || invoice.notes) {
      doc.moveTo(L, y).lineTo(R, y).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
      y += 12;
      const insProvider = (invoice as any).insuranceProvider as string | undefined;
      const insCoverage = (invoice as any).insuranceCoverage as number | undefined;
      if (insProvider && insCoverage) {
        const insAmt = Math.round((invoice.subtotal * insCoverage) / 100);
        doc.rect(L, y - 2, W, 34).fillColor('#eff6ff').fill();
        doc.fillColor('#1d4ed8').fontSize(9).font('Helvetica-Bold')
          .text(`PRISE EN CHARGE ${insProvider.toUpperCase()} - ${insCoverage}%`, L + 4, y + 2, { lineBreak: false });
        doc.fillColor('#1e40af').fontSize(9).font('Helvetica')
          .text(`Part assureur : ${fmtPrice(insAmt)}`, L + 4, y + 15, { lineBreak: false });
        doc.fillColor('#1e40af').fontSize(9)
          .text(`Part patient : ${fmtPrice(invoice.totalAmount)}`, L + 200, y + 15, { lineBreak: false });
        y += 44;
      }
      if (invoice.paymentMethod) {
        doc.fillColor('#6b7280').fontSize(9).font('Helvetica').text('Mode de paiement : ', L, y, { continued: true });
        doc.fillColor('#1f2937').font('Helvetica-Bold').text(PAY_LABEL[invoice.paymentMethod] ?? invoice.paymentMethod);
        y += 18;
      }
      if (invoice.notes) {
        doc.fillColor('#6b7280').fontSize(9).font('Helvetica').text('Notes : ', L, y, { continued: true });
        doc.fillColor('#374151').font('Helvetica').text(invoice.notes);
        y += 18;
      }
    }

    // Footer
    doc.moveTo(L, 762).lineTo(R, 762).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
    doc.fillColor('#9ca3af').fontSize(8).font('Helvetica')
      .text(`${clinicName}  .  ${invoice.invoiceNumber}  .  Document genere le ${fmtDate(new Date())}`, L, 770, { width: W, align: 'center', lineBreak: false });

    doc.end();
  });
}

// GET /billing/invoices/:id/pdf
export const downloadInvoicePDF = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const invoice = await Invoice.findById(req.params.id).populate(INVOICE_POPULATE as any);
    if (!invoice) throw new AppError('Facture introuvable.', 404);

    const role = req.user!.role;

    if (role === 'doctor') {
      if (!invoice.consultation) throw new AppError('Accès refusé : aucune consultation liée à cette facture.', 403);
      const [record, doctorDoc] = await Promise.all([
        MedicalRecord.findById(invoice.consultation as any).select('doctor'),
        Doctor.findOne({ user: req.user!.id }).select('_id'),
      ]);
      if (!doctorDoc || !record || (record.doctor as any).toString() !== (doctorDoc._id as any).toString()) {
        throw new AppError('Accès refusé : cette facture ne concerne pas vos patients.', 403);
      }
    }

    if (role === 'patient') {
      const pat = await Patient.findOne({ user: req.user!.id }).select('_id');
      if (!pat || (invoice.patient as any)._id.toString() !== (pat._id as any).toString()) {
        throw new AppError('Accès refusé.', 403);
      }
    }

    const settings   = await Settings.findOne();
    const pdfBuffer  = await buildInvoicePdfBuffer(invoice, settings);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.invoiceNumber}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) { next(err); }
};
