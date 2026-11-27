import { Request, Response, NextFunction } from 'express';
import PDFDocument from 'pdfkit';
import { CashSession } from '../models/cash-session.model';
import { Payment }     from '../models/payment.model';
import { Settings }    from '../models/settings.model';
import { AppError }    from '../middlewares/error.middleware';
import {
  nextSessionNumber, openSessionOf, expectedCashFor,
  cashCollectedIn, cashRefundedIn, movementsBalance, PAYMENT_POPULATE,
} from '../services/payment.service';
import { recordCashOut } from '../services/accounting.service';

const SESSION_POPULATE = [
  { path: 'cashier',  select: 'firstName lastName role' },
  { path: 'closedBy', select: 'firstName lastName' },
  { path: 'movements.by', select: 'firstName lastName' },
];

/** Vue enrichie d'une session : les totaux ne sont jamais stockés tant qu'elle est ouverte. */
async function withTotals(session: any) {
  const [collected, refunded] = await Promise.all([
    cashCollectedIn(String(session._id)),
    cashRefundedIn(String(session._id)),
  ]);
  const movements = movementsBalance(session);
  const expected  = session.status === 'closed'
    ? (session.expectedCash ?? 0)
    : session.openingFloat + collected + movements;

  return {
    ...(session.toObject ? session.toObject() : session),
    cashCollected:   collected,
    cashRefunded:    refunded,
    movementsBalance: movements,
    expectedCash:    expected,
  };
}

/** Seul le caissier de la session — ou un admin — peut y toucher. */
function assertOwner(session: any, req: Request): void {
  const cashierId = String((session.cashier as any)?._id ?? session.cashier);
  if (req.user!.role !== 'admin' && cashierId !== req.user!.id) {
    throw new AppError('Cette caisse appartient à un autre utilisateur.', 403);
  }
}

// GET /payments/cash-sessions/current
export const getCurrentSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const session = await openSessionOf(req.user!.id);
    if (!session) { res.json({ session: null }); return; }
    const populated = await CashSession.findById(session._id).populate(SESSION_POPULATE as any);
    res.json({ session: await withTotals(populated) });
  } catch (err) { next(err); }
};

// GET /payments/cash-sessions
export const getSessions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { cashier, status, dateFrom, dateTo, page = '1', limit = '30' } = req.query;
    const filter: Record<string, unknown> = {};
    if (cashier) filter.cashier = cashier;
    if (status)  filter.status  = status;
    if (dateFrom || dateTo) {
      const range: Record<string, Date> = {};
      if (dateFrom) range.$gte = new Date(dateFrom as string);
      if (dateTo) {
        const end = new Date(dateTo as string);
        range.$lte = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59, 999);
      }
      filter.openedAt = range;
    }
    // Un caissier ne consulte que ses propres journées
    if (req.user!.role !== 'admin') filter.cashier = req.user!.id;

    const pageNum  = Math.max(1, Number(page));
    const limitNum = Math.min(100, Math.max(1, Number(limit)));

    const [rows, total] = await Promise.all([
      CashSession.find(filter).populate(SESSION_POPULATE as any)
        .sort({ openedAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum),
      CashSession.countDocuments(filter),
    ]);

    const sessions = await Promise.all(rows.map(withTotals));
    res.json({ sessions, total, page: pageNum, totalPages: Math.ceil(total / limitNum) || 1 });
  } catch (err) { next(err); }
};

// GET /payments/cash-sessions/:id
export const getSessionById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const session = await CashSession.findById(req.params.id).populate(SESSION_POPULATE as any);
    if (!session) throw new AppError('Session de caisse introuvable.', 404);
    assertOwner(session, req);

    const payments = await Payment.find({ session: session._id })
      .populate(PAYMENT_POPULATE as any).sort({ paidAt: -1 });

    res.json({ session: await withTotals(session), payments });
  } catch (err) { next(err); }
};

