import request from 'supertest';
import app from '../src/app';
import { AdmissionRequest } from '../src/models/admission-request.model';
import { Admission } from '../src/models/admission.model';
import { Payment }   from '../src/models/payment.model';
import { Room }      from '../src/models/room.model';
import { Department } from '../src/models/department.model';
import { Doctor }    from '../src/models/doctor.model';
import { User }      from '../src/models/user.model';
import { invalidateAccessCache } from '../src/middlewares/access.middleware';
import { createUser, createPatient, createInsurer } from './helpers/factories';

/**
 * Bureau des entrées : dossier d'admission, formalités, acompte et entrée.
 *
 * Ce parcours décide qui entre et dans quel lit : un dossier admis sans
 * formalités, ou un lit attribué deux fois, se paie en litiges.
 */

const API = '/api/v1';

let auth = '';
let staffAuth = '';
let userId = '';
let patientId = '';
let departmentId = '';
let doctorId = '';
let roomId = '';

async function createDoctor(department: string) {
  const user = await User.create({
    email: `doc.${Date.now()}@test.sn`, password: 'Password@2026', role: 'doctor',
    firstName: 'Awa', lastName: 'Diallo', isActive: true,
  });
  return Doctor.create({
    user: user._id, department, specialty: 'Cardiologie',
    licenseNumber: `L${Date.now()}`, consultationFee: 15_000,
  } as any);
}

/** Chambre à deux lits, pour tester l'affectation et la saturation. */
async function createRoom(department: string) {
  return Room.create({
    number: '101', department, floor: '1er étage', type: 'standard',
    status: 'available', dailyRate: 25_000,
    beds: [{ number: 'A', status: 'available' }, { number: 'B', status: 'available' }],
  } as any);
}

const newRequest = (over: Record<string, unknown> = {}) =>
  request(app).post(`${API}/admissions-desk/requests`).set('Authorization', auth).send({
    patient: patientId, department: departmentId, doctor: doctorId,
    motif: 'Surveillance post-opératoire',
    type: 'programmee', origin: 'consultation',
    ...over,
  });

const patch = (id: string, body: Record<string, unknown>) =>
  request(app).patch(`${API}/admissions-desk/requests/${id}`).set('Authorization', auth).send(body);

/** Coche les formalités opposables, seules exigées pour admettre. */
const clearFormalities = (id: string) =>
  patch(id, { formalities: { identityVerified: true, consentSigned: true } });

const admit = (id: string, body: Record<string, unknown> = {}) =>
  request(app).post(`${API}/admissions-desk/requests/${id}/admit`).set('Authorization', auth).send(body);

beforeEach(async () => {
  invalidateAccessCache();

  const admin = await createUser('admin');
  auth   = admin.auth;
  userId = String(admin.user._id);
  staffAuth = (await createUser('staff')).auth;

  const department = await Department.create({ name: 'Médecine générale', code: 'general' } as any);
  departmentId = String(department._id);

  const doctor = await createDoctor(departmentId);
  doctorId = String(doctor._id);

  const room = await createRoom(departmentId);
  roomId = String(room._id);

  const patient = await createPatient();
  patientId = String(patient._id);
});

describe('Ouverture du dossier', () => {
  it('numérote le dossier et le met en attente', async () => {
    const res = await newRequest();

    expect(res.status).toBe(201);
    expect(res.body.request).toMatchObject({ status: 'pending', type: 'programmee' });
    expect(res.body.request.requestNumber).toMatch(/^ADM-/);
    // Aucune formalité n'est faite d'office, sauf l'acompte quand il est nul
    expect(res.body.request.formalities).toMatchObject({
      identityVerified: false, consentSigned: false, insuranceVerified: false, depositSettled: true,
    });
  });

  it('reprend la couverture du dossier patient', async () => {
    const insurer = await createInsurer({ defaultCoverage: 75 });
    const insured = await createPatient({
      insurance: { provider: 'IPM Test', memberId: 'IPM-1', coverage: 80, insurer: String(insurer._id) },
    });

    const res = await newRequest({ patient: String(insured._id) });

    expect(res.body.request.insurer).toMatchObject({ name: 'IPM Test' });
    // Le taux retenu est celui de la convention, pas celui saisi sur le dossier
    expect(res.body.request.coverageRate).toBe(75);
  });

  it('signale une convention inactive', async () => {
    const insurer = await createInsurer({ isActive: false });
    const insured = await createPatient({ insurance: { insurer: String(insurer._id) } });

    const res = await newRequest({ patient: String(insured._id) });

    expect(res.body.request.insuranceNote).toMatch(/inactive/i);
  });

  it('exige patient, service, médecin et motif', async () => {
    expect((await newRequest({ patient: undefined })).status).toBe(400);
    expect((await newRequest({ department: undefined })).status).toBe(400);
    expect((await newRequest({ doctor: undefined })).status).toBe(400);
    expect((await newRequest({ motif: '  ' })).status).toBe(400);
  });

  it('refuse un second dossier ouvert pour le même patient', async () => {
    await newRequest();

    const res = await newRequest();

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/déjà ouvert/i);
  });

  it('refuse un dossier pour un patient déjà hospitalisé', async () => {
    await Admission.create({
      patient: patientId, doctor: doctorId, department: departmentId,
      motif: 'Séjour en cours', status: 'in-care', createdBy: userId,
    });

    const res = await newRequest();

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/déjà hospitalisé/i);
  });

  it('calcule le reste à verser sur l\'acompte', async () => {
    const res = await newRequest({ depositRequired: 150_000 });

    expect(res.body.request).toMatchObject({ depositRequired: 150_000, depositPaid: 0, depositBalance: 150_000 });
    expect(res.body.request.formalities.depositSettled).toBe(false);
  });
});

