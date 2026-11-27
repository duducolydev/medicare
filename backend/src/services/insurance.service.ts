import { Insurer, IInsurer } from '../models/insurer.model';
import { Claim, IClaim } from '../models/claim.model';
import { Invoice } from '../models/invoice.model';
import type { IInvoiceLine } from '../models/invoice.model';
import { nextSequence, maxExistingSeq } from '../models/counter.model';

/**
 * Tiers payant : calcul de la prise en charge et tenue des bordereaux.
 *
 * La part assureur n'est pas un simple pourcentage du total : chaque type
 * d'acte a son taux et peut être plafonné (une mutuelle couvre 80 % des
 * consultations mais rien en pharmacie). Le calcul se fait donc ligne à ligne,
 * et la facture conserve la valeur obtenue — ce qui permet de la réclamer plus
 * tard sans recalculer avec des règles qui auraient changé entre-temps.
 */

export const INSURER_POPULATE = [
  { path: 'insurer', select: 'name code type paymentTermDays' },
];

export async function nextClaimNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `BOR-${year}-`;
  return nextSequence('claim:' + year, prefix, 4,
    () => maxExistingSeq(Claim, 'claimNumber', prefix));
}

/** Taux et plafond applicables à un type d'acte. */
export function coverageFor(insurer: IInsurer, lineType: string): { coverage: number; ceiling?: number } {
  const exact = insurer.rules?.find(r => r.lineType === lineType);
  if (exact) return { coverage: exact.coverage, ceiling: exact.ceiling };
  const all = insurer.rules?.find(r => r.lineType === 'all');
  if (all) return { coverage: all.coverage, ceiling: all.ceiling };
  return { coverage: insurer.defaultCoverage };
}

export interface CoverageResult {
  /** Part payée par l'organisme */
  insurerAmount: number;
  /** Part restant au patient */
  patientAmount: number;
  /** Taux global constaté, pour affichage et impression */
  effectiveRate: number;
  detail: { description: string; lineType: string; total: number; covered: number; rate: number; capped: boolean }[];
}

/**
 * Prise en charge d'un ensemble de lignes de facture.
 * `patientCoverage` permet de forcer le taux du contrat du patient (champ
 * historique du dossier) lorsque l'organisme n'a pas de règle pour l'acte.
 */
export function computeCoverage(
  insurer: IInsurer,
  lines: Pick<IInvoiceLine, 'description' | 'type' | 'totalPrice'>[],
  patientCoverage?: number,
): CoverageResult {
  let insurerAmount = 0;
  let subtotal      = 0;
  const detail: CoverageResult['detail'] = [];

  for (const line of lines) {
    const rule = coverageFor(insurer, line.type);
    // Le contrat du patient sert de repli quand l'organisme n'a aucune règle
    const rate = insurer.rules?.length ? rule.coverage : (patientCoverage ?? rule.coverage);
    const raw  = Math.round((line.totalPrice * rate) / 100);
    const covered = rule.ceiling != null ? Math.min(raw, rule.ceiling) : raw;

    insurerAmount += covered;
    subtotal      += line.totalPrice;
    detail.push({
      description: line.description,
      lineType:    line.type,
      total:       line.totalPrice,
      covered,
      rate,
      capped:      rule.ceiling != null && raw > rule.ceiling,
    });
  }

  return {
    insurerAmount,
    patientAmount: Math.max(0, subtotal - insurerAmount),
    effectiveRate: subtotal > 0 ? Math.round((insurerAmount / subtotal) * 100) : 0,
    detail,
  };
}

/**
 * Factures dont la part assureur reste à réclamer pour un organisme.
 * Une facture en brouillon ou annulée est exclue : rien n'est dû tant que la
 * facture n'est pas émise.
 */
export async function claimableInvoices(insurerId: string, from: Date, to: Date) {
  return Invoice.find({
    insurer:         insurerId,
    insuranceStatus: 'pending',
    insurerAmount:   { $gt: 0 },
    status:          { $in: ['sent', 'partial', 'paid'] },
    createdAt:       { $gte: from, $lte: to },
  })
    .populate({ path: 'patient', select: 'patientId user insurance', populate: { path: 'user', select: 'firstName lastName' } })
    .sort({ createdAt: 1 });
}

/**
 * Remet à jour les totaux et le statut d'un bordereau.
 * Le statut découle des montants : il n'est jamais saisi directement, sauf la
 * clôture manuelle d'un bordereau soldé partiellement et abandonné.
 */
export function recomputeClaim(claim: IClaim): void {
  const accepted = claim.lines.filter(l => l.status !== 'rejected');
  claim.totalClaimed  = accepted.reduce((s, l) => s + (l.acceptedAmount ?? l.amount), 0);
  claim.totalRejected = claim.lines
    .filter(l => l.status === 'rejected')
    .reduce((s, l) => s + l.amount, 0);
  claim.totalSettled  = claim.settlements.reduce((s, r) => s + r.amount, 0);

  if (claim.status === 'draft' || claim.status === 'closed') return;
  // Toutes les lignes rejetées : il n'y a plus rien à recevoir. Sans ce cas, le
  // bordereau resterait « transmis » et compterait indéfiniment dans l'encours.
  if (claim.totalClaimed <= 0)                      claim.status = 'closed';
  else if (claim.totalSettled <= 0)                 claim.status = 'submitted';
  else if (claim.totalSettled >= claim.totalClaimed) claim.status = 'paid';
  else                                              claim.status = 'partial';
}

/** Encours par organisme : ce qui a été réclamé et reste à recevoir. */
export async function outstandingByInsurer() {
  const claims = await Claim.find({ status: { $in: ['submitted', 'partial'] } })
    .populate('insurer', 'name code type paymentTermDays')
    .lean();

  const rows = new Map<string, {
    insurer: any; claimed: number; settled: number; balance: number;
    claims: number; oldestDays: number; overdue: number;
  }>();

  for (const c of claims as any[]) {
    const id  = String(c.insurer?._id ?? c.insurer);
    const cur = rows.get(id) ?? { insurer: c.insurer, claimed: 0, settled: 0, balance: 0, claims: 0, oldestDays: 0, overdue: 0 };
    const balance = Math.max(0, c.totalClaimed - c.totalSettled);
    const days    = c.submittedAt ? Math.floor((Date.now() - new Date(c.submittedAt).getTime()) / 86_400_000) : 0;

    cur.claimed += c.totalClaimed;
    cur.settled += c.totalSettled;
    cur.balance += balance;
    cur.claims  += 1;
    cur.oldestDays = Math.max(cur.oldestDays, days);
    // Dépassement d'échéance : base des relances auprès de l'organisme
    if (c.dueDate && new Date(c.dueDate) < new Date()) cur.overdue += balance;
    rows.set(id, cur);
  }

  return [...rows.values()].sort((a, b) => b.balance - a.balance);
}

/** Organismes actifs, pour les listes déroulantes. */
export async function activeInsurers() {
  return Insurer.find({ isActive: true }).select('name code type defaultCoverage rules paymentTermDays').sort({ name: 1 });
}
