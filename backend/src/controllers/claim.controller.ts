import { Request, Response, NextFunction } from 'express';
import PDFDocument from 'pdfkit';
import { Claim }    from '../models/claim.model';
import { Insurer }  from '../models/insurer.model';
import { Invoice }  from '../models/invoice.model';
import { Settings } from '../models/settings.model';
import { AppError } from '../middlewares/error.middleware';
import { nextClaimNumber, claimableInvoices, recomputeClaim } from '../services/insurance.service';
import { recordClaimSettlement } from '../services/accounting.service';

const CLAIM_POPULATE = [
  { path: 'insurer',   select: 'name code type paymentTermDays agreementNumber phone email address' },
  { path: 'createdBy', select: 'firstName lastName' },
];

const parseDate = (v: unknown, fallback: Date): Date => {
  if (!v) return fallback;
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? fallback : d;
};
const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

// GET /insurance/claims
export const getClaims = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { insurer, status, dateFrom, dateTo, page = '1', limit = '30' } = req.query;
    const filter: Record<string, unknown> = {};
    if (insurer) filter.insurer = insurer;
    if (status)  filter.status  = status;
    if (dateFrom || dateTo) {
      const range: Record<string, Date> = {};
      if (dateFrom) range.$gte = new Date(dateFrom as string);
      if (dateTo)   range.$lte = endOfDay(new Date(dateTo as string));
      filter.createdAt = range;
    }

    const pageNum  = Math.max(1, Number(page));
    const limitNum = Math.min(100, Math.max(1, Number(limit)));

    const [claims, total] = await Promise.all([
      Claim.find(filter).populate(CLAIM_POPULATE as any)
        .sort({ createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum),
      Claim.countDocuments(filter),
    ]);

    res.json({ claims, total, page: pageNum, totalPages: Math.ceil(total / limitNum) || 1 });
  } catch (err) { next(err); }
};

// GET /insurance/claims/claimable — aperçu avant création d'un bordereau
export const getClaimable = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { insurer } = req.query;
    if (!insurer) throw new AppError('L\'organisme est requis.', 400);

    const now  = new Date();
    const from = parseDate(req.query.from, new Date(now.getFullYear(), now.getMonth(), 1));
    const to   = endOfDay(parseDate(req.query.to, now));

    const invoices = await claimableInvoices(String(insurer), from, to);

    res.json({
      invoices: invoices.map(inv => {
        const pat = inv.patient as any;
        return {
          _id:           String(inv._id),
          invoiceNumber: inv.invoiceNumber,
          patientName:   pat?.user ? `${pat.user.firstName} ${pat.user.lastName}` : '',
          memberId:      pat?.insurance?.memberId ?? '',
          careDate:      (inv as any).createdAt,
          subtotal:      inv.subtotal,
          patientShare:  inv.totalAmount,
          amount:        inv.insurerAmount ?? 0,
          coverage:      inv.insuranceCoverage ?? 0,
        };
      }),
      total: invoices.reduce((s, i) => s + (i.insurerAmount ?? 0), 0),
      from, to,
    });
  } catch (err) { next(err); }
};

// GET /insurance/claims/:id
export const getClaimById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const claim = await Claim.findById(req.params.id).populate(CLAIM_POPULATE as any);
    if (!claim) throw new AppError('Bordereau introuvable.', 404);
    res.json({ claim });
  } catch (err) { next(err); }
};