// POST /payments/cash-sessions/open
export const openSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const existing = await openSessionOf(req.user!.id);
    if (existing) throw new AppError('Vous avez déjà une caisse ouverte.', 400);

    const openingFloat = Math.round(Number(req.body.openingFloat ?? 0));
    if (!Number.isFinite(openingFloat) || openingFloat < 0) {
      throw new AppError('Le fond de caisse est invalide.', 400);
    }

    const session = await CashSession.create({
      sessionNumber: await nextSessionNumber(),
      cashier:  req.user!.id,
      status:   'open',
      openedAt: new Date(),
      openingFloat,
    });

    const populated = await CashSession.findById(session._id).populate(SESSION_POPULATE as any);
    res.status(201).json({ session: await withTotals(populated) });
  } catch (err) { next(err); }
};

// POST /payments/cash-sessions/:id/movements
export const addMovement = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { type, amount, reason } = req.body;
    if (type !== 'in' && type !== 'out') throw new AppError('Type de mouvement invalide.', 400);
    const value = Math.round(Number(amount));
    if (!Number.isFinite(value) || value <= 0) throw new AppError('Le montant doit être supérieur à zéro.', 400);
    if (!reason?.trim()) throw new AppError('Le motif est requis.', 400);

    const session = await CashSession.findById(req.params.id);
    if (!session) throw new AppError('Session de caisse introuvable.', 404);
    assertOwner(session, req);
    if (session.status !== 'open') throw new AppError('Cette caisse est clôturée.', 400);

    if (type === 'out') {
      const available = await expectedCashFor(session);
      if (value > available) throw new AppError(`Le tiroir ne contient que ${available}.`, 400);
      // Une sortie d'espèces est une dépense réelle : elle est comptabilisée
      await recordCashOut(session, value, reason.trim(), req.user!.id);
    }

    session.movements.push({ type, amount: value, reason: reason.trim(), at: new Date(), by: req.user!.id as any });
    await session.save();

    const populated = await CashSession.findById(session._id).populate(SESSION_POPULATE as any);
    res.json({ session: await withTotals(populated) });
  } catch (err) { next(err); }
};

// POST /payments/cash-sessions/:id/close
export const closeSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const session = await CashSession.findById(req.params.id);
    if (!session) throw new AppError('Session de caisse introuvable.', 404);
    assertOwner(session, req);
    if (session.status !== 'open') throw new AppError('Cette caisse est déjà clôturée.', 400);

    const counted = Math.round(Number(req.body.countedCash));
    if (!Number.isFinite(counted) || counted < 0) throw new AppError('Le montant compté est invalide.', 400);

    const expected = await expectedCashFor(session);
    session.status       = 'closed';
    session.closedAt     = new Date();
    session.expectedCash = expected;
    session.countedCash  = counted;
    // Négatif = manquant en caisse, positif = excédent ; l'écart est conservé tel quel
    session.variance     = counted - expected;
    session.closingNotes = req.body.notes?.trim() || undefined;
    session.closedBy     = req.user!.id as any;
    await session.save();

    const populated = await CashSession.findById(session._id).populate(SESSION_POPULATE as any);
    res.json({ session: await withTotals(populated) });
  } catch (err) { next(err); }
};

// ── Rapport de clôture (Z) ────────────────────────────────────────────────────

const METHOD_LABEL: Record<string, string> = {
  cash: 'Espèces', wave: 'Wave', orange_money: 'Orange Money', free_money: 'Free Money',
  card: 'Carte bancaire', bank_transfer: 'Virement', check: 'Chèque',
  insurance: 'Assurance', other: 'Autre',
};

