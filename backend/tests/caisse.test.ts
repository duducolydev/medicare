import request from 'supertest';
import app from '../src/app';
import { Invoice }   from '../src/models/invoice.model';
import { Payment }   from '../src/models/payment.model';
import { AccountingTransaction } from '../src/models/accountingTransaction.model';
import { invalidateAccessCache } from '../src/middlewares/access.middleware';
import { createUser, createPatient, createInvoice, createSettings } from './helpers/factories';

/**
 * Caisse : encaissements, remboursements et clôture.
 *
 * Chemins critiques : un montant mal imputé fausse le solde dû par le patient,
 * et une espèce non rattachée à une session rend la caisse incontrôlable.
 */

const API = '/api/v1';

let auth = '';
let userId = '';
let patientId = '';
let invoiceId = '';

/** Ouvre une caisse avec le fond demandé et renvoie son identifiant. */
async function openTill(fond = 50_000): Promise<string> {
  const res = await request(app)
    .post(`${API}/payments/cash-sessions/open`)
    .set('Authorization', auth)
    .send({ openingFloat: fond });
  expect(res.status).toBe(201);
  return res.body.session._id;
}

const pay = (body: Record<string, unknown>) =>
  request(app).post(`${API}/payments`).set('Authorization', auth).send(body);

beforeEach(async () => {
  // Le garde de module met en cache les paramètres : le cache doit tomber
  // entre deux tests, sinon un test qui désactive un module contamine le suivant.
  invalidateAccessCache();

  const admin = await createUser('admin');
  auth   = admin.auth;
  userId = String(admin.user._id);

  const patient = await createPatient();
  patientId = String(patient._id);

  const invoice = await createInvoice({
    patient: patientId, createdBy: userId, status: 'sent',
    lines: [{ description: 'Consultation', unitPrice: 20_000, totalPrice: 20_000 }],
  });
  invoiceId = String(invoice._id);
});

