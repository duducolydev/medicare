import request from 'supertest';
import app from '../src/app';
import { Invoice } from '../src/models/invoice.model';
import { Insurer } from '../src/models/insurer.model';
import { AccountingTransaction } from '../src/models/accountingTransaction.model';
import { invalidateAccessCache } from '../src/middlewares/access.middleware';
import { createUser, createPatient, createInsurer, createInvoice } from './helpers/factories';

/**
 * Tiers payant : référentiel des organismes et bordereaux de remboursement.
 *
 * Ce qui est vérifié ici conditionne la trésorerie : une part réclamée deux
 * fois, ou un rejet non répercuté sur la facture, laisse une créance invisible.
 */

const API = '/api/v1';

let auth = '';
let userId = '';
let insurerId = '';
let patientId = '';

/** Facture émise avec une part assureur à réclamer. */
async function insuredInvoice(insurerAmount = 24_000) {
  return createInvoice({
    patient: patientId, createdBy: userId, status: 'sent',
    lines: [{ description: 'Consultation', unitPrice: 35_000, totalPrice: 35_000 }],
    insurer: insurerId, insurerAmount,
  });
}

const claimable = () =>
  request(app)
    .get(`${API}/insurance/claims/claimable?insurer=${insurerId}&from=2020-01-01`)
    .set('Authorization', auth);

async function newClaim(body: Record<string, unknown> = {}) {
  const res = await request(app).post(`${API}/insurance/claims`)
    .set('Authorization', auth)
    .send({ insurerId, from: '2020-01-01', ...body });
  return res;
}

beforeEach(async () => {
  invalidateAccessCache();
  const admin = await createUser('admin');
  auth   = admin.auth;
  userId = String(admin.user._id);

  const insurer = await createInsurer();
  insurerId = String(insurer._id);

  const patient = await createPatient({
    insurance: { provider: 'IPM Test', memberId: 'IPM-0042', coverage: 80, insurer: insurerId },
  });
  patientId = String(patient._id);
});

describe('Référentiel des organismes', () => {
  it('crée un organisme avec sa grille et un code normalisé', async () => {
    const res = await request(app).post(`${API}/insurance/insurers`)
      .set('Authorization', auth)
      .send({
        name: 'Mutuelle de Pikine', type: 'mutuelle', defaultCoverage: 50, paymentTermDays: 90,
        rules: [{ lineType: 'consultation', coverage: 50, ceiling: 5_000 }, { lineType: 'pharmacy', coverage: 0 }],
      });

    expect(res.status).toBe(201);
    expect(res.body.insurer).toMatchObject({ code: 'MUTUELLE', type: 'mutuelle', defaultCoverage: 50 });
    expect(res.body.insurer.rules).toHaveLength(2);
  });

  it('refuse un code déjà pris', async () => {
    const existing = await Insurer.findById(insurerId);
    const res = await request(app).post(`${API}/insurance/insurers`)
      .set('Authorization', auth).send({ name: 'Copie', code: existing!.code });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/déjà utilisé/i);
  });

  it('dédoublonne les règles d\'un même acte', async () => {
    const res = await request(app).post(`${API}/insurance/insurers`)
      .set('Authorization', auth)
      .send({ name: 'Doublons', rules: [
        { lineType: 'lab', coverage: 70 },
        { lineType: 'lab', coverage: 30 },
      ] });

    expect(res.body.insurer.rules).toHaveLength(1);
    expect(res.body.insurer.rules[0].coverage).toBe(70);
  });

  it('refuse un taux hors bornes', async () => {
    // Auparavant ramené à 100 % en silence : l'établissement pouvait croire
    // avoir enregistré une couverture à 150 %.
    const res = await request(app).post(`${API}/insurance/insurers`)
      .set('Authorization', auth)
      .send({ name: 'Hors bornes', rules: [{ lineType: 'lab', coverage: 150 }] });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/100 %/);
  });

  it('refuse un type d\'acte inconnu dans la grille', async () => {
    const res = await request(app).post(`${API}/insurance/insurers`)
      .set('Authorization', auth)
      .send({ name: 'Acte inconnu', rules: [{ lineType: 'radiologie', coverage: 50 }] });

    expect(res.status).toBe(400);
  });

  it('désactive au lieu de supprimer un organisme utilisé', async () => {
    await insuredInvoice();

    const res = await request(app).delete(`${API}/insurance/insurers/${insurerId}`).set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.deactivated).toBe(true);
    expect(await Insurer.findById(insurerId)).toMatchObject({ isActive: false });
  });

  it('supprime un organisme jamais utilisé', async () => {
    const unused = await createInsurer({ name: 'Jamais servi' });

    const res = await request(app).delete(`${API}/insurance/insurers/${unused._id}`).set('Authorization', auth);

    expect(res.body.deleted).toBe(true);
    expect(await Insurer.findById(unused._id)).toBeNull();
  });

  it('simule une prise en charge sans rien enregistrer', async () => {
    const res = await request(app).post(`${API}/insurance/simulate`)
      .set('Authorization', auth)
      .send({ insurerId, lines: [
        { description: 'Consultation', type: 'consultation', totalPrice: 15_000 },
        { description: 'Médicaments',  type: 'pharmacy',     totalPrice: 20_000 },
      ] });

    expect(res.body).toMatchObject({ insurerAmount: 24_000, patientAmount: 11_000, effectiveRate: 69 });
    expect(await Invoice.countDocuments()).toBe(0);
  });
});