describe('Formalités et validation', () => {
  it('coche les formalités déclaratives', async () => {
    const created = await newRequest();

    const res = await patch(created.body.request._id, {
      formalities: { identityVerified: true, insuranceVerified: true },
    });

    expect(res.body.request.formalities).toMatchObject({
      identityVerified: true, insuranceVerified: true, consentSigned: false,
    });
  });

  it('ignore une tentative de cocher l\'acompte à la main', async () => {
    const created = await newRequest({ depositRequired: 20_000 });

    const res = await patch(created.body.request._id, { formalities: { depositSettled: true } });

    // L'acompte découle des reçus : il ne se déclare pas
    expect(res.body.request.formalities.depositSettled).toBe(false);
  });

  it('valide un dossier en attente', async () => {
    const created = await newRequest();

    const res = await request(app).post(`${API}/admissions-desk/requests/${created.body.request._id}/approve`)
      .set('Authorization', auth);

    expect(res.body.request.status).toBe('approved');
    expect(res.body.request.approvedAt).toBeTruthy();
  });

  it('refuse de valider deux fois', async () => {
    const created = await newRequest();
    const id = created.body.request._id;
    await request(app).post(`${API}/admissions-desk/requests/${id}/approve`).set('Authorization', auth);

    const res = await request(app).post(`${API}/admissions-desk/requests/${id}/approve`).set('Authorization', auth);

    expect(res.status).toBe(400);
  });

  it('refuse un dossier avec motif obligatoire', async () => {
    const created = await newRequest();
    const id = created.body.request._id;

    const sansMotif = await request(app).post(`${API}/admissions-desk/requests/${id}/refuse`)
      .set('Authorization', auth).send({});
    expect(sansMotif.status).toBe(400);

    const res = await request(app).post(`${API}/admissions-desk/requests/${id}/refuse`)
      .set('Authorization', auth).send({ reason: 'Plateau technique indisponible' });
    expect(res.body.request).toMatchObject({ status: 'refused', refusalReason: 'Plateau technique indisponible' });
  });

  it('ferme un dossier clos à toute modification', async () => {
    const created = await newRequest();
    const id = created.body.request._id;
    await request(app).post(`${API}/admissions-desk/requests/${id}/refuse`)
      .set('Authorization', auth).send({ reason: 'x' });

    const res = await patch(id, { motif: 'Autre' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/clos/i);
  });
});

describe('Acompte', () => {
  it('encaisse l\'acompte par la Caisse et coche la formalité', async () => {
    const created = await newRequest({ depositRequired: 60_000 });
    const id = created.body.request._id;

    const res = await request(app).post(`${API}/admissions-desk/requests/${id}/deposit`)
      .set('Authorization', auth).send({ amount: 60_000, method: 'wave', reference: 'WV-42' });

    expect(res.status).toBe(201);
    expect(res.body.payment.receiptNumber).toMatch(/^REC-/);
    expect(res.body.request).toMatchObject({ depositPaid: 60_000, depositBalance: 0 });
    expect(res.body.request.formalities.depositSettled).toBe(true);

    // Le reçu est rattaché au dossier, pas à une facture
    const payment = await Payment.findOne({ admissionRequest: id });
    expect(payment).toMatchObject({ amount: 60_000, method: 'wave' });
    expect(payment!.invoice).toBeFalsy();
  });

  it('accepte un acompte en plusieurs versements', async () => {
    const created = await newRequest({ depositRequired: 100_000 });
    const id = created.body.request._id;

    await request(app).post(`${API}/admissions-desk/requests/${id}/deposit`)
      .set('Authorization', auth).send({ amount: 40_000, method: 'card' });
    const res = await request(app).post(`${API}/admissions-desk/requests/${id}/deposit`)
      .set('Authorization', auth).send({ amount: 60_000, method: 'card' });

    expect(res.body.request).toMatchObject({ depositPaid: 100_000, depositBalance: 0 });
  });

  it('refuse un versement supérieur au reste dû', async () => {
    const created = await newRequest({ depositRequired: 50_000 });

    const res = await request(app).post(`${API}/admissions-desk/requests/${created.body.request._id}/deposit`)
      .set('Authorization', auth).send({ amount: 80_000, method: 'card' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/restant dû est de 50000/);
  });

  it('exige une caisse ouverte pour un acompte en espèces', async () => {
    const created = await newRequest({ depositRequired: 10_000 });

    const res = await request(app).post(`${API}/admissions-desk/requests/${created.body.request._id}/deposit`)
      .set('Authorization', auth).send({ amount: 10_000, method: 'cash' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/caisse/i);
  });

  it('rouvre la formalité quand l\'acompte est remboursé', async () => {
    const created = await newRequest({ depositRequired: 30_000 });
    const id = created.body.request._id;
    const deposit = await request(app).post(`${API}/admissions-desk/requests/${id}/deposit`)
      .set('Authorization', auth).send({ amount: 30_000, method: 'card' });

    await request(app).post(`${API}/payments/${deposit.body.payment._id}/refund`)
      .set('Authorization', auth).send({ reason: 'Admission annulée' });

    // La relecture réaligne l'acompte sur les reçus encore actifs
    const res = await patch(id, {});
    expect(res.body.request).toMatchObject({ depositPaid: 0, depositBalance: 30_000 });
    expect(res.body.request.formalities.depositSettled).toBe(false);
  });

  it('empêche d\'annuler un dossier dont l\'acompte est encaissé', async () => {
    const created = await newRequest({ depositRequired: 30_000 });
    const id = created.body.request._id;
    await request(app).post(`${API}/admissions-desk/requests/${id}/deposit`)
      .set('Authorization', auth).send({ amount: 30_000, method: 'card' });

    const res = await request(app).delete(`${API}/admissions-desk/requests/${id}`).set('Authorization', auth);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/remboursez le reçu/i);
  });
});

describe('Admission effective', () => {
  it('crée l\'hospitalisation et affecte le lit', async () => {
    const created = await newRequest({ roomRef: roomId });
    const id = created.body.request._id;
    await clearFormalities(id);

    const res = await admit(id);

    expect(res.status).toBe(200);
    expect(res.body.request).toMatchObject({ status: 'admitted' });
    expect(res.body.request.admittedAt).toBeTruthy();
    expect(res.body.admission.bedNumber).toBe('A');
    expect(res.body.admission.room).toMatch(/101 — Lit A/);

    // Hospitalisation réelle créée, lit marqué occupé
    const admission = await Admission.findById(res.body.admission._id);
    expect(admission).toMatchObject({ status: 'admitted', motif: 'Surveillance post-opératoire' });
    const room = await Room.findById(roomId);
    expect(room!.beds.find(b => b.number === 'A')!.status).toBe('occupied');
  });

  it('admet sans lit quand aucune chambre n\'est choisie', async () => {
    const created = await newRequest();
    const id = created.body.request._id;
    await clearFormalities(id);

    const res = await admit(id);

    expect(res.status).toBe(200);
    expect(res.body.admission.bedNumber).toBeFalsy();
  });

  it('bloque l\'admission si identité ou consentement manquent', async () => {
    const created = await newRequest();
    const id = created.body.request._id;

    const res = await admit(id);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/identité non vérifiée.*consentement non signé/i);
    expect(await Admission.countDocuments()).toBe(0);
  });

  it('bloque l\'admission tant que l\'acompte n\'est pas réglé', async () => {
    const created = await newRequest({ depositRequired: 80_000 });
    const id = created.body.request._id;
    await clearFormalities(id);

    const res = await admit(id);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/acompte incomplet : 80000/i);
  });

  it('laisse un administrateur lever l\'exigence d\'acompte', async () => {
    const created = await newRequest({ depositRequired: 80_000 });
    const id = created.body.request._id;
    await clearFormalities(id);

    const res = await admit(id, { waiveDeposit: true });

    expect(res.status).toBe(200);
    expect(res.body.request.status).toBe('admitted');
  });

  it('refuse la levée d\'acompte à un agent non administrateur', async () => {
    const created = await newRequest({ depositRequired: 80_000 });
    const id = created.body.request._id;
    await clearFormalities(id);

    const res = await request(app).post(`${API}/admissions-desk/requests/${id}/admit`)
      .set('Authorization', staffAuth).send({ waiveDeposit: true });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/acompte incomplet/i);
  });

  it('refuse un lit déjà occupé sans laisser d\'hospitalisation orpheline', async () => {
    // Les deux lits de la chambre sont pris
    await Room.updateOne({ _id: roomId }, {
      $set: { 'beds.0.status': 'occupied', 'beds.1.status': 'occupied', status: 'full' },
    });
    const created = await newRequest({ roomRef: roomId });
    const id = created.body.request._id;
    await clearFormalities(id);

    const res = await admit(id);

    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await Admission.countDocuments()).toBe(0);
    expect((await AdmissionRequest.findById(id))!.status).not.toBe('admitted');
  });

  it('refuse d\'admettre deux fois', async () => {
    const created = await newRequest();
    const id = created.body.request._id;
    await clearFormalities(id);
    await admit(id);

    const res = await admit(id);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/déjà été admis/i);
  });

  it('gèle le dossier après admission', async () => {
    const created = await newRequest();
    const id = created.body.request._id;
    await clearFormalities(id);
    await admit(id);

    expect((await patch(id, { motif: 'Autre motif' })).status).toBe(400);
    expect((await request(app).delete(`${API}/admissions-desk/requests/${id}`).set('Authorization', auth)).status).toBe(400);
  });

  it('reporte l\'origine du dossier sur la source d\'hospitalisation', async () => {
    const created = await newRequest({ origin: 'urgences' });
    const id = created.body.request._id;
    await clearFormalities(id);

    const res = await admit(id);

    const admission = await Admission.findById(res.body.admission._id);
    expect(admission!.admissionSource).toBe('urgences');
  });
});

