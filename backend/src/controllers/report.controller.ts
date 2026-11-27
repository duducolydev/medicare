import { Request, Response, NextFunction } from 'express';
import PDFDocument from 'pdfkit';
import { Report, ReportType, IReportPayload, CellFormat } from '../models/report.model';
import { Settings } from '../models/settings.model';
import { AppError } from '../middlewares/error.middleware';
import {
  REPORT_TEMPLATES, templateFor, computeReport, generateReport,
  reportTitle, reportToCsv, type ReportFilters,
} from '../services/report.service';

/** Période demandée, bornée aux jours entiers. */
function parseRange(query: Record<string, unknown>): { from: Date; to: Date } {
  const now  = new Date();
  const from = query.from ? new Date(String(query.from)) : new Date(now.getFullYear(), now.getMonth(), 1);
  const to   = query.to   ? new Date(String(query.to))   : now;
  if (isNaN(from.getTime()) || isNaN(to.getTime())) throw new AppError('Période invalide.', 400);
  if (from > to) throw new AppError('La date de début est postérieure à la date de fin.', 400);

  return {
    from: new Date(from.getFullYear(), from.getMonth(), from.getDate()),
    to:   new Date(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59, 59, 999),
  };
}

function parseFilters(body: Record<string, unknown>): ReportFilters {
  const filters: ReportFilters = {};
  if (body.department) filters.department = String(body.department);
  if (body.doctor)     filters.doctor     = String(body.doctor);
  return filters;
}

function assertType(type: unknown): ReportType {
  const template = templateFor(type as ReportType);
  if (!template) throw new AppError('Type de rapport inconnu.', 400);
  return template.type;
}

// GET /reports/templates — catalogue, filtré par les modules actifs
export const getTemplates = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const settings = await Settings.findOne().select('modules').lean();
    const modules  = ((settings as any)?.modules ?? {}) as Record<string, boolean>;

    res.json({
      templates: REPORT_TEMPLATES.filter(t => !t.module || modules[t.module] !== false),
    });
  } catch (err) { next(err); }
};

// POST /reports/preview — calcule sans archiver
export const previewReport = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const type    = assertType(req.body.type);
    const range   = parseRange(req.body);
    const filters = parseFilters(req.body);
    const ctx     = { ...range, filters };

    const [payload, title] = await Promise.all([
      computeReport(type, ctx),
      reportTitle(type, ctx),
    ]);

    res.json({ type, title, periodFrom: ctx.from, periodTo: ctx.to, filters, payload });
  } catch (err) { next(err); }
};

// POST /reports — calcule et archive
export const createReport = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const type    = assertType(req.body.type);
    const range   = parseRange(req.body);
    const filters = parseFilters(req.body);

    const report = await generateReport(type, { ...range, filters }, {
      userId: req.user!.id,
      notes:  req.body.notes?.trim() || undefined,
      title:  req.body.title?.trim() || undefined,
    });

    res.status(201).json({ report: await Report.findById(report._id).populate('generatedBy', 'firstName lastName') });
  } catch (err) { next(err); }
};

// GET /reports
export const getReports = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { type, scheduled, page = '1', limit = '30' } = req.query;
    const filter: Record<string, unknown> = {};
    if (type) filter.type = type;
    if (scheduled === 'true')  filter.scheduled = true;
    if (scheduled === 'false') filter.scheduled = false;

    const pageNum  = Math.max(1, Number(page));
    const limitNum = Math.min(100, Math.max(1, Number(limit)));

    const [reports, total] = await Promise.all([
      // Le contenu archivé est volumineux : la liste n'en a pas besoin
      Report.find(filter).select('-payload').populate('generatedBy', 'firstName lastName')
        .sort({ generatedAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum),
      Report.countDocuments(filter),
    ]);

    res.json({ reports, total, page: pageNum, totalPages: Math.ceil(total / limitNum) || 1 });
  } catch (err) { next(err); }
};

// GET /reports/:id
export const getReportById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const report = await Report.findById(req.params.id).populate('generatedBy', 'firstName lastName');
    if (!report) throw new AppError('Rapport introuvable.', 404);
    res.json({ report });
  } catch (err) { next(err); }
};

// DELETE /reports/:id
export const deleteReport = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const report = await Report.findById(req.params.id);
    if (!report) throw new AppError('Rapport introuvable.', 404);
    await report.deleteOne();
    res.json({ deleted: true });
  } catch (err) { next(err); }
};

