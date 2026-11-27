import { Request, Response, NextFunction } from 'express';
import PDFDocument from 'pdfkit';
import { Payment }  from '../models/payment.model';
import { Invoice }  from '../models/invoice.model';
import { Patient }  from '../models/patient.model';
import { Settings } from '../models/settings.model';
import { AppError } from '../middlewares/error.middleware';
import {
  registerPayment, refundPayment, paidAmountFor,
  openSessionOf, PAYMENT_POPULATE,
} from '../services/payment.service';

// ── Helpers ───────────────────────────────────────────────────────────────────

const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const endOfDay   = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

/** Facture renvoyée aux écrans de Facturation : même forme que /billing. */
const INVOICE_POPULATE = [
  { path: 'patient',   select: 'patientId user', populate: { path: 'user', select: 'firstName lastName email phone' } },
  { path: 'createdBy', select: 'firstName lastName role' },
];

/** Part réellement acquise d'un reçu (montant moins remboursements). */
const NET_AMOUNT = { $subtract: ['$amount', { $ifNull: ['$refundedAmount', 0] }] };

/** Le patient connecté ne voit que ses propres reçus. */
async function patientScope(req: Request): Promise<string | null> {
  if (req.user!.role !== 'patient') return null;
  const pat = await Patient.findOne({ user: req.user!.id }).select('_id');
  if (!pat) throw new AppError('Dossier patient introuvable.', 404);
  return String(pat._id);
}

// ── Liste ─────────────────────────────────────────────────────────────────────

// GET /payments
export const getPayments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { patient, invoice, method, status, session, dateFrom, dateTo, search,
            page = '1', limit = '50' } = req.query;

    const filter: Record<string, unknown> = {};
    const scoped = await patientScope(req);
    if (scoped)  filter.patient = scoped;
    else if (patient) filter.patient = patient;
    if (invoice) filter.invoice = invoice;
    if (method)  filter.method  = method;
    if (status)  filter.status  = status;
    if (session) filter.session = session;
    if (dateFrom || dateTo) {
      const range: Record<string, Date> = {};
      if (dateFrom) range.$gte = new Date(dateFrom as string);
      if (dateTo)   range.$lte = endOfDay(new Date(dateTo as string));
      filter.paidAt = range;
    }
    if (search) {
      const rx = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ receiptNumber: rx }, { reference: rx }, { payerName: rx }];
    }

    const pageNum  = Math.max(1, Number(page));
    const limitNum = Math.min(200, Math.max(1, Number(limit)));

    const [payments, total] = await Promise.all([
      Payment.find(filter).populate(PAYMENT_POPULATE as any)
        .sort({ paidAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum),
      Payment.countDocuments(filter),
    ]);

    res.json({ payments, total, page: pageNum, totalPages: Math.ceil(total / limitNum) || 1 });
  } catch (err) { next(err); }
};

// GET /payments/stats
export const getPaymentStats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const today      = { $gte: startOfDay(), $lte: endOfDay() };
    const now        = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [byMethodToday, todayAgg, monthAgg, refundAgg, outstandingAgg, session] = await Promise.all([
      Payment.aggregate([
        { $match: { status: 'completed', paidAt: today } },
        { $group: { _id: '$method', total: { $sum: NET_AMOUNT }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
      ]),
      Payment.aggregate([
        { $match: { status: 'completed', paidAt: today } },
        { $group: { _id: null, total: { $sum: NET_AMOUNT }, count: { $sum: 1 } } },
      ]),
      Payment.aggregate([
        { $match: { status: 'completed', paidAt: { $gte: monthStart } } },
        { $group: { _id: null, total: { $sum: NET_AMOUNT } } },
      ]),
      Payment.aggregate([
        { $match: { refundedAt: today } },
        { $group: { _id: null, total: { $sum: { $ifNull: ['$refundedAmount', 0] } }, count: { $sum: 1 } } },
      ]),
      Invoice.aggregate([
        { $match: { status: { $in: ['sent', 'partial'] } } },
        { $group: { _id: null, total: { $sum: { $subtract: ['$totalAmount', { $ifNull: ['$amountPaid', 0] }] } }, count: { $sum: 1 } } },
      ]),
      openSessionOf(req.user!.id),
    ]);

    res.json({
      collectedToday: todayAgg[0]?.total ?? 0,
      countToday:     todayAgg[0]?.count ?? 0,
      collectedMonth: monthAgg[0]?.total ?? 0,
      refundedToday:  refundAgg[0]?.total ?? 0,
      refundCount:    refundAgg[0]?.count ?? 0,
      outstanding:      outstandingAgg[0]?.total ?? 0,
      outstandingCount: outstandingAgg[0]?.count ?? 0,
      byMethod: byMethodToday.map(m => ({ method: m._id, total: m.total, count: m.count })),
      sessionOpen: !!session,
    });
  } catch (err) { next(err); }
};