describe('Suivi du bureau des entrées', () => {
  it('compte les dossiers, les entrées du jour et les acomptes dus', async () => {
    await newRequest({ depositRequired: 50_000 });
    const second = await createPatient({ firstName: 'Bineta', lastName: 'Fall' });
    const other  = await newRequest({ patient: String(second._id), depositRequired: 20_000 });
    await request(app).post(`${API}/admissions-desk/requests/${other.body.request._id}/deposit`)
      .set('Authorization', auth).send({ amount: 20_000, method: 'card' });

    const res = await request(app).get(`${API}/admissions-desk/stats`).set('Authorization', auth);

    expect(res.body).toMatchObject({
      pending: 2, admitted: 0,
      todayPlanned: 2,
      depositRequired: 70_000, depositPaid: 20_000, depositDue: 50_000,
    });
  });

  it('signale les entrées prévues dépassées', async () => {
    await newRequest({ plannedDate: new Date(Date.now() - 3 * 86400_000).toISOString() });

    const res = await request(app).get(`${API}/admissions-desk/stats`).set('Authorization', auth);

    expect(res.body.overdue).toBe(1);
  });

  it('filtre la liste par statut et par type', async () => {
    await newRequest({ type: 'urgence' });
    const second = await createPatient({ firstName: 'Oumar', lastName: 'Diop' });
    await newRequest({ patient: String(second._id), type: 'programmee' });

    const urgences = await request(app)
      .get(`${API}/admissions-desk/requests?type=urgence`).set('Authorization', auth);
    expect(urgences.body.total).toBe(1);

    const pending = await request(app)
      .get(`${API}/admissions-desk/requests?status=pending`).set('Authorization', auth);
    expect(pending.body.total).toBe(2);
  });

  it('renvoie le dossier avec ses reçus', async () => {
    const created = await newRequest({ depositRequired: 15_000 });
    const id = created.body.request._id;
    await request(app).post(`${API}/admissions-desk/requests/${id}/deposit`)
      .set('Authorization', auth).send({ amount: 15_000, method: 'card' });

    const res = await request(app).get(`${API}/admissions-desk/requests/${id}`).set('Authorization', auth);

    expect(res.body.request.requestNumber).toMatch(/^ADM-/);
    expect(res.body.payments).toHaveLength(1);
  });

  it('produit le bulletin d\'admission en PDF', async () => {
    const created = await newRequest({ depositRequired: 25_000 });

    const res = await request(app)
      .get(`${API}/admissions-desk/requests/${created.body.request._id}/ticket`)
      .set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.body.length).toBeGreaterThan(800);
  });
});