// POST /insurance/claims
export const createClaim = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { insurerId, from, to, invoiceIds, notes } = req.body;
    const insurer = await Insurer.findById(insurerId);
    if (!insurer) throw new AppError('Organisme introuvable.', 404);

    const now       = new Date();
    const periodFrom = parseDate(from, new Date(now.getFullYear(), now.getMonth(), 1));
    const periodTo   = endOfDay(parseDate(to, now));

    let invoices = await claimableInvoices(String(insurer._id), periodFrom, periodTo);
    // Sélection manuelle : l'utilisateur peut écarter des factures de la période
    if (Array.isArray(invoiceIds) && invoiceIds.length) {
      const keep = new Set(invoiceIds.map(String));
      invoices = invoices.filter(i => keep.has(String(i._id)));
    }
    if (invoices.length === 0) {
      throw new AppError('Aucune part assureur à réclamer sur cette période.', 400);
    }

    const lines = invoices.map(inv => {
      const pat = inv.patient as any;
      return {
        invoice:       inv._id,
        invoiceNumber: inv.invoiceNumber,
        patient:       pat?._id ?? pat,
        patientName:   pat?.user ? `${pat.user.firstName} ${pat.user.lastName}` : '—',
        memberId:      pat?.insurance?.memberId || undefined,
        careDate:      (inv as any).createdAt,
        amount:        inv.insurerAmount ?? 0,
        status:        'pending' as const,
      };
    });

    const claim = await Claim.create({
      claimNumber:  await nextClaimNumber(),
      insurer:      insurer._id,
      periodFrom, periodTo,
      lines,
      totalClaimed: lines.reduce((s, l) => s + l.amount, 0),
      status:       'draft',
      notes:        notes?.trim() || undefined,
      createdBy:    req.user!.id,
    });

    // Les factures portées sur le bordereau ne peuvent plus être réclamées ailleurs
    await Invoice.updateMany(
      { _id: { $in: invoices.map(i => i._id) } },
      { insuranceStatus: 'claimed', claim: claim._id },
    );

    res.status(201).json({ claim: await Claim.findById(claim._id).populate(CLAIM_POPULATE as any) });
  } catch (err) { next(err); }
};

// PATCH /insurance/claims/:id — notes, ou retrait d'une ligne (brouillon)
export const updateClaim = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const claim = await Claim.findById(req.params.id);
    if (!claim) throw new AppError('Bordereau introuvable.', 404);

    const { notes, removeInvoiceId } = req.body;
    if (notes !== undefined) claim.notes = notes?.trim() || undefined;

    if (removeInvoiceId) {
      if (claim.status !== 'draft') throw new AppError('Seul un bordereau en brouillon peut être modifié.', 400);
      const before = claim.lines.length;
      claim.lines = claim.lines.filter(l => String(l.invoice) !== String(removeInvoiceId)) as any;
      if (claim.lines.length === before) throw new AppError('Cette facture n\'est pas sur le bordereau.', 400);
      // La facture retirée redevient réclamable
      await Invoice.updateOne({ _id: removeInvoiceId }, { insuranceStatus: 'pending', $unset: { claim: '' } });
    }

    recomputeClaim(claim);
    await claim.save();
    res.json({ claim: await Claim.findById(claim._id).populate(CLAIM_POPULATE as any) });
  } catch (err) { next(err); }
};

// POST /insurance/claims/:id/submit
export const submitClaim = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const claim = await Claim.findById(req.params.id).populate('insurer', 'paymentTermDays');
    if (!claim) throw new AppError('Bordereau introuvable.', 404);
    if (claim.status !== 'draft') throw new AppError('Ce bordereau a déjà été transmis.', 400);
    if (claim.lines.length === 0) throw new AppError('Un bordereau vide ne peut pas être transmis.', 400);

    const termDays = (claim.insurer as any)?.paymentTermDays ?? 30;
    claim.status      = 'submitted';
    claim.submittedAt = new Date();
    // Échéance conventionnelle : sert au suivi des retards de l'organisme
    claim.dueDate     = new Date(Date.now() + termDays * 86_400_000);
    recomputeClaim(claim);
    await claim.save();

    res.json({ claim: await Claim.findById(claim._id).populate(CLAIM_POPULATE as any) });
  } catch (err) { next(err); }
};