describe('Parts à réclamer', () => {
  it('liste les parts des factures émises', async () => {
    await insuredInvoice();

    const res = await claimable();

    expect(res.body.total).toBe(24_000);
    expect(res.body.invoices[0]).toMatchObject({ patientName: 'Awa Sarr', memberId: 'IPM-0042', amount: 24_000 });
  });

  it('écarte les brouillons et les factures sans part assureur', async () => {
    await createInvoice({ patient: patientId, createdBy: userId, status: 'draft', insurer: insurerId, insurerAmount: 9_000 });
    await createInvoice({ patient: patientId, createdBy: userId, status: 'sent' });   // sans assurance

    const res = await claimable();

    expect(res.body.invoices).toHaveLength(0);
    expect(res.body.total).toBe(0);
  });

  it('exige un organisme', async () => {
    const res = await request(app).get(`${API}/insurance/claims/claimable`).set('Authorization', auth);
    expect(res.status).toBe(400);
  });
});

describe('Cycle du bordereau', () => {
  it('regroupe les parts et empêche de les réclamer deux fois', async () => {
    await insuredInvoice();
    await insuredInvoice(10_000);

    const created = await newClaim();

    expect(created.status).toBe(201);
    expect(created.body.claim).toMatchObject({ status: 'draft', totalClaimed: 34_000 });
    expect(created.body.claim.lines).toHaveLength(2);
    expect(created.body.claim.claimNumber).toMatch(/^BOR-/);

    // Les factures portées sur le bordereau sortent du stock réclamable
    expect((await claimable()).body.total).toBe(0);
    const invoices = await Invoice.find({ insurer: insurerId });
    expect(invoices.every(i => i.insuranceStatus === 'claimed')).toBe(true);
  });

  it('accepte une sélection partielle des factures', async () => {
    const kept = await insuredInvoice();
    await insuredInvoice(10_000);

    const created = await newClaim({ invoiceIds: [String(kept._id)] });

    expect(created.body.claim.totalClaimed).toBe(24_000);
    expect((await claimable()).body.total).toBe(10_000);   // l'autre reste à réclamer
  });

  it('refuse un bordereau sans part à réclamer', async () => {
    const res = await newClaim();

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/aucune part/i);
  });

  it('date l\'échéance selon le délai conventionnel', async () => {
    await insuredInvoice();
    const created = await newClaim();

    const res = await request(app).post(`${API}/insurance/claims/${created.body.claim._id}/submit`)
      .set('Authorization', auth);

    expect(res.body.claim.status).toBe('submitted');
    const days = Math.round(
      (new Date(res.body.claim.dueDate).getTime() - new Date(res.body.claim.submittedAt).getTime()) / 86_400_000,
    );
    expect(days).toBe(45);        // paymentTermDays de l'organisme de test
  });

  it('refuse une seconde transmission', async () => {
    await insuredInvoice();
    const created = await newClaim();
    const id = created.body.claim._id;
    await request(app).post(`${API}/insurance/claims/${id}/submit`).set('Authorization', auth);

    const res = await request(app).post(`${API}/insurance/claims/${id}/submit`).set('Authorization', auth);

    expect(res.status).toBe(400);
  });

  it('libère les factures quand le brouillon est supprimé', async () => {
    await insuredInvoice();
    const created = await newClaim();

    const res = await request(app).delete(`${API}/insurance/claims/${created.body.claim._id}`).set('Authorization', auth);

    expect(res.body.deleted).toBe(true);
    expect((await claimable()).body.total).toBe(24_000);
    const invoice = await Invoice.findOne({ insurer: insurerId });
    expect(invoice!.insuranceStatus).toBe('pending');
    expect(invoice!.claim).toBeFalsy();
  });

  it('refuse de supprimer un bordereau transmis', async () => {
    await insuredInvoice();
    const created = await newClaim();
    const id = created.body.claim._id;
    await request(app).post(`${API}/insurance/claims/${id}/submit`).set('Authorization', auth);

    const res = await request(app).delete(`${API}/insurance/claims/${id}`).set('Authorization', auth);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/brouillon/i);
  });
});

