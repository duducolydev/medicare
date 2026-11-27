import { Request, Response, NextFunction } from 'express';
import { Insurer }  from '../models/insurer.model';
import { Claim }    from '../models/claim.model';
import { Invoice }  from '../models/invoice.model';
import { Patient }  from '../models/patient.model';
import { AppError } from '../middlewares/error.middleware';
import { computeCoverage, outstandingByInsurer } from '../services/insurance.service';

// GET /insurance/insurers
export const getInsurers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { search, type, active } = req.query;
    const filter: Record<string, unknown> = {};
    if (type)   filter.type     = type;
    if (active === 'true')  filter.isActive = true;
    if (active === 'false') filter.isActive = false;
    if (search) {
      const rx = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { code: rx }, { agreementNumber: rx }];
    }

    const insurers = await Insurer.find(filter).sort({ isActive: -1, name: 1 });

    // Encours et volume par organisme : la liste seule ne dit pas lequel coûte
    // de la trésorerie
    const [claimAgg, patientAgg] = await Promise.all([
      Claim.aggregate([
        { $match: { status: { $in: ['submitted', 'partial'] } } },
        { $group: { _id: '$insurer', balance: { $sum: { $subtract: ['$totalClaimed', '$totalSettled'] } }, claims: { $sum: 1 } } },
      ]),
      Patient.aggregate([
        { $match: { 'insurance.insurer': { $ne: null } } },
        { $group: { _id: '$insurance.insurer', patients: { $sum: 1 } } },
      ]),
    ]);
    const byClaim   = new Map(claimAgg.map((c: any) => [String(c._id), c]));
    const byPatient = new Map(patientAgg.map((p: any) => [String(p._id), p.patients]));

    res.json({
      insurers: insurers.map(i => ({
        ...i.toObject(),
        outstanding:   byClaim.get(String(i._id))?.balance ?? 0,
        openClaims:    byClaim.get(String(i._id))?.claims  ?? 0,
        patientsCount: byPatient.get(String(i._id)) ?? 0,
      })),
    });
  } catch (err) { next(err); }
};

// GET /insurance/insurers/:id
export const getInsurerById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const insurer = await Insurer.findById(req.params.id);
    if (!insurer) throw new AppError('Organisme introuvable.', 404);

    const [claims, pending, patients] = await Promise.all([
      Claim.find({ insurer: insurer._id }).select('claimNumber status totalClaimed totalSettled submittedAt dueDate periodFrom periodTo').sort({ createdAt: -1 }).limit(20),
      Invoice.aggregate([
        { $match: { insurer: insurer._id, insuranceStatus: 'pending' } },
        { $group: { _id: null, total: { $sum: '$insurerAmount' }, count: { $sum: 1 } } },
      ]),
      Patient.countDocuments({ 'insurance.insurer': insurer._id }),
    ]);

    res.json({
      insurer,
      claims,
      pendingAmount: pending[0]?.total ?? 0,
      pendingCount:  pending[0]?.count ?? 0,
      patientsCount: patients,
    });
  } catch (err) { next(err); }
};

// POST /insurance/insurers
export const createInsurer = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { name, code, type, agreementNumber, defaultCoverage, rules,
            contactName, phone, email, address, paymentTermDays,
            validFrom, validUntil, notes } = req.body;

    if (!name?.trim()) throw new AppError('Le nom de l\'organisme est requis.', 400);
    const finalCode = (code?.trim() || name.trim().slice(0, 8).replace(/\s+/g, '')).toUpperCase();
    if (await Insurer.exists({ code: finalCode })) {
      throw new AppError(`Le code ${finalCode} est déjà utilisé par un autre organisme.`, 400);
    }

    const insurer = await Insurer.create({
      name: name.trim(), code: finalCode, type: type ?? 'assurance',
      agreementNumber: agreementNumber?.trim() || undefined,
      defaultCoverage: defaultCoverage != null ? Number(defaultCoverage) : 80,
      rules: sanitizeRules(rules),
      contactName: contactName?.trim() || undefined,
      phone: phone?.trim() || undefined,
      email: email?.trim() || undefined,
      address: address?.trim() || undefined,
      paymentTermDays: paymentTermDays != null ? Number(paymentTermDays) : 30,
      validFrom:  validFrom  || undefined,
      validUntil: validUntil || undefined,
      notes: notes?.trim() || undefined,
      createdBy: req.user!.id,
    });

    res.status(201).json({ insurer });
  } catch (err) { next(err); }
};

// PATCH /insurance/insurers/:id
export const updateInsurer = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const insurer = await Insurer.findById(req.params.id);
    if (!insurer) throw new AppError('Organisme introuvable.', 404);

    const b = req.body;
    if (b.code !== undefined) {
      const code = String(b.code).trim().toUpperCase();
      if (code && code !== insurer.code && await Insurer.exists({ code })) {
        throw new AppError(`Le code ${code} est déjà utilisé.`, 400);
      }
      if (code) insurer.code = code;
    }
    if (b.name !== undefined)            insurer.name            = String(b.name).trim();
    if (b.type !== undefined)            insurer.type            = b.type;
    if (b.agreementNumber !== undefined) insurer.agreementNumber = b.agreementNumber?.trim() || undefined;
    if (b.defaultCoverage !== undefined) insurer.defaultCoverage = Number(b.defaultCoverage);
    if (b.rules !== undefined)           insurer.rules           = sanitizeRules(b.rules) as any;
    if (b.contactName !== undefined)     insurer.contactName     = b.contactName?.trim() || undefined;
    if (b.phone !== undefined)           insurer.phone           = b.phone?.trim() || undefined;
    if (b.email !== undefined)           insurer.email           = b.email?.trim() || undefined;
    if (b.address !== undefined)         insurer.address         = b.address?.trim() || undefined;
    if (b.paymentTermDays !== undefined) insurer.paymentTermDays = Number(b.paymentTermDays);
    if (b.validFrom !== undefined)       insurer.validFrom       = b.validFrom  || undefined;
    if (b.validUntil !== undefined)      insurer.validUntil      = b.validUntil || undefined;
    if (b.isActive !== undefined)        insurer.isActive        = !!b.isActive;
    if (b.notes !== undefined)           insurer.notes           = b.notes?.trim() || undefined;

    await insurer.save();
    res.json({ insurer });
  } catch (err) { next(err); }
};