// GET /payments/outstanding — factures avec un solde restant dû
export const getOutstanding = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { patient, search } = req.query;
    const filter: Record<string, unknown> = { status: { $in: ['sent', 'partial'] } };
    if (patient) filter.patient = patient;

    const invoices = await Invoice.find(filter)
      .populate({ path: 'patient', select: 'patientId user', populate: { path: 'user', select: 'firstName lastName phone' } })
      .sort({ createdAt: 1 })
      .limit(500);

    const rx = search
      ? new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
      : null;

    const rows = invoices
      .map(inv => {
        const pat  = inv.patient as any;
        const name = pat?.user ? `${pat.user.firstName} ${pat.user.lastName}` : '';
        return {
          _id:           String(inv._id),
          invoiceNumber: inv.invoiceNumber,
          patient:       pat,
          patientName:   name,
          totalAmount:   inv.totalAmount,
          amountPaid:    inv.amountPaid ?? 0,
          balance:       inv.totalAmount - (inv.amountPaid ?? 0),
          status:        inv.status,
          createdAt:     (inv as any).createdAt,
          // Ancienneté de la créance : base du suivi des relances
          daysOutstanding: Math.floor((Date.now() - new Date((inv as any).createdAt).getTime()) / 86_400_000),
        };
      })
      .filter(r => r.balance > 0)
      .filter(r => !rx || rx.test(r.invoiceNumber) || rx.test(r.patientName));

    // Balance âgée : la lecture attendue par une direction financière
    const buckets = { d0_30: 0, d31_60: 0, d61_90: 0, d90plus: 0 };
    for (const r of rows) {
      if      (r.daysOutstanding <= 30) buckets.d0_30   += r.balance;
      else if (r.daysOutstanding <= 60) buckets.d31_60  += r.balance;
      else if (r.daysOutstanding <= 90) buckets.d61_90  += r.balance;
      else                              buckets.d90plus += r.balance;
    }

    res.json({
      invoices: rows,
      total:    rows.reduce((s, r) => s + r.balance, 0),
      count:    rows.length,
      buckets,
    });
  } catch (err) { next(err); }
};

// GET /payments/:id
export const getPaymentById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const payment = await Payment.findById(req.params.id).populate(PAYMENT_POPULATE as any);
    if (!payment) throw new AppError('Reçu introuvable.', 404);

    const scoped = await patientScope(req);
    if (scoped && String((payment.patient as any)?._id ?? payment.patient) !== scoped) {
      throw new AppError('Accès refusé.', 403);
    }
    res.json({ payment });
  } catch (err) { next(err); }
};

// POST /payments
export const createPayment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { invoiceId, patientId, amount, method, reference, payerName, notes, paidAt } = req.body;
    const payment = await registerPayment(
      { invoiceId, patientId, amount, method, reference, payerName, notes, paidAt },
      req.user!.id,
    );
    const invoice = payment.invoice
      ? await Invoice.findById((payment.invoice as any)._id ?? payment.invoice).populate(INVOICE_POPULATE as any)
      : null;
    res.status(201).json({ payment, invoice });
  } catch (err) { next(err); }
};

// POST /payments/:id/refund
export const refund = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { amount, reason } = req.body;
    const payment = await refundPayment(req.params.id, amount, reason, req.user!.id);
    const invoice = payment.invoice
      ? await Invoice.findById((payment.invoice as any)._id ?? payment.invoice).populate(INVOICE_POPULATE as any)
      : null;
    res.json({ payment, invoice });
  } catch (err) { next(err); }
};