// GET /reports/:id/csv
export const downloadCsv = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const report = await Report.findById(req.params.id);
    if (!report) throw new AppError('Rapport introuvable.', 404);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${report.reportNumber}.csv"`);
    res.send(reportToCsv(report));
  } catch (err) { next(err); }
};

// ── PDF ───────────────────────────────────────────────────────────────────────

const STRUCT_LABEL: Record<string, string> = {
  cabinet: 'Cabinet medical', clinique: 'Clinique', hopital: 'Hopital',
  'centre-sante': 'Centre de sante', dispensaire: 'Dispensaire',
  polyclinique: 'Polyclinique', laboratoire: 'Laboratoire', pharmacie: 'Pharmacie',
};

/**
 * Rendu d'un rapport, quel que soit son type : les sections décrivent leurs
 * colonnes, le tableau s'adapte à leur nombre et la pagination suit.
 */
function buildReportPdf(report: any, settings: any): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const currency = settings?.currency ?? 'XOF';
    const symbol   = currency === 'XOF' || currency === 'XAF' ? 'FCFA' : currency;
    const nf        = new Intl.NumberFormat('fr-FR');
    const fmtDate   = (d?: Date | string) => d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

    const cell = (value: unknown, format?: CellFormat): string => {
      if (value == null || value === '') return '—';
      if (format === 'currency') return `${nf.format(Math.round(Number(value) || 0))} ${symbol}`;
      if (format === 'percent')  return `${Math.round(Number(value) || 0)} %`;
      if (format === 'days')     return `${Number(value) || 0} j`;
      if (format === 'count')    return nf.format(Number(value) || 0);
      return String(value);
    };

    // Paysage : les sections par médecin ou par organisme ont jusqu'à 6 colonnes
    const doc    = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 40, autoFirstPage: true });
    const chunks: Buffer[] = [];
    doc.on('data',  c => chunks.push(c));
    doc.on('end',   () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const L = 40, R = 801, W = R - L;
    const BOTTOM = 530;

    const header = () => {
      let nameX = L;
      if (settings?.logo) {
        try {
          const b64 = String(settings.logo).includes(',') ? String(settings.logo).split(',')[1] : settings.logo;
          doc.image(Buffer.from(b64, 'base64'), L, 36, { height: 34 });
          nameX = L + 44;
        } catch { /* logo invalide : ignore */ }
      }
      doc.fillColor('#1e3a5f').fontSize(13).font('Helvetica-Bold')
        .text((settings?.structureName ?? 'MediCare 360').toUpperCase(), nameX, 38, { width: 320, lineBreak: false });
      const meta = [
        settings?.structureType ? (STRUCT_LABEL[settings.structureType] ?? settings.structureType) : '',
        settings?.address?.city ?? '',
      ].filter(Boolean).join('  ·  ');
      if (meta) doc.fillColor('#6b7280').fontSize(8).font('Helvetica').text(meta, nameX, 54, { width: 320, lineBreak: false });

      doc.fillColor('#0891b2').fontSize(15).font('Helvetica-Bold')
        .text('RAPPORT', L, 36, { width: W, align: 'right', lineBreak: false });
      doc.fillColor('#374151').fontSize(10).font('Helvetica-Bold')
        .text(report.reportNumber, L, 54, { width: W, align: 'right', lineBreak: false });
      doc.fillColor('#9ca3af').fontSize(8).font('Helvetica')
        .text(`Genere le ${fmtDate(report.generatedAt)}`, L, 67, { width: W, align: 'right', lineBreak: false });

      doc.moveTo(L, 84).lineTo(R, 84).strokeColor('#e5e7eb').lineWidth(1).stroke();
    };

    const footer = () => {
      doc.fillColor('#9ca3af').fontSize(7.5).font('Helvetica')
        .text(`${settings?.structureName ?? 'MediCare 360'}  ·  ${report.reportNumber}  ·  periode du ${fmtDate(report.periodFrom)} au ${fmtDate(report.periodTo)}`,
          L, 565, { width: W, align: 'center', lineBreak: false });
    };

    header();
    footer();

    // Titre et période
    doc.fillColor('#111827').fontSize(14).font('Helvetica-Bold')
      .text(report.title, L, 98, { width: W, lineBreak: false });
    let y = 122;

    if (report.notes) {
      doc.fillColor('#6b7280').fontSize(8.5).font('Helvetica').text(report.notes, L, y, { width: W });
      y = doc.y + 8;
    }

    // Indicateurs : bandeau de cartes
    const kpis = (report.payload?.kpis ?? []) as IReportPayload['kpis'];
    if (kpis.length) {
      const cardW = Math.min(170, (W - (kpis.length - 1) * 10) / kpis.length);
      kpis.forEach((k, i) => {
        const x = L + i * (cardW + 10);
        doc.roundedRect(x, y, cardW, 46, 6).fillColor('#f0f9ff').fill();
        doc.fillColor('#6b7280').fontSize(7).font('Helvetica-Bold')
          .text(k.label.toUpperCase(), x + 10, y + 8, { width: cardW - 20, lineBreak: false });
        doc.fillColor('#0e7490').fontSize(14).font('Helvetica-Bold')
          .text(cell(k.value, k.unit), x + 10, y + 20, { width: cardW - 20, lineBreak: false });
        if (k.hint) {
          doc.fillColor('#9ca3af').fontSize(7).font('Helvetica')
            .text(k.hint, x + 10, y + 36, { width: cardW - 20, lineBreak: false });
        }
      });
      y += 60;
    }

    const newPage = () => {
      doc.addPage();
      header();
      footer();
      y = 100;
    };

    // Sections tabulaires
    for (const section of (report.payload?.sections ?? []) as IReportPayload['sections']) {
      if (y > BOTTOM - 60) newPage();

      doc.fillColor('#111827').fontSize(11).font('Helvetica-Bold').text(section.title, L, y, { lineBreak: false });
      y += 18;

      if (!section.rows?.length) {
        doc.fillColor('#9ca3af').fontSize(9).font('Helvetica')
          .text(section.emptyLabel ?? 'Aucune donnee.', L, y, { lineBreak: false });
        y += 24;
        continue;
      }

      // Première colonne large (libellés), le reste réparti et aligné à droite
      const cols      = section.columns;
      const firstW    = Math.max(140, W - (cols.length - 1) * 110);
      const otherW    = (W - firstW) / Math.max(1, cols.length - 1);
      const xOf       = (i: number) => i === 0 ? L : L + firstW + (i - 1) * otherW;
      const widthOf   = (i: number) => i === 0 ? firstW : otherW;
      const alignOf   = (i: number): 'left' | 'right' => i === 0 ? 'left' : 'right';

      const drawHead = () => {
        doc.rect(L, y, W, 20).fillColor('#f3f4f6').fill();
        doc.fillColor('#6b7280').fontSize(8).font('Helvetica-Bold');
        cols.forEach((c, i) => doc.text(c.label.toUpperCase(), xOf(i) + 4, y + 6.5, {
          width: widthOf(i) - 8, align: alignOf(i), lineBreak: false,
        }));
        y += 20;
      };
      drawHead();

      section.rows.forEach((row, idx) => {
        if (y > BOTTOM) { newPage(); drawHead(); }
        if (idx % 2 === 1) doc.rect(L, y, W, 17).fillColor('#f9fafb').fill();
        cols.forEach((c, i) => {
          doc.fillColor(i === 0 ? '#1f2937' : '#111827').fontSize(8.5).font(i === 0 ? 'Helvetica' : 'Helvetica-Bold')
            .text(cell(row[c.key], c.format), xOf(i) + 4, y + 5, {
              width: widthOf(i) - 8, align: alignOf(i), lineBreak: false,
            });
        });
        y += 17;
      });

      if (section.totals) {
        if (y > BOTTOM) newPage();
        doc.moveTo(L, y).lineTo(R, y).strokeColor('#d1d5db').lineWidth(0.5).stroke();
        cols.forEach((c, i) => {
          const value = section.totals![c.key];
          if (value == null) return;
          doc.fillColor('#0e7490').fontSize(9).font('Helvetica-Bold')
            .text(cell(value, c.format), xOf(i) + 4, y + 5, {
              width: widthOf(i) - 8, align: alignOf(i), lineBreak: false,
            });
        });
        y += 22;
      }

      y += 10;
    }

    doc.end();
  });
}

// GET /reports/:id/pdf
export const downloadPdf = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const report = await Report.findById(req.params.id);
    if (!report) throw new AppError('Rapport introuvable.', 404);

    const settings = await Settings.findOne();
    const pdf      = await buildReportPdf(report, settings);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${report.reportNumber}.pdf"`);
    res.send(pdf);
  } catch (err) { next(err); }
};
