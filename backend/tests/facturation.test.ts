import request from 'supertest';
import app from '../src/app';
import { Invoice } from '../src/models/invoice.model';
import { invalidateAccessCache } from '../src/middlewares/access.middleware';
import { createUser, createPatient, createInsurer, createInvoice } from './helpers/factories';

/**
 * Facturation : composition des factures et application de la prise en charge.
 *
 * L'enjeu est le montant réclamé au patient : il découle de la grille de
 * l'organisme, pas du taux global inscrit sur son contrat.
 */

const API = '/api/v1';

let auth = '';
let userId = '';

const CONSULT = { description: 'Consultation cardiologie', quantity: 1, unitPrice: 15_000, type: 'consultation' };
const PHARMA  = { description: 'Traitement HTA',           quantity: 1, unitPrice: 20_000, type: 'pharmacy' };

const create = (body: Record<string, unknown>) =>
  request(app).post(`${API}/billing/invoices`).set('Authorization', auth).send(body);

beforeEach(async () => {
  invalidateAccessCache();
  const admin = await createUser('admin');
  auth   = admin.auth;
  userId = String(admin.user._id);
});

describe('Création de facture', () => {
  it('applique la grille de l\'organisme acte par acte', async () => {
    const insurer = await createInsurer();           // consultation 80 %, pharmacie 60 %
    const patient = await createPatient({ insurance: { provider: 'IPM Test', coverage: 80, insurer: String(insurer._id) } });

    const res = await create({
      patientId:  String(patient._id),
      insurerId:  String(insurer._id),
      extraLines: [CONSULT, PHARMA],
    });

    expect(res.status).toBe(201);
    expect(res.body.invoice).toMatchObject({
      subtotal:          35_000,
      insurerAmount:     24_000,   // 12 000 + 12 000, et non 80 % de 35 000
      totalAmount:       11_000,
      insuranceCoverage: 69,
      insuranceProvider: 'IPM Test',
      insuranceStatus:   'pending',
    });
  });

  it('plafonne la part organisme', async () => {
    const insurer = await createInsurer();           // bloc 85 %, plafond 1 500 000
    const patient = await createPatient({ insurance: { insurer: String(insurer._id) } });

    const res = await create({
      patientId:  String(patient._id),
      insurerId:  String(insurer._id),
      extraLines: [{ description: 'Intervention', quantity: 1, unitPrice: 3_000_000, type: 'bloc' }],
    });

    expect(res.body.invoice.insurerAmount).toBe(1_500_000);
    expect(res.body.invoice.totalAmount).toBe(1_500_000);
  });

  it('accepte encore un taux global sans organisme au référentiel', async () => {
    // Dossiers saisis avant le module Assurances
    const patient = await createPatient({ insurance: { provider: 'Mutuelle hors convention', coverage: 50 } });

    const res = await create({
      patientId:         String(patient._id),
      insuranceProvider: 'Mutuelle hors convention',
      insuranceCoverage: 50,
      extraLines:        [CONSULT, PHARMA],
    });

    expect(res.body.invoice).toMatchObject({
      insurerAmount: 17_500, totalAmount: 17_500, insuranceProvider: 'Mutuelle hors convention',
    });
    expect(res.body.invoice.insurer).toBeFalsy();
  });

  it('applique une remise simple sans assurance', async () => {
    const patient = await createPatient();

    const res = await create({ patientId: String(patient._id), extraLines: [CONSULT], discount: 5_000 });

    expect(res.body.invoice).toMatchObject({ subtotal: 15_000, discount: 5_000, totalAmount: 10_000 });
    expect(res.body.invoice.insuranceStatus).toBeFalsy();
  });

  it('crée la facture en brouillon', async () => {
    const patient = await createPatient();
    const res = await create({ patientId: String(patient._id), extraLines: [CONSULT] });

    expect(res.body.invoice.status).toBe('draft');
    expect(res.body.invoice.amountPaid).toBe(0);
  });

  it('exige un patient', async () => {
    const res = await create({ extraLines: [CONSULT] });
    expect(res.status).toBe(400);
  });

  it('refuse un patient inconnu', async () => {
    const res = await create({ patientId: '000000000000000000000000', extraLines: [CONSULT] });
    expect(res.status).toBe(404);
  });

  it('numérote les factures sans réutiliser un numéro libéré', async () => {
    const patient = await createPatient();
    const first = await create({ patientId: String(patient._id), extraLines: [CONSULT] });
    await Invoice.deleteOne({ _id: first.body.invoice._id });

    const second = await create({ patientId: String(patient._id), extraLines: [CONSULT] });

    expect(second.status).toBe(201);
    expect(second.body.invoice.invoiceNumber).not.toBe(first.body.invoice.invoiceNumber);
  });
});

