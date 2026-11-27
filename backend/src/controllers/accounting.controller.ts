import { Request, Response, NextFunction } from 'express';
import { nextSequence, maxExistingSeq } from '../models/counter.model';
import { AccountingTransaction } from '../models/accountingTransaction.model';
import { AppError }              from '../middlewares/error.middleware';

const POP = [
  { path: 'createdBy',   select: 'firstName lastName' },
  { path: 'validatedBy', select: 'firstName lastName' },
  { path: 'patient',     select: 'patientId user',  populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'doctor',      select: 'specialty user',       populate: { path: 'user', select: 'firstName lastName' } },
  { path: 'department',  select: 'name code' },
];

async function nextNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `TRX-${year}-`;
  return nextSequence('accounting:' + year, prefix, 4, () => maxExistingSeq(AccountingTransaction, 'transactionNumber', prefix));
}

// GET /accounting/stats
export const getStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const now        = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd   = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    const [incomeAgg, expenseAgg, pendingCount] = await Promise.all([
      AccountingTransaction.aggregate([
        { $match: { type: 'income', status: 'validated', date: { $gte: monthStart, $lte: monthEnd } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      AccountingTransaction.aggregate([
        { $match: { type: 'expense', status: 'validated', date: { $gte: monthStart, $lte: monthEnd } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      AccountingTransaction.countDocuments({ status: 'pending' }),
    ]);

    const incomeMonth  = incomeAgg[0]?.total  ?? 0;
    const expenseMonth = expenseAgg[0]?.total ?? 0;
    res.json({ incomeMonth, expenseMonth, balance: incomeMonth - expenseMonth, pendingCount });
  } catch (err) { next(err); }
};

// GET /accounting/summary — 6 derniers mois pour graphe
export const getSummary = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const now    = new Date();
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      return { year: d.getFullYear(), month: d.getMonth(), label: d.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' }) };
    });

    const results = await Promise.all(months.map(async m => {
      const start = new Date(m.year, m.month, 1);
      const end   = new Date(m.year, m.month + 1, 0, 23, 59, 59);
      const [inc, exp] = await Promise.all([
        AccountingTransaction.aggregate([{ $match: { type: 'income',  status: 'validated', date: { $gte: start, $lte: end } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
        AccountingTransaction.aggregate([{ $match: { type: 'expense', status: 'validated', date: { $gte: start, $lte: end } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      ]);
      return { label: m.label, income: inc[0]?.total ?? 0, expense: exp[0]?.total ?? 0 };
    }));

    res.json({ months: results });
  } catch (err) { next(err); }
};

// GET /accounting/transactions
export const getTransactions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { type, status, category, dateFrom, dateTo, patient, doctor, department, paymentMethod,
            page = '1', limit = '50' } = req.query;
    const filter: Record<string, unknown> = {};
    if (type)          filter.type          = type;
    if (status)        filter.status        = status;
    if (category)      filter.category      = category;
    if (paymentMethod) filter.paymentMethod = paymentMethod;
    if (patient)       filter.patient       = patient;
    if (doctor)        filter.doctor        = doctor;
    if (department)    filter.department    = department;
    if (dateFrom || dateTo) {
      const dateFilter: Record<string, Date> = {};
      if (dateFrom) dateFilter.$gte = new Date(dateFrom as string);
      if (dateTo)   dateFilter.$lte = new Date(dateTo as string);
      filter.date = dateFilter;
    }
    const pageNum  = Math.max(1, Number(page));
    const limitNum = Math.min(200, Math.max(1, Number(limit)));
    const skip     = (pageNum - 1) * limitNum;
    const [transactions, total] = await Promise.all([
      AccountingTransaction.find(filter).populate(POP as never).sort({ date: -1 }).skip(skip).limit(limitNum),
      AccountingTransaction.countDocuments(filter),
    ]);
    res.json({ transactions, total, page: pageNum, totalPages: Math.ceil(total / limitNum) });
  } catch (err) { next(err); }
};

// POST /accounting/transactions
export const createTransaction = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const transactionNumber = await nextNumber();
    const created   = await AccountingTransaction.create({ ...req.body, transactionNumber, createdBy: req.user!.id });
    const populated = await AccountingTransaction.findById(created._id).populate(POP as never);
    res.status(201).json({ transaction: populated });
  } catch (err) { next(err); }
};

// PATCH /accounting/transactions/:id
export const updateTransaction = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    // Une écriture générée par un autre module reflète une pièce (facture, bon de
    // commande) : la modifier à la main désynchroniserait les deux. Seules les
    // notes restent libres.
    const current = await AccountingTransaction.findById(req.params.id).select('sourceModule reference');
    if (current?.sourceModule) {
      const onlyNotes = Object.keys(req.body).every(k => k === 'notes');
      if (!onlyNotes) {
        throw new AppError(
          `Écriture générée automatiquement depuis la pièce ${current.reference}. Modifiez la pièce d'origine ; seules les notes sont modifiables ici.`,
          400,
        );
      }
    }

    const allowed = ['status','category','description','amount','date','paymentMethod','reference','notes','type','patient','doctor','department'];
    const update: Record<string, unknown> = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) update[k] = req.body[k]; });
    if (req.body.status === 'validated') {
      update.validatedBy = req.user!.id;
      update.validatedAt = new Date();
    }
    const tx = await AccountingTransaction.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true }).populate(POP as never);
    if (!tx) throw new AppError('Transaction introuvable.', 404);
    res.json({ transaction: tx });
  } catch (err) { next(err); }
};

// DELETE /accounting/transactions/:id (pending only)
export const deleteTransaction = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const tx = await AccountingTransaction.findOne({ _id: req.params.id, status: 'pending' });
    if (!tx) throw new AppError('Transaction introuvable ou déjà validée.', 404);
    await tx.deleteOne();
    res.json({ message: 'Transaction supprimée.' });
  } catch (err) { next(err); }
};