describe('Session de caisse', () => {
  it('refuse un encaissement en espèces sans caisse ouverte', async () => {
    const res = await pay({ invoiceId, amount: 5_000, method: 'cash' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/caisse/i);
    expect(await Payment.countDocuments()).toBe(0);
  });

  it('accepte un règlement mobile money sans caisse ouverte', async () => {
    // Seules les espèces transitent par le tiroir
    const res = await pay({ invoiceId, amount: 5_000, method: 'wave', reference: 'WV-1' });

    expect(res.status).toBe(201);
    expect(res.body.payment.session).toBeFalsy();
  });

  it('n\'autorise qu\'une seule caisse ouverte par utilisateur', async () => {
    await openTill();
    const res = await request(app)
      .post(`${API}/payments/cash-sessions/open`)
      .set('Authorization', auth)
      .send({ openingFloat: 10_000 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/déjà une caisse/i);
  });

  it('calcule le tiroir théorique : fond + espèces nettes + mouvements', async () => {
    const sessionId = await openTill(50_000);
    await pay({ invoiceId, amount: 12_000, method: 'cash' });
    await request(app).post(`${API}/payments/cash-sessions/${sessionId}/movements`)
      .set('Authorization', auth).send({ type: 'in', amount: 5_000, reason: 'Appoint' });
    await request(app).post(`${API}/payments/cash-sessions/${sessionId}/movements`)
      .set('Authorization', auth).send({ type: 'out', amount: 3_000, reason: 'Achat eau' });

    const res = await request(app).get(`${API}/payments/cash-sessions/current`).set('Authorization', auth);

    expect(res.body.session).toMatchObject({
      openingFloat: 50_000,
      cashCollected: 12_000,
      movementsBalance: 2_000,
      expectedCash: 64_000,
    });
  });

  it('refuse une sortie supérieure au contenu du tiroir', async () => {
    const sessionId = await openTill(10_000);

    const res = await request(app).post(`${API}/payments/cash-sessions/${sessionId}/movements`)
      .set('Authorization', auth).send({ type: 'out', amount: 15_000, reason: 'Trop' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/tiroir/i);
  });

  it('clôture en conservant l\'écart de caisse', async () => {
    const sessionId = await openTill(50_000);
    await pay({ invoiceId, amount: 20_000, method: 'cash' });

    const res = await request(app).post(`${API}/payments/cash-sessions/${sessionId}/close`)
      .set('Authorization', auth).send({ countedCash: 69_800, notes: 'Billet manquant' });

    expect(res.status).toBe(200);
    expect(res.body.session).toMatchObject({
      status: 'closed', expectedCash: 70_000, countedCash: 69_800, variance: -200,
    });
  });

  it('empêche les espèces après clôture', async () => {
    const sessionId = await openTill();
    await request(app).post(`${API}/payments/cash-sessions/${sessionId}/close`)
      .set('Authorization', auth).send({ countedCash: 50_000 });

    const res = await pay({ invoiceId, amount: 1_000, method: 'cash' });
    expect(res.status).toBe(400);
  });
});

describe('Encaissement d\'une facture', () => {
  it('passe la facture en « partiel » puis « payée »', async () => {
    await openTill();

    const first = await pay({ invoiceId, amount: 8_000, method: 'cash' });
    expect(first.status).toBe(201);
    expect(first.body.invoice).toMatchObject({ status: 'partial', amountPaid: 8_000 });

    const second = await pay({ invoiceId, amount: 12_000, method: 'cash' });
    expect(second.body.invoice).toMatchObject({ status: 'paid', amountPaid: 20_000, paymentMethod: 'cash' });
    expect(second.body.invoice.paidAt).toBeTruthy();
  });

  it('refuse un montant supérieur au solde restant dû', async () => {
    const res = await pay({ invoiceId, amount: 25_000, method: 'wave' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/solde restant dû \(20000\)/);
  });

  it('refuse un second règlement sur une facture soldée', async () => {
    await pay({ invoiceId, amount: 20_000, method: 'card' });
    const res = await pay({ invoiceId, amount: 1_000, method: 'card' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/déjà soldée/i);
  });

  it('refuse d\'encaisser un brouillon', async () => {
    const draft = await createInvoice({ patient: patientId, createdBy: userId, status: 'draft' });

    const res = await pay({ invoiceId: String(draft._id), amount: 1_000, method: 'card' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/brouillon/i);
  });

  it('refuse d\'encaisser une facture annulée', async () => {
    await Invoice.updateOne({ _id: invoiceId }, { status: 'cancelled' });

    const res = await pay({ invoiceId, amount: 1_000, method: 'card' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/annulée/i);
  });

  it('refuse un montant nul ou négatif', async () => {
    expect((await pay({ invoiceId, amount: 0, method: 'card' })).status).toBe(400);
    expect((await pay({ invoiceId, amount: -500, method: 'card' })).status).toBe(400);
  });

  it('encaisse une avance sans facture', async () => {
    const res = await pay({ patientId, amount: 10_000, method: 'orange_money', reference: 'OM-9' });

    expect(res.status).toBe(201);
    expect(res.body.payment.invoice).toBeFalsy();
    expect(res.body.invoice).toBeNull();
    expect(res.body.payment.receiptNumber).toMatch(/^REC-/);
  });

  it('exige un patient pour une avance', async () => {
    const res = await pay({ amount: 10_000, method: 'card' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/patient/i);
  });

  it('numérote les reçus sans réutiliser un numéro supprimé', async () => {
    const first = await pay({ invoiceId, amount: 5_000, method: 'card' });
    await Payment.deleteOne({ _id: first.body.payment._id });

    const second = await pay({ invoiceId, amount: 5_000, method: 'card' });

    expect(second.body.payment.receiptNumber).not.toBe(first.body.payment.receiptNumber);
  });

  it('bloque l\'encaissement quand le module Paiements est désactivé', async () => {
    await createSettings({ paiements: false });
    invalidateAccessCache();

    const res = await pay({ invoiceId, amount: 1_000, method: 'card' });

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/désactivé/i);
  });
});

describe('Remboursement', () => {
  it('diminue la part imputée à la facture sans effacer le reçu', async () => {
    const created = await pay({ invoiceId, amount: 20_000, method: 'card' });
    const paymentId = created.body.payment._id;

    const res = await request(app).post(`${API}/payments/${paymentId}/refund`)
      .set('Authorization', auth).send({ amount: 5_000, reason: 'Erreur de saisie' });

    expect(res.status).toBe(200);
    // Le reçu garde son montant d'origine, seule la part remboursée bouge
    expect(res.body.payment).toMatchObject({ status: 'completed', amount: 20_000, refundedAmount: 5_000 });
    expect(res.body.invoice).toMatchObject({ status: 'partial', amountPaid: 15_000 });
  });

  it('ramène la facture à « envoyée » après remboursement total', async () => {
    const created = await pay({ invoiceId, amount: 20_000, method: 'card' });

    const res = await request(app).post(`${API}/payments/${created.body.payment._id}/refund`)
      .set('Authorization', auth).send({ reason: 'Acte non réalisé' });

    expect(res.body.payment.status).toBe('refunded');
    expect(res.body.invoice).toMatchObject({ status: 'sent', amountPaid: 0 });
    expect(res.body.invoice.paidAt).toBeFalsy();
  });

  it('refuse un second remboursement du même reçu', async () => {
    const created = await pay({ invoiceId, amount: 20_000, method: 'card' });
    const id = created.body.payment._id;
    await request(app).post(`${API}/payments/${id}/refund`).set('Authorization', auth).send({ reason: 'x' });

    const res = await request(app).post(`${API}/payments/${id}/refund`)
      .set('Authorization', auth).send({ reason: 'encore' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/déjà été remboursé/i);
  });

  it('exige un motif', async () => {
    const created = await pay({ invoiceId, amount: 20_000, method: 'card' });

    const res = await request(app).post(`${API}/payments/${created.body.payment._id}/refund`)
      .set('Authorization', auth).send({ amount: 1_000 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/motif/i);
  });

  it('refuse un montant supérieur à la part encore encaissée', async () => {
    const created = await pay({ invoiceId, amount: 20_000, method: 'card' });
    const id = created.body.payment._id;
    await request(app).post(`${API}/payments/${id}/refund`)
      .set('Authorization', auth).send({ amount: 15_000, reason: 'partiel' });

    const res = await request(app).post(`${API}/payments/${id}/refund`)
      .set('Authorization', auth).send({ amount: 10_000, reason: 'trop' });

    expect(res.status).toBe(400);
  });

  it('retire les espèces remboursées du tiroir théorique', async () => {
    await openTill(50_000);
    const created = await pay({ invoiceId, amount: 20_000, method: 'cash' });
    await request(app).post(`${API}/payments/${created.body.payment._id}/refund`)
      .set('Authorization', auth).send({ reason: 'Annulation' });

    const res = await request(app).get(`${API}/payments/cash-sessions/current`).set('Authorization', auth);

    // L'argent est entré puis ressorti : le tiroir revient au fond de caisse
    expect(res.body.session).toMatchObject({ cashCollected: 0, cashRefunded: 20_000, expectedCash: 50_000 });
  });
});

describe('Comptabilité et facturation liées', () => {
  it('constate une recette par reçu', async () => {
    const created = await pay({ invoiceId, amount: 20_000, method: 'wave', reference: 'WV-77' });

    const entry = await AccountingTransaction.findOne({ reference: created.body.payment.receiptNumber });
    expect(entry).toMatchObject({ type: 'income', amount: 20_000, status: 'validated', paymentMethod: 'wave' });
  });

  it('annule recette et dépense de remboursement quand le reçu est remboursé en entier', async () => {
    const created = await pay({ invoiceId, amount: 20_000, method: 'card' });
    const id      = created.body.payment._id;
    const receipt = created.body.payment.receiptNumber;

    await request(app).post(`${API}/payments/${id}/refund`)
      .set('Authorization', auth).send({ amount: 5_000, reason: 'partiel' });
    await request(app).post(`${API}/payments/${id}/refund`)
      .set('Authorization', auth).send({ reason: 'solde' });

    const entries = await AccountingTransaction.find({
      reference: { $in: [receipt, `${receipt}/R`] },
    });

    expect(entries).toHaveLength(2);
    // Régression : la dépense du remboursement partiel doit tomber avec la
    // recette, sinon la Comptabilité montre une sortie sans recette en face.
    expect(entries.every(e => e.status === 'cancelled')).toBe(true);
  });

  it('interdit d\'annuler une facture déjà réglée en partie', async () => {
    await pay({ invoiceId, amount: 5_000, method: 'card' });

    const res = await request(app).delete(`${API}/billing/invoices/${invoiceId}`).set('Authorization', auth);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/remboursez le reçu/i);
  });

  it('compte les encaissements du jour nets des remboursements', async () => {
    const a = await pay({ invoiceId, amount: 12_000, method: 'card' });
    await pay({ patientId, amount: 10_000, method: 'wave' });
    await request(app).post(`${API}/payments/${a.body.payment._id}/refund`)
      .set('Authorization', auth).send({ amount: 2_000, reason: 'remise' });

    const res = await request(app).get(`${API}/payments/stats`).set('Authorization', auth);

    expect(res.body.collectedToday).toBe(20_000);   // 12 000 − 2 000 + 10 000
    expect(res.body.refundedToday).toBe(2_000);
  });

  it('liste les impayés avec leur solde et leur ancienneté', async () => {
    await pay({ invoiceId, amount: 5_000, method: 'card' });

    const res = await request(app).get(`${API}/payments/outstanding`).set('Authorization', auth);

    expect(res.body.count).toBe(1);
    expect(res.body.invoices[0]).toMatchObject({ balance: 15_000, amountPaid: 5_000, status: 'partial' });
    expect(res.body.buckets.d0_30).toBe(15_000);
  });

  it('produit un reçu PDF', async () => {
    const created = await pay({ invoiceId, amount: 20_000, method: 'card' });

    const res = await request(app).get(`${API}/payments/${created.body.payment._id}/receipt`)
      .set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.body.length).toBeGreaterThan(800);
  });
});
