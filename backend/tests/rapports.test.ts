import request from 'supertest';
import app from '../src/app';
import { Report }   from '../src/models/report.model';
import { Invoice }  from '../src/models/invoice.model';
import { Admission } from '../src/models/admission.model';
import { MedicalRecord } from '../src/models/medical-record.model';
import { Dispensing } from '../src/models/dispensing.model';
import { Drug }     from '../src/models/drug.model';
import { Room }     from '../src/models/room.model';
import { Claim }    from '../src/models/claim.model';
import { Department } from '../src/models/department.model';
import { Doctor }   from '../src/models/doctor.model';
import { User }     from '../src/models/user.model';
import mongoose from 'mongoose';
import { invalidateAccessCache } from '../src/middlewares/access.middleware';
import { createUser, createPatient, createInsurer, createInvoice, createSettings } from './helpers/factories';

/**
 * Rapports : agrégations par période et archivage.
 *
 * Deux garanties comptent ici — les chiffres doivent correspondre à la période
 * demandée, et un rapport archivé ne doit plus jamais bouger.
 */

const API = '/api/v1';

let auth = '';
let staffAuth = '';
let doctorAuth = '';
let userId = '';
let patientId = '';
let departmentId = '';
let doctorId = '';

const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);
const iso     = (d: Date) => d.toISOString().slice(0, 10);

/** Période englobant les 10 derniers jours. */
const RANGE = { from: iso(daysAgo(10)), to: iso(new Date()) };

const preview = (body: Record<string, unknown>) =>
  request(app).post(`${API}/reports/preview`).set('Authorization', auth).send({ ...RANGE, ...body });

/** Retrouve une section par son titre dans l'aperçu. */
const section = (payload: any, title: string) =>
  payload.sections.find((s: any) => s.title.toLowerCase().includes(title.toLowerCase()));

const kpi = (payload: any, label: string) =>
  payload.kpis.find((k: any) => k.label.toLowerCase().includes(label.toLowerCase()));

async function seedConsultation(date: Date, doctor = doctorId) {
  return MedicalRecord.create({
    patient: patientId, doctor, date, type: 'consultation',
    diagnosis: 'Hypertension', isConfidential: false,
  } as any);
}