describe('Règlements de l\'organisme', () => {
  /** Bordereau transmis de 24 000, prêt à être réglé. */
  async function submitted() {
    await insuredInvoice();
    const created = await newClaim();
    const id = created.body.claim._id;
    await request(app).post(`${API}/insurance/claims/${id}/submit`).set('Authorization', auth);
    return id as string;
  }

  const settle = (id: string, body: Record<string, unknown>) =>
    request(app).post(`${API}/insurance/claims/${id}/settlements`).set('Authorization', auth).send(body);

  it('refuse un règlement avant transmission', async () => {
    await insuredInvoice();
    const created = await newClaim();

    const res = await settle(created.body.claim._id, { amount: 1_000 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/transmettez/i);
  });

  it('enchaîne règlement partiel puis solde', async () => {
    const id = await submitted();

    const partial = await settle(id, { amount: 10_000, method: 'bank_transfer', reference: 'VIR-1' });
    expect(partial.body.claim).toMatchObject({ status: 'partial', totalSettled: 10_000 });

    const full = await settle(id, { amount: 14_000, method: 'check', reference: 'CHQ-2' });
    expect(full.body.claim).toMatchObject({ status: 'paid', totalSettled: 24_000 });
    expect(full.body.claim.lines[0].status).toBe('accepted');

    // La facture est soldée côté tiers payant
    const invoice = await Invoice.findOne({ insurer: insurerId });
    expect(invoice!.insuranceStatus).toBe('settled');
  });

  it('refuse un règlement supérieur au reste à recevoir', async () => {
    const id = await submitted();

    const res = await settle(id, { amount: 30_000 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/reste à recevoir \(24000\)/);
  });

  it('constate chaque règlement en comptabilité', async () => {
    const id = await submitted();
    await settle(id, { amount: 10_000, method: 'bank_transfer', reference: 'VIR-1' });
    await settle(id, { amount: 14_000, method: 'check' });

    const entries = await AccountingTransaction.find({ category: 'Tiers payant' }).sort({ amount: 1 });

    expect(entries).toHaveLength(2);
    expect(entries.map(e => e.amount)).toEqual([10_000, 14_000]);
    expect(entries[0]).toMatchObject({ type: 'income', status: 'validated' });
    expect(entries[0].reference).toMatch(/\/R1$/);
  });

  it('rejette une ligne et renvoie la créance vers le patient', async () => {
    const id = await submitted();
    const invoice = await Invoice.findOne({ insurer: insurerId });

    const res = await request(app).post(`${API}/insurance/claims/${id}/reject`)
      .set('Authorization', auth)
      .send({ invoiceId: String(invoice!._id), reason: 'Adhérent non à jour' });

    expect(res.body.claim).toMatchObject({ totalClaimed: 0, totalRejected: 24_000, status: 'closed' });
    expect(res.body.claim.lines[0]).toMatchObject({ status: 'rejected', rejectionReason: 'Adhérent non à jour' });
    expect((await Invoice.findById(invoice!._id))!.insuranceStatus).toBe('rejected');
  });

  it('accepte un montant réduit sur une ligne', async () => {
    const id = await submitted();
    const invoice = await Invoice.findOne({ insurer: insurerId });

    const res = await request(app).post(`${API}/insurance/claims/${id}/reject`)
      .set('Authorization', auth)
      .send({ invoiceId: String(invoice!._id), reason: 'Tarif conventionné inférieur', acceptedAmount: 12_000 });

    expect(res.body.claim).toMatchObject({ status: 'submitted', totalClaimed: 12_000, totalRejected: 0 });
    expect(res.body.claim.lines[0]).toMatchObject({ status: 'accepted', acceptedAmount: 12_000 });
    // La facture porte désormais la part réellement due par l'organisme
    expect((await Invoice.findById(invoice!._id))!.insurerAmount).toBe(12_000);
  });

  it('exige un motif de rejet', async () => {
    const id = await submitted();
    const invoice = await Invoice.findOne({ insurer: insurerId });

    const res = await request(app).post(`${API}/insurance/claims/${id}/reject`)
      .set('Authorization', auth).send({ invoiceId: String(invoice!._id) });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/motif/i);
  });

  it('refuse de rejeter une facture absente du bordereau', async () => {
    const id = await submitted();
    const other = await createInvoice({ patient: patientId, createdBy: userId, status: 'sent' });

    const res = await request(app).post(`${API}/insurance/claims/${id}/reject`)
      .set('Authorization', auth).send({ invoiceId: String(other._id), reason: 'x' });

    expect(res.status).toBe(400);
  });

  it('produit le bordereau en PDF', async () => {
    const id = await submitted();

    const res = await request(app).get(`${API}/insurance/claims/${id}/pdf`).set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.body.length).toBeGreaterThan(1_000);
  });
});