// DELETE /insurance/insurers/:id
export const deleteInsurer = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const insurer = await Insurer.findById(req.params.id);
    if (!insurer) throw new AppError('Organisme introuvable.', 404);

    // Un organisme déjà utilisé n'est pas supprimé : les factures et bordereaux
    // qui le référencent doivent rester lisibles. Il est désactivé.
    const [claims, invoices, patients] = await Promise.all([
      Claim.countDocuments({ insurer: insurer._id }),
      Invoice.countDocuments({ insurer: insurer._id }),
      Patient.countDocuments({ 'insurance.insurer': insurer._id }),
    ]);

    if (claims || invoices || patients) {
      insurer.isActive = false;
      await insurer.save();
      res.json({
        insurer,
        deactivated: true,
        message: `${insurer.name} est utilisé (${patients} patient(s), ${invoices} facture(s), ${claims} bordereau(x)) : l'organisme a été désactivé plutôt que supprimé.`,
      });
      return;
    }

    await insurer.deleteOne();
    res.json({ deleted: true });
  } catch (err) { next(err); }
};

// GET /insurance/stats
export const getInsuranceStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

    const [activeCount, pending, monthCovered, claims, rejected, outstanding] = await Promise.all([
      Insurer.countDocuments({ isActive: true }),
      Invoice.aggregate([
        { $match: { insuranceStatus: 'pending', insurerAmount: { $gt: 0 }, status: { $in: ['sent', 'partial', 'paid'] } } },
        { $group: { _id: null, total: { $sum: '$insurerAmount' }, count: { $sum: 1 } } },
      ]),
      Invoice.aggregate([
        { $match: { insurerAmount: { $gt: 0 }, createdAt: { $gte: monthStart } } },
        { $group: { _id: null, total: { $sum: '$insurerAmount' } } },
      ]),
      Claim.aggregate([
        { $match: { status: { $in: ['submitted', 'partial'] } } },
        { $group: { _id: null, claimed: { $sum: '$totalClaimed' }, settled: { $sum: '$totalSettled' }, count: { $sum: 1 } } },
      ]),
      Claim.aggregate([
        { $group: { _id: null, total: { $sum: '$totalRejected' } } },
      ]),
      outstandingByInsurer(),
    ]);

    const claimed = claims[0]?.claimed ?? 0;
    const settled = claims[0]?.settled ?? 0;

    res.json({
      activeInsurers:  activeCount,
      pendingAmount:   pending[0]?.total ?? 0,
      pendingCount:    pending[0]?.count ?? 0,
      coveredThisMonth: monthCovered[0]?.total ?? 0,
      openClaims:      claims[0]?.count ?? 0,
      claimedAmount:   claimed,
      settledAmount:   settled,
      outstandingAmount: Math.max(0, claimed - settled),
      rejectedAmount:  rejected[0]?.total ?? 0,
      overdueAmount:   outstanding.reduce((s, r) => s + r.overdue, 0),
      byInsurer:       outstanding,
    });
  } catch (err) { next(err); }
};

// POST /insurance/simulate — part assureur d'un ensemble de lignes
export const simulateCoverage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { insurerId, lines, patientCoverage } = req.body;
    const insurer = await Insurer.findById(insurerId);
    if (!insurer) throw new AppError('Organisme introuvable.', 404);
    if (!Array.isArray(lines) || lines.length === 0) throw new AppError('Aucune ligne à simuler.', 400);

    res.json(computeCoverage(
      insurer,
      lines.map((l: any) => ({
        description: String(l.description ?? ''),
        type:        l.type ?? 'other',
        totalPrice:  Number(l.totalPrice ?? 0),
      })),
      patientCoverage != null ? Number(patientCoverage) : undefined,
    ));
  } catch (err) { next(err); }
};

/** Normalise les règles reçues : un seul taux par type d'acte, bornes respectées. */
function sanitizeRules(rules: unknown): { lineType: string; coverage: number; ceiling?: number }[] {
  if (!Array.isArray(rules)) return [];
  const seen = new Set<string>();
  const out: { lineType: string; coverage: number; ceiling?: number }[] = [];
  for (const r of rules as any[]) {
    const lineType = String(r?.lineType ?? '');
    if (!lineType || seen.has(lineType)) continue;
    const coverage = Math.max(0, Math.min(100, Number(r?.coverage ?? 0)));
    const ceiling  = r?.ceiling != null && r.ceiling !== '' ? Math.max(0, Number(r.ceiling)) : undefined;
    seen.add(lineType);
    out.push({ lineType, coverage, ceiling });
  }
  return out;
}