// POST /insurance/claims/:id/settlements — règlement reçu de l'organisme
export const addSettlement = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const claim = await Claim.findById(req.params.id).populate('insurer', 'name code');
    if (!claim) throw new AppError('Bordereau introuvable.', 404);
    if (claim.status === 'draft') throw new AppError('Transmettez le bordereau avant d\'enregistrer un règlement.', 400);

    const amount = Math.round(Number(req.body.amount));
    if (!Number.isFinite(amount) || amount <= 0) throw new AppError('Le montant doit être supérieur à zéro.', 400);

    const remaining = claim.totalClaimed - claim.totalSettled;
    if (amount > remaining) throw new AppError(`Le montant dépasse le reste à recevoir (${remaining}).`, 400);

    const settlement = {
      date:       req.body.date ? new Date(req.body.date) : new Date(),
      amount,
      method:     req.body.method ?? 'bank_transfer',
      reference:  req.body.reference?.trim() || undefined,
      notes:      req.body.notes?.trim() || undefined,
      recordedBy: req.user!.id as any,
    };
    claim.settlements.push(settlement as any);
    recomputeClaim(claim);

    // Bordereau soldé : les parts assureur acceptées sont définitivement réglées
    if (claim.status === 'paid') {
      const accepted = claim.lines.filter(l => l.status !== 'rejected');
      for (const l of accepted) l.status = 'accepted';
      await Invoice.updateMany(
        { _id: { $in: accepted.map(l => l.invoice) } },
        { insuranceStatus: 'settled' },
      );
    }
    await claim.save();

    await recordClaimSettlement(claim, settlement, claim.settlements.length, req.user!.id);

    res.json({ claim: await Claim.findById(claim._id).populate(CLAIM_POPULATE as any) });
  } catch (err) { next(err); }
};

// POST /insurance/claims/:id/reject — rejet d'une ligne par l'organisme
export const rejectLine = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { invoiceId, reason, acceptedAmount } = req.body;
    if (!invoiceId)      throw new AppError('La facture concernée est requise.', 400);
    if (!reason?.trim()) throw new AppError('Le motif du rejet est requis.', 400);

    const claim = await Claim.findById(req.params.id);
    if (!claim) throw new AppError('Bordereau introuvable.', 404);
    if (claim.status === 'draft') throw new AppError('Un bordereau en brouillon n\'a pas encore été examiné.', 400);

    const line = claim.lines.find(l => String(l.invoice) === String(invoiceId));
    if (!line) throw new AppError('Cette facture n\'est pas sur le bordereau.', 400);
    if (line.status === 'rejected') throw new AppError('Cette ligne est déjà rejetée.', 400);

    const partial = acceptedAmount != null && Number(acceptedAmount) > 0;

    if (partial) {
      // Rejet partiel : l'organisme n'accorde qu'une fraction de la part réclamée
      const accepted = Math.min(Math.round(Number(acceptedAmount)), line.amount);
      line.acceptedAmount  = accepted;
      line.status          = 'accepted';
      line.rejectionReason = reason.trim();
      await Invoice.updateOne({ _id: line.invoice }, { insurerAmount: accepted });
    } else {
      line.status          = 'rejected';
      line.rejectionReason = reason.trim();
      // La part refusée redevient une créance sur le patient : la facture est
      // marquée pour que la Caisse puisse la recouvrer.
      await Invoice.updateOne({ _id: line.invoice }, { insuranceStatus: 'rejected' });
    }

    recomputeClaim(claim);
    await claim.save();
    res.json({ claim: await Claim.findById(claim._id).populate(CLAIM_POPULATE as any) });
  } catch (err) { next(err); }
};

// POST /insurance/claims/:id/close — clôture manuelle (solde abandonné)
export const closeClaim = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const claim = await Claim.findById(req.params.id);
    if (!claim) throw new AppError('Bordereau introuvable.', 404);
    if (claim.status === 'draft') throw new AppError('Un brouillon se supprime, il ne se clôture pas.', 400);

    claim.status = 'closed';
    claim.notes  = [claim.notes, req.body.reason?.trim()].filter(Boolean).join(' — ') || undefined;
    await claim.save();
    res.json({ claim: await Claim.findById(claim._id).populate(CLAIM_POPULATE as any) });
  } catch (err) { next(err); }
};