function buildSessionReportPdf(session: any, payments: any[], settings: any): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const currency = settings?.currency ?? 'XOF';
    const symbol   = currency === 'XOF' || currency === 'XAF' ? 'FCFA' : currency;
    const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(Math.round(n ?? 0)) + ' ' + symbol;
    const fmtDT    = (d?: Date | string) => d ? new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

    const doc    = new PDFDocument({ size: 'A4', margin: 50, autoFirstPage: true });
    const chunks: Buffer[] = [];
    doc.on('data',  c => chunks.push(c));
    doc.on('end',   () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const L = 50, R = 545, W = R - L;
    const cashier = session.cashier as any;

    doc.fillColor('#1e3a5f').fontSize(16).font('Helvetica-Bold')
      .text((settings?.structureName ?? 'MediCare 360').toUpperCase(), L, 48, { width: 300, lineBreak: false });
    doc.fillColor('#1d4ed8').fontSize(18).font('Helvetica-Bold')
      .text('RAPPORT DE CAISSE', L, 46, { width: W, align: 'right', lineBreak: false });
    doc.fillColor('#374151').fontSize(11).font('Helvetica-Bold')
      .text(session.sessionNumber, L, 68, { width: W, align: 'right', lineBreak: false });
    doc.moveTo(L, 92).lineTo(R, 92).strokeColor('#e5e7eb').lineWidth(1).stroke();

    let y = 106;
    const pair = (label: string, value: string, x: number, width = 240) => {
      doc.fillColor('#9ca3af').fontSize(7.5).font('Helvetica-Bold').text(label.toUpperCase(), x, y, { width, lineBreak: false });
      doc.fillColor('#1f2937').fontSize(10).font('Helvetica').text(value, x, y + 11, { width, lineBreak: false });
    };
    pair('Caissier', cashier ? `${cashier.firstName} ${cashier.lastName}` : '—', L);
    pair('Statut', session.status === 'closed' ? 'Clôturée' : 'Ouverte', L + 280, 200);
    y += 32;
    pair('Ouverte le', fmtDT(session.openedAt), L);
    pair('Clôturée le', fmtDT(session.closedAt), L + 280, 200);
    y += 38;

    doc.moveTo(L, y).lineTo(R, y).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
    y += 14;

    // Synthèse du tiroir
    doc.fillColor('#111827').fontSize(11).font('Helvetica-Bold').text('Synthèse espèces', L, y, { lineBreak: false });
    y += 20;
    const line = (label: string, value: string, bold = false, color = '#1f2937') => {
      doc.fillColor('#6b7280').fontSize(9.5).font('Helvetica').text(label, L, y, { width: 300, lineBreak: false });
      doc.fillColor(color).fontSize(9.5).font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .text(value, L + 300, y, { width: W - 300, align: 'right', lineBreak: false });
      y += 16;
    };
    line('Fond de caisse', fmtPrice(session.openingFloat));
    line('Encaissements espèces (net)', fmtPrice(session.cashCollected));
    if (session.cashRefunded) line('dont remboursements rendus', `- ${fmtPrice(session.cashRefunded)}`, false, '#dc2626');
    line('Appoints / sorties', fmtPrice(session.movementsBalance));
    y += 4;
    doc.moveTo(L, y).lineTo(R, y).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
    y += 10;
    line('Montant théorique', fmtPrice(session.expectedCash), true);
    if (session.status === 'closed') {
      line('Montant compté', fmtPrice(session.countedCash ?? 0), true);
      const v = session.variance ?? 0;
      line('Écart', `${v > 0 ? '+' : ''}${fmtPrice(v)}`, true, v === 0 ? '#16a34a' : (v < 0 ? '#dc2626' : '#d97706'));
    }
    y += 10;

    // Répartition par moyen de paiement (tous moyens, pas seulement les espèces)
    const byMethod = new Map<string, { total: number; count: number }>();
    for (const p of payments) {
      if (p.status !== 'completed') continue;
      const net = p.amount - (p.refundedAmount ?? 0);
      const cur = byMethod.get(p.method) ?? { total: 0, count: 0 };
      byMethod.set(p.method, { total: cur.total + net, count: cur.count + 1 });
    }
    if (byMethod.size) {
      doc.fillColor('#111827').fontSize(11).font('Helvetica-Bold').text('Encaissements de la session', L, y, { lineBreak: false });
      y += 20;
      for (const [method, agg] of byMethod) {
        line(`${METHOD_LABEL[method] ?? method} (${agg.count})`, fmtPrice(agg.total));
      }
      y += 6;
    }

    // Mouvements d'espèces
    if (session.movements?.length) {
      doc.fillColor('#111827').fontSize(11).font('Helvetica-Bold').text('Mouvements d\'espèces', L, y, { lineBreak: false });
      y += 18;
      for (const m of session.movements) {
        if (y > 740) { doc.addPage(); y = 50; }
        const by = m.by as any;
        doc.fillColor('#6b7280').fontSize(9).font('Helvetica')
          .text(`${m.type === 'in' ? 'Appoint' : 'Sortie'} — ${m.reason}${by ? ` (${by.firstName} ${by.lastName})` : ''}`, L, y, { width: 300, lineBreak: false });
        doc.fillColor(m.type === 'in' ? '#16a34a' : '#dc2626').fontSize(9).font('Helvetica-Bold')
          .text(`${m.type === 'in' ? '+' : '-'} ${fmtPrice(m.amount)}`, L + 300, y, { width: W - 300, align: 'right', lineBreak: false });
        y += 15;
      }
      y += 8;
    }

    // Détail des reçus
    if (payments.length) {
      if (y > 660) { doc.addPage(); y = 50; }
      doc.fillColor('#111827').fontSize(11).font('Helvetica-Bold').text('Reçus émis', L, y, { lineBreak: false });
      y += 18;
      doc.rect(L, y, W, 20).fillColor('#f3f4f6').fill();
      doc.fillColor('#6b7280').fontSize(8).font('Helvetica-Bold');
      doc.text('REÇU', L + 4, y + 7, { width: 80, lineBreak: false });
      doc.text('HEURE', L + 88, y + 7, { width: 44, lineBreak: false });
      doc.text('PATIENT', L + 134, y + 7, { width: 150, lineBreak: false });
      doc.text('MOYEN', L + 288, y + 7, { width: 90, lineBreak: false });
      doc.text('MONTANT', L + 380, y + 7, { width: W - 384, align: 'right', lineBreak: false });
      y += 20;
      for (const p of payments) {
        if (y > 760) { doc.addPage(); y = 50; }
        const pat  = p.patient as any;
        const name = pat?.user ? `${pat.user.firstName} ${pat.user.lastName}` : '—';
        const net  = p.amount - (p.refundedAmount ?? 0);
        doc.fillColor('#1f2937').fontSize(8.5).font('Helvetica').text(p.receiptNumber, L + 4, y + 5, { width: 80, lineBreak: false });
        doc.fillColor('#6b7280').fontSize(8.5).text(new Date(p.paidAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), L + 88, y + 5, { width: 44, lineBreak: false });
        doc.fillColor('#1f2937').fontSize(8.5).text(name.length > 26 ? name.slice(0, 24) + '…' : name, L + 134, y + 5, { width: 150, lineBreak: false });
        doc.fillColor('#6b7280').fontSize(8.5).text(METHOD_LABEL[p.method] ?? p.method, L + 288, y + 5, { width: 90, lineBreak: false });
        doc.fillColor(p.status === 'refunded' ? '#dc2626' : '#111827').fontSize(8.5).font('Helvetica-Bold')
          .text(p.status === 'refunded' ? `(${fmtPrice(p.amount)})` : fmtPrice(net), L + 380, y + 5, { width: W - 384, align: 'right', lineBreak: false });
        y += 17;
        doc.moveTo(L, y).lineTo(R, y).strokeColor('#f3f4f6').lineWidth(0.5).stroke();
      }
    }

    if (session.closingNotes) {
      y += 14;
      if (y > 720) { doc.addPage(); y = 50; }
      doc.fillColor('#9ca3af').fontSize(7.5).font('Helvetica-Bold').text('OBSERVATIONS', L, y, { lineBreak: false });
      doc.fillColor('#374151').fontSize(9).font('Helvetica').text(session.closingNotes, L, y + 12, { width: W });
    }

    doc.end();
  });
}

// GET /payments/cash-sessions/:id/report
export const downloadSessionReport = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const session = await CashSession.findById(req.params.id).populate(SESSION_POPULATE as any);
    if (!session) throw new AppError('Session de caisse introuvable.', 404);
    assertOwner(session, req);

    const [payments, settings] = await Promise.all([
      Payment.find({ session: session._id }).populate(PAYMENT_POPULATE as any).sort({ paidAt: 1 }),
      Settings.findOne(),
    ]);

    const pdf = await buildSessionReportPdf(await withTotals(session), payments, settings);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${session.sessionNumber}.pdf"`);
    res.send(pdf);
  } catch (err) { next(err); }
};