async function seedDispensing(date: Date, amount: number) {
  const drug = await Drug.create({
    name: `Amoxicilline ${Math.random().toString(36).slice(2, 6)}`,
    form: 'comprimé', unit: 'comprimé', category: 'antibiotique',
    defaultSalePrice: 150, dosage: '500 mg',
  } as any);
  return Dispensing.create({
    dispensingNumber: `DISP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    patient: patientId, dispensedBy: userId,
    items: [{ drug: drug._id, batch: new mongoose.Types.ObjectId(), quantity: 10, unitPrice: amount / 10, totalPrice: amount }],
    totalAmount: amount, status: 'completed', dispensedAt: date,
  } as any);
}

beforeEach(async () => {
  invalidateAccessCache();

  const admin = await createUser('admin');
  auth   = admin.auth;
  userId = String(admin.user._id);
  staffAuth  = (await createUser('staff')).auth;
  doctorAuth = (await createUser('doctor')).auth;

  const department = await Department.create({ name: 'Cardiologie', code: 'cardio' } as any);
  departmentId = String(department._id);

  const docUser = await User.create({
    email: `doc.${Date.now()}@test.sn`, password: 'Password@2026', role: 'doctor',
    firstName: 'Aminata', lastName: 'Diallo', isActive: true,
  });
  const doctor = await Doctor.create({
    user: docUser._id, department: departmentId, specialty: 'Cardiologie',
    licenseNumber: `L${Date.now()}`, consultationFee: 15_000,
  } as any);
  doctorId = String(doctor._id);

  const patient = await createPatient();
  patientId = String(patient._id);
});

describe('Catalogue', () => {
  it('liste les rapports disponibles', async () => {
    const res = await request(app).get(`${API}/reports/templates`).set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.templates.map((t: any) => t.type)).toEqual(expect.arrayContaining([
      'activite', 'recettes', 'tiers-payant', 'hospitalisation', 'consultations', 'pharmacie', 'laboratoire', 'patients',
    ]));
  });

  it('masque les rapports dont le module est coupé', async () => {
    await createSettings({ facturation: false, assurances: false });
    invalidateAccessCache();

    const res = await request(app).get(`${API}/reports/templates`).set('Authorization', auth);

    const types = res.body.templates.map((t: any) => t.type);
    expect(types).not.toContain('recettes');
    expect(types).not.toContain('tiers-payant');
    expect(types).toContain('activite');          // ne dépend d'aucun module
  });

  it('refuse un type inconnu et une période inversée', async () => {
    expect((await preview({ type: 'inexistant' })).status).toBe(400);

    const inverse = await preview({ type: 'activite', from: iso(new Date()), to: iso(daysAgo(5)) });
    expect(inverse.status).toBe(400);
    expect(inverse.body.message).toMatch(/postérieure/i);
  });
});

describe('Rapport d\'activité', () => {
  it('compte la production de la période et ignore le reste', async () => {
    await seedConsultation(daysAgo(3));
    await seedConsultation(daysAgo(5));
    await seedConsultation(daysAgo(40));            // hors période
    await Admission.create({
      patient: patientId, doctor: doctorId, department: departmentId,
      motif: 'Décompensation', admissionDate: daysAgo(4), status: 'in-care', createdBy: userId,
    });

    const res = await preview({ type: 'activite' });

    expect(res.status).toBe(200);
    expect(kpi(res.body.payload, 'consultations').value).toBe(2);
    expect(kpi(res.body.payload, 'hospitalisations').value).toBe(1);

    const parService = section(res.body.payload, 'Entrées par service');
    expect(parService.rows).toEqual([{ label: 'Cardiologie', admissions: 1 }]);
  });

  it('rend un rapport vide sans données', async () => {
    const res = await preview({ type: 'activite' });

    expect(res.status).toBe(200);
    expect(kpi(res.body.payload, 'consultations').value).toBe(0);
    expect(section(res.body.payload, 'Entrées par service').rows).toHaveLength(0);
  });
});

describe('Rapport de recettes', () => {
  async function invoiceAndPay(amount: number, method = 'card') {
    const invoice = await createInvoice({
      patient: patientId, createdBy: userId, status: 'sent',
      lines: [{ description: 'Consultation', unitPrice: amount, totalPrice: amount }],
    });
    await request(app).post(`${API}/payments`).set('Authorization', auth)
      .send({ invoiceId: String(invoice._id), amount, method });
    return invoice;
  }

  it('rapproche facturé, encaissé et impayé', async () => {
    await invoiceAndPay(20_000);
    await createInvoice({
      patient: patientId, createdBy: userId, status: 'sent',
      lines: [{ description: 'Analyse', unitPrice: 8_000, totalPrice: 8_000, type: 'lab' }],
    });

    const res = await preview({ type: 'recettes' });

    expect(kpi(res.body.payload, 'facturé').value).toBe(28_000);
    expect(kpi(res.body.payload, 'encaissé').value).toBe(20_000);
    expect(kpi(res.body.payload, 'impayé').value).toBe(8_000);
  });

  it('ventile les encaissements par moyen, nets des remboursements', async () => {
    await invoiceAndPay(20_000, 'card');
    const second = await invoiceAndPay(10_000, 'wave');
    const payments = await request(app).get(`${API}/payments?invoice=${second._id}`).set('Authorization', auth);
    await request(app).post(`${API}/payments/${payments.body.payments[0]._id}/refund`)
      .set('Authorization', auth).send({ amount: 4_000, reason: 'remise' });

    const res = await preview({ type: 'recettes' });
    const rows = section(res.body.payload, 'moyen de paiement').rows;

    expect(rows.find((r: any) => r.moyen === 'Carte bancaire').montant).toBe(20_000);
    expect(rows.find((r: any) => r.moyen === 'Wave').montant).toBe(6_000);
    expect(section(res.body.payload, 'moyen de paiement').totals.montant).toBe(26_000);
  });

  it('ventile la facturation par type d\'acte', async () => {
    await createInvoice({
      patient: patientId, createdBy: userId, status: 'sent',
      lines: [
        { description: 'Consultation', unitPrice: 15_000, totalPrice: 15_000, type: 'consultation' },
        { description: 'NFS',          unitPrice: 5_000,  totalPrice: 5_000,  type: 'lab' },
      ],
    });

    const res = await preview({ type: 'recettes' });
    const rows = section(res.body.payload, 'type d\'acte').rows;

    expect(rows.find((r: any) => r.acte === 'Consultations').montant).toBe(15_000);
    expect(rows.find((r: any) => r.acte === 'Laboratoire').montant).toBe(5_000);
  });

  it('écarte les factures annulées', async () => {
    const invoice = await createInvoice({
      patient: patientId, createdBy: userId, status: 'sent',
      lines: [{ description: 'Consultation', unitPrice: 30_000, totalPrice: 30_000 }],
    });
    await Invoice.updateOne({ _id: invoice._id }, { status: 'cancelled' });

    const res = await preview({ type: 'recettes' });

    expect(kpi(res.body.payload, 'facturé').value).toBe(0);
  });
});

describe('Rapport tiers payant', () => {
  it('rapproche part facturée, réclamée et réglée par organisme', async () => {
    const insurer = await createInsurer({ name: 'IPM Rapport' });
    const invoice = await createInvoice({
      patient: patientId, createdBy: userId, status: 'sent',
      lines: [{ description: 'Consultation', unitPrice: 30_000, totalPrice: 30_000 }],
      insurer: String(insurer._id), insurerAmount: 24_000,
    });
    await Claim.create({
      claimNumber: 'BOR-TEST-1', insurer: insurer._id,
      periodFrom: daysAgo(10), periodTo: new Date(),
      lines: [{
        invoice: invoice._id, invoiceNumber: invoice.invoiceNumber, patient: patientId,
        patientName: 'Awa Sarr', careDate: new Date(), amount: 24_000, status: 'pending',
      }],
      totalClaimed: 24_000, totalSettled: 10_000, totalRejected: 0,
      status: 'partial', submittedAt: daysAgo(5), createdBy: userId,
    });

    const res = await preview({ type: 'tiers-payant' });
    const row = section(res.body.payload, 'organisme').rows[0];

    expect(row).toMatchObject({
      organisme: 'IPM Rapport', facture: 24_000, reclame: 24_000, regle: 10_000, encours: 14_000,
    });
    expect(kpi(res.body.payload, 'taux de règlement').value).toBe(42);
  });
});

describe('Rapport hospitalisation', () => {
  it('calcule entrées, sorties, durée de séjour et occupation', async () => {
    await Admission.create({
      patient: patientId, doctor: doctorId, department: departmentId,
      motif: 'Séjour clos', admissionDate: daysAgo(8), dischargeDate: daysAgo(4),
      status: 'discharged', createdBy: userId,
    });
    await Room.create({
      number: '101', department: departmentId, floor: '1er', type: 'standard', status: 'partial',
      beds: [{ number: 'A', status: 'occupied' }, { number: 'B', status: 'available' }],
    } as any);

    const res = await preview({ type: 'hospitalisation' });

    expect(kpi(res.body.payload, 'entrées').value).toBe(1);
    expect(kpi(res.body.payload, 'sorties').value).toBe(1);
    expect(kpi(res.body.payload, 'durée moyenne').value).toBe(4);
    expect(kpi(res.body.payload, 'occupation').value).toBe(50);
  });

  it('restreint le rapport au service demandé', async () => {
    const other = await Department.create({ name: 'Pédiatrie', code: 'pediatric' } as any);
    await Admission.create({
      patient: patientId, doctor: doctorId, department: departmentId,
      motif: 'Cardio', admissionDate: daysAgo(3), status: 'in-care', createdBy: userId,
    });
    const secondPatient = await createPatient({ firstName: 'Bineta', lastName: 'Fall' });
    await Admission.create({
      patient: secondPatient._id, doctor: doctorId, department: other._id,
      motif: 'Pédiatrie', admissionDate: daysAgo(2), status: 'in-care', createdBy: userId,
    });

    const res = await preview({ type: 'hospitalisation', department: departmentId });

    expect(kpi(res.body.payload, 'entrées').value).toBe(1);
    expect(section(res.body.payload, 'service').rows).toEqual([{ service: 'Cardiologie', entrees: 1 }]);
  });
});

describe('Rapport consultations', () => {
  it('détaille la production par médecin', async () => {
    await seedConsultation(daysAgo(2));
    await seedConsultation(daysAgo(3));

    const res = await preview({ type: 'consultations' });
    const row = section(res.body.payload, 'médecin').rows[0];

    expect(kpi(res.body.payload, 'consultations').value).toBe(2);
    expect(kpi(res.body.payload, 'patients distincts').value).toBe(1);
    expect(row).toMatchObject({ medecin: 'Dr Aminata Diallo', service: 'Cardiologie', nombre: 2, patients: 1 });
  });

  it('restreint au médecin demandé', async () => {
    const otherUser = await User.create({
      email: `doc2.${Date.now()}@test.sn`, password: 'Password@2026', role: 'doctor',
      firstName: 'Moussa', lastName: 'Sow', isActive: true,
    });
    const other = await Doctor.create({
      user: otherUser._id, department: departmentId, specialty: 'Pédiatrie',
      licenseNumber: `L2${Date.now()}`, consultationFee: 10_000,
    } as any);
    await seedConsultation(daysAgo(2));
    await seedConsultation(daysAgo(2), String(other._id));

    const res = await preview({ type: 'consultations', doctor: doctorId });

    expect(kpi(res.body.payload, 'consultations').value).toBe(1);
  });
});

describe('Autres rapports', () => {
  it('chiffre les dispensations de pharmacie', async () => {
    await seedDispensing(daysAgo(2), 12_000);
    await seedDispensing(daysAgo(3), 8_000);
    await seedDispensing(daysAgo(40), 50_000);      // hors période

    const res = await preview({ type: 'pharmacie' });

    expect(kpi(res.body.payload, 'dispensations').value).toBe(2);
    expect(kpi(res.body.payload, 'valeur délivrée').value).toBe(20_000);
    expect(kpi(res.body.payload, 'panier moyen').value).toBe(10_000);
  });

  it('rend le rapport laboratoire même sans demande', async () => {
    const res = await preview({ type: 'laboratoire' });

    expect(res.status).toBe(200);
    expect(kpi(res.body.payload, 'demandes').value).toBe(0);
  });

  it('décrit la file active et la démographie', async () => {
    await seedConsultation(daysAgo(2));

    const res = await preview({ type: 'patients' });

    expect(kpi(res.body.payload, 'file active').value).toBe(1);
    expect(kpi(res.body.payload, 'patientèle totale').value).toBeGreaterThanOrEqual(1);
    expect(section(res.body.payload, 'sexe').rows.length).toBeGreaterThan(0);
  });
});

describe('Archivage', () => {
  it('numérote le rapport et le titre avec sa période', async () => {
    await seedConsultation(daysAgo(2));

    const res = await request(app).post(`${API}/reports`).set('Authorization', auth)
      .send({ type: 'activite', ...RANGE });

    expect(res.status).toBe(201);
    expect(res.body.report.reportNumber).toMatch(/^RAP-/);
    expect(res.body.report.title).toMatch(/Activité générale ·/);
    expect(res.body.report.scheduled).toBe(false);
  });

  it('fige les chiffres : une donnée ajoutée après ne change pas le rapport', async () => {
    await seedConsultation(daysAgo(2));
    const created = await request(app).post(`${API}/reports`).set('Authorization', auth)
      .send({ type: 'activite', ...RANGE });
    const id = created.body.report._id;

    // La même période est ensuite enrichie
    await seedConsultation(daysAgo(1));

    const archived = await request(app).get(`${API}/reports/${id}`).set('Authorization', auth);
    const fresh    = await preview({ type: 'activite' });

    expect(kpi(archived.body.report.payload, 'consultations').value).toBe(1);
    expect(kpi(fresh.body.payload, 'consultations').value).toBe(2);
  });

  it('conserve les filtres appliqués', async () => {
    const res = await request(app).post(`${API}/reports`).set('Authorization', auth)
      .send({ type: 'hospitalisation', ...RANGE, department: departmentId });

    expect(res.body.report.filters).toMatchObject({ department: departmentId });
    expect(res.body.report.title).toMatch(/Cardiologie/);
  });

  it('allège la liste du contenu archivé', async () => {
    await request(app).post(`${API}/reports`).set('Authorization', auth).send({ type: 'activite', ...RANGE });

    const res = await request(app).get(`${API}/reports`).set('Authorization', auth);

    expect(res.body.total).toBe(1);
    expect(res.body.reports[0].payload).toBeUndefined();
    expect(res.body.reports[0].reportNumber).toMatch(/^RAP-/);
  });

  it('filtre les rapports par type', async () => {
    await request(app).post(`${API}/reports`).set('Authorization', auth).send({ type: 'activite', ...RANGE });
    await request(app).post(`${API}/reports`).set('Authorization', auth).send({ type: 'patients', ...RANGE });

    const res = await request(app).get(`${API}/reports?type=patients`).set('Authorization', auth);

    expect(res.body.total).toBe(1);
    expect(res.body.reports[0].type).toBe('patients');
  });

  it('réserve la suppression à l\'administrateur', async () => {
    const created = await request(app).post(`${API}/reports`).set('Authorization', auth).send({ type: 'activite', ...RANGE });
    const id = created.body.report._id;

    const refus = await request(app).delete(`${API}/reports/${id}`).set('Authorization', staffAuth);
    expect(refus.status).toBe(403);

    const ok = await request(app).delete(`${API}/reports/${id}`).set('Authorization', auth);
    expect(ok.body.deleted).toBe(true);
    expect(await Report.countDocuments()).toBe(0);
  });

  it('laisse un médecin consulter sans archiver', async () => {
    const lecture = await request(app).post(`${API}/reports/preview`).set('Authorization', doctorAuth)
      .send({ type: 'activite', ...RANGE });
    expect(lecture.status).toBe(200);

    const ecriture = await request(app).post(`${API}/reports`).set('Authorization', doctorAuth)
      .send({ type: 'activite', ...RANGE });
    expect(ecriture.status).toBe(403);
  });
});

describe('Exports', () => {
  it('produit un PDF', async () => {
    await seedConsultation(daysAgo(2));
    const created = await request(app).post(`${API}/reports`).set('Authorization', auth)
      .send({ type: 'activite', ...RANGE });

    const res = await request(app).get(`${API}/reports/${created.body.report._id}/pdf`).set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.body.length).toBeGreaterThan(1_000);
  });

  it('produit un CSV lisible par Excel', async () => {
    await seedConsultation(daysAgo(2));
    const created = await request(app).post(`${API}/reports`).set('Authorization', auth)
      .send({ type: 'activite', ...RANGE });

    const res = await request(app).get(`${API}/reports/${created.body.report._id}/csv`).set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.text.startsWith('﻿')).toBe(true);          // BOM pour Excel
    expect(res.text).toContain('Production par domaine');
    expect(res.text).toContain('Consultations;1');
  });

  it('refuse l\'export d\'un rapport inexistant', async () => {
    const res = await request(app)
      .get(`${API}/reports/${new mongoose.Types.ObjectId()}/pdf`).set('Authorization', auth);

    expect(res.status).toBe(404);
  });
});