// GET /payments/invoice/:invoiceId — règlements d'une facture
export const getInvoicePayments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const invoice = await Invoice.findById(req.params.invoiceId).select('patient totalAmount amountPaid status invoiceNumber');
    if (!invoice) throw new AppError('Facture introuvable.', 404);

    const scoped = await patientScope(req);
    if (scoped && String(invoice.patient) !== scoped) throw new AppError('Accès refusé.', 403);

    const payments = await Payment.find({ invoice: invoice._id })
      .populate(PAYMENT_POPULATE as any).sort({ paidAt: -1 });

    const paid = await paidAmountFor(String(invoice._id));
    res.json({ payments, paid, balance: invoice.totalAmount - paid, invoice });
  } catch (err) { next(err); }
};

// ── Reçu PDF ──────────────────────────────────────────────────────────────────

const STRUCT_LABEL: Record<string, string> = {
  cabinet: 'Cabinet médical', clinique: 'Clinique', hopital: 'Hôpital',
  'centre-sante': 'Centre de santé', dispensaire: 'Dispensaire',
  polyclinique: 'Polyclinique', laboratoire: 'Laboratoire', pharmacie: 'Pharmacie',
};

const METHOD_LABEL: Record<string, string> = {
  cash: 'Espèces', wave: 'Wave', orange_money: 'Orange Money', free_money: 'Free Money',
  card: 'Carte bancaire', bank_transfer: 'Virement bancaire', check: 'Chèque',
  insurance: 'Assurance', other: 'Autre',
};

