import { computeCoverage, coverageFor, recomputeClaim } from '../src/services/insurance.service';
import type { IInsurer } from '../src/models/insurer.model';
import type { IClaim }   from '../src/models/claim.model';

/**
 * Calcul de la prise en charge — règles pures, sans base.
 * C'est le cœur financier du tiers payant : une erreur ici fausse la part
 * patient encaissée au guichet et le montant réclamé à l'organisme.
 */

const insurer = (over: Partial<IInsurer> = {}): IInsurer => ({
  name: 'Test', code: 'TEST', type: 'ipm',
  defaultCoverage: 80,
  rules: [],
  paymentTermDays: 30,
  isActive: true,
  ...over,
} as IInsurer);

const line = (type: string, totalPrice: number, description = type) =>
  ({ description, type, totalPrice } as any);

describe('coverageFor', () => {
  it('applique la règle de l\'acte quand elle existe', () => {
    const ins = insurer({ rules: [{ lineType: 'pharmacy', coverage: 60 }] as any });
    expect(coverageFor(ins, 'pharmacy')).toEqual({ coverage: 60, ceiling: undefined });
  });

  it('retombe sur la règle « tous les actes »', () => {
    const ins = insurer({ rules: [{ lineType: 'all', coverage: 55, ceiling: 20_000 }] as any });
    expect(coverageFor(ins, 'imagerie')).toEqual({ coverage: 55, ceiling: 20_000 });
  });

  it('retombe sur le taux par défaut sans aucune règle', () => {
    expect(coverageFor(insurer({ defaultCoverage: 42 }), 'lab')).toEqual({ coverage: 42 });
  });

  it('préfère la règle précise à la règle générale', () => {
    const ins = insurer({ rules: [
      { lineType: 'all',      coverage: 50 },
      { lineType: 'pharmacy', coverage: 0  },
    ] as any });
    expect(coverageFor(ins, 'pharmacy').coverage).toBe(0);
    expect(coverageFor(ins, 'lab').coverage).toBe(50);
  });
});

describe('computeCoverage', () => {
  it('calcule acte par acte, pas sur le total', () => {
    const ins = insurer({ rules: [
      { lineType: 'consultation', coverage: 80 },
      { lineType: 'pharmacy',     coverage: 60 },
    ] as any });

    const res = computeCoverage(ins, [line('consultation', 15_000), line('pharmacy', 20_000)]);

    // 12 000 + 12 000 — et non 80 % de 35 000 (28 000)
    expect(res.insurerAmount).toBe(24_000);
    expect(res.patientAmount).toBe(11_000);
    expect(res.effectiveRate).toBe(69);
  });

  it('plafonne la part organisme et le signale', () => {
    const ins = insurer({ rules: [{ lineType: 'bloc', coverage: 85, ceiling: 1_500_000 }] as any });

    const res = computeCoverage(ins, [line('bloc', 3_000_000)]);

    expect(res.insurerAmount).toBe(1_500_000);          // 2 550 000 ramenés au plafond
    expect(res.patientAmount).toBe(1_500_000);
    expect(res.detail[0].capped).toBe(true);
  });

  it('exclut un acte couvert à 0 %', () => {
    const ins = insurer({ rules: [
      { lineType: 'consultation', coverage: 70 },
      { lineType: 'pharmacy',     coverage: 0  },
    ] as any });

    const res = computeCoverage(ins, [line('consultation', 10_000), line('pharmacy', 50_000)]);

    expect(res.insurerAmount).toBe(7_000);
    expect(res.patientAmount).toBe(53_000);
  });

  it('utilise le taux du contrat patient quand l\'organisme n\'a aucune règle', () => {
    const res = computeCoverage(insurer({ defaultCoverage: 80 }), [line('lab', 10_000)], 50);
    expect(res.insurerAmount).toBe(5_000);
  });

  it('ignore le taux du contrat dès que l\'organisme a une grille', () => {
    const ins = insurer({ rules: [{ lineType: 'lab', coverage: 65 }] as any });
    const res = computeCoverage(ins, [line('lab', 10_000)], 95);
    expect(res.insurerAmount).toBe(6_500);
  });

  it('rend des montants nuls sur une facture vide', () => {
    const res = computeCoverage(insurer(), []);
    expect(res).toMatchObject({ insurerAmount: 0, patientAmount: 0, effectiveRate: 0 });
  });

  it('arrondit chaque ligne à l\'unité monétaire', () => {
    const ins = insurer({ rules: [{ lineType: 'consultation', coverage: 33 }] as any });
    const res = computeCoverage(ins, [line('consultation', 1_001)]);
    expect(res.insurerAmount).toBe(330);            // 330,33 arrondi
    expect(Number.isInteger(res.insurerAmount)).toBe(true);
  });
});

describe('recomputeClaim', () => {
  const claim = (over: Partial<IClaim> = {}): IClaim => ({
    status: 'submitted',
    lines: [],
    settlements: [],
    totalClaimed: 0, totalSettled: 0, totalRejected: 0,
    ...over,
  } as IClaim);

  it('exclut les lignes rejetées du montant réclamé', () => {
    const c = claim({ lines: [
      { amount: 10_000, status: 'pending'  },
      { amount: 4_000,  status: 'rejected' },
    ] as any });

    recomputeClaim(c);

    expect(c.totalClaimed).toBe(10_000);
    expect(c.totalRejected).toBe(4_000);
  });

  it('retient le montant accordé plutôt que le montant réclamé', () => {
    const c = claim({ lines: [{ amount: 21_000, acceptedAmount: 12_000, status: 'accepted' }] as any });
    recomputeClaim(c);
    expect(c.totalClaimed).toBe(12_000);
  });

  it('passe en « partiel » puis « réglé » selon les règlements', () => {
    const c = claim({
      lines: [{ amount: 24_000, status: 'pending' }] as any,
      settlements: [{ amount: 10_000 }] as any,
    });
    recomputeClaim(c);
    expect(c.status).toBe('partial');

    c.settlements.push({ amount: 14_000 } as any);
    recomputeClaim(c);
    expect(c.status).toBe('paid');
    expect(c.totalSettled).toBe(24_000);
  });

  it('clôture un bordereau entièrement rejeté', () => {
    // Plus rien à recevoir : le bordereau ne doit pas rester dans l'encours
    const c = claim({ lines: [{ amount: 5_000, status: 'rejected' }] as any });
    recomputeClaim(c);
    expect(c.totalClaimed).toBe(0);
    expect(c.totalRejected).toBe(5_000);
    expect(c.status).toBe('closed');
  });

  it('ne change pas le statut d\'un brouillon ni d\'un bordereau clôturé', () => {
    const draft = claim({ status: 'draft', lines: [{ amount: 1_000, status: 'pending' }] as any });
    recomputeClaim(draft);
    expect(draft.status).toBe('draft');
    expect(draft.totalClaimed).toBe(1_000);   // les totaux restent calculés

    const closed = claim({ status: 'closed', settlements: [{ amount: 1 }] as any });
    recomputeClaim(closed);
    expect(closed.status).toBe('closed');
  });
});