describe('Modification de facture', () => {
  it('recalcule la prise en charge quand les lignes changent', async () => {
    const insurer = await createInsurer();
    const patient = await createPatient({ insurance: { insurer: String(insurer._id), coverage: 80 } });
    const created = await create({
      patientId: String(patient._id), insurerId: String(insurer._id), extraLines: [CONSULT],
    });

    const res = await request(app)
      .patch(`${API}/billing/invoices/${created.body.invoice._id}`)
      .set('Authorization', auth)
      .send({ lines: [CONSULT, PHARMA] });

    expect(res.status).toBe(200);
    expect(res.body.invoice).toMatchObject({ subtotal: 35_000, insurerAmount: 24_000, totalAmount: 11_000 });
  });

  it('retire la prise en charge sur demande', async () => {
    const insurer = await createInsurer();
    const patient = await createPatient({ insurance: { insurer: String(insurer._id) } });
    const created = await create({
      patientId: String(patient._id), insurerId: String(insurer._id), extraLines: [CONSULT],
    });

    const res = await request(app)
      .patch(`${API}/billing/invoices/${created.body.invoice._id}`)
      .set('Authorization', auth)
      .send({ clearInsurance: true, discount: 0 });

    expect(res.body.invoice).toMatchObject({ totalAmount: 15_000, discount: 0 });
    expect(res.body.invoice.insurer).toBeFalsy();
    expect(res.body.invoice.insuranceStatus).toBeFalsy();
  });

  it('refuse de modifier une facture déjà envoyée', async () => {
    const patient = await createPatient();
    const invoice = await createInvoice({ patient: String(patient._id), createdBy: userId, status: 'sent' });

    const res = await request(app)
      .patch(`${API}/billing/invoices/${invoice._id}`)
      .set('Authorization', auth)
      .send({ discount: 1_000 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/brouillon/i);
  });
});

describe('Cycle de vie', () => {
  it('envoie une facture et horodate l\'envoi', async () => {
    const patient = await createPatient();
    const created = await create({ patientId: String(patient._id), extraLines: [CONSULT] });

    const res = await request(app)
      .post(`${API}/billing/invoices/${created.body.invoice._id}/send`)
      .set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.invoice.status).toBe('sent');
    expect(res.body.invoice.sentAt).toBeTruthy();
  });

  it('annule une facture sans règlement', async () => {
    const patient = await createPatient();
    const invoice = await createInvoice({ patient: String(patient._id), createdBy: userId, status: 'sent' });

    const res = await request(app).delete(`${API}/billing/invoices/${invoice._id}`).set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.invoice.status).toBe('cancelled');
  });

  it('refuse d\'annuler deux fois', async () => {
    const patient = await createPatient();
    const invoice = await createInvoice({ patient: String(patient._id), createdBy: userId, status: 'sent' });
    await request(app).delete(`${API}/billing/invoices/${invoice._id}`).set('Authorization', auth);

    const res = await request(app).delete(`${API}/billing/invoices/${invoice._id}`).set('Authorization', auth);

    expect(res.status).toBe(400);
  });

  it('compte les factures par statut, « partiel » inclus', async () => {
    const patient = await createPatient();
    await createInvoice({ patient: String(patient._id), createdBy: userId, status: 'draft' });
    await createInvoice({ patient: String(patient._id), createdBy: userId, status: 'sent' });
    await createInvoice({ patient: String(patient._id), createdBy: userId, status: 'partial' });

    const res = await request(app).get(`${API}/billing/invoices/stats`).set('Authorization', auth);

    expect(res.body).toMatchObject({ draft: 1, sent: 1, partial: 1, paid: 0, cancelled: 0 });
  });

  it('produit la facture en PDF', async () => {
    const patient = await createPatient();
    const invoice = await createInvoice({ patient: String(patient._id), createdBy: userId, status: 'sent' });

    const res = await request(app)
      .get(`${API}/billing/invoices/${invoice._id}/pdf`)
      .set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
  });
});