function buildReceiptPdf(payment: any, invoice: any, settings: any): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const currency = settings?.currency ?? 'XOF';
    const symbol   = currency === 'XOF' || currency === 'XAF' ? 'FCFA' : currency;
    const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n ?? 0) + ' ' + symbol;
    const fmtDate  = (d: Date | string) => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const fmtTime  = (d: Date | string) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

    // A5 : format courant des reçus de caisse, imprimable sur une demi-page
    const doc    = new PDFDocument({ size: 'A5', margin: 36, autoFirstPage: true });
    const chunks: Buffer[] = [];
    doc.on('data',  c => chunks.push(c));
    doc.on('end',   () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const L = 36, R = 383, W = R - L;
    const pat     = payment.patient as any;
    const patName = pat?.user ? `${pat.user.firstName} ${pat.user.lastName}` : '—';
    const agent   = payment.receivedBy as any;

    // En-tête
    let nameX = L;
    if (settings?.logo) {
      try {
        const b64 = String(settings.logo).includes(',') ? String(settings.logo).split(',')[1] : settings.logo;
        doc.image(Buffer.from(b64, 'base64'), L, 34, { height: 36 });
        nameX = L + 44;
      } catch { /* logo invalide : ignoré */ }
    }
    doc.fillColor('#1e3a5f').fontSize(13).font('Helvetica-Bold')
      .text((settings?.structureName ?? 'MediCare 360').toUpperCase(), nameX, 36, { width: 200, lineBreak: false });
    const meta = [
      settings?.structureType ? (STRUCT_LABEL[settings.structureType] ?? settings.structureType) : '',
      settings?.address?.city ?? '',
    ].filter(Boolean).join('  ·  ');
    if (meta) doc.fillColor('#6b7280').fontSize(7.5).font('Helvetica').text(meta, nameX, 52, { width: 200, lineBreak: false });
    if (settings?.phones?.length) doc.fillColor('#9ca3af').fontSize(7.5).text(settings.phones.join(' / '), nameX, 63, { width: 200, lineBreak: false });

    doc.fillColor('#0d9488').fontSize(15).font('Helvetica-Bold').text('REÇU', L, 36, { width: W, align: 'right', lineBreak: false });
    doc.fillColor('#374151').fontSize(10).font('Helvetica-Bold').text(payment.receiptNumber, L, 54, { width: W, align: 'right', lineBreak: false });
    doc.fillColor('#9ca3af').fontSize(8).font('Helvetica')
      .text(`${fmtDate(payment.paidAt)} à ${fmtTime(payment.paidAt)}`, L, 67, { width: W, align: 'right', lineBreak: false });

    doc.moveTo(L, 84).lineTo(R, 84).strokeColor('#e5e7eb').lineWidth(1).stroke();

    // Reçu de
    doc.fillColor('#9ca3af').fontSize(7).font('Helvetica-Bold').text('REÇU DE', L, 96, { lineBreak: false });
    doc.fillColor('#111827').fontSize(12).font('Helvetica-Bold').text(payment.payerName || patName, L, 107, { width: 200, lineBreak: false });
    let y = 124;
    if (payment.payerName && payment.payerName !== patName) {
      doc.fillColor('#6b7280').fontSize(8).font('Helvetica').text(`Pour le patient : ${patName}`, L, y, { lineBreak: false }); y += 11;
    }
    if (pat?.patientId) { doc.fillColor('#6b7280').fontSize(8).font('Helvetica').text(`N° patient : ${pat.patientId}`, L, y, { lineBreak: false }); y += 11; }

    // Montant
    doc.roundedRect(L, 146, W, 46, 6).fillColor('#f0fdfa').fill();
    doc.fillColor('#0f766e').fontSize(7).font('Helvetica-Bold').text('MONTANT REÇU', L + 12, 156, { lineBreak: false });
    doc.fillColor('#0d9488').fontSize(20).font('Helvetica-Bold').text(fmtPrice(payment.amount), L + 12, 167, { width: W - 24, lineBreak: false });
    doc.fillColor('#0f766e').fontSize(9).font('Helvetica-Bold')
      .text(METHOD_LABEL[payment.method] ?? payment.method, L + 12, 170, { width: W - 24, align: 'right', lineBreak: false });

    y = 206;
    const row = (label: string, value: string, color = '#1f2937') => {
      doc.fillColor('#6b7280').fontSize(8.5).font('Helvetica').text(label, L, y, { width: 150, lineBreak: false });
      doc.fillColor(color).fontSize(8.5).font('Helvetica-Bold').text(value, L + 150, y, { width: W - 150, align: 'right', lineBreak: false });
      y += 15;
    };

    if (invoice) {
      row('Facture', invoice.invoiceNumber);
      row('Total facture', fmtPrice(invoice.totalAmount));
      row('Total réglé', fmtPrice(invoice.amountPaid ?? 0), '#16a34a');
      const balance = invoice.totalAmount - (invoice.amountPaid ?? 0);
      row('Reste à payer', fmtPrice(balance), balance > 0 ? '#d97706' : '#16a34a');
    } else {
      row('Objet', 'Avance / acompte patient');
    }
    if (payment.reference) row('Référence', String(payment.reference));
    if (payment.status === 'refunded') row('Remboursé le', fmtDate(payment.refundedAt), '#dc2626');
    else if (payment.refundedAmount) row('Dont remboursé', fmtPrice(payment.refundedAmount), '#dc2626');

    y += 6;
    doc.moveTo(L, y).lineTo(R, y).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
    y += 10;

    if (payment.notes) {
      doc.fillColor('#6b7280').fontSize(8).font('Helvetica').text(payment.notes, L, y, { width: W });
      y = doc.y + 8;
    }

    doc.fillColor('#9ca3af').fontSize(8).font('Helvetica')
      .text(`Encaissé par : ${agent ? `${agent.firstName} ${agent.lastName}` : '—'}`, L, y, { lineBreak: false });
    doc.fillColor('#9ca3af').fontSize(8).text('Signature / cachet', L, y, { width: W, align: 'right', lineBreak: false });

    if (payment.status === 'refunded') {
      doc.save().rotate(-18, { origin: [200, 260] })
        .fillColor('#fecaca').fontSize(44).font('Helvetica-Bold')
        .text('REMBOURSÉ', 60, 240, { lineBreak: false }).restore();
    }

    doc.fillColor('#9ca3af').fontSize(7).font('Helvetica')
      .text('Ce reçu atteste du règlement mentionné ci-dessus. Conservez-le.', L, 540, { width: W, align: 'center', lineBreak: false });

    doc.end();
  });
}

// GET /payments/:id/receipt
export const downloadReceipt = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const payment = await Payment.findById(req.params.id).populate(PAYMENT_POPULATE as any);
    if (!payment) throw new AppError('Reçu introuvable.', 404);

    const scoped = await patientScope(req);
    if (scoped && String((payment.patient as any)?._id ?? payment.patient) !== scoped) {
      throw new AppError('Accès refusé.', 403);
    }

    const [invoice, settings] = await Promise.all([
      payment.invoice ? Invoice.findById((payment.invoice as any)._id ?? payment.invoice) : null,
      Settings.findOne(),
    ]);

    const pdf = await buildReceiptPdf(payment, invoice, settings);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${payment.receiptNumber}.pdf"`);
    res.send(pdf);
  } catch (err) { next(err); }
};