describe('Suivi des créances', () => {
  it('résume parts à réclamer, encours et retards', async () => {
    await insuredInvoice();          // 24 000 à réclamer
    await insuredInvoice(6_000);
    const created = await newClaim({ invoiceIds: [] });   // les deux factures
    const id = created.body.claim._id;
    await request(app).post(`${API}/insurance/claims/${id}/submit`).set('Authorization', auth);
    await request(app).post(`${API}/insurance/claims/${id}/settlements`)
      .set('Authorization', auth).send({ amount: 20_000 });

    const res = await request(app).get(`${API}/insurance/stats`).set('Authorization', auth);

    expect(res.body).toMatchObject({
      activeInsurers: 1,
      pendingAmount: 0,
      openClaims: 1,
      claimedAmount: 30_000,
      settledAmount: 20_000,
      outstandingAmount: 10_000,
    });
    expect(res.body.byInsurer[0]).toMatchObject({ balance: 10_000, claims: 1 });
  });

  it('compte les parts non encore réclamées', async () => {
    await insuredInvoice();

    const res = await request(app).get(`${API}/insurance/stats`).set('Authorization', auth);

    expect(res.body).toMatchObject({ pendingAmount: 24_000, pendingCount: 1, openClaims: 0 });
  });

  it('expose l\'encours et le nombre de patients par organisme', async () => {
    await insuredInvoice();
    const created = await newClaim();
    await request(app).post(`${API}/insurance/claims/${created.body.claim._id}/submit`).set('Authorization', auth);

    const res = await request(app).get(`${API}/insurance/insurers`).set('Authorization', auth);

    expect(res.body.insurers[0]).toMatchObject({ outstanding: 24_000, openClaims: 1, patientsCount: 1 });
  });
});