// DELETE /insurance/claims/:id — brouillon uniquement
export const deleteClaim = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const claim = await Claim.findById(req.params.id);
    if (!claim) throw new AppError('Bordereau introuvable.', 404);
    if (claim.status !== 'draft') throw new AppError('Seul un bordereau en brouillon peut être supprimé.', 400);

    // Les factures retournent au stock des parts à réclamer
    await Invoice.updateMany(
      { _id: { $in: claim.lines.map(l => l.invoice) } },
      { insuranceStatus: 'pending', $unset: { claim: '' } },
    );
    await claim.deleteOne();
    res.json({ deleted: true });
  } catch (err) { next(err); }
};

// ── Bordereau PDF ─────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<string, string> = {
  draft: 'BROUILLON', submitted: 'TRANSMIS', partial: 'REGLE PARTIELLEMENT', paid: 'REGLE', closed: 'CLOTURE',
};

function buildClaimPdf(claim: any, settings: any): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const currency = settings?.currency ?? 'XOF';
    const symbol   = currency === 'XOF' || currency === 'XAF' ? 'FCFA' : currency;
    const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(Math.round(n ?? 0)) + ' ' + symbol;
    const fmtDate  = (d?: Date | string) => d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

    const doc    = new PDFDocument({ size: 'A4', margin: 45, autoFirstPage: true });
    const chunks: Buffer[] = [];
    doc.on('data',  c => chunks.push(c));
    doc.on('end',   () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const L = 45, R = 550, W = R - L;
    const insurer = claim.insurer ?? {};

    // En-tête établissement
    let nameX = L;
    if (settings?.logo) {
      try {
        const b64 = String(settings.logo).includes(',') ? String(settings.logo).split(',')[1] : settings.logo;
        doc.image(Buffer.from(b64, 'base64'), L, 42, { height: 42 });
        nameX = L + 52;
      } catch { /* logo invalide : ignoré */ }
    }
    doc.fillColor('#1e3a5f').fontSize(15).font('Helvetica-Bold')
      .text((settings?.structureName ?? 'MediCare 360').toUpperCase(), nameX, 45, { width: 280, lineBreak: false });
    const meta = [settings?.address?.city, settings?.phones?.[0], settings?.registrationNumber ? `Agr. ${settings.registrationNumber}` : '']
      .filter(Boolean).join('  ·  ');
    if (meta) doc.fillColor('#6b7280').fontSize(8).font('Helvetica').text(meta, nameX, 64, { width: 280, lineBreak: false });

    doc.fillColor('#0d9488').fontSize(17).font('Helvetica-Bold')
      .text('BORDEREAU DE REMBOURSEMENT', L, 45, { width: W, align: 'right', lineBreak: false });
    doc.fillColor('#374151').fontSize(11).font('Helvetica-Bold')
      .text(claim.claimNumber, L, 66, { width: W, align: 'right', lineBreak: false });
    doc.fillColor('#9ca3af').fontSize(8.5).font('Helvetica')
      .text(STATUS_LABEL[claim.status] ?? claim.status, L, 80, { width: W, align: 'right', lineBreak: false });

    doc.moveTo(L, 98).lineTo(R, 98).strokeColor('#e5e7eb').lineWidth(1).stroke();

    // Destinataire + période
    doc.fillColor('#9ca3af').fontSize(7).font('Helvetica-Bold').text('ORGANISME PAYEUR', L, 110, { lineBreak: false });
    doc.fillColor('#111827').fontSize(13).font('Helvetica-Bold').text(insurer.name ?? '—', L, 121, { width: 260, lineBreak: false });
    let y = 139;
    const small = (t: string) => { doc.fillColor('#6b7280').fontSize(8.5).font('Helvetica').text(t, L, y, { width: 260, lineBreak: false }); y += 11; };
    if (insurer.agreementNumber) small(`Convention n° ${insurer.agreementNumber}`);
    if (insurer.address) small(insurer.address);
    if (insurer.phone || insurer.email) small([insurer.phone, insurer.email].filter(Boolean).join('  ·  '));

    const cX = 330;
    doc.fillColor('#9ca3af').fontSize(7).font('Helvetica-Bold').text('PERIODE DES SOINS', cX, 110, { lineBreak: false });
    doc.fillColor('#111827').fontSize(10).font('Helvetica')
      .text(`${fmtDate(claim.periodFrom)} au ${fmtDate(claim.periodTo)}`, cX, 122, { lineBreak: false });
    doc.fillColor('#9ca3af').fontSize(7).font('Helvetica-Bold').text('TRANSMIS LE', cX, 140, { lineBreak: false });
    doc.fillColor('#111827').fontSize(10).font('Helvetica').text(fmtDate(claim.submittedAt), cX, 152, { lineBreak: false });
    if (claim.dueDate) {
      doc.fillColor('#9ca3af').fontSize(7).font('Helvetica-Bold').text('ECHEANCE', cX + 110, 140, { lineBreak: false });
      doc.fillColor('#d97706').fontSize(10).font('Helvetica-Bold').text(fmtDate(claim.dueDate), cX + 110, 152, { lineBreak: false });
    }

    // Lignes
    y = 184;
    doc.rect(L, y, W, 21).fillColor('#f3f4f6').fill();
    doc.fillColor('#6b7280').fontSize(7.5).font('Helvetica-Bold');
    doc.text('FACTURE',   L + 4,   y + 7, { width: 72,  lineBreak: false });
    doc.text('DATE',      L + 78,  y + 7, { width: 52,  lineBreak: false });
    doc.text('ASSURE',    L + 132, y + 7, { width: 130, lineBreak: false });
    doc.text('N° ADHERENT', L + 264, y + 7, { width: 80, lineBreak: false });
    doc.text('ETAT',      L + 346,  y + 7, { width: 60, lineBreak: false });
    doc.text('PART ORGANISME', L + 400, y + 7, { width: W - 404, align: 'right', lineBreak: false });
    y += 21;

    const LINE_STATE: Record<string, [string, string]> = {
      pending:  ['En attente', '#6b7280'],
      accepted: ['Accepte',    '#16a34a'],
      rejected: ['Rejete',     '#dc2626'],
    };

    for (const line of claim.lines ?? []) {
      if (y > 700) {
        doc.addPage();
        y = 50;
      }
      const [stateLabel, stateColor] = LINE_STATE[line.status] ?? LINE_STATE.pending;
      const amount = line.acceptedAmount ?? line.amount;
      doc.fillColor('#1f2937').fontSize(8.5).font('Helvetica').text(line.invoiceNumber, L + 4, y + 5, { width: 72, lineBreak: false });
      doc.fillColor('#6b7280').fontSize(8.5).text(fmtDate(line.careDate), L + 78, y + 5, { width: 52, lineBreak: false });
      doc.fillColor('#1f2937').fontSize(8.5).text(
        String(line.patientName).length > 24 ? String(line.patientName).slice(0, 22) + '…' : line.patientName,
        L + 132, y + 5, { width: 130, lineBreak: false });
      doc.fillColor('#6b7280').fontSize(8.5).text(line.memberId ?? '—', L + 264, y + 5, { width: 80, lineBreak: false });
      doc.fillColor(stateColor).fontSize(8).font('Helvetica-Bold').text(stateLabel, L + 346, y + 5, { width: 60, lineBreak: false });
      doc.fillColor(line.status === 'rejected' ? '#dc2626' : '#111827').fontSize(9).font('Helvetica-Bold')
        .text(line.status === 'rejected' ? `(${fmtPrice(line.amount)})` : fmtPrice(amount), L + 400, y + 5, { width: W - 404, align: 'right', lineBreak: false });
      y += 17;
      if (line.rejectionReason) {
        doc.fillColor('#9ca3af').fontSize(7.5).font('Helvetica')
          .text(`Motif : ${line.rejectionReason}`, L + 132, y, { width: 380, lineBreak: false });
        y += 11;
      }
      doc.moveTo(L, y).lineTo(R, y).strokeColor('#f3f4f6').lineWidth(0.5).stroke();
    }

    // Totaux
    y += 14;
    if (y > 690) { doc.addPage(); y = 50; }
    const tLabelX = 330, tValX = R - 130, tLabelW = 150, tValW = 130;
    const totalRow = (label: string, value: string, bold = false, color = '#1f2937', size = 10) => {
      doc.fillColor('#6b7280').fontSize(size).font('Helvetica').text(label, tLabelX, y, { width: tLabelW, lineBreak: false });
      doc.fillColor(color).fontSize(size).font(bold ? 'Helvetica-Bold' : 'Helvetica').text(value, tValX, y, { width: tValW, align: 'right', lineBreak: false });
      y += 16;
    };
    doc.moveTo(tLabelX, y - 4).lineTo(R, y - 4).strokeColor('#d1d5db').lineWidth(0.5).stroke();
    totalRow(`Factures (${claim.lines?.length ?? 0})`, fmtPrice(claim.totalClaimed));
    if (claim.totalRejected > 0) totalRow('Dont rejete', `- ${fmtPrice(claim.totalRejected)}`, false, '#dc2626');
    if (claim.totalSettled > 0)  totalRow('Deja regle', fmtPrice(claim.totalSettled), false, '#16a34a');
    doc.moveTo(tLabelX, y - 2).lineTo(R, y - 2).strokeColor('#d1d5db').lineWidth(0.5).stroke();
    y += 6;
    totalRow('MONTANT A REGLER', fmtPrice(Math.max(0, claim.totalClaimed - claim.totalSettled)), true, '#0d9488', 12);

    // Règlements reçus
    if (claim.settlements?.length) {
      y += 10;
      if (y > 700) { doc.addPage(); y = 50; }
      doc.fillColor('#111827').fontSize(10).font('Helvetica-Bold').text('Reglements recus', L, y, { lineBreak: false });
      y += 16;
      for (const s of claim.settlements) {
        doc.fillColor('#6b7280').fontSize(8.5).font('Helvetica')
          .text(`${fmtDate(s.date)} — ${s.method}${s.reference ? ` (${s.reference})` : ''}`, L, y, { width: 300, lineBreak: false });
        doc.fillColor('#16a34a').fontSize(8.5).font('Helvetica-Bold')
          .text(fmtPrice(s.amount), L + 320, y, { width: W - 320, align: 'right', lineBreak: false });
        y += 14;
      }
    }

    if (claim.notes) {
      y += 10;
      if (y > 720) { doc.addPage(); y = 50; }
      doc.fillColor('#9ca3af').fontSize(7).font('Helvetica-Bold').text('OBSERVATIONS', L, y, { lineBreak: false });
      doc.fillColor('#374151').fontSize(8.5).font('Helvetica').text(claim.notes, L, y + 11, { width: W });
    }

    doc.fillColor('#9ca3af').fontSize(7.5).font('Helvetica')
      .text(`${settings?.structureName ?? 'MediCare 360'}  ·  ${claim.claimNumber}  ·  Document genere le ${fmtDate(new Date())}`,
        L, 800, { width: W, align: 'center', lineBreak: false });

    doc.end();
  });
}

// GET /insurance/claims/:id/pdf
export const downloadClaimPdf = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const claim = await Claim.findById(req.params.id).populate(CLAIM_POPULATE as any);
    if (!claim) throw new AppError('Bordereau introuvable.', 404);

    const settings = await Settings.findOne();
    const pdf      = await buildClaimPdf(claim, settings);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${claim.claimNumber}.pdf"`);
    res.send(pdf);
  } catch (err) { next(err); }
};
